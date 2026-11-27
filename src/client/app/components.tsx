import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { countdownParts } from '../../shared/day';
import type { LeaderboardRow, Rating, RevealedCard, Side } from '../../shared/types';

/* -------------------------------------------------------------------------- */
/* Identity                                                                    */
/* -------------------------------------------------------------------------- */

export function Spark({ className = '' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path
        d="M12 2.5c.5 3.2 2.1 5.2 4.1 6.9 1.7 1.4 2.9 3.1 2.9 5.4A7 7 0 0 1 5 14.8c0-2 .9-3.3 2-4.4.4 1.2 1 2 2 2.5-.3-3.3.7-7.1 3-10.4Z"
        fill="currentColor"
        opacity="0.9"
      />
      <path d="M12 21a4 4 0 0 0 4-4c0-2.2-2-3.4-4-6-2 2.6-4 3.8-4 6a4 4 0 0 0 4 4Z" fill="currentColor" />
    </svg>
  );
}

export function Wordmark({ compact = false }: { compact?: boolean }) {
  return (
    <div className={`wordmark${compact ? ' wordmark--compact' : ''}`}>
      <span className="wordmark-spark">
        <Spark />
      </span>
      <span className="wordmark-text">
        Read<span className="wordmark-thin">the</span>Room
      </span>
    </div>
  );
}

export function Chip({ children, tone = 'default' }: { children: ReactNode; tone?: 'default' | 'amber' | 'teal' }) {
  return <span className={`chip chip--${tone}`}>{children}</span>;
}

export function Stat({ label, value, hint }: { label: string; value: ReactNode; hint?: string }) {
  return (
    <div className="stat">
      <span className="stat-value">{value}</span>
      <span className="stat-label">{label}</span>
      {hint ? <span className="stat-hint">{hint}</span> : null}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Progress                                                                    */
/* -------------------------------------------------------------------------- */

export function ProgressDots({
  total,
  current,
  done,
}: {
  total: number;
  current: number;
  done: number;
}) {
  return (
    <div className="dots" aria-label={`Card ${Math.min(current + 1, total)} of ${total}, ${done} answered`}>
      {Array.from({ length: total }, (_, i) => {
        const state = i < done ? 'done' : i === current ? 'current' : 'todo';
        return <span key={i} className={`dot dot--${state}`} aria-hidden="true" />;
      })}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* The room split                                                              */
/* -------------------------------------------------------------------------- */

export function SplitBar({
  revealed,
  aLabel,
  bLabel,
  animate = true,
}: {
  revealed: Pick<RevealedCard, 'actualA' | 'prediction' | 'pick' | 'votesA' | 'votesB'>;
  aLabel: string;
  bLabel: string;
  animate?: boolean;
}) {
  const [shown, setShown] = useState(animate ? 0 : revealed.actualA);
  const total = revealed.votesA + revealed.votesB;

  useEffect(() => {
    if (!animate) {
      setShown(revealed.actualA);
      return;
    }
    setShown(0);
    const frame = window.setTimeout(() => setShown(revealed.actualA), 80);
    return () => window.clearTimeout(frame);
  }, [animate, revealed.actualA]);

  const bShown = Math.max(0, 100 - shown);

  return (
    <div className="split">
      <div
        className="split-track"
        role="img"
        aria-label={`Room split: ${revealed.actualA}% for ${aLabel}, ${100 - revealed.actualA}% for ${bLabel}, from ${total} ${total === 1 ? 'read' : 'reads'}. You guessed ${revealed.prediction}% for ${aLabel}.`}
      >
        <div className="split-side split-side--a" style={{ width: `${shown}%` }} />
        <div className="split-side split-side--b" style={{ width: `${bShown}%` }} />
        <div
          className="split-guess"
          style={{ left: `${revealed.prediction}%` }}
          title={`Your guess: ${revealed.prediction}% for ${aLabel}`}
        >
          <span className="split-guess-label">{revealed.prediction}%</span>
          <span className="split-guess-needle" />
        </div>
      </div>
      <div className="split-legend">
        <span className={`split-legend-item${revealed.pick === 'a' ? ' is-picked' : ''}`}>
          <span className="split-legend-a">{revealed.actualA}%</span>
          <span className="split-legend-text">{aLabel}</span>
          {revealed.pick === 'a' ? <span className="split-legend-you">your pick</span> : null}
        </span>
        <span className={`split-legend-item${revealed.pick === 'b' ? ' is-picked' : ''}`}>
          <span className="split-legend-b">{100 - revealed.actualA}%</span>
          <span className="split-legend-text">{bLabel}</span>
          {revealed.pick === 'b' ? <span className="split-legend-you">your pick</span> : null}
        </span>
      </div>
      <p className="split-caption">
        {total} {total === 1 ? 'read' : 'reads'} so far · guess line is your call
      </p>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Score                                                                       */
/* -------------------------------------------------------------------------- */

export function ScoreRing({ score, label }: { score: number; label?: string }) {
  const style = { '--value': Math.max(0, Math.min(100, score)) } as CSSProperties;
  return (
    <div className="ring" style={style} role="img" aria-label={`Room read: ${score} out of 100`}>
      <div className="ring-outer">
        <div className="ring-inner">
          <span className="ring-score">{score}</span>
          <span className="ring-outof">/ 100</span>
          {label ? <span className="ring-label">{label}</span> : null}
        </div>
      </div>
    </div>
  );
}

export function RatingBadge({ rating }: { rating: Rating }) {
  return (
    <div className="rating">
      <span className="rating-label">{rating.label}</span>
      <span className="rating-blurb">{rating.blurb}</span>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Leaderboard                                                                 */
/* -------------------------------------------------------------------------- */

export function Leaderboard({
  rows,
  yourRank,
  limit = 5,
  caption = 'This week in this room',
}: {
  rows: LeaderboardRow[];
  yourRank: number | null;
  limit?: number;
  caption?: string;
}) {
  const visible = rows.slice(0, limit);
  const youVisible = visible.some((row) => row.isYou);
  return (
    <div className="board">
      <div className="board-head">
        <span className="board-title">Room leaders</span>
        <span className="board-caption">{caption}</span>
      </div>
      {visible.length === 0 ? (
        <p className="board-empty">Nobody has read this room yet this week. Be the first name here.</p>
      ) : (
        <ol className="board-list">
          {visible.map((row) => (
            <li key={`${row.username}-${row.rank}`} className={`board-row${row.isYou ? ' is-you' : ''}`}>
              <span className="board-rank">{row.rank}</span>
              <span className="board-name">{row.username}</span>
              <span className="board-days">
                {row.days} {row.days === 1 ? 'day' : 'days'}
              </span>
              <span className="board-points">{row.points}</span>
            </li>
          ))}
        </ol>
      )}
      {!youVisible && yourRank !== null ? (
        <p className="board-you">You are #{yourRank} this week.</p>
      ) : null}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Countdown                                                                   */
/* -------------------------------------------------------------------------- */

export function Countdown({ target, compact = false }: { target: number; compact?: boolean }) {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const remaining = target - now;
  if (remaining <= 0) {
    return (
      <div className={`countdown${compact ? ' countdown--compact' : ''}`}>
        <span className="countdown-label">The next room is opening</span>
        <button className="btn btn--ghost btn--tiny" onClick={() => window.location.reload()}>
          Refresh
        </button>
      </div>
    );
  }

  const parts = countdownParts(remaining);
  return (
    <div className={`countdown${compact ? ' countdown--compact' : ''}`}>
      <span className="countdown-label">Next room in</span>
      <span className="countdown-time" aria-live="off">
        {parts.hours}h {String(parts.minutes).padStart(2, '0')}m{' '}
        {String(parts.seconds).padStart(2, '0')}s
      </span>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Sheet                                                                       */
/* -------------------------------------------------------------------------- */

export function Sheet({
  open,
  onClose,
  title,
  subtitle,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: ReactNode;
}) {
  const closeRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!open) return;
    closeRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    const { overflow } = document.body.style;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = overflow;
    };
  }, [onClose, open]);

  if (!open) return null;

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <section
        className="sheet"
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(event) => event.stopPropagation()}
      >
        <header className="sheet-head">
          <div>
            <h2 className="sheet-title">{title}</h2>
            {subtitle ? <p className="sheet-subtitle">{subtitle}</p> : null}
          </div>
          <button ref={closeRef} className="sheet-close" onClick={onClose} aria-label="Close">
            ✕
          </button>
        </header>
        <div className="sheet-body">{children}</div>
      </section>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Side pick                                                                   */
/* -------------------------------------------------------------------------- */

export function PickMark({ side }: { side: Side }) {
  return <span className={`pick-mark pick-mark--${side}`} aria-hidden="true" />;
}
