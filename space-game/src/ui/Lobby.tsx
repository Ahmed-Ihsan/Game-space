import { useState, type ReactNode } from 'react'
import { useMultiplayer, type RemotePlayer } from '../hooks/useMultiplayer'
import { useGameStore } from '../game/store'
import { GameModeSelector } from './GameModeSelector'
import { ShipSkinSelector, Leaderboard, StatsDisplay } from './Progression'
import type { GameMode } from '../game/gameModes'

const SERVER_URL = `ws://${window.location.hostname}:3001`

/**
 * Lobby overlay: shows connection status, player list, and a join button.
 * In multiplayer mode, renders the scoreboard and remote player ships.
 */
export function Lobby({ children }: { children: ReactNode }) {
  const [url, setUrl] = useState<string | null>(null)
  const [playerName, setPlayerName] = useState('')
  const [joined, setJoined] = useState(false)
  const [gameMode, setGameMode] = useState<GameMode>('deathmatch')
  // gameMode is stored for future server-side mode configuration.
  void gameMode
  const { status, join } = useMultiplayer(url === 'solo' ? null : url)
  const players = useGameStore((state) => state.remotePlayers)
  const startGame = useGameStore((state) => state.startGame)
  // A game is live once the countdown begins. The lobby menu must never drop
  // back over a running game — that produces the "dark veil over a live game"
  // symptom when local `url` state desyncs from the persisted store (e.g. on
  // Vite HMR remounting this component while gamePhase stays 'playing').
  const gamePhase = useGameStore((state) => state.gamePhase)
  const gameInProgress = gamePhase === 'countdown' || gamePhase === 'playing'

  const handleJoin = (name: string) => {
    join(name)
    setJoined(true)
  }

  if (!url) {
    // If a game is already in progress (countdown or playing), render the game
    // without the lobby veil even though `url` is null. This keeps the menu
    // from re-covering a live game when this component remounts.
    if (gameInProgress) return <>{children}</>
    return (
      <>
        {children}
        <div className="mobile-overlay">
          <div className="lobby-card">
            <h2>Orbrunner</h2>
            <button
              type="button"
              className="mobile-start lobby-play-solo"
              onClick={() => {
                setUrl('solo')
                startGame()
              }}
            >
              ▶ Play Solo
            </button>
            <button
              type="button"
              className="lobby-solo"
              onClick={() => setUrl(SERVER_URL)}
            >
              Connect to multiplayer server
            </button>
            <details className="lobby-extra">
              <summary>Ship skins · Stats · Leaderboard</summary>
              <GameModeSelector onSelect={setGameMode} />
              <ShipSkinSelector />
              <StatsDisplay />
              <Leaderboard />
            </details>
          </div>
        </div>
      </>
    )
  }

  if (url === 'solo') {
    return <>{children}</>
  }

  return (
    <>
      {children}
      {status !== 'connected' && (
        <div className="mobile-overlay">
          <div className="lobby-card">
            <h2>{status === 'connecting' ? 'Connecting…' : status === 'error' ? 'Connection failed' : 'Disconnected'}</h2>
            {status === 'error' && <p>Make sure the server is running: <code>npm run server</code></p>}
            <button type="button" className="mobile-start" onClick={() => setUrl(null)}>
              Back
            </button>
          </div>
        </div>
      )}
      {status === 'connected' && (
        <>
          <Scoreboard players={players} />
          {!joined && (
            <JoinForm onJoin={handleJoin} defaultName={playerName} onNameChange={setPlayerName} />
          )}
        </>
      )}
    </>
  )
}

function Scoreboard({ players }: { players: RemotePlayer[] }) {
  return (
    <div className="hud-panel scoreboard">
      <span className="hud-label">Players</span>
      {players.map((p) => (
        <div key={p.id} className="scoreboard-row" style={{ color: p.color }}>
          <span className="scoreboard-name">{p.name}</span>
          <span className="scoreboard-score">{p.score}</span>
          <span className="scoreboard-lives">{'♥'.repeat(Math.max(0, p.lives))}</span>
          {!p.alive && <span className="scoreboard-dead">DEAD</span>}
        </div>
      ))}
    </div>
  )
}

function JoinForm({ onJoin, defaultName, onNameChange }: { onJoin: (name: string) => void; defaultName: string; onNameChange: (name: string) => void }) {
  return (
    <div className="lobby-join">
      <input
        type="text"
        placeholder="Your name"
        maxLength={16}
        value={defaultName}
        onChange={(e) => onNameChange(e.target.value)}
        className="lobby-input"
      />
      <button type="button" className="lobby-join-btn" onClick={() => onJoin(defaultName || 'Anon')}>
        Join
      </button>
    </div>
  )
}
