import { Hono } from 'hono';
import type { UiResponse } from '@devvit/web/shared';
import { context } from '@devvit/web/server';
import { dayKeyFrom, isDayKey } from '../../shared/day';
import { validateSuggestion } from '../../shared/game';
import {
  createSuggestion,
  queueSuggestion,
  queuedFor,
  suggestionById,
} from '../core/store';

type QueuePitchValues = {
  day?: string;
  suggestionId?: string;
  prompt?: string;
  a?: string;
  b?: string;
};

export const forms = new Hono();

/**
 * Handles the "Queue a community pitch" mod form.
 *
 * Mods can either schedule an existing pitch by id or write a brand-new
 * dilemma. Either way it goes through the same normalisation rules as player
 * pitches, and lands in the queue for exactly one UTC day (card 5).
 */
forms.post('/queue-pitch', async (c) => {
  let values: QueuePitchValues = {};
  try {
    values = await c.req.json<QueuePitchValues>();
  } catch {
    return c.json<UiResponse>({ showToast: 'Could not read that form.' }, 400);
  }

  const day = typeof values.day === 'string' ? values.day.trim() : '';
  const today = dayKeyFrom(new Date());
  if (!isDayKey(day)) {
    return c.json<UiResponse>({ showToast: 'Use a real date in YYYY-MM-DD format.' }, 400);
  }
  if (day < today) {
    return c.json<UiResponse>({ showToast: 'That day has already happened.' }, 400);
  }

  try {
    const existing = await queuedFor(day);
    if (existing) {
      return c.json<UiResponse>(
        { showToast: `${day} already has a community pitch queued (${existing}).` },
        400
      );
    }

    const pitchId = typeof values.suggestionId === 'string' ? values.suggestionId.trim() : '';

    if (pitchId) {
      const stored = await suggestionById(pitchId);
      if (!stored) {
        return c.json<UiResponse>({ showToast: `No pitch found with id ${pitchId}.` }, 400);
      }
      await queueSuggestion(day, pitchId);
      return c.json<UiResponse>(
        { showToast: `Queued for ${day}: “${stored.prompt}”` },
        200
      );
    }

    const validated = validateSuggestion({
      prompt: values.prompt,
      a: values.a,
      b: values.b,
    });
    if (!validated.ok) {
      return c.json<UiResponse>(
        { showToast: validated.errors[0] ?? 'That dilemma needs work.' },
        400
      );
    }

    const created = await createSuggestion({
      dayKey: day,
      userId: context.userId ? String(context.userId) : 'mod',
      username: context.username ?? null,
      prompt: validated.draft.prompt,
      a: validated.draft.a,
      b: validated.draft.b,
    });
    await queueSuggestion(day, created.id);
    return c.json<UiResponse>(
      { showToast: `Queued for ${day}: “${created.prompt}”` },
      200
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Could not queue that pitch.';
    console.error('form queue-pitch failed', error);
    return c.json<UiResponse>({ showToast: message }, 400);
  }
});
