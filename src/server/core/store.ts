/**
 * Redis access layer for Read the Room.
 *
 * Every read/write the game performs lives here so route handlers stay thin and
 * the key layout (src/shared/keys.ts) is used from exactly one place.
 *
 * Concurrency notes:
 *  - card tallies use HINCRBY, so simultaneous voters never lose a vote;
 *  - a player's answers for a day are stored as one JSON array per user, which
 *    makes "answer this card once" trivially idempotent;
 *  - finishing a day is guarded by the per-day score hash, so weekly points and
 *    streaks are awarded exactly once per player per day.
 */

import { redis } from '@devvit/web/server';
import {
  answersKey,
  NAMES_KEY,
  playersKey,
  POST_META_KEY,
  QUEUE_KEY,
  scoresKey,
  STREAK_KEY,
  SUGGESTIONS_KEY,
  SUGGESTION_BUDGET_KEY,
  SUGGESTION_SEQ_KEY,
  SUGGESTION_VOTERS_KEY,
  SUGGESTION_VOTES_KEY,
  tallyKey,
  weeklyBoardKey,
  weeklyDaysKey,
} from '../../shared/keys';
import { DILEMMA_BANK, type Dilemma } from '../../shared/dilemmas';
import {
  applyPlay,
  buildLeaderboard,
  hasPlayedToday,
  newStreakState,
  selectDailyCards,
  streakFor,
  suggestionToDilemma,
  summarizeDay,
  type DailyContent,
  type LeaderboardEntry,
} from '../../shared/game';
import type {
  LeaderboardRow,
  RevealedCard,
  SuggestionView,
  StreakState,
  StreakView,
} from '../../shared/types';

export type StoredSuggestion = {
  id: string;
  prompt: string;
  a: string;
  b: string;
  author: string;
  userId: string;
  dayKey: string;
  createdAt: number;
};

const numberFrom = (value: string | undefined): number => {
  const parsed = Number(value ?? 0);
  return Number.isFinite(parsed) ? parsed : 0;
};

const parseJson = <T>(raw: string | null | undefined, fallback: T): T => {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
};

/* -------------------------------------------------------------------------- */
/* Today's content                                                             */
/* -------------------------------------------------------------------------- */

export async function loadDayContent(dayKey: string): Promise<DailyContent> {
  const queuedId = await redis.hGet(QUEUE_KEY, dayKey);
  let communityCard: Dilemma | null = null;
  if (queuedId) {
    const raw = await redis.hGet(SUGGESTIONS_KEY, queuedId);
    const stored = parseJson<StoredSuggestion | null>(raw, null);
    if (stored) communityCard = suggestionToDilemma(stored, stored.author);
  }
  return selectDailyCards(dayKey, { communityCard });
}

/** Keep a record of the idea bank size for the intro copy / mod toast. */
export function bankSummary(): { size: number } {
  return { size: DILEMMA_BANK.length };
}

/* -------------------------------------------------------------------------- */
/* Play state                                                                  */
/* -------------------------------------------------------------------------- */

export async function touchPlayer(dayKey: string, userId: string): Promise<void> {
  await redis.hSet(playersKey(dayKey), { [userId]: '1' });
}

export async function readersToday(dayKey: string): Promise<number> {
  return redis.hLen(playersKey(dayKey));
}

export async function loadAnswers(dayKey: string, userId: string): Promise<RevealedCard[]> {
  const raw = await redis.hGet(answersKey(dayKey), userId);
  const parsed = parseJson<RevealedCard[]>(raw, []);
  return Array.isArray(parsed) ? parsed.filter((card) => typeof card?.index === 'number') : [];
}

export async function saveAnswer(
  dayKey: string,
  userId: string,
  answer: RevealedCard
): Promise<RevealedCard[]> {
  const answers = await loadAnswers(dayKey, userId);
  const without = answers.filter((card) => card.index !== answer.index);
  const next = [...without, answer].sort((left, right) => left.index - right.index);
  await redis.hSet(answersKey(dayKey), { [userId]: JSON.stringify(next) });
  return next;
}

export async function tallyFor(
  dayKey: string,
  index: number
): Promise<{ votesA: number; votesB: number }> {
  const raw = await redis.hGetAll(tallyKey(dayKey, index));
  return {
    votesA: numberFrom(raw?.['a']),
    votesB: numberFrom(raw?.['b']),
  };
}

/** Record a vote and return the tallies *including* it. */
export async function castVote(
  dayKey: string,
  index: number,
  side: 'a' | 'b'
): Promise<{ votesA: number; votesB: number }> {
  await redis.hIncrBy(tallyKey(dayKey, index), side, 1);
  return tallyFor(dayKey, index);
}

/* -------------------------------------------------------------------------- */
/* Streaks                                                                     */
/* -------------------------------------------------------------------------- */

export async function loadStreak(userId: string): Promise<StreakState> {
  const raw = await redis.hGet(STREAK_KEY, userId);
  const parsed = parseJson<Partial<StreakState> | null>(raw, null);
  if (!parsed || typeof parsed.count !== 'number') return newStreakState();
  return {
    count: Math.max(0, Math.floor(parsed.count)),
    best: Math.max(0, Math.floor(parsed.best ?? parsed.count)),
    lastDay: typeof parsed.lastDay === 'string' ? parsed.lastDay : null,
  };
}

export function streakView(state: StreakState, dayKey: string): StreakView {
  const count = streakFor(state, dayKey);
  const playedToday = hasPlayedToday(state, dayKey);
  return {
    count,
    best: state.best,
    playedToday,
    atRisk: count > 0 && !playedToday,
  };
}

export async function streakForUser(userId: string, dayKey: string): Promise<StreakView> {
  return streakView(await loadStreak(userId), dayKey);
}

/* -------------------------------------------------------------------------- */
/* Completion, weekly points, leaderboard                                      */
/* -------------------------------------------------------------------------- */

export type CompletionResult = {
  score: number;
  streak: StreakView;
  firstCompletion: boolean;
};

/**
 * Called when the fifth card is locked in. Idempotent: weekly points, the
 * "days played" counter and the streak only move on the first completion.
 */
export async function completeDay(options: {
  dayKey: string;
  weekKey: string;
  userId: string;
  username: string | null;
  answers: readonly RevealedCard[];
}): Promise<CompletionResult> {
  const { dayKey, weekKey, userId, username, answers } = options;
  const score = summarizeDay(answers.map((answer) => answer.score));
  const existing = await redis.hGet(scoresKey(dayKey), userId);
  const firstCompletion = existing === undefined || existing === null;

  if (firstCompletion) {
    await redis.hSet(scoresKey(dayKey), { [userId]: String(score) });
    await redis.zIncrBy(weeklyBoardKey(weekKey), userId, score);
    await redis.hIncrBy(weeklyDaysKey(weekKey), userId, 1);
    if (username) {
      await redis.hSet(NAMES_KEY, { [userId]: username });
    }
  }

  const state = await loadStreak(userId);
  const played = applyPlay(state, dayKey);
  if (played.status !== 'repeated') {
    await redis.hSet(STREAK_KEY, { [userId]: JSON.stringify(played.state) });
  }

  return {
    score,
    streak: streakView(played.state, dayKey),
    firstCompletion,
  };
}

export async function dailyScoreFor(dayKey: string, userId: string): Promise<number | null> {
  const raw = await redis.hGet(scoresKey(dayKey), userId);
  if (raw === undefined || raw === null) return null;
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : null;
}

export async function leaderboardFor(
  weekKey: string,
  youId: string | null,
  limit = 8
): Promise<{ rows: LeaderboardRow[]; yourRank: number | null }> {
  const key = weeklyBoardKey(weekKey);
  const scanLimit = Math.max(limit, 25);
  const top = await redis.zRange(key, 0, scanLimit - 1, { by: 'score', reverse: true });
  if (top.length === 0) return { rows: [], yourRank: null };

  const ids = top.map((entry) => entry.member);
  const names = await redis.hMGet(NAMES_KEY, ids);
  const days = await redis.hMGet(weeklyDaysKey(weekKey), ids);
  const entries: LeaderboardEntry[] = top.map((entry, i) => ({
    userId: entry.member,
    username: names[i] ?? 'a reader',
    points: entry.score,
    days: numberFrom(days[i] ?? undefined),
  }));

  const rows = buildLeaderboard(entries, { limit, youId });

  let yourRank: number | null = null;
  if (youId) {
    const mine = rows.find((row) => row.isYou);
    if (mine) {
      yourRank = mine.rank;
    } else {
      const ascending = await redis.zRank(key, youId);
      if (ascending !== undefined) {
        const total = await redis.zCard(key);
        yourRank = Math.max(1, total - ascending);
      }
    }
  }

  return { rows, yourRank };
}

/* -------------------------------------------------------------------------- */
/* Community pitches                                                           */
/* -------------------------------------------------------------------------- */

export async function listSuggestions(
  userId: string | null,
  limit = 6
): Promise<SuggestionView[]> {
  const top = await redis.zRange(SUGGESTION_VOTES_KEY, 0, limit - 1, {
    by: 'score',
    reverse: true,
  });
  if (top.length === 0) return [];

  const ids = top.map((entry) => entry.member);
  const raws = await redis.hMGet(SUGGESTIONS_KEY, ids);
  const seconded = userId
    ? await redis.hMGet(
        SUGGESTION_VOTERS_KEY,
        ids.map((id) => `${id}:${userId}`)
      )
    : ids.map(() => null);

  const queue = await redis.hGetAll(QUEUE_KEY);
  const queuedById = new Map<string, string>();
  for (const [day, id] of Object.entries(queue)) {
    if (typeof id === 'string') queuedById.set(id, day);
  }

  const views: SuggestionView[] = [];
  top.forEach((entry, i) => {
    const stored = parseJson<StoredSuggestion | null>(raws[i] ?? null, null);
    if (!stored) return;
    views.push({
      id: stored.id,
      prompt: stored.prompt,
      a: stored.a,
      b: stored.b,
      author: stored.author,
      username: stored.author === 'a passing reader' ? null : stored.author,
      votes: entry.score,
      youSeconded: Boolean(seconded[i]),
      dayKey: stored.dayKey,
      queuedFor: queuedById.get(stored.id) ?? null,
    });
  });
  return views;
}

export async function createSuggestion(options: {
  dayKey: string;
  userId: string;
  username: string | null;
  prompt: string;
  a: string;
  b: string;
}): Promise<StoredSuggestion> {
  const existing = await listSuggestions(options.userId, 50);
  const clash = existing.some(
    (suggestion) => suggestion.prompt.toLowerCase() === options.prompt.toLowerCase()
  );
  if (clash) {
    throw new Error('That dilemma is already in the pitch list.');
  }
  const bankClash = DILEMMA_BANK.some(
    (card) => card.prompt.toLowerCase() === options.prompt.toLowerCase()
  );
  if (bankClash) {
    throw new Error('That dilemma is already in the game bank.');
  }

  const sequence = await redis.incrBy(SUGGESTION_SEQ_KEY, 1);
  const stored: StoredSuggestion = {
    id: `s-${options.dayKey.replace(/-/g, '')}-${sequence}`,
    prompt: options.prompt,
    a: options.a,
    b: options.b,
    author: options.username ?? 'a passing reader',
    userId: options.userId,
    dayKey: options.dayKey,
    createdAt: Date.now(),
  };
  await redis.hSet(SUGGESTIONS_KEY, { [stored.id]: JSON.stringify(stored) });
  await redis.zAdd(SUGGESTION_VOTES_KEY, { member: stored.id, score: 0 });
  return stored;
}

export type SecondResult =
  | { ok: true; votes: number }
  | { ok: false; reason: 'budget' | 'already' | 'missing' };

export async function secondSuggestion(
  suggestionIdValue: string,
  dayKey: string,
  userId: string
): Promise<SecondResult> {
  const raw = await redis.hGet(SUGGESTIONS_KEY, suggestionIdValue);
  if (!raw) return { ok: false, reason: 'missing' };

  const voted = await redis.hGet(SUGGESTION_VOTERS_KEY, `${suggestionIdValue}:${userId}`);
  if (voted) return { ok: false, reason: 'already' };

  const budget = await redis.hGet(SUGGESTION_BUDGET_KEY, userId);
  if (budget === dayKey) return { ok: false, reason: 'budget' };

  const votes = await redis.zIncrBy(SUGGESTION_VOTES_KEY, suggestionIdValue, 1);
  await redis.hSet(SUGGESTION_VOTERS_KEY, { [`${suggestionIdValue}:${userId}`]: dayKey });
  await redis.hSet(SUGGESTION_BUDGET_KEY, { [userId]: dayKey });
  return { ok: true, votes };
}

export async function votesLeftToday(userId: string | null, dayKey: string): Promise<number> {
  if (!userId) return 0;
  const budget = await redis.hGet(SUGGESTION_BUDGET_KEY, userId);
  return budget === dayKey ? 0 : 1;
}

export async function suggestionById(id: string): Promise<StoredSuggestion | null> {
  const raw = await redis.hGet(SUGGESTIONS_KEY, id);
  return parseJson<StoredSuggestion | null>(raw, null);
}

/** Moderator action: put a pitch (or a hand-written card) on a future day. */
export async function queueSuggestion(dayKey: string, suggestionIdValue: string): Promise<void> {
  await redis.hSet(QUEUE_KEY, { [dayKey]: suggestionIdValue });
}

export async function queuedFor(dayKey: string): Promise<string | null> {
  const raw = await redis.hGet(QUEUE_KEY, dayKey);
  return raw ?? null;
}

export async function topSuggestionIds(limit = 5): Promise<string[]> {
  const top = await redis.zRange(SUGGESTION_VOTES_KEY, 0, limit - 1, {
    by: 'score',
    reverse: true,
  });
  return top.map((entry) => entry.member);
}

/* -------------------------------------------------------------------------- */
/* Post bookkeeping                                                            */
/* -------------------------------------------------------------------------- */

export async function recordPost(dayKey: string, postId: string, url: string): Promise<void> {
  await redis.hSet(POST_META_KEY, { lastDay: dayKey, lastPostId: postId, lastPostUrl: url });
}

export async function lastPostMeta(): Promise<{
  lastDay: string | null;
  lastPostId: string | null;
  lastPostUrl: string | null;
}> {
  const raw = await redis.hGetAll(POST_META_KEY);
  return {
    lastDay: raw?.['lastDay'] ?? null,
    lastPostId: raw?.['lastPostId'] ?? null,
    lastPostUrl: raw?.['lastPostUrl'] ?? null,
  };
}
