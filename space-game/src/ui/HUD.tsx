import { ENERGY_MAX, LOCK_ON_OFFSET } from '../game/constants'
import { PLAYER_LIVES, PLAYER_MAX_HP } from '../game/player'
import { useGameStore, type Guide } from '../game/store'
import { input, setBaseMenuOpen } from '../hooks/useInput'
import { isTouchDevice } from '../hooks/useTilt'
import { ShieldIcon, ShipIcon } from './icons'
import { FlightEvents } from './FlightEvents'
import { Minimap } from './Minimap'
import { MobileControls } from './MobileControls'
import { PauseButton } from './PauseButton'

const LOW_HULL = 25

/** Everything on screen while flying. Only its buttons take pointer events. */
export function HUD() {
  return (
    <div className="hud">
      {isTouchDevice ? <MobileControls /> : <FirstFlightKeys />}
      <FlightEvents />
      <Reticle />
      <div className="hud-top-left">
        <ScorePanel />
      </div>
      <div className="hud-top-centre">
        <RoundClock />
        <ObjectiveBar />
      </div>
      <div className="hud-top-right">
        <PauseButton />
        <Minimap />
        <Targets />
      </div>
      <Speed />
      <PlanetPrompt />
    </div>
  )
}

function ScorePanel() {
  const score = useGameStore((state) => state.score)
  const lives = useGameStore((state) => state.lives)
  const combo = useGameStore((state) => state.combo)

  return (
    <>
      <p className="hud-score">
        <span className="hud-value">{score}</span> {score === 1 ? 'point' : 'points'}
      </p>
      <div className="hud-lives" role="img" aria-label={`${lives} of ${PLAYER_LIVES} ships left`}>
        {Array.from({ length: PLAYER_LIVES }, (_, i) => (
          <span key={i} data-lost={i >= lives}><ShipIcon /></span>
        ))}
      </div>
      {combo >= 2 && <p className="hud-streak" key={combo}>{combo} kills in a row</p>}
    </>
  )
}

function RoundClock() {
  const roundTime = useGameStore((state) => state.roundTime)
  const online = useGameStore((state) => state.online)
  if (online) return null
  const seconds = String(roundTime % 60).padStart(2, '0')
  return (
    <p className="hud-clock" data-urgent={roundTime <= 30} role="timer" aria-label="Time left">
      {Math.floor(roundTime / 60)}:{seconds}
    </p>
  )
}

function ObjectiveBar() {
  const objective = useGameStore((state) => state.objective)
  if (!objective) return null
  const done = Math.min(objective.progress, objective.target)
  return (
    <div className="hud-objective">
      <span>{objective.text}</span>
      <span className="hud-objective-count">{done} of {objective.target}</span>
      <progress aria-label={objective.text} value={done} max={objective.target} />
    </div>
  )
}

/**
 * Hull and energy wrap around the aiming point, where the eyes already are.
 * The arrows on the ring point at the nearest orb and planet, and at the
 * nearest rival online or radar contact in solo play.
 */
function Reticle() {
  const hp = useGameStore((state) => state.hp)
  const energy = useGameStore((state) => state.energy)
  const guide = useGameStore((state) => state.guide)
  const playerGuide = useGameStore((state) => state.playerGuide)
  const planetGuide = useGameStore((state) => state.planetGuide)
  const locked = guide.offset <= LOCK_ON_OFFSET
  const hull = Math.min(100, (hp / PLAYER_MAX_HP) * 100)

  return (
    <div className="reticle" data-locked={locked}>
      <svg className="reticle-gauges" viewBox="-120 -120 240 240" aria-hidden="true">
        <Gauge side="left" percent={hull} tone={hp <= LOW_HULL ? 'low' : 'hull'} />
        <Gauge side="right" percent={(energy / ENERGY_MAX) * 100} tone="energy" />
      </svg>
      <span className="reticle-hull" data-low={hp <= LOW_HULL}>Hull <b>{hp}</b></span>
      <span className="reticle-energy">Energy <b>{energy}</b></span>
      <span className="reticle-dot" />
      {planetGuide.distance > 0 && <Arrow kind="planet" guide={planetGuide} />}
      {playerGuide.distance > 0 && <Arrow kind="rival" guide={playerGuide} />}
      <div
        className="hud-guide arrow arrow-orb"
        data-angle={guide.angle}
        data-offset={guide.offset}
        data-ahead={guide.ahead}
        data-locked={locked}
        style={{ rotate: `${guide.angle}deg` }}
      />
    </div>
  )
}

function Arrow({ kind, guide }: { kind: 'planet' | 'rival'; guide: Guide }) {
  return <div className={`arrow arrow-${kind}`} style={{ rotate: `${guide.angle}deg` }} />
}

/** An arc that fills from the bottom up. */
function Gauge({ side, percent, tone }: { side: 'left' | 'right'; percent: number; tone: string }) {
  const x = side === 'left' ? -1 : 1
  const path = `M ${x * 74} 74 A 104.7 104.7 0 0 ${side === 'left' ? 1 : 0} ${x * 74} -74`
  return (
    <>
      <path className="gauge-track" d={path} />
      <path className={`gauge gauge-${tone}`} d={path} pathLength={100} strokeDasharray={`${percent} 200`} />
    </>
  )
}

const where = (guide: Guide) => (guide.ahead ? 'ahead' : 'behind you')

/** What each arrow on the reticle points at. */
function Targets() {
  const guide = useGameStore((state) => state.guide)
  const playerGuide = useGameStore((state) => state.playerGuide)
  const locked = guide.offset <= LOCK_ON_OFFSET
  return (
    <ul className="hud-targets">
      <li className="target-orb">
        Orb <b><span className="hud-distance">{guide.distance}</span> m</b> {locked ? 'on target' : where(guide)}
      </li>
      {playerGuide.distance > 0 && (
        <li className="target-rival">
          {playerGuide.name} <b>{playerGuide.distance} m</b> {where(playerGuide)}
        </li>
      )}
    </ul>
  )
}

function Speed() {
  const speed = useGameStore((state) => state.speed)
  return (
    <p className="hud-speed"><span className="hud-readout">{speed}</span> m/s</p>
  )
}

const PLANET_KINDS: Record<string, string> = {
  ice: 'Ice planet',
  gas: 'Gas planet',
  lava: 'Lava planet',
  rocky: 'Rocky planet',
}

function PlanetPrompt() {
  const planet = useGameStore((state) => state.planetGuide)
  const online = useGameStore((state) => state.online)
  if (!planet.name) return null
  return (
    <div className="hud-planet">
      <p className="hud-planet-name">
        {planet.name} {planet.hasShield && <span title="Shielded"><ShieldIcon /></span>}
      </p>
      <p className="hud-planet-detail">
        {planet.isBoss ? 'Boss planet' : PLANET_KINDS[planet.kind]}, {planet.distance} m {where(planet)}
      </p>
      {planet.canLand && !online && (
        <div className="hud-planet-actions">
          <button type="button" className="btn-solid" onClick={() => { input.land = true }}>Land <kbd>L</kbd></button>
          <button type="button" className="btn-quiet" onClick={() => setBaseMenuOpen(true)}>Bases <kbd>B</kbd></button>
        </div>
      )}
    </div>
  )
}

/** The keys a new pilot needs, until the first orb shows they have them. */
function FirstFlightKeys() {
  const score = useGameStore((state) => state.score)
  if (score > 0) return null
  return (
    <ul className="first-keys">
      <li><kbd>Mouse</kbd> steer</li>
      <li><kbd>W</kbd> thrust</li>
      <li><kbd>S</kbd> brake</li>
      <li><kbd>Click</kbd> fire</li>
      <li><kbd>Shift</kbd> boost</li>
      <li><kbd>Esc</kbd> all controls</li>
    </ul>
  )
}
