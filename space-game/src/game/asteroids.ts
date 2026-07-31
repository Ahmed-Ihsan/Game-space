import { Vector3 } from 'three'
import { WORLD_RADIUS } from './constants'

export interface Asteroid {
  id: number
  position: Vector3
  velocity: Vector3
  radius: number
  rotation: Vector3 // rotation axis
  spin: number // rad/s
  hp: number
}

export const ASTEROID_COUNT = 40
export const ASTEROID_MIN_RADIUS = 3
export const ASTEROID_MAX_RADIUS = 12
export const ASTEROID_DAMAGE = 15 // damage to ship on collision
export const ASTEROID_SCORE = 3

let nextId = 1

/**
 * Sample a uniformly-distributed point inside a sphere of the given radius.
 * Uses the cube-root trick so points don't clump toward the centre.
 */
function randomInSphere(rng: () => number, radius: number, out: Vector3): Vector3 {
  // Direction: normalize a random gaussian-ish vector via three uniform draws.
  let x = rng() * 2 - 1
  let y = rng() * 2 - 1
  let z = rng() * 2 - 1
  let len = Math.sqrt(x * x + y * y + z * z)
  if (len < 1e-6) {
    x = 1
    y = 0
    z = 0
    len = 1
  }
  const r = radius * Math.cbrt(rng())
  return out.set((x / len) * r, (y / len) * r, (z / len) * r)
}

/**
 * Spawns `count` asteroids at random positions within 90% of WORLD_RADIUS,
 * with slow drift velocities (2-8 u/s), random sizes, and random rotation axes.
 */
export function createAsteroids(rng: () => number, count: number): Asteroid[] {
  const asteroids: Asteroid[] = []
  const spawnRadius = WORLD_RADIUS * 0.9
  for (let i = 0; i < count; i += 1) {
    const position = randomInSphere(rng, spawnRadius, new Vector3())
    const velocity = randomInSphere(rng, 1, new Vector3()).normalize().multiplyScalar(2 + rng() * 6)
    const radius =
      ASTEROID_MIN_RADIUS + rng() * (ASTEROID_MAX_RADIUS - ASTEROID_MIN_RADIUS)
    const rotation = randomInSphere(rng, 1, new Vector3()).normalize()
    const spin = rng() * 2 - 1 // -1..1 rad/s
    asteroids.push({
      id: nextId++,
      position,
      velocity,
      radius,
      rotation,
      spin,
      hp: Math.max(1, Math.round(radius)),
    })
  }
  return asteroids
}

/**
 * Advances all asteroids by one step. Moves each by velocity*dt and wraps any
 * component that leaves the cubic play volume back to the opposite side, so the
 * field keeps drifting forever without leaking into empty space. Mutates in
 * place.
 */
export function stepAsteroids(asteroids: Asteroid[], dt: number): void {
  if (dt <= 0) return
  const limit = WORLD_RADIUS
  const span = limit * 2
  for (const a of asteroids) {
    a.position.addScaledVector(a.velocity, dt)
    // Component-wise wrap: anything past +limit re-enters at -limit and vice
    // versa. Keeps asteroids inside the cube of side 2*WORLD_RADIUS.
    if (a.position.x > limit) a.position.x -= span
    else if (a.position.x < -limit) a.position.x += span
    if (a.position.y > limit) a.position.y -= span
    else if (a.position.y < -limit) a.position.y += span
    if (a.position.z > limit) a.position.z -= span
    else if (a.position.z < -limit) a.position.z += span
  }
}

/**
 * Returns the ids of asteroids whose centre is within (asteroid.radius +
 * shipRadius) of shipPos, i.e. overlapping the ship's collision sphere.
 */
export function asteroidShipCollisions(
  asteroids: Asteroid[],
  shipPos: Vector3,
  shipRadius: number,
): number[] {
  const hits: number[] = []
  for (const a of asteroids) {
    const reach = a.radius + shipRadius
    if (a.position.distanceToSquared(shipPos) <= reach * reach) hits.push(a.id)
  }
  return hits
}

/**
 * Removes asteroids by id, in place. Returns the same array for convenience.
 */
export function removeAsteroids(asteroids: Asteroid[], ids: readonly number[]): Asteroid[] {
  if (ids.length === 0) return asteroids
  const dead = new Set(ids)
  for (let i = asteroids.length - 1; i >= 0; i -= 1) {
    if (dead.has(asteroids[i].id)) asteroids.splice(i, 1)
  }
  return asteroids
}
