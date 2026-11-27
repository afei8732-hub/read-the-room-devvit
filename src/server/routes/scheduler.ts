import { Hono } from 'hono';
import type { TaskRequest, TaskResponse } from '@devvit/web/server';
import { context } from '@devvit/web/server';
import { dayKeyFrom } from '../../shared/day';
import { createDailyPost, hasPostFor } from '../core/post';

export const scheduler = new Hono();

/**
 * 00:00 UTC — the room changes. Creates today's post from the curated bank
 * (plus any approved community pitch for the day).
 */
scheduler.post('/daily-room', async (c) => {
  const input = await c.req.json<TaskRequest>().catch(() => null);
  const dayKey = dayKeyFrom(new Date());
  try {
    const result = await createDailyPost({ subredditName: context.subredditName });
    console.info(
      `[scheduler] ${input?.name ?? 'daily-room'} day=${dayKey} created=${result.created} post=${result.postId ?? 'none'}`
    );
    return c.json<TaskResponse>({ status: 'ok' }, 200);
  } catch (error) {
    console.error('[scheduler] daily-room failed', error);
    return c.json<TaskResponse>({ status: 'error', message: String(error) }, 500);
  }
});

/**
 * Hourly catch-up: if the midnight run failed (or the app was installed later
 * in the day), make sure the room still exists. Completely idempotent.
 */
scheduler.post('/daily-room-catchup', async (c) => {
  const dayKey = dayKeyFrom(new Date());
  try {
    if (await hasPostFor(dayKey)) {
      return c.json<TaskResponse>({ status: 'ok' }, 200);
    }
    const result = await createDailyPost({ subredditName: context.subredditName });
    console.info(`[scheduler] catchup day=${dayKey} created=${result.created}`);
    return c.json<TaskResponse>({ status: 'ok' }, 200);
  } catch (error) {
    console.error('[scheduler] catchup failed', error);
    return c.json<TaskResponse>({ status: 'error', message: String(error) }, 500);
  }
});
