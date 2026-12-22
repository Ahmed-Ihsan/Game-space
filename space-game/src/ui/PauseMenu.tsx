import { useState } from 'react'
import { useGameStore } from '../game/store'
import { setBaseMenuOpen } from '../hooks/useInput'
import { launchSolo } from './launch'
import { Limb, MenuItem, PrimaryButton } from './Limb'
import { ControlsPage, SettingsPage } from './MenuPages'

export function PauseMenu() {
  const [page, setPage] = useState<'home' | 'controls' | 'settings'>('home')
  const online = useGameStore((state) => state.online)
  const setPaused = useGameStore((state) => state.setPaused)
  const quitToMenu = useGameStore((state) => state.quitToMenu)
  const enterShipInterior = useGameStore((state) => state.enterShipInterior)
  const toggleViewMode = useGameStore((state) => state.toggleViewMode)
  const cockpit = useGameStore((state) => state.viewMode === 'cockpit')
  const inSpace = useGameStore((state) => !state.surfaceMode.active)
  const home = () => setPage('home')
  /** Things that have a key in flight, for players without a keyboard. */
  const resumeWith = (action: () => void) => () => {
    setPaused(false)
    action()
  }

  return (
    <Limb label={online ? 'Menu' : 'Paused'} page={page}>
      {page === 'home' && (
        <>
          <h2 className="limb-title">{online ? 'Menu' : 'Paused'}</h2>
          {online && <p className="page-lead">The game carries on while this is open.</p>}
          <PrimaryButton onClick={() => setPaused(false)}>Resume</PrimaryButton>
          <nav className="menu-list">
            {inSpace && !online && <MenuItem onClick={resumeWith(enterShipInterior)}>Walk around the ship</MenuItem>}
            {!online && <MenuItem onClick={resumeWith(() => setBaseMenuOpen(true))}>Bases</MenuItem>}
            {inSpace && <MenuItem onClick={resumeWith(toggleViewMode)}>{cockpit ? 'Fly from outside' : 'Fly from the cockpit'}</MenuItem>}
            <MenuItem onClick={() => setPage('controls')}>Controls</MenuItem>
            <MenuItem onClick={() => setPage('settings')}>Settings</MenuItem>
            {!online && <MenuItem onClick={launchSolo}>Restart</MenuItem>}
            <MenuItem onClick={quitToMenu}>Quit to main menu</MenuItem>
          </nav>
        </>
      )}
      {page === 'controls' && <ControlsPage onBack={home} />}
      {page === 'settings' && <SettingsPage onBack={home} />}
    </Limb>
  )
}
