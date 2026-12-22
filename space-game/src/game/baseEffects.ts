import { Vector3 } from 'three'
import type { PlanetBase, StructureType } from './base'
import type { Enemy } from './enemies'
import type { Planet } from './planets'
import { PLAYER_MAX_HP } from './player'
import { BASE_GUNS, createProjectile, SHOT_SPEED, type Projectile } from './weapons'

/** Height above a planet within which its base helps the ship. */
export const BASE_RANGE = 150
/** Height a level 1 turret reaches, and what each further level adds. */
const TURRET_RANGE = 200
const TURRET_RANGE_PER_LEVEL = 80
const DEFENDER_RANGE = 220
const RADAR_RANGE_PER_LEVEL = 500
/** Seconds between two shots of one gun. */
const GUN_INTERVAL = 1.5
/** Base guns stop here, so the pilot can always fire too. */
export const MAX_BASE_SHOTS = 12
/** Defenders circle this far above the surface, one lap in about 25 seconds. */
const PATROL_HEIGHT = 25
const PATROL_RATE = 0.25

/** Total levels of one kind of structure on a base. */
export function structureLevels(base: PlanetBase | undefined, type: StructureType): number {
  return base?.structures.reduce((sum, s) => sum + (s.type === type ? s.level : 0), 0) ?? 0
}

/** Every base whose planet is still there, with that planet. */
function standing(bases: readonly PlanetBase[], planets: readonly Planet[]) {
  return bases.flatMap((base) => {
    const planet = planets.find((p) => p.id === base.planetId && !p.destroyed)
    return planet ? [{ base, planet }] : []
  })
}

/** Levels of one kind of structure on the bases close to `position`. */
export function nearbyLevels(
  bases: readonly PlanetBase[], planets: readonly Planet[], position: Vector3, type: StructureType,
): number {
  return standing(bases, planets).reduce(
    (sum, { base, planet }) =>
      planet.position.distanceTo(position) <= planet.radius + BASE_RANGE ? sum + structureLevels(base, type) : sum,
    0,
  )
}

/** Reactor: energy recharges half as fast again per level. */
export const energyRate = (levels: number) => 1 + 0.5 * levels

/** Shield generator: the part of a hit that still reaches the hull. */
export const damageShare = (levels: number) => Math.max(0.25, 1 - 0.25 * levels)

/** Hangar: hull points mended by landing. */
export const hangarRepair = (levels: number) => Math.round((Math.min(3, levels) / 3) * PLAYER_MAX_HP)

/** Radar: the enemy nearest to the ship among those a radar can see. */
export function radarContact(
  bases: readonly PlanetBase[], planets: readonly Planet[], enemies: readonly Enemy[], shipPosition: Vector3,
): Enemy | null {
  const radars = standing(bases, planets)
    .map(({ base, planet }) => ({ planet, range: structureLevels(base, 'radar') * RADAR_RANGE_PER_LEVEL }))
    .filter(({ range }) => range > 0)
  const seen = enemies.filter((enemy) =>
    radars.some(({ planet, range }) => planet.position.distanceTo(enemy.position) <= planet.radius + range),
  )
  return nearest(seen, shipPosition)
}

function nearest(enemies: readonly Enemy[], position: Vector3): Enemy | null {
  let found: Enemy | null = null
  let best = Infinity
  for (const enemy of enemies) {
    const distance = enemy.position.distanceToSquared(position)
    if (distance < best) {
      best = distance
      found = enemy
    }
  }
  return found
}

/** Where the barracks' defender ships are at `time`: one per level. */
export function defenderPositions(bases: readonly PlanetBase[], planets: readonly Planet[], time: number): Vector3[] {
  return standing(bases, planets).flatMap(({ base, planet }) => {
    const count = structureLevels(base, 'barracks')
    return Array.from({ length: count }, (_, i) => {
      const angle = time * PATROL_RATE + (i / count) * Math.PI * 2
      const radius = planet.radius + PATROL_HEIGHT
      return new Vector3(Math.cos(angle) * radius, Math.sin(angle * 2) * 8, Math.sin(angle) * radius).add(planet.position)
    })
  })
}

/** Direction that meets a target moving at a steady speed. */
function leadAim(from: Vector3, enemy: Enemy): Vector3 {
  const aim = enemy.position.clone()
  for (let i = 0; i < 3; i += 1) {
    const flightTime = aim.distanceTo(from) / SHOT_SPEED
    aim.copy(enemy.position).addScaledVector(enemy.velocity, flightTime)
  }
  return aim.sub(from).normalize()
}

export interface GunRange {
  bases: readonly PlanetBase[]
  planets: readonly Planet[]
  enemies: readonly Enemy[]
  /** Shots in flight; new ones are added here. */
  projectiles: Projectile[]
  /** Seconds until each gun can fire again. */
  cooldowns: Map<string, number>
  time: number
}

/** Turrets and defenders fire at enemies in range. Returns true if any did. */
export function stepBaseGuns({ bases, planets, enemies, projectiles, cooldowns, time }: GunRange, dt: number): boolean {
  let fired = false
  let inFlight = projectiles.reduce((n, shot) => n + (shot.ownerId === BASE_GUNS ? 1 : 0), 0)

  /** `from` is null for a turret, which fires from the side facing its target. */
  const shoot = (gun: string, planet: Planet, from: Vector3 | null, range: number) => {
    const wait = Math.max(0, (cooldowns.get(gun) ?? 0) - dt)
    cooldowns.set(gun, wait)
    if (wait > 0 || inFlight >= MAX_BASE_SHOTS) return
    const target = nearest(enemies, from ?? planet.position)
    if (!target || target.position.distanceTo(from ?? planet.position) > range) return
    const muzzle = from ?? planet.position.clone().addScaledVector(
      target.position.clone().sub(planet.position).normalize(), planet.radius + 2,
    )
    const aim = leadAim(muzzle, target)
    if (crosses(muzzle, aim, target.position.distanceTo(muzzle), planet)) return
    const shot = createProjectile(muzzle, aim, projectiles, BASE_GUNS)
    if (!shot) return
    projectiles.push(shot)
    inFlight += 1
    fired = true
    cooldowns.set(gun, GUN_INTERVAL)
  }

  for (const { base, planet } of standing(bases, planets)) {
    for (const s of base.structures) {
      if (s.type !== 'turret') continue
      shoot(s.id, planet, null, planet.radius + TURRET_RANGE + TURRET_RANGE_PER_LEVEL * (s.level - 1))
    }
    defenderPositions([base], planets, time).forEach((position, i) => {
      shoot(`${base.planetId}-defender-${i}`, planet, position, DEFENDER_RANGE)
    })
  }
  return fired
}

/** Whether a shot would hit the planet it is defending. */
function crosses(from: Vector3, aim: Vector3, length: number, planet: Planet): boolean {
  const along = planet.position.clone().sub(from).dot(aim)
  if (along <= 0 || along >= length) return false
  return from.clone().addScaledVector(aim, along).distanceTo(planet.position) < planet.radius
}

/** Seconds of flight so far. The game loop runs it, and defenders are placed by it. */
export const patrolClock = { time: 0 }
