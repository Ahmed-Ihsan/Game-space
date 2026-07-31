import { useState, useEffect } from 'react'
import { useGameStore } from '../game/store'
import { planetName } from '../game/planetNames'
import { isBaseMenuOpen, subscribeBaseMenu, setBaseMenuOpen } from '../hooks/useInput'
import {
  STRUCTURE_DEFS,
  STRUCTURE_ORDER,
  getBaseSummary,
  getStructureCost,
  canBuild,
} from '../game/base'
import type { PlanetBase } from '../game/base'

/**
 * Base management overlay. Opens with B key during gameplay.
 * Supports multiple bases — one per planet. Shows:
 * 1. Overview of all planets with/without bases.
 * 2. Selected planet detail: build/upgrade/remove structures.
 */
export function BaseManager() {
  const [open, setOpen] = useState(isBaseMenuOpen())
  useEffect(() => subscribeBaseMenu(setOpen), [])

  const bases = useGameStore((state) => state.bases)
  const planets = useGameStore((state) => state.planets)
  const score = useGameStore((state) => state.score)
  const surfaceMode = useGameStore((state) => state.surfaceMode)
  const claimBase = useGameStore((state) => state.claimBase)
  const buildBaseStructure = useGameStore((state) => state.buildBaseStructure)
  const upgradeBaseStructure = useGameStore((state) => state.upgradeBaseStructure)
  const removeBaseStructure = useGameStore((state) => state.removeBaseStructure)

  const [selectedPlanet, setSelectedPlanet] = useState<number | null>(null)
  const [baseName, setBaseName] = useState('')

  if (!open) return null
  const close = () => setBaseMenuOpen(false)

  // Find the base on the selected planet (if any).
  const selectedBase = selectedPlanet !== null
    ? bases.find((b) => b.planetId === selectedPlanet)
    : null
  const selectedPlanetData = selectedPlanet !== null
    ? planets.find((p) => p.id === selectedPlanet)
    : null

  const handleClaim = () => {
    if (selectedPlanet === null) return
    const name = baseName.trim() || `${selectedPlanetData?.kind ?? 'Outpost'} Alpha`
    claimBase(selectedPlanet, name)
    setBaseName('')
  }

  const isOnSelectedPlanet = surfaceMode.active && surfaceMode.planetId === selectedPlanet

  return (
    <div className="base-overlay">
      <div className="base-card base-card-wide">
        <div className="base-header">
          <div>
            <h2>Military Bases</h2>
            <span className="base-location">
              {bases.length} base{bases.length !== 1 ? 's' : ''} established · Score: {score}
            </span>
          </div>
          <button className="base-close" onClick={close}>✕</button>
        </div>

        {/* ── Planet grid — shows all planets, with base status ── */}
        <div className="base-section">
          <h3>Select a Planet</h3>
          <div className="base-planet-grid">
            {planets.filter((p) => !p.destroyed).map((p) => {
              const color = p.kind === 'ice' ? '#7dd3fc'
                : p.kind === 'gas' ? '#fbbf24'
                : p.kind === 'lava' ? '#f87171'
                : '#a78bfa'
              const isSelected = selectedPlanet === p.id
              const base = bases.find((b) => b.planetId === p.id)
              return (
                <button
                  key={p.id}
                  className={`base-planet-card${isSelected ? ' selected' : ''}`}
                  onClick={() => setSelectedPlanet(p.id)}
                  style={{ borderColor: isSelected ? color : undefined }}
                >
                  <div className="base-planet-icon" style={{ background: color }} />
                  <div className="base-planet-info">
                    <span className="base-planet-name">{planetName(p.seed, p.kind)}</span>
                    <span className="base-planet-type">
                      {p.kind} · r={p.radius}
                    </span>
                    {base && (
                      <span className="base-planet-status">
                        ⬡ {base.name} · Lv {base.level} · {base.structures.length} structures
                      </span>
                    )}
                    {!base && <span className="base-planet-status unclaimed">No base</span>}
                  </div>
                </button>
              )
            })}
          </div>
        </div>

        {/* ── Selected planet detail ── */}
        {selectedPlanetData && (
          <div className="base-detail">
            {/* No base on this planet — claim it */}
            {!selectedBase && (
              <div className="base-claim-section">
                <h3>Establish Base on {planetName(selectedPlanetData.seed, selectedPlanetData.kind)}</h3>
                <input
                  type="text"
                  className="base-name-input"
                  placeholder="Base name (e.g. Fortress Delta)"
                  value={baseName}
                  onChange={(e) => setBaseName(e.target.value)}
                  maxLength={24}
                />
                <div className="base-claim-info">
                  <span>Planet type: <strong style={{ textTransform: 'capitalize' }}>{selectedPlanetData.kind}</strong></span>
                  <span>Cost: <strong>500 score</strong> (Command Center)</span>
                  <span>Your score: <strong>{score}</strong></span>
                </div>
                <button
                  className="base-claim-btn"
                  onClick={handleClaim}
                  disabled={score < 500}
                >
                  {score < 500 ? 'Need 500 score' : 'Build Command Center'}
                </button>
              </div>
            )}

            {/* Base exists — show management */}
            {selectedBase && (
              <BaseDetail
                base={selectedBase}
                score={score}
                isOnPlanet={isOnSelectedPlanet}
                planetKind={selectedPlanetData.kind}
                onBuild={(type, x, z) => buildBaseStructure(selectedBase.planetId, type, x, z)}
                onUpgrade={(structId) => upgradeBaseStructure(selectedBase.planetId, structId)}
                onRemove={(structId) => removeBaseStructure(selectedBase.planetId, structId)}
              />
            )}
          </div>
        )}

        <div className="base-footer-hint">
          Press <kbd>B</kbd> to close · Build bases on any planet · Land on a planet (L) to build structures
        </div>
      </div>
    </div>
  )
}

/** Detail view for a single base — stats, structures, build options. */
function BaseDetail({
  base,
  score,
  isOnPlanet,
  planetKind,
  onBuild,
  onUpgrade,
  onRemove,
}: {
  base: PlanetBase
  score: number
  isOnPlanet: boolean
  planetKind: string
  onBuild: (type: import('../game/base').StructureType, x: number, z: number) => void
  onUpgrade: (structureId: string) => void
  onRemove: (structureId: string) => void
}) {
  const summary = getBaseSummary(base)

  return (
    <>
      <div className="base-detail-header">
        <div>
          <h3>{base.name}</h3>
          <span className="base-location">
            {planetKind} world · Level {base.level} · {base.structures.length} structures
          </span>
        </div>
      </div>

      {/* Stats */}
      <div className="base-stats">
        <div className="base-stat">
          <span className="base-stat-label">Defense</span>
          <span className="base-stat-value">{summary.defenseRating}</span>
        </div>
        <div className="base-stat">
          <span className="base-stat-label">Power</span>
          <span className="base-stat-value">{summary.powerRating}</span>
        </div>
        <div className="base-stat">
          <span className="base-stat-label">Economy</span>
          <span className="base-stat-value">{summary.economyRating}</span>
        </div>
        <div className="base-stat">
          <span className="base-stat-label">Total HP</span>
          <span className="base-stat-value">{base.totalHp}</span>
        </div>
        <div className="base-stat">
          <span className="base-stat-label">Score</span>
          <span className="base-stat-value">{score}</span>
        </div>
      </div>

      {/* Current structures */}
      <div className="base-section">
        <h3>Structures ({base.structures.length})</h3>
        <div className="base-structures-list">
          {base.structures.map((s) => {
            const def = STRUCTURE_DEFS[s.type]
            return (
              <div key={s.id} className="base-structure-row">
                <div className="base-structure-icon" style={{ color: def.color }}>{def.icon}</div>
                <div className="base-structure-info">
                  <span className="base-structure-name">{def.name}</span>
                  <span className="base-structure-level">Lv {s.level} · {s.hp}/{s.maxHp} HP</span>
                </div>
                <div className="base-structure-actions">
                  {s.level < def.maxLevel && (
                    <button
                      className="base-action-btn upgrade"
                      onClick={() => onUpgrade(s.id)}
                      disabled={score < def.cost * (s.level + 1)}
                    >
                      Upgrade ({def.cost * (s.level + 1)})
                    </button>
                  )}
                  {s.type !== 'command' && (
                    <button
                      className="base-action-btn remove"
                      onClick={() => onRemove(s.id)}
                    >
                      Remove
                    </button>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      </div>

      {/* Build new structures */}
      <div className="base-section">
        <h3>Build New Structure</h3>
        {!isOnPlanet && (
          <p className="base-warning">
            ⚠ Land on this planet (press L near it in space) to build structures on the surface.
          </p>
        )}
        <div className="base-build-grid">
          {STRUCTURE_ORDER.map((type) => {
            const def = STRUCTURE_DEFS[type]
            const cost = getStructureCost(base, type)
            const canBuildIt = canBuild(base, type)
            const affordable = score >= cost
            const disabled = !canBuildIt || !affordable || !isOnPlanet
            const count = base.structures.filter((s) => s.type === type).length
            return (
              <button
                key={type}
                className="base-build-card"
                disabled={disabled}
                onClick={() => onBuild(type, (Math.random() - 0.5) * 60, (Math.random() - 0.5) * 60)}
              >
                <div className="base-build-icon" style={{ color: def.color }}>{def.icon}</div>
                <div className="base-build-info">
                  <span className="base-build-name">{def.name}</span>
                  <span className="base-build-desc">{def.description}</span>
                  <span className="base-build-cost">
                    {count > 0 ? `Lv ${count + 1} · ` : ''}{cost} score
                  </span>
                </div>
                {!canBuildIt && <span className="base-build-locked">Max level</span>}
                {canBuildIt && !affordable && <span className="base-build-locked">Need {cost - score} more</span>}
              </button>
            )
          })}
        </div>
      </div>
    </>
  )
}
