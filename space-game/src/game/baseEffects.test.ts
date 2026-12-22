import { Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { buildStructure, createBase, upgradeStructure, type PlanetBase, type StructureType } from './base'
import {
  BASE_RANGE, MAX_BASE_SHOTS, damageShare, defenderPositions, energyRate, hangarRepair, nearbyLevels, radarContact, stepBaseGuns,
} from './baseEffects'
import { createEnemy } from './enemies'
import { PLAYER_MAX_HP } from './player'
import { createPlanets } from './planets'
import { createRng } from './rng'
import { BASE_GUNS, type Projectile } from './weapons'

const planets = createPlanets(createRng(5))
const planet = planets[7]

function baseWith(...types: StructureType[]): PlanetBase {
  return types.reduce((base, type) => buildStructure(base, type, 0, 0), createBase(planet.id, 'Home'))
}

/** A point `height` above the planet's surface, away from the sun. */
function above(height: number) {
  return planet.position.clone().add(planet.position.clone().normalize().multiplyScalar(planet.radius + height))
}

function enemyAt(position: Vector3) {
  const enemy = createEnemy(new Vector3())
  enemy.position.copy(position)
  return enemy
}

function shootFor(seconds: number, bases: PlanetBase[], enemies: ReturnType<typeof enemyAt>[], shots: Projectile[] = []) {
  const cooldowns = new Map<string, number>()
  for (let t = 0; t < seconds; t += 0.05) stepBaseGuns({ bases, planets, enemies, projectiles: shots, cooldowns, time: t }, 0.05)
  return shots
}

describe('nearbyLevels', () => {
  it('adds up the levels of one kind of structure while the ship is close', () => {
    let base = baseWith('reactor', 'reactor', 'turret')
    base = upgradeStructure(base, base.structures[1].id)
    expect(nearbyLevels([base], planets, above(BASE_RANGE - 5), 'reactor')).toBe(3)
    expect(nearbyLevels([base], planets, above(BASE_RANGE + 5), 'reactor')).toBe(0)
  })

  it('counts nothing on a destroyed planet', () => {
    const ruined = planets.map((p) => ({ ...p, destroyed: true }))
    expect(nearbyLevels([baseWith('reactor')], ruined, above(5), 'reactor')).toBe(0)
  })
})

describe('structure effects', () => {
  it('recharges energy faster per reactor level', () => {
    expect(energyRate(0)).toBe(1)
    expect(energyRate(2)).toBe(2)
  })

  it('lets a shield take part of the damage, never all of it', () => {
    expect(damageShare(0)).toBe(1)
    expect(damageShare(1)).toBe(0.75)
    expect(damageShare(9)).toBe(0.25)
  })

  it('mends a third of the hull per hangar level', () => {
    expect(hangarRepair(0)).toBe(0)
    expect(hangarRepair(3)).toBe(PLAYER_MAX_HP)
    expect(hangarRepair(6)).toBe(PLAYER_MAX_HP)
  })
})

describe('radarContact', () => {
  it('finds the enemy nearest to the ship within reach of the radar', () => {
    const near = enemyAt(above(100))
    const far = enemyAt(above(300))
    expect(radarContact([baseWith('radar')], planets, [far, near], above(20))).toBe(near)
  })

  it('finds nothing without a radar', () => {
    expect(radarContact([baseWith('turret')], planets, [enemyAt(above(50))], above(20))).toBeNull()
  })
})

describe('stepBaseGuns', () => {
  it('has a turret hit an enemy flying past', () => {
    const enemy = enemyAt(above(120))
    enemy.velocity.set(0, 40, 0)
    const shots = shootFor(0.1, [baseWith('turret')], [enemy])
    expect(shots).toHaveLength(1)
    expect(shots[0].ownerId).toBe(BASE_GUNS)
    let closest = Infinity
    for (let t = 0; t < 1.5; t += 0.01) {
      shots[0].position.addScaledVector(shots[0].velocity, 0.01)
      enemy.position.addScaledVector(enemy.velocity, 0.01)
      closest = Math.min(closest, shots[0].position.distanceTo(enemy.position))
    }
    expect(closest).toBeLessThan(2.5)
  })

  it('holds fire while enemies are out of range', () => {
    expect(shootFor(2, [baseWith('turret', 'barracks')], [enemyAt(above(700))])).toHaveLength(0)
  })

  it('leaves room under the projectile cap for the pilot', () => {
    const base = baseWith('turret', 'turret', 'turret', 'barracks', 'barracks')
    expect(shootFor(30, [base], [enemyAt(above(80))])).toHaveLength(MAX_BASE_SHOTS)
  })
})

describe('defenderPositions', () => {
  it('keeps one defender per barracks level circling above the surface', () => {
    const base = upgradeStructure(baseWith('barracks'), baseWith('barracks').structures[1].id)
    const count = base.structures.reduce((n, s) => n + (s.type === 'barracks' ? s.level : 0), 0)
    const now = defenderPositions([base], planets, 0)
    const later = defenderPositions([base], planets, 5)
    expect(now).toHaveLength(count)
    for (const position of now) expect(position.distanceTo(planet.position)).toBeGreaterThan(planet.radius + 10)
    expect(now[0].distanceTo(later[0])).toBeGreaterThan(5)
  })
})
