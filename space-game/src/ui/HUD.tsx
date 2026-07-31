import { ENERGY_MAX, LOCK_ON_OFFSET, TOP_SPEED } from '../game/constants'
import { PLAYER_LIVES } from '../game/player'
import { useGameStore } from '../game/store'
import { BaseManager } from './BaseManager'
import { FullMap } from './FullMap'
import { Minimap } from './Minimap'

/**
 * Overlay chrome. Score changes only on a pickup and speed is refreshed on an
 * interval by the game loop, so this never re-renders per frame.
 */
export function HUD() {
  const score = useGameStore((state) => state.score)
  const speed = useGameStore((state) => state.speed)
  const energy = useGameStore((state) => state.energy)
  const hp = useGameStore((state) => state.hp)
  const lives = useGameStore((state) => state.lives)
  const guide = useGameStore((state) => state.guide)
  const playerGuide = useGameStore((state) => state.playerGuide)
  const planetGuide = useGameStore((state) => state.planetGuide)
  const throttle = Math.min(1, speed / TOP_SPEED)
  const energyPct = Math.min(1, energy / ENERGY_MAX)
  const hpPct = Math.min(1, hp / 100)
  const locked = guide.offset <= LOCK_ON_OFFSET

  const planetColor = planetGuide.kind === 'ice' ? '#a8c8d8'
    : planetGuide.kind === 'gas' ? '#c98a4b'
    : planetGuide.kind === 'lava' ? '#ff5a2a'
    : '#6b5b4a'
  const planetLabel = planetGuide.isBoss ? 'BOSS'
    : planetGuide.kind === 'ice' ? 'Ice'
    : planetGuide.kind === 'gas' ? 'Gas Giant'
    : planetGuide.kind === 'lava' ? 'Lava'
    : 'Rocky'
  const planetDisplayName = planetGuide.name || planetLabel

  return (
    <div className="hud">
      <div className="hud-stack hud-stack-left">
        <div className="hud-panel hud-score">
          <span className="hud-label">Score</span>
          <span className="hud-value">{score}</span>
          <span className="hud-lives">{'♥'.repeat(Math.max(0, lives))}{'♡'.repeat(Math.max(0, PLAYER_LIVES - lives))}</span>
        </div>

        <div className="hud-panel hud-hp">
          <span className="hud-label">Hull</span>
          <div className="hud-bar hud-bar-hp">
            <div className="hud-bar-fill hud-bar-fill-hp" style={{ width: `${hpPct * 100}%` }} />
          </div>
          <span className="hud-readout">{hp} HP</span>
        </div>
      </div>

      <div className="hud-stack hud-stack-bottom-left">
        <div className="hud-panel hud-speed">
          <span className="hud-label">Speed</span>
          <div className="hud-bar">
            <div className="hud-bar-fill" style={{ width: `${throttle * 100}%` }} />
          </div>
          <span className="hud-readout">{speed} u/s</span>
        </div>

        <div className="hud-panel hud-energy">
          <span className="hud-label">Energy</span>
          <div className="hud-bar hud-bar-energy">
            <div className="hud-bar-fill hud-bar-fill-energy" style={{ width: `${energyPct * 100}%` }} />
          </div>
          <span className="hud-readout">{energy}</span>
        </div>
      </div>

      {/* Reticle marks the neutral steering point; the orb arrow (cyan) swings
          around it to point at the nearest orb. The player arrow (red, outer
          ring) points at the nearest enemy player. */}
      <div className="hud-reticle" data-locked={locked} aria-hidden="true">
        <div
          className="hud-guide"
          data-angle={guide.angle}
          data-offset={guide.offset}
          data-ahead={guide.ahead}
          data-locked={locked}
          style={{ transform: `rotate(${guide.angle}deg)` }}
        />
        {playerGuide.distance > 0 && (
          <div
            className="hud-guide-player"
            style={{ transform: `rotate(${playerGuide.angle}deg)` }}
          />
        )}
        {planetGuide.distance > 0 && (
          <div
            className="hud-guide-planet"
            style={{ transform: `rotate(${planetGuide.angle}deg)` }}
          />
        )}
      </div>

      <div className="hud-stack hud-stack-right">
        <Minimap />

        <div className="hud-panel hud-target">
          <span className="hud-label">Nearest orb</span>
          <span className="hud-readout">
            <span className="hud-distance">{guide.distance}</span> u{' '}
            {locked ? 'locked on' : guide.ahead ? 'ahead' : 'behind you'}
          </span>
        </div>

        {playerGuide.distance > 0 && (
          <div className="hud-panel hud-player-target" style={{ borderColor: playerGuide.color }}>
            <span className="hud-label" style={{ color: playerGuide.color }}>Nearest enemy</span>
            <span className="hud-readout">
              <span className="hud-distance">{playerGuide.distance}</span> u{' '}
              {playerGuide.ahead ? 'ahead' : 'behind you'} — {playerGuide.name}
            </span>
          </div>
        )}
      </div>

      {planetGuide.distance > 0 && (
        <div className="hud-panel hud-planet-target" style={{ borderColor: planetColor }}>
          <span className="hud-label" style={{ color: planetColor }}>
            {planetGuide.isBoss ? '★ BOSS ★ ' : ''}{planetDisplayName}
            {planetGuide.hasShield && ' 🛡'}
          </span>
          <span className="hud-readout">
            <span className="hud-distance">{planetGuide.distance}</span> u{' '}
            {planetGuide.ahead ? 'ahead' : 'behind you'}
            {planetGuide.distance <= 40 ? ' — press L to land' : ''}
          </span>
        </div>
      )}

      <div className="hud-panel hud-controls">
        <span>
          <kbd>Mouse</kbd> steer
        </span>
        <span>
          <kbd>W</kbd> / <kbd>Space</kbd> thrust
        </span>
        <span>
          <kbd>S</kbd> brake
        </span>
        <span>
          <kbd>Q</kbd> / <kbd>E</kbd> roll
        </span>
        <span>
          <kbd>Click</kbd> / <kbd>F</kbd> fire
        </span>
        <span>
          <kbd>Shift</kbd> boost
        </span>
        <span>
          <kbd>L</kbd> land on planet
        </span>
        <span>
          <kbd>V</kbd> cockpit view
        </span>
        <span>
          <kbd>M</kbd> / <kbd>Tab</kbd> map
        </span>
        <span>
          <kbd>B</kbd> base
        </span>
        <span>
          <kbd>H</kbd> ship interior
        </span>
      </div>

      <FullMap />
      <BaseManager />
    </div>
  )
}
