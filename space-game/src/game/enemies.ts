import { Quaternion, Vector3 } from 'three'
import { MAX_DT, WORLD_RADIUS } from './constants'
import type { ShipState } from './flight'

/** Max concurrent enemies. */
export const MAX_ENEMIES = 15
/** Seconds between spawn waves. */
export const SPAWN_INTERVAL = 8
/** Enemy thrust acceleration (base, scaled by kind speed). */
export const ENEMY_THRUST = 22
/** Enemy drag. */
export const ENEMY_DRAG = 0.4
/** Enemy turn rate in rad/s. */
export const ENEMY_TURN_RATE = 1.4
/** Damage to player energy on contact (backward-compat default). */
export const ENEMY_CONTACT_DAMAGE = 30
/** Radius for contact detection (backward-compat default). */
export const ENEMY_RADIUS = 4
/** Score awarded for destroying an enemy (backward-compat default). */
export const ENEMY_SCORE = 5

/** The fighter's speed, used as the base to scale thrust per kind. */
const FIGHTER_SPEED = 80

export type EnemyKind = 'fighter' | 'interceptor' | 'bomber'

export const ENEMY_KINDS: readonly EnemyKind[] = ['fighter', 'interceptor', 'bomber']

export const ENEMY_STATS: Record<
  EnemyKind,
  { speed: number; radius: number; hp: number; contactDamage: number; score: number }
> = {
  fighter: { speed: 80, radius: 2.5, hp: 1, contactDamage: 15, score: 10 },
  interceptor: { speed: 140, radius: 1.8, hp: 1, contactDamage: 10, score: 15 },
  bomber: { speed: 50, radius: 3.5, hp: 3, contactDamage: 25, score: 25 },
}

export interface Enemy {
  id: number
  kind: EnemyKind
  position: Vector3
  quaternion: Quaternion
  velocity: Vector3
  hp: number
  maxHp: number
}

let nextId = 1

const FORWARD = new Vector3(0, 0, -1)
const heading = new Vector3()
const toPlayer = new Vector3()
const desired = new Quaternion()

/**
 * Spawns an enemy at the world's edge, opposite the player so it has to fly in.
 */
export function createEnemy(shipPosition: Vector3, kind: EnemyKind = 'fighter'): Enemy {
  const stats = ENEMY_STATS[kind]
  // Spawn on a sphere at WORLD_RADIUS, in the direction away from the player.
  const dir =
    shipPosition.lengthSq() > 1e-6
      ? shipPosition.clone().normalize().negate()
      : new Vector3(0, 0, -1)
  // Add some randomness so they don't always come from the exact opposite point.
  const jitter = new Vector3(
    Math.random() * 0.6 - 0.3,
    Math.random() * 0.6 - 0.3,
    Math.random() * 0.6 - 0.3,
  )
  dir.add(jitter).normalize()
  return {
    id: nextId++,
    kind,
    position: dir.multiplyScalar(WORLD_RADIUS * 0.95),
    quaternion: new Quaternion(),
    velocity: new Vector3(),
    hp: stats.hp,
    maxHp: stats.hp,
  }
}

/**
 * Advances all enemies by one step. Each enemy turns toward the player and
 * thrusts forward — a simple seek AI. Mutates enemies in place.
 */
export function stepEnemies(enemies: Enemy[], ship: ShipState, dt: number): void {
  const step = Math.min(Math.max(dt, 0), MAX_DT)
  for (const enemy of enemies) {
    const stats = ENEMY_STATS[enemy.kind]
    // Desired heading: toward the player.
    toPlayer.copy(ship.position).sub(enemy.position)
    const dist = toPlayer.length()
    if (dist > 1e-6) {
      toPlayer.divideScalar(dist)
      // Build a quaternion that faces the player.
      desired.setFromUnitVectors(FORWARD, toPlayer)
      // Slerp toward it at ENEMY_TURN_RATE.
      const angle = enemy.quaternion.angleTo(desired)
      const t = Math.min(1, (ENEMY_TURN_RATE * step) / Math.max(angle, 1e-4))
      enemy.quaternion.slerp(desired, t)
    }

    // Thrust forward, scaled by the kind's speed relative to the fighter base.
    const thrust = ENEMY_THRUST * (stats.speed / FIGHTER_SPEED)
    heading.copy(FORWARD).applyQuaternion(enemy.quaternion)
    enemy.velocity.addScaledVector(heading, thrust * step)
    enemy.velocity.multiplyScalar(Math.exp(-ENEMY_DRAG * step))
    enemy.position.addScaledVector(enemy.velocity, step)
  }
}

/** True if any enemy is within its kind's radius of the ship. Returns the ids. */
export function enemiesHitShip(enemies: Enemy[], shipPosition: Vector3): number[] {
  const hits: number[] = []
  for (const enemy of enemies) {
    const r = ENEMY_STATS[enemy.kind].radius
    if (enemy.position.distanceToSquared(shipPosition) <= r * r) hits.push(enemy.id)
  }
  return hits
}

/** Removes enemies by id, in place. */
export function removeEnemies(enemies: Enemy[], ids: readonly number[]): Enemy[] {
  if (ids.length === 0) return enemies
  const dead = new Set(ids)
  for (let i = enemies.length - 1; i >= 0; i -= 1) {
    if (dead.has(enemies[i].id)) enemies.splice(i, 1)
  }
  return enemies
}
