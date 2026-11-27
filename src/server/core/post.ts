import { reddit, redis } from '@devvit/web/server';
import { DAILY_POSTS_KEY } from '../../shared/keys';
import { dayKeyFrom, formatDayLabel } from '../../shared/day';
import { recordPost } from './store';

export type DailyPostResult = {
  created: boolean;
  postId: string | null;
  url: string | null;
  dayKey: string;
  reason?: string;
};

/**
 * Idempotent daily post creation.
 *
 * A Redis hash field per day acts as both a lock and a lookup, so the midnight
 * scheduler task, the hourly catch-up task, and a moderator pressing
 * "Create today's post" can never produce two posts for one day.
 */
export async function createDailyPost(options: {
  subredditName: string;
  dayKey?: string;
}): Promise<DailyPostResult> {
  const dayKey = options.dayKey ?? dayKeyFrom(new Date());
  const existing = await redis.hGet(DAILY_POSTS_KEY, dayKey);

  if (existing && existing !== 'pending') {
    return {
      created: false,
      postId: existing,
      url: `https://reddit.com/r/${options.subredditName}/comments/${existing}`,
      dayKey,
      reason: 'already-created',
    };
  }

  const lock = await redis.hSetNX(DAILY_POSTS_KEY, dayKey, 'pending');
  if (!lock) {
    return { created: false, postId: null, url: null, dayKey, reason: 'in-progress' };
  }

  try {
    const post = await reddit.submitCustomPost({
      subredditName: options.subredditName,
      title: `Read the Room · ${formatDayLabel(dayKey)}`,
      entry: 'default',
      postData: { dayKey, app: 'read-the-room' },
      textFallback: {
        text:
          `Read the Room — ${formatDayLabel(dayKey)}.\n\n` +
          'Five this-or-that dilemmas. Pick your side, then guess how the rest of ' +
          `r/${options.subredditName} will split. Up to 100 points per card, one room a day.\n\n` +
          'Open this post in the Reddit app or on new Reddit to play.',
      },
    });

    const postId = String(post.id);
    await redis.hSet(DAILY_POSTS_KEY, { [dayKey]: postId });
    await recordPost(dayKey, postId, `https://reddit.com/r/${options.subredditName}/comments/${postId}`);

    return {
      created: true,
      postId,
      url: `https://reddit.com/r/${options.subredditName}/comments/${postId}`,
      dayKey,
    };
  } catch (error) {
    // Release the lock so a retry (scheduler or mod) can try again.
    await redis.hDel(DAILY_POSTS_KEY, [dayKey]);
    throw error;
  }
}

/** Did today's room already get posted? Used by the hourly catch-up task. */
export async function hasPostFor(dayKey: string): Promise<boolean> {
  const existing = await redis.hGet(DAILY_POSTS_KEY, dayKey);
  return Boolean(existing && existing !== 'pending');
}
