/**
 * Read the Room — pure game logic.
 *
 * Nothing in this file touches Redis, Reddit, the DOM, or the clock: every
 * function takes explicit inputs and returns a value. That makes the rules
 * (scoring, daily selection, streaks, leaderboard ranking, suggestion hygiene)
 * directly unit-testable, which is where most of our tests live.
 */

import { BANK_SIZE, CARDS_PER_DAY, DILEMMA_BANK, type Dilemma } from './dilemmas';
import { addDays, dayIndex } from './day';
import type { Rating, StreakState, StreakStatus } from './types';

/* -------------------------------------------------------------------------- */
/* Deterministic randomness                                                    */
/* -------------------------------------------------------------------------- */

/** FNV-1a, 32-bit. Small, fast, stable across runtimes. */
export function hashString(value: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < value.length; i += 1) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash >>> 0;
}

/** Seeded PRNG: same seed -> same stream, on every machine. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Fisher-Yates with a seeded PRNG; returns a new array. */
export function shuffleWithSeed<T>(items: readonly T[], seed: number): T[] {
  const out = [...items];
  const random = mulberry32(seed);
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    const a = out[i] as T;
    const b = out[j] as T;
    out[i] = b;
    out[j] = a;
  }
  return out;
}

/* -------------------------------------------------------------------------- */
/* Daily content selection                                                     */
/* -------------------------------------------------------------------------- */

export type DailyContent = {
  cards: Dilemma[];
  /** Set when today's last slot was filled by a mod-approved community pitch. */
  communityCardId: string | null;
};

/**
 * The bank is turned into a stable deck (sorted by id, then shuffled with a
 * fixed seed) so a given day always produces the same five cards on the client,
 * the server, and in the scheduler job. Each day advances the window by
 * `count`, which means a card cannot repeat until the whole deck has cycled.
 */
export function buildDeck(bank: readonly Dilemma[] = DILEMMA_BANK): Dilemma[] {
  const stable = [...bank].sort((left, right) => (left.id < right.id ? -1 : 1));
  return shuffleWithSeed(stable, hashString('read-the-room:deck:v1'));
}

export function selectDailyCards(
  dayKey: string,
  options: {
    bank?: readonly Dilemma[];
    count?: number;
    communityCard?: Dilemma | null;
  } = {}
): DailyContent {
  const bank = options.bank ?? DILEMMA_BANK;
  const count = Math.max(1, Math.min(options.count ?? CARDS_PER_DAY, bank.length));
  const deck = buildDeck(bank);
  const max = deck.length;
  const start = (((dayIndex(dayKey) * count) % max) + max) % max;
  const cards: Dilemma[] = [];
  for (let i = 0; i < count; i += 1) {
    cards.push(deck[(start + i) % max] as Dilemma);
  }

  const communityCard = options.communityCard ?? null;
  if (communityCard && !cards.some((card) => card.id === communityCard.id)) {
    cards[cards.length - 1] = communityCard;
    return { cards, communityCardId: communityCard.id };
  }
  return { cards, communityCardId: null };
}

/** How many distinct cards exist before the rotation repeats. */
export function rotationLength(bankSize: number = BANK_SIZE, count: number = CARDS_PER_DAY): number {
  if (bankSize <= 0 || count <= 0) return 0;
  const gcd = (left: number, right: number): number => (right === 0 ? left : gcd(right, left % right));
  return bankSize / gcd(bankSize, Math.min(count, bankSize));
}

/* -------------------------------------------------------------------------- */
/* Scoring                                                                     */
/* -------------------------------------------------------------------------- */

export function clampPrediction(value: number): number {
  if (!Number.isFinite(value)) return 50;
  return Math.max(0, Math.min(100, Math.round(value)));
}

export type Split = { aPercent: number; bPercent: number; total: number };

/** The room's split, rounded so the two sides always add up to 100. */
export function splitPercent(votesA: number, votesB: number): Split {
  const a = Math.max(0, Math.floor(votesA));
  const b = Math.max(0, Math.floor(votesB));
  const total = a + b;
  if (total === 0) return { aPercent: 50, bPercent: 50, total: 0 };
  const aPercent = Math.round((a / total) * 100);
  return { aPercent, bPercent: 100 - aPercent, total };
}

export function majoritySide(votesA: number, votesB: number): 'a' | 'b' | 'tie' {
  if (votesA === votesB) return 'tie';
  return votesA > votesB ? 'a' : 'b';
}

/**
 * One card is worth 0-100: how close your guess was to the room's actual
 * split. Guessing 50/50 on everything is a safe strategy that caps out around
 * the mid-80s on a normal day — reading a lopsided room is what pays.
 */
export function scoreCard(predictedAPercent: number, actualAPercent: number): number {
  const predicted = clampPrediction(predictedAPercent);
  const actual = clampPrediction(actualAPercent);
  return Math.max(0, 100 - Math.abs(predicted - actual));
}

/** Average of the five card scores, 0-100. */
export function summarizeDay(scores: readonly number[]): number {
  if (scores.length === 0) return 0;
  const total = scores.reduce((sum, value) => sum + value, 0);
  return Math.max(0, Math.min(100, Math.round(total / scores.length)));
}

export function ratingFor(score: number): Rating {
  const safe = Math.max(0, Math.min(100, Math.round(score)));
  if (safe >= 95) return { key: 'oracle', label: 'Oracle', blurb: 'You saw the whole room.' };
  if (safe >= 85) return { key: 'sharp', label: 'Sharp Eye', blurb: 'Dialled in, card after card.' };
  if (safe >= 70) return { key: 'dialed', label: 'Dialled In', blurb: 'Solid read, one or two surprises.' };
  if (safe >= 50) return { key: 'close', label: 'Close Enough', blurb: 'You know this room. Mostly.' };
  if (safe >= 25) return { key: 'off', label: 'Off the Mark', blurb: 'The room zigged. You zagged.' };
  return { key: 'wild', label: 'Wild Guess', blurb: 'Bold. Wrong. Welcome back tomorrow.' };
}

/* -------------------------------------------------------------------------- */
/* Streaks (UTC days)                                                          */
/* -------------------------------------------------------------------------- */

export function newStreakState(): StreakState {
  return { count: 0, best: 0, lastDay: null };
}

/** The streak a player currently "owns": alive only if they played today or yesterday. */
export function streakFor(state: StreakState, todayKey: string): number {
  if (!state.lastDay) return 0;
  if (state.lastDay === todayKey) return state.count;
  if (state.lastDay === addDays(todayKey, -1)) return state.count;
  return 0;
}

export function hasPlayedToday(state: StreakState, todayKey: string): boolean {
  return state.lastDay === todayKey;
}

export type PlayResult = {
  state: StreakState;
  /** What happened to the streak on this play. */
  status: StreakStatus;
  streak: number;
  /** True when this play set a new personal best. */
  isRecord: boolean;
};

/**
 * Called once per player per UTC day, when their fifth card is locked in.
 * Using the same day twice never inflates the streak.
 */
export function applyPlay(state: StreakState, todayKey: string): PlayResult {
  if (state.lastDay === todayKey) {
    return { state, status: 'repeated', streak: state.count, isRecord: false };
  }
  const continued = state.lastDay === addDays(todayKey, -1);
  const count = continued ? state.count + 1 : 1;
  const best = Math.max(state.best, count);
  const next: StreakState = { count, best, lastDay: todayKey };
  return {
    state: next,
    status: continued ? 'continued' : state.lastDay ? 'reset' : 'first',
    streak: count,
    isRecord: best > state.best,
  };
}

/* -------------------------------------------------------------------------- */
/* Weekly leaderboard                                                          */
/* -------------------------------------------------------------------------- */

export type LeaderboardEntry = {
  userId: string;
  username: string;
  points: number;
  days: number;
};

export type LeaderboardRow = {
  rank: number;
  username: string;
  points: number;
  days: number;
  isYou: boolean;
};

/**
 * Ranking is by weekly points, then username, then user id so the order is
 * stable between requests. Equal points share a rank (1, 1, 2, …).
 */
export function buildLeaderboard(
  entries: readonly LeaderboardEntry[],
  options: { limit?: number; youId?: string | null } = {}
): LeaderboardRow[] {
  const limit = options.limit ?? 10;
  const youId = options.youId ?? null;
  const sorted = [...entries].sort(
    (left, right) =>
      right.points - left.points ||
      left.username.toLowerCase().localeCompare(right.username.toLowerCase()) ||
      (left.userId < right.userId ? -1 : 1)
  );

  const rows: LeaderboardRow[] = [];
  let previousPoints: number | null = null;
  let rank = 0;
  sorted.forEach((entry, index) => {
    if (entry.points !== previousPoints) {
      rank = index + 1;
      previousPoints = entry.points;
    }
    if (rows.length < limit) {
      rows.push({
        rank,
        username: entry.username,
        points: entry.points,
        days: entry.days,
        isYou: youId !== null && entry.userId === youId,
      });
    }
  });
  return rows;
}

/** Rank of a single player inside the sorted field (1-based), or null. */
export function rankOf(entries: readonly LeaderboardEntry[], userId: string): number | null {
  const rows = buildLeaderboard(entries, { limit: Number.MAX_SAFE_INTEGER, youId: userId });
  const mine = rows.find((row) => row.isYou);
  return mine ? mine.rank : null;
}

/* -------------------------------------------------------------------------- */
/* Community suggestions                                                       */
/* -------------------------------------------------------------------------- */

const URL_PATTERN = /(https?:\/\/|www\.)/i;
const BLOCKED_TERMS = ['nigger', 'faggot', 'retard', 'kike', 'spic', 'chink'];

export type SuggestionDraft = { prompt: string; a: string; b: string };
export type ValidationResult =
  | { ok: true; draft: SuggestionDraft }
  | { ok: false; errors: string[] };

function tidy(value: unknown): string {
  return typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '';
}

/**
 * Accepts the raw body of `POST /api/suggest`. Everything that reaches Reddit's
 * feed is short, plain text, and link-free; a moderator still approves each
 * pitch before it can be scheduled.
 */
export function validateSuggestion(input: {
  prompt?: unknown;
  a?: unknown;
  b?: unknown;
}): ValidationResult {
  const prompt = tidy(input.prompt).replace(/^["']|["']$/g, '');
  const a = tidy(input.a);
  const b = tidy(input.b);
  const errors: string[] = [];

  if (prompt.length < 8) errors.push('Give the dilemma at least 8 characters.');
  if (prompt.length > 120) errors.push('Keep the dilemma under 120 characters.');
  if (a.length < 1 || b.length < 1) errors.push('Both options need a label.');
  if (a.length > 32 || b.length > 32) errors.push('Option labels must be 32 characters or fewer.');
  if (a.toLowerCase() === b.toLowerCase()) errors.push('The two options must be different.');
  if (URL_PATTERN.test(prompt) || URL_PATTERN.test(a) || URL_PATTERN.test(b)) {
    errors.push('Links are not allowed.');
  }
  const haystack = `${prompt} ${a} ${b}`.toLowerCase();
  if (BLOCKED_TERMS.some((term) => haystack.includes(term))) {
    errors.push('That wording is not allowed here.');
  }

  if (errors.length > 0) return { ok: false, errors };
  return { ok: true, draft: { prompt, a, b } };
}

/** Deterministic, sortable id for a pitch: `s-20261209-3`. */
export function suggestionId(dayKey: string, sequence: number): string {
  return `s-${dayKey.replace(/-/g, '')}-${Math.max(0, Math.floor(sequence))}`;
}

/** Turn an approved pitch into an ordinary dilemma card. */
export function suggestionToDilemma(
  suggestion: { id: string; prompt: string; a: string; b: string },
  author?: string | null
): Dilemma {
  return {
    id: suggestion.id,
    prompt: suggestion.prompt,
    a: suggestion.a,
    b: suggestion.b,
    tag: author ? `Pitch by ${author}` : 'Community pitch',
  };
}
