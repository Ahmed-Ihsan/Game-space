import { useEffect, useState } from 'react'
import { loadPlayerName, savePlayerName } from '../game/progression'
import { useGameStore } from '../game/store'
import { useMultiplayer } from '../hooks/useMultiplayer'
import { enableTilt, isTouchDevice } from '../hooks/useTilt'
import { launchSolo } from './launch'
import { Limb, MenuItem, PrimaryButton } from './Limb'
import { ControlsPage, HangarPage, RecordsPage, SettingsPage } from './MenuPages'
import { BackIcon } from './icons'

const SERVER_URL = `ws://${window.location.hostname}:3001`

type MenuPage = 'home' | 'online' | 'hangar' | 'records' | 'settings' | 'controls'

export function MainMenu() {
  const [page, setPage] = useState<MenuPage>('home')
  // Bumped to retry: a new key opens a new connection.
  const [attempt, setAttempt] = useState(0)
  const home = () => setPage('home')

  if (page === 'online') {
    return <OnlineGame key={attempt} onRetry={() => setAttempt(attempt + 1)} onLeave={home} />
  }

  return (
    <Limb label="Main menu" page={page}>
      {page === 'home' && (
        <>
          <h1 className="wordmark">Orbrunner</h1>
          <PrimaryButton className="lobby-play-solo" onClick={launchSolo}>Fly solo</PrimaryButton>
          <nav className="menu-list">
            <MenuItem onClick={() => setPage('online')}>Play online</MenuItem>
            <MenuItem onClick={() => setPage('hangar')}>Hangar</MenuItem>
            <MenuItem onClick={() => setPage('records')}>Records</MenuItem>
            <MenuItem onClick={() => setPage('controls')}>Controls</MenuItem>
            <MenuItem onClick={() => setPage('settings')}>Settings</MenuItem>
          </nav>
        </>
      )}
      {page === 'hangar' && <HangarPage onBack={home} />}
      {page === 'records' && <RecordsPage onBack={home} />}
      {page === 'controls' && <ControlsPage onBack={home} />}
      {page === 'settings' && <SettingsPage onBack={home} />}
    </Limb>
  )
}

/** Holds the server connection, from the first attempt until the player leaves. */
function OnlineGame({ onRetry, onLeave }: { onRetry: () => void; onLeave: () => void }) {
  const { status, join } = useMultiplayer(SERVER_URL)
  const online = useGameStore((state) => state.online)
  const quitToMenu = useGameStore((state) => state.quitToMenu)
  const [name, setName] = useState(loadPlayerName)
  const [joined, setJoined] = useState(false)

  const connected = status === 'connected'

  // A lost connection ends the flight but stays here, to say what happened.
  // Quitting from the pause menu closes the connection and goes home.
  useEffect(() => {
    if (!joined) return
    if (!connected) quitToMenu()
    else if (!online) onLeave()
  }, [joined, connected, online, quitToMenu, onLeave])

  const leave = () => {
    quitToMenu()
    onLeave()
  }

  if (online && connected) return <Scoreboard />

  return (
    <Limb label="Play online" page={status}>
      <div className="page">
        <button type="button" className="page-back" onClick={leave}><BackIcon /> Back</button>
        <h2>Play online</h2>
        {status === 'connecting' && <p className="page-lead" role="status">Looking for a server at {window.location.hostname}:3001</p>}
        {(status === 'error' || status === 'disconnected') && (
          <>
            <p className="page-lead" role="alert">
              {joined ? 'The server closed the connection.' : 'No server answered.'} Start one
              with <code>npm run server</code>, then try again.
            </p>
            <PrimaryButton onClick={onRetry}>Try again</PrimaryButton>
          </>
        )}
        {connected && (
          <form
            className="join"
            onSubmit={(event) => {
              event.preventDefault()
              const pilot = name.trim() || 'Pilot'
              savePlayerName(pilot)
              join(pilot)
              if (isTouchDevice) void enableTilt()
              setJoined(true)
            }}
          >
            <label htmlFor="pilot-name">Pilot name</label>
            <input id="pilot-name" data-first type="text" className="text-input" maxLength={16} autoComplete="nickname" value={name} onChange={(event) => setName(event.target.value)} />
            <button type="submit" className="btn-primary">Join game</button>
          </form>
        )}
      </div>
    </Limb>
  )
}

function Scoreboard() {
  const self = useGameStore((state) => state.self)
  const rivals = useGameStore((state) => state.remotePlayers)
  const players = self ? [self, ...rivals] : rivals
  return (
    <ol className="scoreboard" aria-label="Players">
      {players.toSorted((a, b) => b.score - a.score).map((player) => (
        <li key={player.id} data-alive={player.alive} data-self={player === self}>
          <span className="scoreboard-dot" style={{ background: player.color }} />
          <span>{player.name}</span>
          <span className="scoreboard-score">{player.score}</span>
        </li>
      ))}
    </ol>
  )
}
