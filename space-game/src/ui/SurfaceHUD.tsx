import { HOTBAR_BLOCKS } from '../game/hotbar'
import { useGameStore } from '../game/store'
import { BLOCK_COLORS, ORE_VALUES } from '../game/voxelTypes'
import { blockColor, planetLook } from '../game/worlds/looks'
import { setBaseMenuOpen } from '../hooks/useInput'
import { takeControl, usePointerLocked } from '../hooks/usePointerLock'
import { isTouchDevice } from '../hooks/useTilt'
import { KeyList } from './MenuPages'
import { PauseButton } from './PauseButton'
import { TouchWalk } from './TouchWalk'

const WORLD_KINDS: Record<string, string> = {
  ice: 'Ice world',
  gas: 'Gas world',
  lava: 'Lava world',
  rocky: 'Rocky world',
}

/** On foot on a planet. While the mouse is free, the middle explains how to start. */
export function SurfaceHUD() {
  const surface = useGameStore((state) => state.surfaceMode)
  const exitSurface = useGameStore((state) => state.exitSurface)
  const targeting = useGameStore((state) => state.surfaceTargeting)
  const score = useGameStore((state) => state.score)
  const breakTime = useGameStore((state) => state.surfaceBreakTime)
  const locked = usePointerLocked()

  return (
    <div className="hud">
      {isTouchDevice && <TouchWalk blocks />}
      <div className="hud-top-left">
        <h2 className="place">{surface.planetName}</h2>
        <p className="place-detail">{WORLD_KINDS[surface.planetKind]}, <LocalTime /></p>
        <p className="place-detail">{score} points</p>
      </div>
      <div className="hud-top-right hud-actions">
        <PauseButton />
        <button type="button" className="btn-quiet" onClick={() => setBaseMenuOpen(true)}>Base <kbd>B</kbd></button>
        <button type="button" className="btn-solid" onClick={exitSurface}>Launch <kbd>L</kbd></button>
      </div>

      {locked || isTouchDevice ? (
        <div className="crosshair" data-targeting={targeting} />
      ) : (
        <div className="walk-prompt">
          <button type="button" className="btn-solid" onClick={takeControl}>Walk around</button>
          <KeyList
            keys={[
              [['W A S D'], 'Walk'],
              [['Space'], 'Jump, or twice to fly'],
              [['Click'], 'Break a block'],
              [['Right click'], 'Place a block'],
              [['Esc'], 'Free the mouse'],
            ]}
          />
        </div>
      )}
      {breakTime > 0 && <div key={breakTime} className="break-ring" />}
      <Hotbar />
    </div>
  )
}

/** Day time 0 is sunrise at 06:00, 0.5 is sunset. */
function LocalTime() {
  const minutes = useGameStore((state) => Math.floor(((6 + state.surfaceDayTime * 24) % 24) * 60))
  const clock = `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`
  const night = minutes < 6 * 60 || minutes >= 18 * 60
  return <>{clock} at {night ? 'night' : 'day'}</>
}

function Hotbar() {
  const selected = useGameStore((state) => state.surfaceSelectedBlock)
  const select = useGameStore((state) => state.setSurfaceSelectedBlock)
  const block = HOTBAR_BLOCKS[selected]
  const value = ORE_VALUES[block]
  const planet = useGameStore((state) => state.planets.find((p) => p.id === state.surfaceMode.planetId))
  const look = planet && planetLook(planet)
  return (
    <div className="hotbar">
      <p>
        <span className="hotbar-name">{block}</span>
        {value && `, ${value} points when mined`}
      </p>
      <div className="hotbar-slots">
        {HOTBAR_BLOCKS.map((type, i) => (
          <button
            key={type}
            type="button"
            className="hotbar-slot"
            aria-label={type}
            aria-pressed={i === selected}
            onClick={() => select(i)}
          >
            <span className="hotbar-block" style={{ background: look ? blockColor(look, type) : BLOCK_COLORS[type] }} />
            <span className="hotbar-key">{i + 1}</span>
          </button>
        ))}
      </div>
    </div>
  )
}
