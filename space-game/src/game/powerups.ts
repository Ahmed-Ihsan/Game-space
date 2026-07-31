import { Vector3 } from 'three'
import { WORLD_RADIUS } from './constants'

export type PowerUpType = 'shield' | 'speed' | 'rapidfire' | 'tripleShot'

export interface PowerUp {
  id: number
  type: PowerUpType
  position: Vector3
  /** Seconds remaining of the effect once collected. 0 = not active. */
  activeTime: number
  collected: boolean
}

export const POWERUP_COUNT = 12
export const POWERUP_RADIUS = 8
export const POWERUP_DURATION = 10 // seconds
export const POWERUP_COLORS: Record<PowerUpType, string> = {
  shield: '#38bdf8',
  speed: '#f59e0b',
  rapidfire: '#a78bfa',
  tripleShot: '#34d399',
}

const POWERUP_TYPES: PowerUpType[] = ['shield', 'speed', 'rapidfire', 'tripleShot']

/** Minimum distance from the origin (and the ship at spawn) for a power-up. */
const MIN_SPAWN_DISTANCE = 120

let nextId = 1

/**
 * Place `target` at a random position inside the world volume, keeping it at
 * least MIN_SPAWN_DISTANCE from the origin so a power-up never spawns on top of
 * a freshly spawned ship. Uses rejection sampling for a uniform spherical
 * spread; the fallback guarantees the distance rule.
 */
export function randomPowerUpPosition(rng: () => number, target: Vector3, worldRadius: number): void {
  const inner = worldRadius * 0.8
  for (let attempt = 0; attempt < 16; attempt += 1) {
    target.set(rng() * 2 - 1, rng() * 2 - 1, rng() * 2 - 1)
    const length = target.length()
    if (length === 0 || length > 1) continue
    target.multiplyScalar(inner)
    if (target.length() >= MIN_SPAWN_DISTANCE) return
  }

  // Fallback: a fixed point along +X at the minimum distance.
  target.set(MIN_SPAWN_DISTANCE, 0, 0)
}

/**
 * Spawn `count` power-ups at random positions within 80% of WORLD_RADIUS, each
 * assigned a random type. Ids are unique and stable across the run.
 */
export function createPowerUps(rng: () => number, count: number): PowerUp[] {
  return Array.from({ length: count }, () => {
    const position = new Vector3()
    randomPowerUpPosition(rng, position, WORLD_RADIUS)
    const type = POWERUP_TYPES[Math.floor(rng() * POWERUP_TYPES.length)]
    return {
      id: nextId++,
      type,
      position,
      activeTime: 0,
      collected: false,
    }
  })
}

/**
 * Return the ids of every power-up within `radius` of `shipPos` and mark those
 * power-ups as collected. Power-ups that are already collected are skipped, so
 * a pickup is only reported once.
 */
export function collectPowerUps(powerups: PowerUp[], shipPos: Vector3, radius: number): number[] {
  const collected: number[] = []
  const radiusSquared = radius * radius
  for (const pu of powerups) {
    if (pu.collected) continue
    if (pu.position.distanceToSquared(shipPos) <= radiusSquared) {
      pu.collected = true
      collected.push(pu.id)
    }
  }
  return collected
}

/**
 * The gameplay effect of a collected power-up of `type`. `speedBoost` is a
 * multiplier on thrust/top speed, `fireRateMult` a multiplier on fire rate.
 */
export function activeEffect(type: PowerUpType): {
  shield: boolean
  speedBoost: number
  fireRateMult: number
  tripleShot: boolean
} {
  switch (type) {
    case 'shield':
      return { shield: true, speedBoost: 1, fireRateMult: 1, tripleShot: false }
    case 'speed':
      return { shield: false, speedBoost: 1.8, fireRateMult: 1, tripleShot: false }
    case 'rapidfire':
      return { shield: false, speedBoost: 1, fireRateMult: 2.5, tripleShot: false }
    case 'tripleShot':
      return { shield: false, speedBoost: 1, fireRateMult: 1, tripleShot: true }
  }
}
