import { useState, type FormEvent } from 'react';
import { displayName } from './format';
import type { RoomController } from './useRoom';

const LIMITS = { prompt: 90, option: 24 } as const;

export function SuggestionsPanel({ room }: { room: RoomController }) {
  const [prompt, setPrompt] = useState('');
  const [a, setA] = useState('');
  const [b, setB] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const [tone, setTone] = useState<'ok' | 'bad' | null>(null);
  const [busy, setBusy] = useState(false);
  const [voting, setVoting] = useState<string | null>(null);

  const ready = prompt.trim().length >= 8 && a.trim().length > 0 && b.trim().length > 0;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!ready || busy) return;
    setBusy(true);
    const result = await room.submitSuggestion(prompt.trim(), a.trim(), b.trim());
    setBusy(false);
    setTone(result.ok ? 'ok' : 'bad');
    setMessage(result.message);
    if (result.ok) {
      setPrompt('');
      setA('');
      setB('');
    }
  };

  const second = async (id: string) => {
    if (voting) return;
    setVoting(id);
    const result = await room.secondSuggestions(id);
    setVoting(null);
    setTone(result.ok ? 'ok' : 'bad');
    setMessage(result.message);
  };

  return (
    <div className="suggest">
      <p className="sheet-lede">
        The room takes one dilemma a day from the community. Pitch something this subreddit would
        argue about for hours, then second the pitches you want to play. Mods schedule the winners
        into a future day.
      </p>

      <form className="suggest-form" onSubmit={(event) => void submit(event)}>
        <label className="field">
          <span className="field-label">The dilemma</span>
          <input
            className="input"
            value={prompt}
            maxLength={LIMITS.prompt}
            onChange={(event) => setPrompt(event.target.value)}
            placeholder="Would you rather never queue again, or never sort by new?"
            required
          />
          <span className="field-count">
            {prompt.length}/{LIMITS.prompt}
          </span>
        </label>
        <div className="field-row">
          <label className="field">
            <span className="field-label">Side A</span>
            <input
              className="input"
              value={a}
              maxLength={LIMITS.option}
              onChange={(event) => setA(event.target.value)}
              placeholder="Never queue again"
              required
            />
          </label>
          <label className="field">
            <span className="field-label">Side B</span>
            <input
              className="input"
              value={b}
              maxLength={LIMITS.option}
              onChange={(event) => setB(event.target.value)}
              placeholder="Never sort by new"
              required
            />
          </label>
        </div>
        <button className="btn btn--primary" type="submit" disabled={!ready || busy}>
          {busy ? 'Sending…' : 'Pitch it to the room'}
        </button>
        {message ? <p className={`form-note form-note--${tone ?? 'ok'}`}>{message}</p> : null}
      </form>

      <div className="pitch-list-head">
        <h3 className="section-title">On the board</h3>
        <span className="pitch-votes-left">
          {room.votesLeft} {room.votesLeft === 1 ? 'second' : 'seconds'} left today
        </span>
      </div>

      {room.suggestions.length === 0 ? (
        <p className="board-empty">No pitches yet. Yours would be first.</p>
      ) : (
        <ul className="pitch-list">
          {room.suggestions.map((pitch) => (
            <li key={pitch.id} className="pitch">
              <div className="pitch-text">
                <p className="pitch-prompt">{pitch.prompt}</p>
                <p className="pitch-options">
                  {pitch.a} <span aria-hidden="true">/</span> {pitch.b}
                </p>
                <p className="pitch-meta">
                  {displayName(pitch.username)} · {pitch.votes} {pitch.votes === 1 ? 'second' : 'seconds'}
                  {pitch.queuedFor ? ` · playing ${pitch.queuedFor}` : ''}
                </p>
              </div>
              <button
                className={`btn btn--second${pitch.youSeconded ? ' is-active' : ''}`}
                onClick={() => void second(pitch.id)}
                disabled={pitch.youSeconded || room.votesLeft === 0 || voting === pitch.id}
                aria-pressed={pitch.youSeconded}
              >
                {pitch.youSeconded ? 'Seconded' : voting === pitch.id ? '…' : 'Second'}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
