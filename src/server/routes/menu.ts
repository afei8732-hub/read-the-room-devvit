import { Hono } from 'hono';
import type { UiResponse } from '@devvit/web/shared';
import { context } from '@devvit/web/server';
import { addDays, dayKeyFrom, formatDayLabel } from '../../shared/day';
import { createDailyPost } from '../core/post';
import { lastPostMeta, queuedFor, suggestionById, topSuggestionIds } from '../core/store';

export const menu = new Hono();

/** "Create today's post" — one click for mods, idempotent per UTC day. */
menu.post('/post-create', async (c) => {
  try {
    const result = await createDailyPost({ subredditName: context.subredditName });
    if (!result.url) {
      return c.json<UiResponse>(
        { showToast: `Today's room already exists (${result.postId ?? 'creating'}).` },
        200
      );
    }
    return c.json<UiResponse>(
      {
        showToast: result.created ? 'Today’s room is live.' : 'Today’s room already exists.',
        navigateTo: result.url,
      },
      200
    );
  } catch (error) {
    console.error('menu create post failed', error);
    return c.json<UiResponse>({ showToast: 'Could not create the post. Try again.' }, 400);
  }
});

/**
 * "Queue a community pitch" — opens a form. The top-seconded pitches are listed
 * in the form description so a mod can copy an id without leaving the app.
 */
menu.post('/queue-pitch', async (c) => {
  const tomorrow = addDays(dayKeyFrom(new Date()), 1);
  let top: string[] = [];
  try {
    top = await topSuggestionIds(5);
  } catch (error) {
    console.error('menu queue pitch: could not read pitches', error);
  }
  const list = top.length > 0 ? top.join(', ') : 'no pitches yet';

  return c.json<UiResponse>(
    {
      showForm: {
        name: 'queuePitch',
        form: {
          title: 'Share a dilemma with the room',
          description:
            `Top pitches: ${list}. ` +
            'Paste a pitch id to schedule it, or write a new one below. ' +
            'The chosen dilemma becomes card 5 of that day.',
          fields: [
            {
              name: 'day',
              label: 'Day to schedule (UTC, YYYY-MM-DD)',
              type: 'string',
              defaultValue: tomorrow,
              required: true,
            },
            {
              name: 'suggestionId',
              label: 'Pitch id (optional)',
              type: 'string',
              helpText: 'Leave blank to write a custom dilemma.',
            },
            {
              name: 'prompt',
              label: 'Custom dilemma question (optional)',
              type: 'string',
              helpText: 'Example: Is a calzone just a folded pizza?',
            },
            { name: 'a', label: 'Option A (optional)', type: 'string' },
            { name: 'b', label: 'Option B (optional)', type: 'string' },
          ],
        },
      },
    },
    200
  );
});

/** "Open today's post" — quick jump for mods mid-conversation. */
menu.post('/open-latest', async (c) => {
  const meta = await lastPostMeta();
  if (!meta.lastPostUrl) {
    return c.json<UiResponse>({ showToast: 'No daily post has been created yet.' }, 200);
  }
  return c.json<UiResponse>({ navigateTo: meta.lastPostUrl }, 200);
});

/** "Today's room status" — read-only sanity check used during playtesting. */
menu.post('/status', async (c) => {
  const dayKey = dayKeyFrom(new Date());
  const queued = await queuedFor(dayKey);
  let pitch = 'the curated bank';
  if (queued) {
    const stored = await suggestionById(queued);
    pitch = stored ? `community pitch ${stored.id}` : 'the curated bank (pitch missing)';
  }
  return c.json<UiResponse>(
    { showToast: `${formatDayLabel(dayKey)} · card 5 from ${pitch}` },
    200
  );
});
