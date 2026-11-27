import { useState } from 'react';
import type { RoomApi } from '../../shared/types';
import { Leaderboard, Sheet, Wordmark } from './components';
import { CardScreen } from './CardScreen';
import { ResultScreen } from './ResultScreen';
import { StartScreen } from './StartScreen';
import { SuggestionsPanel } from './SuggestionsPanel';
import { useRoom } from './useRoom';

export type AppProps = {
  variant: 'inline' | 'expanded';
  api: RoomApi;
  onEnterRoom?: ((event: globalThis.MouseEvent) => void) | undefined;
  onOpenLink?: ((url: string) => void) | undefined;
};

type SheetName = 'none' | 'suggest' | 'board';

export function App({ variant, api, onEnterRoom, onOpenLink }: AppProps) {
  const room = useRoom(api);
  const [sheet, setSheet] = useState<SheetName>('none');
  const closeSheet = () => setSheet('none');

  if (room.screen === 'loading') {
    return (
      <div className={`app app--${variant}`}>
        <div className="screen screen--loading">
          <Wordmark />
          <div className="dots dots--loading" aria-hidden="true">
            <span className="dot dot--current" />
            <span className="dot dot--todo" />
            <span className="dot dot--todo" />
            <span className="dot dot--todo" />
            <span className="dot dot--todo" />
          </div>
          <p className="loading-note" role="status">
            Opening the room…
          </p>
        </div>
      </div>
    );
  }

  if (room.screen === 'error' || !room.init) {
    return (
      <div className={`app app--${variant}`}>
        <div className="screen screen--error">
          <Wordmark />
          <h1 className="hero hero--small">The room is locked.</h1>
          <p className="lede">{room.error ?? 'That page could not load.'}</p>
          <button className="btn btn--primary" onClick={() => void room.reload()}>
            Try again
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className={`app app--${variant}`}>
      {room.screen === 'start' ? (
        <StartScreen
          room={room}
          variant={variant}
          onEnterRoom={onEnterRoom}
          onOpenSuggestions={() => setSheet('suggest')}
          onOpenBoard={() => setSheet('board')}
        />
      ) : null}

      {room.screen === 'card' ? <CardScreen room={room} /> : null}

      {room.screen === 'result' ? (
        <ResultScreen
          room={room}
          onOpenSuggestions={() => setSheet('suggest')}
          onOpenLink={onOpenLink}
        />
      ) : null}

      <Sheet
        open={sheet === 'board'}
        onClose={closeSheet}
        title="Room leaders"
        subtitle="Points are the sum of your five daily scores this week. One read per day, five cards each."
      >
        <Leaderboard
          rows={room.init.leaderboard}
          yourRank={room.init.yourRank}
          limit={20}
          caption="This week, this room"
        />
        <p className="sheet-foot">
          Weeks run Monday to Sunday, UTC. Scores reset every Monday at 00:00 UTC — streaks do not.
        </p>
      </Sheet>

      <Sheet
        open={sheet === 'suggest'}
        onClose={closeSheet}
        title="Pitch a dilemma"
        subtitle="Community pitches can become tomorrow's fifth card."
      >
        <SuggestionsPanel room={room} />
      </Sheet>
    </div>
  );
}
