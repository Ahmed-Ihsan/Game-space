import { useEffect, useState } from 'react'
import {
  STRUCTURE_DEFS, STRUCTURE_ORDER, canBuild, getBaseSummary, getStructureCost,
  type PlanetBase, type Structure,
} from '../game/base'
import { planetName } from '../game/planetNames'
import type { Planet } from '../game/planets'
import { useGameStore } from '../game/store'
import { PLANET_COLORS } from '../game/systemMap'
import { isBaseMenuOpen, setBaseMenuOpen, subscribeBaseMenu } from '../hooks/useInput'
import { takeControl } from '../hooks/usePointerLock'
import { isTouchDevice } from '../hooks/useTilt'
import { CloseIcon, StructureIcon } from './icons'

/** Structures land at random spots within this many blocks of the base centre. */
const BUILD_SPREAD = 60
const scatter = () => (Math.random() - 0.5) * BUILD_SPREAD

/** Claim planets and build on them. Works from space; building needs a landing. */
export function BaseManager() {
  const [open, setOpen] = useState(isBaseMenuOpen)
  useEffect(() => subscribeBaseMenu(setOpen), [])
  return open ? <BaseScreen /> : null
}

function BaseScreen() {
  const planets = useGameStore((state) => state.planets).filter((planet) => !planet.destroyed)
  const bases = useGameStore((state) => state.bases)
  const score = useGameStore((state) => state.score)
  const landedOn = useGameStore((state) => state.surfaceMode.planetId)
  const walking = useGameStore((state) => state.surfaceMode.active) && !isTouchDevice
  const nearest = useGameStore((state) => state.planetGuide.name)
  // Open on the planet the player is on, or else the one they are flying past.
  const [selectedId, setSelectedId] = useState(() => {
    const start = planets.find((p) => p.id === landedOn) ?? planets.find((p) => planetName(p.seed, p.kind) === nearest)
    return (start ?? planets[0])?.id
  })
  const planet = planets.find((p) => p.id === selectedId)
  const base = bases.find((b) => b.planetId === selectedId)
  const close = () => {
    setBaseMenuOpen(false)
    if (walking) takeControl()
  }

  return (
    <div className="bases" role="dialog" aria-label="Bases">
      <header className="bases-header">
        <h2>Bases</h2>
        <p><b>{score}</b> points to spend</p>
        <button type="button" className="btn-quiet" onClick={close}>
          <CloseIcon /> Close <kbd>B</kbd>
        </button>
      </header>
      <ul className="bases-planets" aria-label="Planets">
        {planets.map((p) => {
          const owned = bases.find((b) => b.planetId === p.id)
          return (
            <li key={p.id}>
              <button type="button" autoFocus={p.id === selectedId} aria-pressed={p.id === selectedId} onClick={() => setSelectedId(p.id)}>
                <span className="mark" style={{ background: PLANET_COLORS[p.kind] }} />
                <span>{planetName(p.seed, p.kind)}</span>
                <span className="bases-owned">{p.id === landedOn ? 'You are here' : owned ? owned.name : ''}</span>
              </button>
            </li>
          )
        })}
      </ul>
      <div className="bases-detail">
        {planet && (base
          ? <BaseDetail key={planet.id} base={base} planet={planet} score={score} landed={planet.id === landedOn} />
          : <ClaimPlanet key={planet.id} planet={planet} score={score} />)}
      </div>
    </div>
  )
}

function ClaimPlanet({ planet, score }: { planet: Planet; score: number }) {
  const claimBase = useGameStore((state) => state.claimBase)
  const [name, setName] = useState('')
  const cost = STRUCTURE_DEFS.command.cost
  const planetLabel = planetName(planet.seed, planet.kind)

  return (
    <form
      className="claim"
      onSubmit={(event) => {
        event.preventDefault()
        claimBase(planet.id, name.trim() || `${planetLabel} base`)
      }}
    >
      <h3>{planetLabel}</h3>
      <p>Nobody has claimed this {planet.kind} planet. A claim comes with a command center, and the other structures build on it.</p>
      <label htmlFor="base-name">Base name</label>
      <input id="base-name" type="text" className="text-input" maxLength={24} placeholder={`${planetLabel} base`} value={name} onChange={(event) => setName(event.target.value)} />
      <button type="submit" className="btn-solid" disabled={score < cost}>Claim for {cost} points</button>
      {score < cost && <p className="shortfall">You need {cost - score} more points. Orbs, kills and mined ore all count.</p>}
    </form>
  )
}

function BaseDetail({ base, planet, score, landed }: { base: PlanetBase; planet: Planet; score: number; landed: boolean }) {
  const build = useGameStore((state) => state.buildBaseStructure)
  const summary = getBaseSummary(base)

  return (
    <>
      <h3>{base.name}</h3>
      <dl className="facts">
        <div><dt>Level</dt><dd>{base.level}</dd></div>
        <div><dt>Defense</dt><dd>{summary.defenseRating}</dd></div>
        <div><dt>Power</dt><dd>{summary.powerRating}</dd></div>
        <div><dt>Economy</dt><dd>{summary.economyRating}</dd></div>
      </dl>

      <h4>Standing</h4>
      <ul className="structures">
        {base.structures.map((structure) => (
          <StandingStructure key={structure.id} planetId={base.planetId} structure={structure} score={score} />
        ))}
      </ul>

      <h4>Build</h4>
      {!landed && <p className="shortfall">Land on {planetName(planet.seed, planet.kind)} to build here.</p>}
      <ul className="structures">
        {STRUCTURE_ORDER.filter((type) => type !== 'command').map((type) => {
          const def = STRUCTURE_DEFS[type]
          const cost = getStructureCost(base, type)
          const full = !canBuild(base, type)
          return (
            <li key={type}>
              <span style={{ color: def.color }}><StructureIcon type={type} /></span>
              <div><b>{def.name}</b><p>{def.description}</p></div>
              <div className="structure-actions">
                <button type="button" className="btn-quiet" disabled={!landed || full || score < cost} onClick={() => build(base.planetId, type, scatter(), scatter())}>
                  {full ? 'All built' : `Build for ${cost}`}
                </button>
              </div>
            </li>
          )
        })}
      </ul>
    </>
  )
}

function StandingStructure({ planetId, structure, score }: { planetId: number; structure: Structure; score: number }) {
  const upgrade = useGameStore((state) => state.upgradeBaseStructure)
  const remove = useGameStore((state) => state.removeBaseStructure)
  const [confirming, setConfirming] = useState(false)
  const def = STRUCTURE_DEFS[structure.type]
  const cost = def.cost * (structure.level + 1)

  return (
    <li>
      <span style={{ color: def.color }}><StructureIcon type={structure.type} /></span>
      <div><b>{def.name}</b><p>Level {structure.level}, {structure.hp} of {structure.maxHp} health</p></div>
      <div className="structure-actions">
        {structure.level < def.maxLevel && (
          <button type="button" className="btn-quiet" disabled={score < cost} onClick={() => upgrade(planetId, structure.id)}>
            Upgrade for {cost}
          </button>
        )}
        {structure.type !== 'command' && (
          <button
            type="button"
            className="btn-quiet btn-danger"
            onBlur={() => setConfirming(false)}
            onClick={() => (confirming ? remove(planetId, structure.id) : setConfirming(true))}
          >
            {confirming ? 'Remove, no refund' : 'Remove'}
          </button>
        )}
      </div>
    </li>
  )
}
