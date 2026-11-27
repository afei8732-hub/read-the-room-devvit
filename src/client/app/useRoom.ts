import { useCallback, useEffect, useMemo, useState } from 'react';
import type {
  InitResponse,
  RevealedCard,
  RoomApi,
  Side,
  SuggestionView,
} from '../../shared/types';
import { RoomApiError } from './api';

export type Screen = 'loading' | 'start' | 'card' | 'result' | 'error';
export type Phase = 'pick' | 'guess' | 'revealed';

export type RoomController = ReturnType<typeof useRoom>;

const defaultPrediction = 50;

export function useRoom(api: RoomApi) {
  const [init, setInit] = useState<InitResponse | null>(null);
  const [screen, setScreen] = useState<Screen>('loading');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [index, setIndex] = useState(0);
  const [phase, setPhase] = useState<Phase>('pick');
  const [pick, setPick] = useState<Side | null>(null);
  const [prediction, setPrediction] = useState(defaultPrediction);
  const [revealed, setRevealed] = useState<Record<number, RevealedCard>>({});
  const [busy, setBusy] = useState(false);
  const [suggestions, setSuggestions] = useState<SuggestionView[]>([]);
  const [votesLeft, setVotesLeft] = useState(0);

  const load = useCallback(async () => {
    setScreen('loading');
    setError(null);
    try {
      const data = await api.init();
      const map: Record<number, RevealedCard> = {};
      for (const answer of data.revealed) map[answer.index] = answer;
      setInit(data);
      setRevealed(map);
      setSuggestions(data.suggestions);
      setVotesLeft(data.votesLeft);
      setIndex(0);
      setPhase('pick');
      setPick(null);
      setPrediction(defaultPrediction);
      setScreen('start');
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'The room would not open.');
      setScreen('error');
    }
  }, [api]);

  useEffect(() => {
    void load();
  }, [load]);

  const cards = init?.day.cards ?? [];
  const currentCard = cards[index];
  const currentReveal = revealed[index];
  const answeredCount = Object.keys(revealed).length;
  const totalCards = cards.length;

  const firstUnanswered = useMemo(() => {
    for (let i = 0; i < cards.length; i += 1) {
      if (!revealed[i]) return i;
    }
    return -1;
  }, [cards.length, revealed]);

  const begin = useCallback(() => {
    if (!init) return;
    setNotice(null);
    if (init.complete || firstUnanswered === -1) {
      setScreen('result');
      return;
    }
    setIndex(firstUnanswered);
    setPhase('pick');
    setPick(null);
    setPrediction(defaultPrediction);
    setScreen('card');
  }, [init, firstUnanswered]);

  const choose = useCallback(
    (side: Side) => {
      if (phase === 'revealed') return;
      setPick(side);
      setPhase('guess');
    },
    [phase]
  );

  const lockIn = useCallback(async () => {
    if (!currentCard || !pick || busy) return;
    setBusy(true);
    setError(null);
    try {
      const result = await api.answer({
        index: currentCard.index,
        cardId: currentCard.id,
        pick,
        prediction,
      });
      setRevealed((previous) => ({ ...previous, [result.revealed.index]: result.revealed }));
      setInit((previous) =>
        previous
          ? {
              ...previous,
              complete: result.complete,
              dailyScore: result.dailyScore,
              rating: result.rating,
              streak: result.streak,
              leaderboard: result.leaderboard,
              yourRank: result.yourRank,
              readers: result.readers,
            }
          : previous
      );
      setPhase('revealed');
    } catch (caught) {
      if (caught instanceof RoomApiError && caught.status === 409) {
        setError('The room changed while you were reading it. Reload to get the new cards.');
      } else {
        setError(caught instanceof Error ? caught.message : 'That read did not save.');
      }
    } finally {
      setBusy(false);
    }
  }, [api, busy, currentCard, pick, prediction]);

  const next = useCallback(() => {
    if (!init) return;
    if (answeredCount >= totalCards) {
      setScreen('result');
      return;
    }
    let candidate = index + 1;
    while (candidate < totalCards && revealed[candidate]) candidate += 1;
    if (candidate >= totalCards) {
      setScreen('result');
      return;
    }
    setIndex(candidate);
    setPhase('pick');
    setPick(null);
    setPrediction(defaultPrediction);
  }, [answeredCount, index, init, revealed, totalCards]);

  const goToStart = useCallback(() => {
    setScreen('start');
    setError(null);
  }, []);

  const submitSuggestion = useCallback(
    async (prompt: string, a: string, b: string): Promise<{ ok: boolean; message: string }> => {
      try {
        const result = await api.suggest({ prompt, a, b });
        setSuggestions(result.suggestions);
        setVotesLeft(result.votesLeft);
        setNotice(result.message);
        return { ok: true, message: result.message };
      } catch (caught) {
        const message = caught instanceof Error ? caught.message : 'Could not save that pitch.';
        return { ok: false, message };
      }
    },
    [api]
  );

  const secondSuggestions = useCallback(
    async (id: string): Promise<{ ok: boolean; message: string }> => {
      try {
        const result = await api.second({ id });
        setSuggestions(result.suggestions);
        setVotesLeft(result.votesLeft);
        setNotice(result.message);
        return { ok: true, message: result.message };
      } catch (caught) {
        const message = caught instanceof Error ? caught.message : 'Could not second that pitch.';
        return { ok: false, message };
      }
    },
    [api]
  );

  return {
    init,
    screen,
    error,
    notice,
    index,
    phase,
    pick,
    prediction,
    revealed,
    busy,
    suggestions,
    votesLeft,
    cards,
    currentCard,
    currentReveal,
    answeredCount,
    totalCards,
    firstUnanswered,
    setPrediction,
    setNotice,
    choose,
    lockIn,
    next,
    begin,
    goToStart,
    reload: load,
    submitSuggestion,
    secondSuggestions,
  };
}
