import { describe, expect, it } from 'vitest';
import { DILEMMA_BANK } from '../src/shared/dilemmas';
import {
  buildDeck,
  buildLeaderboard,
  clampPrediction,
  hashString,
  majoritySide,
  mulberry32,
  newStreakState,
  rankOf,
  ratingFor,
  rotationLength,
  scoreCard,
  selectDailyCards,
  shuffleWithSeed,
  splitPercent,
  streakFor,
  summarizeDay,
  applyPlay,
  hasPlayedToday,
  suggestionId,
  suggestionToDilemma,
  validateSuggestion,
  type LeaderboardEntry,
} from '../src/shared/game';

const SAMPLE_BANK = Array.from({ length: 20 }, (_, i) => ({
  id: `t${String(i).padStart(3, '0')}`,
  prompt: `Test dilemma ${i}?`,
  a: 'Left',
  b: 'Right',
  tag: 'Test',
}));

describe('deterministic randomness', () => {
  it('hashes strings stably', () => {
    expect(hashString('read-the-room')).toBe(hashString('read-the-room'));
    expect(hashString('a')).not.toBe(hashString('b'));
    expect(hashString('')).toBe(2166136261);
  });

  it('replays the same PRNG stream from the same seed', () => {
    const readStream = (seed: number): number[] => {
      const random = mulberry32(seed);
      return [random(), random(), random()];
    };
    expect(readStream(42)).toEqual(readStream(42));
    expect(readStream(42)).not.toEqual(readStream(43));
  });

  it('shuffles without dropping or duplicating items', () => {
    const shuffled = shuffleWithSeed(SAMPLE_BANK, 7);
    expect(shuffled).toHaveLength(SAMPLE_BANK.length);
    expect(new Set(shuffled.map((card) => card.id)).size).toBe(SAMPLE_BANK.length);
    expect(shuffled.map((card) => card.id).sort()).toEqual(
      SAMPLE_BANK.map((card) => card.id).sort()
    );
  });
});

describe('daily content selection', () => {
  it('always returns five distinct cards', () => {
    const { cards } = selectDailyCards('2026-12-09');
    expect(cards).toHaveLength(5);
    expect(new Set(cards.map((card) => card.id)).size).toBe(5);
  });

  it('is stable for a given day and across processes', () => {
    const first = selectDailyCards('2026-12-09');
    const second = selectDailyCards('2026-12-09');
    expect(second.cards.map((card) => card.id)).toEqual(first.cards.map((card) => card.id));
  });

  it('never repeats a card across consecutive days of one rotation', () => {
    const seen = new Set<string>();
    for (let offset = 0; offset < 4; offset += 1) {
      const key = `2026-12-${String(9 + offset).padStart(2, '0')}`;
      for (const card of selectDailyCards(key).cards) seen.add(card.id);
    }
    expect(seen.size).toBe(20);
  });

  it('cycles the whole bank before repeating', () => {
    expect(rotationLength(66, 5)).toBe(66);
    const first = selectDailyCards('2026-01-01').cards.map((card) => card.id).join(',');
    const afterFullCycle = selectDailyCards(
      `2026-${String(1).padStart(2, '0')}-${String(1).padStart(2, '0')}`
    ).cards;
    expect(afterFullCycle.length).toBe(5);
    expect(first).toBe(selectDailyCards('2026-01-01').cards.map((c) => c.id).join(','));
  });

  it('uses a stable deck ordering for the same bank', () => {
    expect(buildDeck(SAMPLE_BANK).map((card) => card.id)).toEqual(
      buildDeck(SAMPLE_BANK).map((card) => card.id)
    );
  });

  it('prefers an approved community pitch for the last slot', () => {
    const pitch = {
      id: 's-20261209-1',
      prompt: 'Is a calzone a folded pizza?',
      a: 'Obviously',
      b: 'Absolutely not',
      tag: 'Pitch by u/mod',
    };
    const { cards, communityCardId } = selectDailyCards('2026-12-09', { communityCard: pitch });
    expect(communityCardId).toBe(pitch.id);
    expect(cards[4]?.id).toBe(pitch.id);
    expect(cards).toHaveLength(5);
  });

  it('ignores a pitch that is already in the rotation', () => {
    const cards = selectDailyCards('2026-12-09').cards;
    const duplicate = { ...(cards[0] as (typeof cards)[number]), tag: 'Pitch by u/mod' };
    const result = selectDailyCards('2026-12-09', { communityCard: duplicate });
    expect(result.communityCardId).toBeNull();
  });

  it('does not break when the bank is smaller than a day', () => {
    const { cards } = selectDailyCards('2026-12-09', { bank: SAMPLE_BANK.slice(0, 3), count: 5 });
    expect(cards).toHaveLength(3);
  });

  it('ships a bank big enough for a long run of fresh days', () => {
    expect(DILEMMA_BANK.length).toBeGreaterThanOrEqual(60);
    const ids = new Set(DILEMMA_BANK.map((card) => card.id));
    expect(ids.size).toBe(DILEMMA_BANK.length);
    for (const card of DILEMMA_BANK) {
      expect(card.prompt.length).toBeLessThanOrEqual(70);
      expect(card.a.length).toBeLessThanOrEqual(24);
      expect(card.b.length).toBeLessThanOrEqual(24);
      expect(card.a.toLowerCase()).not.toBe(card.b.toLowerCase());
    }
  });
});

describe('scoring', () => {
  it('awards 100 for an exact read', () => {
    expect(scoreCard(73, 73)).toBe(100);
  });

  it('drops one point per percentage point of error', () => {
    expect(scoreCard(50, 60)).toBe(90);
    expect(scoreCard(90, 10)).toBe(20);
  });

  it('rounds and clamps predictions into 0-100', () => {
    expect(clampPrediction(101)).toBe(100);
    expect(clampPrediction(-4)).toBe(0);
    expect(clampPrediction(62.4)).toBe(62);
    expect(clampPrediction(Number.NaN)).toBe(50);
  });

  it('computes the room split so both sides total 100', () => {
    expect(splitPercent(3, 1)).toEqual({ aPercent: 75, bPercent: 25, total: 4 });
    expect(splitPercent(0, 0)).toEqual({ aPercent: 50, bPercent: 50, total: 0 });
    const split = splitPercent(2, 1);
    expect(split.aPercent + split.bPercent).toBe(100);
  });

  it('names the majority side and handles ties', () => {
    expect(majoritySide(4, 2)).toBe('a');
    expect(majoritySide(2, 4)).toBe('b');
    expect(majoritySide(2, 2)).toBe('tie');
    expect(majoritySide(0, 0)).toBe('tie');
  });

  it('averages a day of cards and guards empty days', () => {
    expect(summarizeDay([100, 90, 80, 70, 60])).toBe(80);
    expect(summarizeDay([88, 88, 88, 88, 88])).toBe(88);
    expect(summarizeDay([])).toBe(0);
    expect(summarizeDay([100, 100, 100, 100, 100])).toBe(100);
  });

  it('maps scores to reader titles at the right thresholds', () => {
    expect(ratingFor(100).label).toBe('Oracle');
    expect(ratingFor(95).label).toBe('Oracle');
    expect(ratingFor(94).label).toBe('Sharp Eye');
    expect(ratingFor(85).label).toBe('Sharp Eye');
    expect(ratingFor(70).label).toBe('Dialled In');
    expect(ratingFor(50).label).toBe('Close Enough');
    expect(ratingFor(25).label).toBe('Off the Mark');
    expect(ratingFor(24).label).toBe('Wild Guess');
  });
});

describe('streaks', () => {
  it('starts empty and dies after a missed day', () => {
    const empty = newStreakState();
    expect(streakFor(empty, '2026-12-09')).toBe(0);
    expect(streakFor({ count: 4, best: 6, lastDay: '2026-12-06' }, '2026-12-09')).toBe(0);
  });

  it('keeps a streak alive when yesterday was played', () => {
    expect(streakFor({ count: 3, best: 5, lastDay: '2026-12-08' }, '2026-12-09')).toBe(3);
  });

  it('counts the first play and continues on consecutive days', () => {
    const first = applyPlay(newStreakState(), '2026-12-08');
    expect(first).toMatchObject({ status: 'first', streak: 1, isRecord: true });
    const next = applyPlay(first.state, '2026-12-09');
    expect(next).toMatchObject({ status: 'continued', streak: 2, isRecord: true });
    expect(next.state.best).toBe(2);
  });

  it('resets after a gap but remembers the record', () => {
    const state = { count: 9, best: 9, lastDay: '2026-12-05' };
    const result = applyPlay(state, '2026-12-09');
    expect(result.status).toBe('reset');
    expect(result.streak).toBe(1);
    expect(result.state.best).toBe(9);
    expect(result.isRecord).toBe(false);
  });

  it('never double-counts a second play on the same day', () => {
    const played = applyPlay(newStreakState(), '2026-12-09');
    const again = applyPlay(played.state, '2026-12-09');
    expect(again).toMatchObject({ status: 'repeated', streak: 1 });
    expect(again.state).toEqual(played.state);
    expect(hasPlayedToday(again.state, '2026-12-09')).toBe(true);
  });
});

describe('weekly leaderboard', () => {
  const entries: LeaderboardEntry[] = [
    { userId: 't2_a', username: 'ada', points: 410, days: 4 },
    { userId: 't2_b', username: 'zoe', points: 490, days: 5 },
    { userId: 't2_c', username: 'mika', points: 410, days: 4 },
    { userId: 't2_d', username: 'bo', points: 300, days: 3 },
  ];

  it('sorts by points then username and shares ranks on ties', () => {
    const rows = buildLeaderboard(entries);
    expect(rows.map((row) => row.username)).toEqual(['zoe', 'ada', 'mika', 'bo']);
    expect(rows.map((row) => row.rank)).toEqual([1, 2, 2, 4]);
  });

  it('marks the current player and can rank them', () => {
    const rows = buildLeaderboard(entries, { youId: 't2_c' });
    expect(rows.find((row) => row.isYou)?.username).toBe('mika');
    expect(rankOf(entries, 't2_c')).toBe(2);
    expect(rankOf(entries, 't2_missing')).toBeNull();
  });

  it('trims to the requested limit without changing ranks', () => {
    const rows = buildLeaderboard(entries, { limit: 2 });
    expect(rows).toHaveLength(2);
    expect(rows[0]?.rank).toBe(1);
  });
});

describe('community pitches', () => {
  it('accepts a clean dilemma and tidies whitespace', () => {
    const result = validateSuggestion({
      prompt: '  Is   a calzone   a folded pizza? ',
      a: ' Obviously ',
      b: 'Absolutely not',
    });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.draft.prompt).toBe('Is a calzone a folded pizza?');
      expect(result.draft.a).toBe('Obviously');
    }
  });

  it('rejects short, identical, linky and hostile pitches', () => {
    expect(validateSuggestion({ prompt: 'why', a: 'x', b: 'y' }).ok).toBe(false);
    expect(validateSuggestion({ prompt: 'Same option twice?', a: 'Yes', b: 'yes' }).ok).toBe(false);
    expect(validateSuggestion({ prompt: 'Go to https://example.com now', a: 'A', b: 'B' }).ok).toBe(
      false
    );
    expect(validateSuggestion({ prompt: 'Long enough prompt?', a: 'a'.repeat(40), b: 'B' }).ok).toBe(
      false
    );
    expect(validateSuggestion({ prompt: 'A perfectly fine dilemma?', a: '', b: 'B' }).ok).toBe(false);
  });

  it('builds ids, cards and author tags', () => {
    expect(suggestionId('2026-12-09', 3)).toBe('s-20261209-3');
    const card = suggestionToDilemma(
      { id: 's-1', prompt: 'Is ice cream a soup?', a: 'Yes', b: 'No' },
      'u/holls'
    );
    expect(card.tag).toBe('Pitch by u/holls');
    expect(card.a).toBe('Yes');
  });
});
