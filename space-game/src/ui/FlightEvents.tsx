import { useGameStore } from '../game/store'

/** Things that just happened: kills, hits given and hits taken. */
export function FlightEvents() {
  const lowHull = useGameStore((state) => state.hp <= 25)
  return (
    <>
      {lowHull && <div className="low-hull" />}
      <DamageDirection />
      <HitMarker />
      <KillFeed />
      <ShipLost />
    </>
  )
}

function ShipLost() {
  const lost = useGameStore((state) => state.hp === 0)
  const lives = useGameStore((state) => state.lives)
  const online = useGameStore((state) => state.online)
  if (!lost) return null
  return (
    <p className="ship-lost" role="status">
      {lives > 0
        ? 'Ship lost. The next one is on its way.'
        : online ? 'Out of ships. You start over from 0 points in a moment.' : 'That was your last ship.'}
    </p>
  )
}

/** The store keeps the latest few; CSS fades each one out. */
function KillFeed() {
  const killFeed = useGameStore((state) => state.killFeed)
  return (
    <ul className="kill-feed" aria-live="polite">
      {killFeed.map((entry) => (
        <li key={entry.id}>
          <span style={{ color: entry.killerColor }}>{entry.killer}</span> destroyed{' '}
          <span style={{ color: entry.victimColor }}>{entry.victim}</span>
        </li>
      ))}
    </ul>
  )
}

/** An arc around the reticle on the side the hit came from. A new key replays it. */
function DamageDirection() {
  const direction = useGameStore((state) => state.damageDirection)
  const time = useGameStore((state) => state.damageTime)
  if (time === 0 || direction === null) return null
  return <div key={time} className="damage-direction" style={{ rotate: `${direction}deg` }} />
}

function HitMarker() {
  const time = useGameStore((state) => state.hitMarkerTime)
  if (time === 0) return null
  return <div key={time} className="hit-marker" />
}
