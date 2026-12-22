import { useState } from 'react'
import { useGameStore } from '../game/store'
import { launchSolo } from './launch'
import { Limb, MenuItem, PrimaryButton } from './Limb'
import { ControlsPage, SettingsPage } from './MenuPages'

export function PauseMenu() {
  const [page, setPage] = useState<'home' | 'controls' | 'settings'>('home')
  const online = useGameStore((state) => state.online)
  const setPaused = useGameStore((state) => state.setPaused)
  const quitToMenu = useGameStore((state) => state.quitToMenu)
  const home = () => setPage('home')

  return (
    <Limb label={online ? 'Menu' : 'Paused'} page={page}>
      {page === 'home' && (
        <>
          <h2 className="limb-title">{online ? 'Menu' : 'Paused'}</h2>
          {online && <p className="page-lead">The game carries on while this is open.</p>}
          <PrimaryButton onClick={() => setPaused(false)}>Resume</PrimaryButton>
          <nav className="menu-list">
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
