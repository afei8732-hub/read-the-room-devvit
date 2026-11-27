import { CARDS_PER_DAY } from '../src/shared/dilemmas';
import { formatDayLabel, dayKeyFrom } from '../src/shared/day';
import {
  ratingFor,
  scoreCard,
  selectDailyCards,
  summarizeDay,
  buildLeaderboard,
  hashString,
  majoritySide,
  type LeaderboardEntry,
} from '../src/shared/game';
import type {
  AnswerRequest,
  AnswerResponse,
  CardView,
  InitResponse,
  RevealedCard,
  RoomApi,
  SecondRequest,
  SecondResponse,
  SuggestionView,
  SuggestRequest,
  SuggestResponse,
} from '../src/shared/types';

const DAY_KEY = dayKeyFrom(new Date());
export const YOU = 'you_reader';

export const MOCK_SUGGESTIONS: SuggestionView[] = [
  {
    id: 'p-1',
    prompt: 'Would you rather never queue again, or never sort by new?',
    a: 'Never queue',
    b: 'Never sort by new',
    author: 'quiet_ferry',
    username: 'quiet_ferry',
    votes: 31,
    youSeconded: false,
    dayKey: DAY_KEY,
    queuedFor: null,
  },
  {
    id: 'p-2',
    prompt: 'A stranger reads your comment history out loud at dinner. Do you stay?',
    a: 'Stay and own it',
    b: 'Leave immediately',
    author: 'modest_otter',
    username: 'modest_otter',
    votes: 24,
    youSeconded: true,
    dayKey: DAY_KEY,
    queuedFor: null,
  },
  {
    id: 'p-3',
    prompt: 'The subreddit gets one pinned rule for a year. Which one?',
    a: 'Be kind first',
    b: 'Cite your source',
    author: 'a passing reader',
    username: null,
    votes: 11,
    youSeconded: false,
    dayKey: DAY_KEY,
    queuedFor: null,
  },
];

const LEADERBOARD: LeaderboardEntry[] = [
  { userId: 'u1', username: 'seven_windows', points: 412, days: 5 },
  { userId: YOU, username: 'lou_reading', points: 388, days: 5 },
  { userId: 'u3', username: 'brass_lantern', points: 341, days: 4 },
  { userId: 'u4', username: 'commuter_owl', points: 302, days: 4 },
  { userId: 'u5', username: 'pepper_drawer', points: 288, days: 4 },
  { userId: 'u6', username: 'mild_nova', points: 244, days: 3 },
];

export function mockDeck() {
  return selectDailyCards(DAY_KEY).cards;
}

function cardViews(): CardView[] {
  return mockDeck().map((card, index) => ({
    index,
    id: card.id,
    prompt: card.prompt,
    a: card.a,
    b: card.b,
    tag: card.tag,
    community: false,
  }));
}

/** Deterministic fake tally so screenshots are stable between runs. */
export function mockTally(cardId: string): { votesA: number; votesB: number; actualA: number } {
  const seed = hashString(`tally:${cardId}`);
  const votesA = 22 + (seed % 63);
  const votesB = 100 - votesA;
  return { votesA, votesB, actualA: Math.round((votesA / (votesA + votesB)) * 100) };
}

export type MockState = {
  revealed: Record<number, RevealedCard>;
  suggestions: SuggestionView[];
  votesLeft: number;
  streak: { count: number; best: number; playedToday: boolean; atRisk: boolean };
};

export function createMockState(): MockState {
  return {
    revealed: {},
    suggestions: MOCK_SUGGESTIONS.map((s) => ({ ...s })),
    votesLeft: 2,
    streak: { count: 4, best: 9, playedToday: false, atRisk: true },
  };
}

const delay = (ms = 120) => new Promise((resolve) => setTimeout(resolve, ms));

export function createMockApi(state: MockState = createMockState()): RoomApi {
  const cards = cardViews();
  const scores = () => Object.values(state.revealed).map((card) => card.score);

  const init = async (): Promise<InitResponse> => {
    await delay(80);
    const total = scores();
    const complete = total.length >= cards.length;
    const dailyScore = complete ? summarizeDay(total) : null;
    return {
      type: 'init',
      day: {
        dayKey: DAY_KEY,
        dayLabel: formatDayLabel(DAY_KEY),
        weekKey: '2026-W50',
        nextDayAt: Date.now() + 1000 * 60 * 60 * 7 + 1000 * 42,
        postUrl: null,
        cards,
        communityCardId: null,
      },
      username: 'lou_reading',
      revealed: Object.values(state.revealed).sort((a, b) => a.index - b.index),
      complete,
      dailyScore,
      rating: dailyScore === null ? null : ratingFor(dailyScore),
      streak: state.streak,
      readers: 412,
      leaderboard: buildLeaderboard(LEADERBOARD, { youId: YOU }),
      yourRank: 2,
      suggestions: state.suggestions,
      votesLeft: state.votesLeft,
    };
  };

  const answer = async (body: AnswerRequest): Promise<AnswerResponse> => {
    await delay(180);
    const card = cards[body.index] ?? cards[0];
    if (!card || card.id !== body.cardId) {
      throw new Error('That card is out of date.');
    }
    const tally = mockTally(card.id);
    const majority = majoritySide(tally.votesA, tally.votesB);
    const revealedCard: RevealedCard = {
      index: body.index,
      cardId: card.id,
      pick: body.pick,
      prediction: Math.max(0, Math.min(100, Math.round(body.prediction))),
      actualA: tally.actualA,
      votesA: tally.votesA,
      votesB: tally.votesB,
      score: scoreCard(body.prediction, tally.actualA),
      withRoom: majority === body.pick,
    };
    state.revealed[body.index] = revealedCard;

    const all = scores();
    const complete = all.length >= cards.length;
    const dailyScore = complete ? summarizeDay(all) : null;
    state.streak.playedToday = true;
    state.streak.atRisk = false;

    return {
      type: 'answer',
      revealed: revealedCard,
      complete,
      dailyScore,
      rating: dailyScore === null ? null : ratingFor(dailyScore),
      streak: state.streak,
      leaderboard: buildLeaderboard(LEADERBOARD, { youId: YOU }),
      yourRank: 2,
      readers: 412,
    };
  };

  const suggest = async (body: SuggestRequest): Promise<SuggestResponse> => {
    await delay(150);
    const suggestion: SuggestionView = {
      id: `p-${state.suggestions.length + 10}`,
      prompt: body.prompt,
      a: body.a,
      b: body.b,
      author: 'lou_reading',
      username: 'lou_reading',
      votes: 1,
      youSeconded: true,
      dayKey: DAY_KEY,
      queuedFor: null,
    };
    state.suggestions = [suggestion, ...state.suggestions];
    state.votesLeft = Math.max(0, state.votesLeft - 1);
    return {
      type: 'suggest',
      suggestions: state.suggestions,
      votesLeft: state.votesLeft,
      message: 'Pitch saved. The room can second it now.',
    };
  };

  const second = async (body: SecondRequest): Promise<SecondResponse> => {
    await delay(120);
    state.suggestions = state.suggestions.map((item) =>
      item.id === body.id
        ? { ...item, votes: item.votes + (item.youSeconded ? 0 : 1), youSeconded: true }
        : item
    );
    state.votesLeft = Math.max(0, state.votesLeft - 1);
    return {
      type: 'second',
      suggestions: state.suggestions,
      votesLeft: state.votesLeft,
      message: 'Seconded. It is higher on the board.',
    };
  };

  return { init, answer, suggest, second };
}
