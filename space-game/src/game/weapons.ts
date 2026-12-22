import { Line3, Vector3 } from 'three'

/** Damage dealt by a single projectile impact. */
export const SHOT_DAMAGE = 25
/** `ownerId` of shots no pilot fired. Pilots have ids from 0 up. */
export const HOSTILE = -1
export const BASE_GUNS = -2
/** The pilot's own id in solo play. */
export const SOLO_PILOT = 0
/** Muzzle velocity in units/s. */
export const SHOT_SPEED = 220
/** Seconds before an unhit projectile despawns. */
export const SHOT_LIFETIME = 2.5
/** Hard cap so a spamming player cannot flood the scene. */
export const MAX_PROJECTILES = 30

export interface Projectile {
  id: number
  position: Vector3
  /** Where it was before the last step, so fast shots cannot skip over a target. */
  previous?: Vector3
  /** Normalised travel direction. */
  velocity: Vector3
  /** Seconds remaining before despawn. */
  life: number
  /** Player id that fired this projectile, or HOSTILE or BASE_GUNS. */
  ownerId: number
}

let nextId = 1

const path = new Line3()
const closest = new Vector3()

/**
 * Spawns a projectile from `origin` travelling along `direction` (normalised
 * in place). Returns null if the cap has been reached. `ownerId` tracks who
 * fired it, which decides what it can hit and who scores.
 */
export function createProjectile(
  origin: Vector3,
  direction: Vector3,
  existing: readonly Projectile[],
  ownerId = HOSTILE,
): Projectile | null {
  if (existing.length >= MAX_PROJECTILES) return null
  const dir = direction.lengthSq() > 1e-6 ? direction.clone().normalize() : new Vector3(0, 0, -1)
  return {
    id: nextId++,
    position: origin.clone(),
    velocity: dir.multiplyScalar(SHOT_SPEED),
    life: SHOT_LIFETIME,
    ownerId,
  }
}

/**
 * Advances every projectile by `dt`, decrementing life. Returns the ids of
 * projectiles that expired this step (so the caller can remove them). Mutates
 * positions in place; does not remove dead entries from the array.
 */
export function stepProjectiles(
  projectiles: Projectile[],
  dt: number,
): number[] {
  const expired: number[] = []
  for (const p of projectiles) {
    p.life -= dt
    if (p.life <= 0) {
      expired.push(p.id)
      continue
    }
    p.previous = (p.previous ?? new Vector3()).copy(p.position)
    p.position.addScaledVector(p.velocity, dt)
  }
  return expired
}

/** Removes projectiles by id, in place. Returns the filtered array. */
export function removeProjectiles(projectiles: Projectile[], ids: readonly number[]): Projectile[] {
  if (ids.length === 0) return projectiles
  const dead = new Set(ids)
  for (let i = projectiles.length - 1; i >= 0; i -= 1) {
    if (dead.has(projectiles[i].id)) projectiles.splice(i, 1)
  }
  return projectiles
}

/**
 * Finds projectiles whose path during the last step came within `radius` of
 * `target`. Returns their ids. Used for hit detection against orbs, enemies,
 * and planets.
 */
export function projectileHits(
  projectiles: readonly Projectile[],
  target: Vector3,
  radius: number,
): number[] {
  const hits: number[] = []
  const rSq = radius * radius
  for (const p of projectiles) {
    path.set(p.previous ?? p.position, p.position)
    path.closestPointToPoint(target, true, closest)
    if (closest.distanceToSquared(target) <= rSq) hits.push(p.id)
  }
  return hits
}
