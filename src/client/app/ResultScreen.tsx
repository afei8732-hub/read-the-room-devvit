import { useState } from 'react';
import type { RevealedCard } from '../../shared/types';
import { sideLabel, shareText } from './format';
import {
  Countdown,
  Leaderboard,
  RatingBadge,
  ScoreRing,
  Spark,
  Wordmark,
} from './components';
import type { RoomController } from './useRoom';

export function ResultScreen({
  room,
  onOpenSuggestions,
  onOpenLink,
}: {
  room: RoomController;
  onOpenSuggestions: () => void;
  onOpenLink?: ((url: string) => void) | undefined;
}) {
  const { init } = room;
  const [copied, setCopied] = useState(false);

  if (!init) return null;

  const answers = init.day.cards
    .map((card) => room.revealed[card.index])
    .filter((answer): answer is RevealedCard => Boolean(answer));
  const score = init.dailyScore ?? 0;
  const rating = init.rating;
  const text = shareText({
    dayLabel: init.day.dayLabel,
    score,
    rating,
    streak: init.streak.count,
    answers,
    cards: init.day.cards,
    url: init.day.postUrl,
  });

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2400);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="screen screen--result">
      <header className="topbar">
        <Wordmark compact />
        <span className="topbar-day">{init.day.dayLabel}</span>
      </header>

      <main className="result-body">
        <section className="result-hero">
          <ScoreRing score={score} />
          <div className="result-hero-text">
            {rating ? <RatingBadge rating={rating} /> : null}
            <p className="result-line">
              {init.readers} {init.readers === 1 ? 'reader' : 'readers'} in this room today
              {init.yourRank ? ` · you are #${init.yourRank} this week` : ''}.
            </p>
            <div className="streak-pill">
              <Spark className="streak-spark" />
              <span>
                {init.streak.count} day{init.streak.count === 1 ? '' : 's'} in a row
              </span>
              <span className="streak-best">best {init.streak.best}</span>
            </div>
          </div>
        </section>

        <section className="breakdown" aria-label="How each card went">
          <h2 className="section-title">Your five reads</h2>
          <ol className="breakdown-list">
            {init.day.cards.map((card) => {
              const answer = room.revealed[card.index];
              const roomMajority = answer
                ? answer.votesA === answer.votesB
                  ? null
                  : answer.actualA > 50
                    ? 'a'
                    : 'b'
                : null;
              return (
                <li key={card.id} className="breakdown-row">
                  <span className="breakdown-num">{card.index + 1}</span>
                  <span className="breakdown-main">
                    <span className="breakdown-prompt">{card.prompt}</span>
                    <span className="breakdown-meta">
                      {answer
                        ? `You: ${sideLabel(card, answer.pick)} · Room: ${answer.actualA}% ${card.a}`
                        : 'Not answered'}
                    </span>
                  </span>
                  {answer ? (
                    <span className="breakdown-score">
                      +{answer.score}
                      {roomMajority ? (
                        <span className={`breakdown-tag${roomMajority === answer.pick ? ' is-with' : ''}`}>
                          {roomMajority === answer.pick ? 'with the room' : 'against'}
                        </span>
                      ) : null}
                    </span>
                  ) : (
                    <span className="breakdown-score breakdown-score--empty">—</span>
                  )}
                </li>
              );
            })}
          </ol>
        </section>

        <Leaderboard rows={init.leaderboard} yourRank={init.yourRank} />

        <section className="share">
          <h2 className="section-title">Say your read</h2>
          <p className="share-copy">
            Drop your score in the comments and call out the card that fooled you. The room loves a
            bad read.
          </p>
          <pre className="share-text">{text}</pre>
          <div className="share-actions">
            <button className="btn btn--primary" onClick={() => void copy()}>
              {copied ? 'Copied' : 'Copy my read'}
            </button>
            {init.day.postUrl ? (
              <button
                className="btn btn--ghost"
                onClick={() => {
                  if (onOpenLink) onOpenLink(init.day.postUrl as string);
                  else window.location.assign(init.day.postUrl as string);
                }}
              >
                Open the comments
              </button>
            ) : null}
            <button className="btn btn--ghost" onClick={onOpenSuggestions}>
              Pitch tomorrow’s dilemma
            </button>
          </div>
        </section>

        <footer className="result-foot">
          <Countdown target={init.day.nextDayAt} />
          <button className="btn btn--quiet" onClick={room.goToStart}>
            Back to the start
          </button>
        </footer>
      </main>
    </div>
  );
}
