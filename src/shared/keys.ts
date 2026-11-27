/**
 * Redis key layout, in one place.
 *
 * Devvit Redis is per-installation (per subreddit) and cannot be scanned, so
 * every key is derived from a day / week / user id we already hold. Keys are
 * documented in README.md under "Data model".
 */

const PREFIX = 'rt';

/** Vote counts for one card: hash `{ a, b }`. */
export const tallyKey = (dayKey: string, index: number): string =>
  `${PREFIX}:tally:${dayKey}:${index}`;

/** Player answers for one day: hash userId -> JSON `RevealedCard[]`. */
export const answersKey = (dayKey: string): string => `${PREFIX}:answers:${dayKey}`;

/** Unique players who opened/played today: hash userId -> '1' (hLen = readers). */
export const playersKey = (dayKey: string): string => `${PREFIX}:players:${dayKey}`;

/** Completed daily scores: hash userId -> numeric score. */
export const scoresKey = (dayKey: string): string => `${PREFIX}:scores:${dayKey}`;

/** Global streak state per user: hash userId -> JSON `StreakState`. */
export const STREAK_KEY = `${PREFIX}:streaks`;

/** Cached display names so the leaderboard does not need Reddit calls. */
export const NAMES_KEY = `${PREFIX}:names`;

/** Weekly leaderboard points: zset userId -> points. */
export const weeklyBoardKey = (weekKey: string): string => `${PREFIX}:lb:${weekKey}`;

/** Days played inside the week: hash userId -> count. */
export const weeklyDaysKey = (weekKey: string): string => `${PREFIX}:lb:${weekKey}:days`;

/** Community pitches: hash suggestionId -> JSON suggestion (no vote count). */
export const SUGGESTIONS_KEY = `${PREFIX}:suggestions`;

/** Pitch vote counts: zset suggestionId -> votes. */
export const SUGGESTION_VOTES_KEY = `${PREFIX}:suggestions:votes`;

/** One vote per player per pitch: hash `${id}:${userId}` -> dayKey. */
export const SUGGESTION_VOTERS_KEY = `${PREFIX}:suggestions:voters`;

/** Second-vote budget per player per day: hash userId -> dayKey. */
export const SUGGESTION_BUDGET_KEY = `${PREFIX}:suggestions:budget`;

/** Approved pitches queued onto a day: hash dayKey -> suggestionId. */
export const QUEUE_KEY = `${PREFIX}:queue`;

/** Auto-post bookkeeping: hash with `lastDay`, `lastPostId`, `lastPostUrl`. */
export const POST_META_KEY = `${PREFIX}:post-meta`;

/** Monotonic counter used to build readable suggestion ids. */
export const SUGGESTION_SEQ_KEY = `${PREFIX}:suggestions:seq`;

/** Daily post registry: hash dayKey -> postId (lets mods re-open yesterday). */
export const DAILY_POSTS_KEY = `${PREFIX}:daily-posts`;
