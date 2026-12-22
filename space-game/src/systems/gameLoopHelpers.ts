/**
 * Helper functions extracted from GameLoop.tsx to reduce the god-file size.
 *
 * These are pure functions that take state as parameters — they don't touch
 * React or the store directly. The GameLoop component calls them from its
 * useFrame callback and applies the results to the store.
 */

import { Vector3 } from 'three'
import type { ShipState } from '../game/flight'
import type { Projectile } from '../game/weapons'
import { projectileHits, removeProjectiles } from '../game/weapons'

/**
 * Magic numbers extracted from GameLoop — now named constants.
 */
export const SPEED_BOOST_FORCE = 30
export const SLINGSHOT_SCALE = 0.5
export const DOCKING_ENERGY_RATE = 15
/** How near a planet its world starts being built: about three seconds away at full speed. */
export const APPROACH = 300
export const DOCKING_POWERUP_CHANCE = 0.5
export const TRIPLE_SHOT_ANGLE = 0.15
export const RESPAWN_TIME = 3
export const RESPAWN_RADIUS = 1400 * 0.8
export const BLACKHOLE_GRAVITY_SCALE = 0.02
export const PLANET_DESTROY_SCORE = 20
export const BOSS_DESTROY_SCORE = 100
export const SHIP_COLLISION_RADIUS = 3

/**
 * Result of a projectile hit check against a set of targets.
 */
export interface HitResult {
  /** IDs of targets that were hit (killed/collected). */
  killedIds: number[]
  /** IDs of projectiles that hit something (to be removed). */
  shotIds: number[]
}

/**
 * Generic projectile-vs-target hit detection.
 * Replaces the 3 duplicated loops in GameLoop (orbs, enemies, asteroids).
 *
 * @param projectiles The active projectiles array (mutated to remove hits).
 * @param targets The targets to check against.
 * @param getPos Function to get a target's position.
 * @param getRadius Function to get a target's hit radius.
 * @param onHit Called for each hit with the target and number of hits.
 * @returns HitResult with killed IDs and shot IDs.
 */
export function checkProjectileHits<T>(
  projectiles: Projectile[],
  targets: T[],
  getPos: (t: T) => Vector3,
  getRadius: (t: T) => number,
  onHit: (target: T, hitCount: number) => boolean, // returns true if killed
): HitResult {
  const killedIds: number[] = []
  const shotIds: number[] = []

  for (const target of targets) {
    const hits = projectileHits(projectiles, getPos(target), getRadius(target))
    if (hits.length === 0) continue
    const killed = onHit(target, hits.length)
    if (killed) killedIds.push((target as unknown as { id: number }).id)
    for (const id of hits) shotIds.push(id)
  }

  return { killedIds, shotIds }
}

/**
 * Apply hit results: remove killed targets' projectiles and return
 * whether any hits occurred (for audio/store sync).
 */
export function applyHits(
  projectiles: Projectile[],
  result: HitResult,
): boolean {
  if (result.shotIds.length > 0) {
    removeProjectiles(projectiles, result.shotIds)
    return true
  }
  return false
}

/**
 * Shared death handler — called when HP reaches 0 from any source.
 * Returns the new state values for the caller to apply.
 */
export function createDeathState() {
  return {
    alive: false,
    hp: 0,
    livesDelta: -1,
    respawnTimer: RESPAWN_TIME,
    comboReset: true,
  }
}

/**
 * Compute a respawn position at a random edge of the world.
 */
export function respawnPosition(): Vector3 {
  const angle = Math.random() * Math.PI * 2
  return new Vector3(
    Math.cos(angle) * RESPAWN_RADIUS,
    0,
    Math.sin(angle) * RESPAWN_RADIUS,
  )
}

/**
 * Which side of the ship a hit came from, in degrees: 0 is ahead, 90 is right.
 */
export function damageDirection(source: Vector3, ship: Pick<ShipState, 'position' | 'quaternion'>): number {
  const dir = source.clone().sub(ship.position).applyQuaternion(ship.quaternion.clone().invert())
  return Math.atan2(dir.x, -dir.z) * (180 / Math.PI)
}
