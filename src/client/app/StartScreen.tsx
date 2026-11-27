import type { MouseEvent as ReactMouseEvent } from 'react';
import { dayIndex } from '../../shared/day';
import { displayName, plural } from './format';
import { Countdown, Spark, Stat, Wordmark } from './components';
import type { RoomController } from './useRoom';

export function StartScreen({
  room,
  variant,
  onEnterRoom,
  onOpenSuggestions,
  onOpenBoard,
}: {
  room: RoomController;
  variant: 'inline' | 'expanded';
  onEnterRoom?: ((event: globalThis.MouseEvent) => void) | undefined;
  onOpenSuggestions: () => void;
  onOpenBoard: () => void;
}) {
  const { init } = room;
  if (!init) return null;

  const { day, streak, readers, complete, dailyScore, rating } = init;
  const inline = variant === 'inline';
  const resume = !complete && room.answeredCount > 0;
  const ctaLabel = complete
    ? 'See your read'
    : resume
      ? `Resume · card ${room.firstUnanswered + 1} of ${room.totalCards}`
      : 'Enter the room';

  const handlePrimary = (event: ReactMouseEvent<HTMLButtonElement>) => {
    if (inline && onEnterRoom) {
      onEnterRoom(event.nativeEvent);
      return;
    }
    room.begin();
  };

  return (
    <div className={`screen screen--start${inline ? ' screen--inline' : ''}`}>
      <header className="topbar">
        <Wordmark compact={inline} />
        <span className="topbar-day">{day.dayLabel}</span>
      </header>

      <main className="start-body">
        <p className="eyebrow">
          Room #{dayIndex(day.dayKey) + 1} · {room.totalCards} dilemmas · one minute
        </p>
        <h1 className="hero">
          {complete ? 'Your read is in.' : inline ? 'Read the room.' : 'How well can you read this room?'}
        </h1>
        <p className="lede">
          {complete
            ? `You scored ${dailyScore ?? 0}/100 today${rating ? ` — ${rating.label}` : ''}. The split is live now, so see how the room moved.`
            : 'Pick your side on five quick dilemmas. Then guess what share of this subreddit picks the same. Closer guesses score higher.'}
        </p>

        <div className="start-stats">
          <Stat
            label="day streak"
            value={
              <span className="stat-streak">
                <Spark className="stat-spark" />
                {streak.count}
              </span>
            }
            hint={streak.playedToday ? 'locked in today' : streak.atRisk ? 'play to keep it' : 'start one today'}
          />
          <Stat label={plural(readers, 'reader')} value={readers} hint="in this room today" />
          <Stat label="best streak" value={streak.best} hint={displayName(init.username)} />
        </div>

        {!inline && !complete ? (
          <ol className="steps">
            <li className="step">
              <span className="step-num">1</span>
              <span className="step-text">
                <strong>Pick a side.</strong> There is no right answer, only a popular one.
              </span>
            </li>
            <li className="step">
              <span className="step-num">2</span>
              <span className="step-text">
                <strong>Guess the split.</strong> Drag to your predicted percentage for side A.
              </span>
            </li>
            <li className="step">
              <span className="step-num">3</span>
              <span className="step-text">
                <strong>See the room.</strong> Up to 100 points per card, five cards a day.
              </span>
            </li>
          </ol>
        ) : null}

        <div className="cta-row">
          <button className="btn btn--primary" onClick={handlePrimary}>
            {ctaLabel}
            <span className="btn-arrow" aria-hidden="true">
              →
            </span>
          </button>
          {!inline ? (
            <>
              <button className="btn btn--ghost" onClick={onOpenBoard}>
                Room leaders
              </button>
              <button className="btn btn--ghost" onClick={onOpenSuggestions}>
                Pitch a dilemma
              </button>
            </>
          ) : null}
        </div>

        <div className="start-foot">
          <Countdown target={day.nextDayAt} compact />
          {inline ? <span className="start-foot-note">Tap to play in full screen</span> : null}
        </div>
      </main>
    </div>
  );
}
