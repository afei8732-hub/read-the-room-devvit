/**
 * Shared types for the HTTP contract between the Devvit server and the webview.
 * The same file is compiled into the client bundle and the server bundle, so
 * client and server can never drift apart silently.
 */

export type StreakState = {
  count: number;
  best: number;
  /** Day key of the last completed daily set, or null. */
  lastDay: string | null;
};

export type StreakStatus = 'first' | 'continued' | 'reset' | 'repeated';

export type Rating = {
  key: 'oracle' | 'sharp' | 'dialed' | 'close' | 'off' | 'wild';
  label: string;
  blurb: string;
};

export type CardView = {
  index: number;
  id: string;
  prompt: string;
  a: string;
  b: string;
  tag: string;
  /** True when this card came from an approved community pitch. */
  community: boolean;
};

export type Side = 'a' | 'b';

export type RevealedCard = {
  index: number;
  /** Card id at the time of answering; guards against a queued card shift. */
  cardId: string;
  pick: Side;
  prediction: number;
  actualA: number;
  votesA: number;
  votesB: number;
  score: number;
  /** True when the player's own pick matched the room's majority. */
  withRoom: boolean;
};

export type LeaderboardRow = {
  rank: number;
  username: string;
  points: number;
  days: number;
  isYou: boolean;
};

export type StreakView = {
  count: number;
  best: number;
  playedToday: boolean;
  /** Streak the player would carry into tomorrow. */
  atRisk: boolean;
};

export type SuggestionView = {
  id: string;
  prompt: string;
  a: string;
  b: string;
  /** Display name shown on the pitch card. */
  author: string;
  /** Reddit username when the pitch came from a logged-in player. */
  username: string | null;
  votes: number;
  /** True if the current player already seconded this pitch. */
  youSeconded: boolean;
  /** The day the pitch was written on. */
  dayKey: string;
  /** Set when a moderator has scheduled this pitch into a future room. */
  queuedFor: string | null;
};

export type DayView = {
  dayKey: string;
  dayLabel: string;
  weekKey: string;
  nextDayAt: number;
  /** Permalink to this post's comment section, when the server knows it. */
  postUrl: string | null;
  cards: CardView[];
  communityCardId: string | null;
};

export type InitResponse = {
  type: 'init';
  day: DayView;
  username: string | null;
  revealed: RevealedCard[];
  complete: boolean;
  dailyScore: number | null;
  rating: Rating | null;
  streak: StreakView;
  readers: number;
  leaderboard: LeaderboardRow[];
  yourRank: number | null;
  suggestions: SuggestionView[];
  /** Second-votes the player has left for today (we allow one per day). */
  votesLeft: number;
  /** True when the app is running in the local harness (no Reddit context). */
  harness?: boolean;
};

export type AnswerRequest = {
  index: number;
  cardId: string;
  pick: Side;
  prediction: number;
};

export type AnswerResponse = {
  type: 'answer';
  revealed: RevealedCard;
  readers: number;
  complete: boolean;
  dailyScore: number | null;
  rating: Rating | null;
  streak: StreakView;
  leaderboard: LeaderboardRow[];
  yourRank: number | null;
  lastCard: boolean;
};

export type SuggestRequest = { prompt: string; a: string; b: string };

export type SuggestResponse = {
  type: 'suggest';
  suggestions: SuggestionView[];
  votesLeft: number;
  message: string;
};

export type SecondRequest = { id: string };

export type SecondResponse = {
  type: 'second';
  suggestions: SuggestionView[];
  votesLeft: number;
  message: string;
};

export type ErrorResponse = { status: 'error'; message: string };

export type ApiError = { status: 'error'; message: string; fields?: string[] };

/** Everything the UI needs from the network, injectable for the local harness. */
export type RoomApi = {
  init(): Promise<InitResponse>;
  answer(body: AnswerRequest): Promise<AnswerResponse>;
  suggest(body: SuggestRequest): Promise<SuggestResponse>;
  second(body: SecondRequest): Promise<SecondResponse>;
};
