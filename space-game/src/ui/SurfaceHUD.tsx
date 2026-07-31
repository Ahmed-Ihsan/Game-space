import { useState } from 'react'
import { useGameStore } from '../game/store'
import { BLOCK_COLORS, ORE_VALUES, isOre, type BlockType } from '../game/voxelWorld'

/** Blocks shown in the hotbar (keys 1-9). Must match SurfaceController. */
const HOTBAR_BLOCKS: BlockType[] = [
  'stone', 'dirt', 'wood', 'plank', 'brick', 'glowstone', 'coal', 'iron', 'gold',
]

/**
 * HUD overlay for planet surface mode.
 * Shows planet name, biome, controls, a block hotbar, a day/night clock,
 * a targeting-aware crosshair, and a brief flash when a block is broken.
 */
export function SurfaceHUD() {
  const surfaceMode = useGameStore((state) => state.surfaceMode)
  const exitSurface = useGameStore((state) => state.exitSurface)
  const selectedBlock = useGameStore((state) => state.surfaceSelectedBlock)
  const setSurfaceSelectedBlock = useGameStore((state) => state.setSurfaceSelectedBlock)
  const targeting = useGameStore((state) => state.surfaceTargeting)
  const dayTime = useGameStore((state) => state.surfaceDayTime)
  const breakTime = useGameStore((state) => state.surfaceBreakTime)

  const [hovered, setHovered] = useState<number | null>(null)

  if (!surfaceMode.active) return null

  const biomeLabel = surfaceMode.planetKind === 'ice' ? 'Ice World'
    : surfaceMode.planetKind === 'gas' ? 'Gas Giant'
    : surfaceMode.planetKind === 'lava' ? 'Lava World'
    : 'Rocky World'

  // Day/night clock: dayTime 0 == 06:00 (sunrise), 0.25 == noon, 0.5 == 18:00, 0.75 == midnight.
  const hours = (6 + dayTime * 24) % 24
  const h = Math.floor(hours)
  const m = Math.floor((hours - h) * 60)
  const timeLabel = `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}`
  const isNight = Math.sin(dayTime * Math.PI * 2) < 0

  const labelText = HOTBAR_BLOCKS[hovered ?? selectedBlock]
  const selectedOreValue = isOre(labelText) ? ORE_VALUES[labelText] : null

  return (
    <div className="surface-hud">
      <div className="surface-hud-top">
        <div className="surface-hud-info">
          <span className="surface-hud-name">{surfaceMode.planetName || 'Unknown'}</span>
          <span className="surface-hud-biome">{biomeLabel}</span>
        </div>
        <button
          type="button"
          className="surface-launch-btn"
          onClick={exitSurface}
        >
          Launch to Space (L)
        </button>
      </div>

      <div className="surface-time-indicator">
        <span
          className="surface-time-icon"
          style={{
            display: 'inline-block',
            width: 14,
            height: 14,
            borderRadius: '50%',
            background: isNight ? '#cfd8e8' : '#ffd44a',
            boxShadow: isNight ? '0 0 4px rgba(207,216,232,0.6)' : '0 0 6px rgba(255,212,74,0.8)',
          }}
        />
        <span>{timeLabel}</span>
      </div>

      <div className="surface-hud-controls">
        <span><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> Move</span>
        <span><kbd>Shift</kbd> Sprint</span>
        <span><kbd>Ctrl</kbd> Crouch</span>
        <span><kbd>Space</kbd> Jump / Fly up</span>
        <span><kbd>Space x2</kbd> Toggle fly</span>
        <span><kbd>Mouse</kbd> Look</span>
        <span><kbd>Click</kbd> Break block</span>
        <span><kbd>Right-click</kbd> Place block</span>
        <span><kbd>1</kbd>-<kbd>9</kbd> Select block</span>
        <span><kbd>L</kbd> Launch</span>
      </div>

      <div className={`surface-crosshair${targeting ? ' targeting' : ''}`} />

      {breakTime > 0 && <div key={breakTime} className="surface-break-flash" />}

      <div className="surface-hotbar">
        {HOTBAR_BLOCKS.map((bt, i) => (
          <div
            key={bt}
            className={`surface-hotbar-slot${i === selectedBlock ? ' active' : ''}`}
            onMouseEnter={() => setHovered(i)}
            onMouseLeave={() => setHovered(null)}
            onClick={() => setSurfaceSelectedBlock(i)}
          >
            <div className="surface-hotbar-block" style={{ background: BLOCK_COLORS[bt] }} />
            <span className="surface-hotbar-key">{i + 1}</span>
          </div>
        ))}
      </div>

      <div className="surface-hotbar-label">
        {labelText}
        {selectedOreValue && (
          <span className="surface-ore-value">+{selectedOreValue} pts</span>
        )}
      </div>
    </div>
  )
}
