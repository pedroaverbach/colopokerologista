import { useEffect, useRef, useState } from 'react';
import { retryLoad, useGame } from '../store/gameStore';
import { Brand, Overlays } from './common';
import { Lobby } from './Lobby';
import { PerformanceScreen } from './Performance';
import { PlayScreen } from './Play';
import { ResultsScreen } from './Results';
import { SettingsScreen } from './Settings';

type View = 'home' | 'play' | 'performance' | 'settings';

const NAV: { view: View; label: string; icon: string }[] = [
  { view: 'home', label: 'Mesas', icon: '♠' },
  { view: 'performance', label: 'Desempenho', icon: '▮' },
  { view: 'settings', label: 'Ajustes', icon: '⚙' },
];

export function App() {
  const game = useGame();
  const [view, setView] = useState<View>('home');
  const resumed = useRef(false);
  const round = game.status === 'ready' ? game.db.state.activeRound : null;

  // Ao abrir o app com uma mão em andamento, volta direto para ela.
  useEffect(() => {
    if (game.status === 'ready' && !resumed.current) {
      resumed.current = true;
      if (game.db.state.activeRound) setView('play');
    }
  }, [game.status, game.db]);
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [view, round?.phase]);

  if (game.status !== 'ready') {
    return (
      <div className="app">
        <main className="screen splash">
          <Brand />
          {game.status === 'error' ? (
            <>
              <p className="banner">Não foi possível abrir os dados locais: {game.error}</p>
              <button className="btn btn-primary" onClick={retryLoad}>
                Tentar de novo
              </button>
            </>
          ) : (
            <p className="lead">Abrindo a mesa…</p>
          )}
        </main>
      </div>
    );
  }

  const playing = view === 'play' && round;
  let screen;
  if (playing) screen = round.phase === 'SETTLED' ? <ResultsScreen game={game} onLobby={() => setView('home')} /> : <PlayScreen game={game} onLeave={() => setView('home')} />;
  else if (view === 'performance') screen = <PerformanceScreen game={game} />;
  else if (view === 'settings') screen = <SettingsScreen game={game} />;
  else screen = <Lobby game={game} onPlay={() => setView('play')} />;

  return (
    <div className="app">
      {screen}
      {!playing && (
        <nav className="tabbar" aria-label="Navegação principal">
          {NAV.map((n) => (
            <button key={n.view} aria-current={(view === 'play' ? 'home' : view) === n.view ? 'page' : undefined} onClick={() => setView(n.view)}>
              <span aria-hidden="true">{n.icon}</span>
              {n.label}
            </button>
          ))}
        </nav>
      )}
      <Overlays />
    </div>
  );
}
