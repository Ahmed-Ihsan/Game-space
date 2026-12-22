import { useState } from 'react'
import { useGameStore } from '../game/store'
import { launchSolo } from './launch'
import { Limb, MenuItem, PrimaryButton } from './Limb'

const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

export function GameOver() {
  const quitToMenu = useGameStore((state) => state.quitToMenu)
  // Frozen: restarting resets the store while this screen is still up.
  const [{ score, roundStats, roundTime, previousBest }] = useState(() => useGameStore.getState())

  return (
    <Limb label="Game over" page="home">
      <h2 className="limb-title">{roundTime === 0 ? 'Time’s up' : 'All ships lost'}</h2>
      <p className="final-score"><strong>{score}</strong> {score === 1 ? 'point' : 'points'}</p>
      <p className="page-lead">
        {score > previousBest
          ? previousBest > 0 ? `Your best run yet, up from ${previousBest}.` : 'Your first score is on the board.'
          : `Your best is ${previousBest}.`}{' '}
        {count(roundStats.kills, 'kill')}, longest streak {roundStats.maxCombo}, {count(roundStats.deaths, 'ship')} lost.
      </p>
      <PrimaryButton onClick={launchSolo}>Fly again</PrimaryButton>
      <nav className="menu-list">
        <MenuItem onClick={quitToMenu}>Main menu</MenuItem>
      </nav>
    </Limb>
  )
}
