import type { Rating, RevealedCard, Side } from '../../shared/types';

const SHORT_MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

const SHORT_DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

/** "Wed, Dec 9" — compact enough for post titles and share text. */
export function shortDayLabel(dayKey: string): string {
  const [year, month, day] = dayKey.split('-').map(Number);
  const date = new Date(Date.UTC(year as number, (month as number) - 1, day as number));
  return `${SHORT_DAYS[date.getUTCDay()]}, ${SHORT_MONTHS[date.getUTCMonth()]} ${date.getUTCDate()}`;
}

/** A friendly hint under the prediction slider. */
export function predictionHint(prediction: number): string {
  if (prediction >= 88) return 'Total lockstep. The room rarely agrees that hard.';
  if (prediction >= 70) return 'You think the room leans hard this way.';
  if (prediction >= 60) return 'A clear lean, not a landslide.';
  if (prediction > 40) return 'A coin flip. Most rooms are this split.';
  if (prediction > 30) return 'A lean the other way, but you see the case for it.';
  if (prediction > 12) return 'The room goes the other way, hard.';
  return 'Nobody agrees with you. Respect.';
}

export function scoreTone(score: number): 'great' | 'good' | 'fine' | 'rough' {
  if (score >= 90) return 'great';
  if (score >= 75) return 'good';
  if (score >= 55) return 'fine';
  return 'rough';
}

export function sideLabel(card: { a: string; b: string }, side: Side): string {
  return side === 'a' ? card.a : card.b;
}

/** Sentence used in the comments prompt and the copy button. */
export function shareText(options: {
  dayLabel: string;
  score: number;
  rating: Rating | null;
  streak: number;
  answers: readonly RevealedCard[];
  cards: readonly { a: string; b: string; prompt: string }[];
  url?: string | null;
}): string {
  const { dayLabel, score, rating, streak, answers, cards, url } = options;
  const best = [...answers].sort((left, right) => right.score - left.score)[0];
  const worst = [...answers].sort((left, right) => left.score - right.score)[0];
  const lines = [`Read the Room · ${dayLabel}`, `I read the room at ${score}/100${rating ? ` (${rating.label})` : ''}.`];
  if (streak > 1) lines.push(`${streak}-day streak.`);
  if (best && worst && best.index !== worst.index) {
    const bestCard = cards[best.index];
    const worstCard = cards[worst.index];
    if (bestCard) lines.push(`Best read: “${bestCard.prompt}” (+${best.score}).`);
    if (worstCard) lines.push(`Complete miss: “${worstCard.prompt}” (+${worst.score}).`);
  }
  if (url) lines.push(url);
  return lines.join('\n');
}

/** `u/name` style, tolerant of missing usernames. */
export function displayName(username: string | null): string {
  if (!username) return 'a passing reader';
  return username.startsWith('u/') ? username : `u/${username}`;
}

export function plural(count: number, singular: string, pluralForm?: string): string {
  return count === 1 ? singular : (pluralForm ?? `${singular}s`);
}
