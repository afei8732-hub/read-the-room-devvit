import { useEffect, type CSSProperties } from 'react';
import { CARDS_PER_DAY } from '../../shared/dilemmas';
import type { Side } from '../../shared/types';
import { predictionHint } from './format';
import { Chip, ProgressDots, SplitBar, Wordmark } from './components';
import type { RoomController } from './useRoom';

const PRESETS = [25, 50, 75] as const;

export function CardScreen({ room }: { room: RoomController }) {
  const { init, currentCard, currentReveal, phase, pick, prediction, busy, error } = room;

  // Keyboard: 1 / 2 pick a side, Enter locks in, Enter again advances.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;
      if (event.key === '1' || event.key === '2') {
        if (phase !== 'revealed') room.choose(event.key === '1' ? 'a' : 'b');
        return;
      }
      if (event.key === 'Enter') {
        if (phase === 'guess' && pick) void room.lockIn();
        else if (phase === 'revealed') room.next();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [phase, pick, room]);

  if (!init || !currentCard) return null;

  const total = room.totalCards || CARDS_PER_DAY;
  const majority: 'a' | 'b' | 'tie' = !currentReveal
    ? 'tie'
    : currentReveal.votesA === currentReveal.votesB
      ? 'tie'
      : currentReveal.actualA > 50
        ? 'a'
        : 'b';
  const withRoom = Boolean(currentReveal && majority === currentReveal.pick);

  const choose = (side: Side) => room.choose(side);

  return (
    <div className="screen screen--card">
      <header className="topbar">
        <Wordmark compact />
        <span className="topbar-progress">
          Card {room.index + 1} / {total}
        </span>
      </header>

      <div className="card-progress">
        <ProgressDots total={total} current={room.index} done={Object.keys(room.revealed).length} />
        <span className="card-streak">{init.streak.count}-day streak</span>
      </div>

      <article className={`dilemma${phase === 'revealed' ? ' dilemma--revealed' : ''}`}>
        <div className="dilemma-head">
          <Chip tone={currentCard.community ? 'teal' : 'amber'}>
            {currentCard.community ? 'Community pitch' : currentCard.tag}
          </Chip>
          <span className="dilemma-index">Dilemma {currentCard.index + 1}</span>
        </div>
        <h2 className="dilemma-prompt">{currentCard.prompt}</h2>

        <div className="options" role="group" aria-label="Pick your side">
          <button
            className={`option${pick === 'a' ? ' is-picked' : ''}`}
            onClick={() => choose('a')}
            disabled={phase === 'revealed'}
            aria-pressed={pick === 'a'}
          >
            <span className="option-key">1</span>
            <span className="option-label">{currentCard.a}</span>
            {currentReveal ? (
              <span className={`option-share${majority === 'a' ? ' is-majority' : ''}`}>
                {currentReveal.actualA}%
              </span>
            ) : null}
          </button>
          <button
            className={`option${pick === 'b' ? ' is-picked' : ''}`}
            onClick={() => choose('b')}
            disabled={phase === 'revealed'}
            aria-pressed={pick === 'b'}
          >
            <span className="option-key">2</span>
            <span className="option-label">{currentCard.b}</span>
            {currentReveal ? (
              <span className={`option-share${majority === 'b' ? ' is-majority' : ''}`}>
                {100 - currentReveal.actualA}%
              </span>
            ) : null}
          </button>
        </div>

        {phase === 'guess' ? (
          <div className="guess">
            <div className="guess-head">
              <span className="guess-title">What share of the room picks “{currentCard.a}”?</span>
              <span className="guess-value">{prediction}%</span>
            </div>
            <input
              className="slider"
              type="range"
              min={0}
              max={100}
              step={1}
              value={prediction}
              onChange={(event) => room.setPrediction(Number(event.target.value))}
              aria-label={`Predicted percentage for ${currentCard.a}`}
              aria-valuetext={`${prediction} percent for ${currentCard.a}`}
              style={{ '--fill': `${prediction}%` } as CSSProperties}
            />
            <div className="guess-scale" aria-hidden="true">
              <span>0%</span>
              <span>50%</span>
              <span>100%</span>
            </div>
            <div className="guess-foot">
              <p className="guess-hint">{predictionHint(prediction)}</p>
              <div className="presets">
                {PRESETS.map((preset) => (
                  <button
                    key={preset}
                    className={`preset${prediction === preset ? ' is-active' : ''}`}
                    onClick={() => room.setPrediction(preset)}
                  >
                    {preset}%
                  </button>
                ))}
              </div>
            </div>
            <button className="btn btn--primary btn--wide" onClick={() => void room.lockIn()} disabled={busy}>
              {busy ? 'Reading the room…' : 'Lock in my read'}
              <span className="btn-arrow" aria-hidden="true">
                →
              </span>
            </button>
            {error ? <p className="inline-error">{error}</p> : null}
            <p className="guess-tip">Tip: hammering 50% is safe but caps your ceiling.</p>
          </div>
        ) : null}

        {phase === 'revealed' && currentReveal ? (
          <div className="reveal" aria-live="polite">
            <div className="reveal-head">
              <span className={`reveal-score tone-${currentReveal.score >= 90 ? 'great' : currentReveal.score >= 70 ? 'good' : 'rough'}`}>
                +{currentReveal.score}
              </span>
              <span className="reveal-score-label">points for that read</span>
            </div>
            <SplitBar revealed={currentReveal} aLabel={currentCard.a} bLabel={currentCard.b} />
            <p className="reveal-line">
              {withRoom
                ? 'You called the room’s majority. Nice ear.'
                : majority === 'tie'
                  ? 'The room is dead split on this one.'
                  : 'You went against the room here.'}
            </p>
            <div className="reveal-actions">
              <button className="btn btn--primary btn--wide" onClick={room.next}>
                {room.answeredCount >= total ? 'See my result' : 'Next card'}
                <span className="btn-arrow" aria-hidden="true">
                  →
                </span>
              </button>
              <span className="reveal-kbd">or press Enter</span>
            </div>
          </div>
        ) : null}
      </article>

      {!currentReveal ? (
        <p className="card-foot">
          Your pick and your guess are locked together. Answer honestly — the room is watching.
        </p>
      ) : null}
    </div>
  );
}
