import { Hono } from 'hono';
import { context } from '@devvit/web/server';
import { CARDS_PER_DAY } from '../../shared/dilemmas';
import { dayKeyFrom, formatDayLabel, isoWeekKey, nextUtcMidnight } from '../../shared/day';
import {
  majoritySide,
  ratingFor,
  scoreCard,
  splitPercent,
  summarizeDay,
  validateSuggestion,
} from '../../shared/game';
import type {
  AnswerRequest,
  AnswerResponse,
  ApiError,
  CardView,
  InitResponse,
  RevealedCard,
  Side,
  StreakView,
  SuggestRequest,
  SuggestResponse,
  SecondRequest,
  SecondResponse,
} from '../../shared/types';
import type { DailyContent } from '../../shared/game';
import { currentPlayer } from '../core/identity';
import {
  castVote,
  completeDay,
  createSuggestion,
  dailyScoreFor,
  leaderboardFor,
  listSuggestions,
  loadAnswers,
  loadDayContent,
  readersToday,
  saveAnswer,
  secondSuggestion,
  streakForUser,
  touchPlayer,
  votesLeftToday,
} from '../core/store';

export const api = new Hono();

const today = (): string => dayKeyFrom(new Date());

function toCardViews(content: DailyContent): CardView[] {
  return content.cards.map((card, index) => ({
    index,
    id: card.id,
    prompt: card.prompt,
    a: card.a,
    b: card.b,
    tag: card.tag,
    community: card.id === content.communityCardId,
  }));
}

function parseAnswer(body: Partial<AnswerRequest> | null): string | null {
  if (!body) return 'Send a JSON body.';
  if (typeof body.index !== 'number' || !Number.isInteger(body.index)) return 'Card index is required.';
  if (body.pick !== 'a' && body.pick !== 'b') return 'Pick one of the two sides.';
  if (typeof body.prediction !== 'number' || !Number.isFinite(body.prediction)) {
    return 'A numeric prediction is required.';
  }
  if (typeof body.cardId !== 'string' || body.cardId.length === 0) return 'Card id is required.';
  return null;
}

api.get('/init', async (c) => {
  try {
    const dayKey = today();
    const weekKey = isoWeekKey(new Date());
    const content = await loadDayContent(dayKey);
    const player = currentPlayer();

    await touchPlayer(dayKey, player.id);

    const [revealed, readers, storedScore, streak, board, suggestions, votesLeft] =
      await Promise.all([
        loadAnswers(dayKey, player.id),
        readersToday(dayKey),
        dailyScoreFor(dayKey, player.id),
        streakForUser(player.id, dayKey),
        leaderboardFor(weekKey, player.id),
        listSuggestions(player.id),
        votesLeftToday(player.id, dayKey),
      ]);

    const complete = revealed.length >= content.cards.length && content.cards.length > 0;
    const dailyScore = complete
      ? (storedScore ?? summarizeDay(revealed.map((card) => card.score)))
      : null;

    const response: InitResponse = {
      type: 'init',
      day: {
        dayKey,
        dayLabel: formatDayLabel(dayKey),
        weekKey,
        nextDayAt: nextUtcMidnight(new Date()),
        postUrl: context.postId
          ? `https://www.reddit.com/r/${context.subredditName}/comments/${context.postId}`
          : null,
        cards: toCardViews(content),
        communityCardId: content.communityCardId,
      },
      username: player.username,
      revealed,
      complete,
      dailyScore,
      rating: dailyScore === null ? null : ratingFor(dailyScore),
      streak,
      readers,
      leaderboard: board.rows,
      yourRank: board.yourRank,
      suggestions,
      votesLeft,
    };
    return c.json<InitResponse>(response);
  } catch (error) {
    console.error('GET /api/init failed', error);
    return c.json<ApiError>({ status: 'error', message: 'Could not open today’s room.' }, 500);
  }
});

api.post('/answer', async (c) => {
  let body: Partial<AnswerRequest> | null = null;
  try {
    body = await c.req.json<Partial<AnswerRequest>>();
  } catch {
    return c.json<ApiError>({ status: 'error', message: 'Send a JSON body.' }, 400);
  }

  const problem = parseAnswer(body);
  if (problem || !body) {
    return c.json<ApiError>({ status: 'error', message: problem ?? 'Invalid answer.' }, 400);
  }

  const request = body as AnswerRequest;

  try {
    const dayKey = today();
    const weekKey = isoWeekKey(new Date());
    const content = await loadDayContent(dayKey);
    const player = currentPlayer();

    const card = content.cards[request.index];
    if (!card) {
      return c.json<ApiError>({ status: 'error', message: 'That card is not in today’s room.' }, 404);
    }
    if (card.id !== request.cardId) {
      return c.json<ApiError>(
        { status: 'error', message: 'This room changed under you — reload the post.' },
        409
      );
    }

    const prediction = Math.max(0, Math.min(100, Math.round(request.prediction)));
    const existingAnswers = await loadAnswers(dayKey, player.id);
    const existing = existingAnswers.find((answer) => answer.index === request.index);

    let answers: RevealedCard[];
    let revealed: RevealedCard;

    if (existing) {
      // Idempotent: a retry or a second tab gets the same reveal, no extra vote.
      answers = existingAnswers;
      revealed = existing;
    } else {
      const tally = await castVote(dayKey, request.index, request.pick);
      const split = splitPercent(tally.votesA, tally.votesB);
      revealed = {
        index: request.index,
        cardId: card.id,
        pick: request.pick as Side,
        prediction,
        actualA: split.aPercent,
        votesA: tally.votesA,
        votesB: tally.votesB,
        score: scoreCard(prediction, split.aPercent),
        withRoom: majoritySide(tally.votesA, tally.votesB) === request.pick,
      };
      answers = await saveAnswer(dayKey, player.id, revealed);
      await touchPlayer(dayKey, player.id);
    }

    const complete = answers.length >= content.cards.length;
    let dailyScore: number | null = null;
    let streak: StreakView = await streakForUser(player.id, dayKey);

    if (complete) {
      const completion = await completeDay({
        dayKey,
        weekKey,
        userId: player.id,
        username: player.username,
        answers,
      });
      dailyScore = completion.score;
      streak = completion.streak;
    }

    const board = await leaderboardFor(weekKey, player.id);
    const readers = await readersToday(dayKey);

    const response: AnswerResponse = {
      type: 'answer',
      revealed,
      readers,
      complete,
      dailyScore,
      rating: dailyScore === null ? null : ratingFor(dailyScore),
      streak,
      leaderboard: board.rows,
      yourRank: board.yourRank,
      lastCard: complete,
    };
    return c.json<AnswerResponse>(response);
  } catch (error) {
    console.error('POST /api/answer failed', error);
    return c.json<ApiError>({ status: 'error', message: 'Could not lock in that read.' }, 500);
  }
});

api.post('/suggest', async (c) => {
  let body: Partial<SuggestRequest> | null = null;
  try {
    body = await c.req.json<Partial<SuggestRequest>>();
  } catch {
    return c.json<ApiError>({ status: 'error', message: 'Send a JSON body.' }, 400);
  }

  const validated = validateSuggestion({
    prompt: body?.prompt,
    a: body?.a,
    b: body?.b,
  });
  if (!validated.ok) {
    return c.json<ApiError>(
      { status: 'error', message: validated.errors[0] ?? 'That pitch needs work.' },
      400
    );
  }

  try {
    const dayKey = today();
    const player = currentPlayer();
    await createSuggestion({
      dayKey,
      userId: player.id,
      username: player.username,
      prompt: validated.draft.prompt,
      a: validated.draft.a,
      b: validated.draft.b,
    });
    const suggestions = await listSuggestions(player.id);
    const votesLeft = await votesLeftToday(player.id, dayKey);
    const response: SuggestResponse = {
      type: 'suggest',
      suggestions,
      votesLeft,
      message: 'Pitch received. If the room seconds it, a mod can queue it.',
    };
    return c.json<SuggestResponse>(response);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Could not save that pitch.';
    console.error('POST /api/suggest failed', error);
    return c.json<ApiError>({ status: 'error', message }, 400);
  }
});

api.post('/second', async (c) => {
  let body: Partial<SecondRequest> | null = null;
  try {
    body = await c.req.json<Partial<SecondRequest>>();
  } catch {
    return c.json<ApiError>({ status: 'error', message: 'Send a JSON body.' }, 400);
  }
  if (!body || typeof body.id !== 'string' || body.id.length === 0) {
    return c.json<ApiError>({ status: 'error', message: 'Which pitch?' }, 400);
  }

  try {
    const dayKey = today();
    const player = currentPlayer();
    const result = await secondSuggestion(body.id, dayKey, player.id);

    if (!result.ok) {
      const messages: Record<typeof result.reason, string> = {
        budget: 'You have already seconded a pitch today. Come back tomorrow.',
        already: 'You already seconded that one.',
        missing: 'That pitch is gone.',
      };
      return c.json<ApiError>({ status: 'error', message: messages[result.reason] }, 409);
    }

    const suggestions = await listSuggestions(player.id);
    const votesLeft = await votesLeftToday(player.id, dayKey);
    const response: SecondResponse = {
      type: 'second',
      suggestions,
      votesLeft,
      message: 'Seconded.',
    };
    return c.json<SecondResponse>(response);
  } catch (error) {
    console.error('POST /api/second failed', error);
    return c.json<ApiError>({ status: 'error', message: 'Could not second that pitch.' }, 500);
  }
});

/** Tiny health endpoint — handy for playtest smoke checks. */
api.get('/health', (c) => c.json({ ok: true, cards: CARDS_PER_DAY, day: today() }));
