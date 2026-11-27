import { Hono } from 'hono';
import type { OnAppInstallRequest, TriggerResponse } from '@devvit/web/shared';
import { context } from '@devvit/web/server';
import { createDailyPost } from '../core/post';

export const triggers = new Hono();

/**
 * Installing the app posts the first room immediately, so a mod never has to
 * find the calendar or the menu before a community can play.
 * (The scheduler keeps it going from there.)
 */
triggers.post('/on-app-install', async (c) => {
  try {
    await c.req.json<OnAppInstallRequest>().catch(() => null);
    const result = await createDailyPost({ subredditName: context.subredditName });
    return c.json<TriggerResponse>(
      {
        status: 'success',
        message: result.url ? `First room posted: ${result.url}` : 'Room already posted today.',
      },
      200
    );
  } catch (error) {
    console.error('on-app-install failed', error);
    return c.json<TriggerResponse>({ status: 'error', message: String(error) }, 200);
  }
});
