import { useGameStore } from '../game/store'

/**
 * Kill feed: scrolling list of recent kills, top-right below the minimap.
 * Each entry shows "Killer → Victim" with colours. Entries are kept for 5s
 * by the store (slice(-6)); CSS handles the fade.
 */
export function KillFeed() {
  const killFeed = useGameStore((state) => state.killFeed)
  if (killFeed.length === 0) return null

  return (
    <div className="kill-feed">
      {killFeed.map((entry) => (
        <div key={entry.id} className="kill-feed-row">
          <span style={{ color: entry.killerColor }}>{entry.killer}</span>
          <span className="kill-feed-weapon"> {entry.weapon} </span>
          <span style={{ color: entry.victimColor }}>{entry.victim}</span>
        </div>
      ))}
    </div>
  )
}

/**
 * Round timer: countdown in the top-centre of the screen.
 * Turns red in the last 30 seconds. Shows "SUDDEN DEATH" at 0.
 */
export function RoundTimer() {
  const roundTime = useGameStore((state) => state.roundTime)
  const minutes = Math.floor(roundTime / 60)
  const seconds = roundTime % 60
  const urgent = roundTime <= 30 && roundTime > 0
  const over = roundTime === 0

  return (
    <div className={`round-timer ${urgent ? 'urgent' : ''} ${over ? 'over' : ''}`}>
      {over ? 'SUDDEN DEATH' : `${minutes}:${seconds.toString().padStart(2, '0')}`}
    </div>
  )
}

/**
 * Damage indicators: red arcs on the screen edge pointing toward the
 * direction damage came from. Uses key-based remount + CSS animation
 * so no JS timer is needed.
 */
export function DamageIndicators() {
  const damageDirection = useGameStore((state) => state.damageDirection)
  const damageTime = useGameStore((state) => state.damageTime)
  if (damageTime === 0 || damageDirection === null) return null

  return (
    <div
      key={damageTime}
      className="damage-indicator"
      style={{ transform: `rotate(${damageDirection}deg)` }}
    >
      <div className="damage-indicator-arc" />
    </div>
  )
}

/**
 * Hit marker: small X on the reticle when your shot hits a player.
 * Key-based remount + CSS animation for the 200ms flash.
 */
export function HitMarker() {
  const hitMarkerTime = useGameStore((state) => state.hitMarkerTime)
  if (hitMarkerTime === 0) return null

  return (
    <div key={hitMarkerTime} className="hit-marker" aria-hidden="true">
      <span /> <span /> <span /> <span />
    </div>
  )
}

/**
 * Low-HP warning: red pulsing vignette around the screen edges
 * when HP is below 25.
 */
export function LowHpWarning() {
  const hp = useGameStore((state) => state.hp)
  if (hp > 25) return null
  return <div className="low-hp-warning" aria-hidden="true" />
}

/**
 * Combo display: shows the current kill combo multiplier when > 1.
 */
export function ComboDisplay() {
  const combo = useGameStore((state) => state.combo)
  if (combo < 2) return null

  return (
    <div className="combo-display">
      <span className="combo-x">x{combo}</span>
      <span className="combo-label">COMBO</span>
    </div>
  )
}

/**
 * Container for all in-game UI overlays that aren't the main HUD panels.
 */
export function GameUI() {
  return (
    <>
      <KillFeed />
      <RoundTimer />
      <DamageIndicators />
      <HitMarker />
      <LowHpWarning />
      <ComboDisplay />
    </>
  )
}
