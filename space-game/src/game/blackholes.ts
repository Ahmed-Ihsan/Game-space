import { Vector3 } from 'three'
import { WORLD_RADIUS } from './constants'

export interface BlackHole {
  id: number
  position: Vector3
  radius: number // event horizon radius
  pullRadius: number // gravity influence radius
  strength: number // gravitational pull strength
}

export const BLACKHOLE_COUNT = 3
export const BLACKHOLE_PULL_STRENGTH = 800

/** Minimum event-horizon radius. */
const MIN_RADIUS = 8
/** Maximum event-horizon radius. */
const MAX_RADIUS = 15
/** pullRadius is radius * this factor. */
const PULL_RADIUS_FACTOR = 12
/** Black holes spawn within this fraction of WORLD_RADIUS. */
const SPAWN_FRACTION = 0.6
/** Softening as a fraction of radius, kills the singularity at the core. */
const SOFTENING_FACTOR = 0.5

let nextId = 1

/**
 * Sample a point uniformly inside a ball of `radius`, writing into `target`.
 * Rejection sampling on the unit cube keeps the distribution isotropic.
 */
function randomInBall(rng: () => number, radius: number, target: Vector3): Vector3 {
  for (let i = 0; i < 16; i += 1) {
    target.set(rng() * 2 - 1, rng() * 2 - 1, rng() * 2 - 1)
    const length = target.length()
    if (length > 1e-6 && length <= 1) return target.multiplyScalar(radius)
  }
  return target.set(radius, 0, 0)
}

/**
 * Spawns `count` black holes at random positions within 60% of WORLD_RADIUS.
 * Each gets an event-horizon radius in [8, 15], a pull radius of radius * 12,
 * and the shared gravitational pull strength. Ids are unique and ascending.
 */
export function createBlackHoles(rng: () => number, count: number): BlackHole[] {
  const blackHoles: BlackHole[] = []
  const candidate = new Vector3()
  const spawnRadius = WORLD_RADIUS * SPAWN_FRACTION
  for (let i = 0; i < count; i += 1) {
    randomInBall(rng, spawnRadius, candidate)
    const radius = MIN_RADIUS + rng() * (MAX_RADIUS - MIN_RADIUS)
    blackHoles.push({
      id: nextId,
      position: candidate.clone(),
      radius,
      pullRadius: radius * PULL_RADIUS_FACTOR,
      strength: BLACKHOLE_PULL_STRENGTH,
    })
    nextId += 1
  }
  return blackHoles
}

const toBody = new Vector3()

/**
 * Sums gravitational acceleration on a body at `pos` from every black hole,
 * writing the result into `target` (or a fresh Vector3) and returning it.
 * Inverse-square law with softening inside `pullRadius`; zero contribution
 * outside. Pull direction is toward the black hole. Softening keeps the
 * acceleration finite even at the centre so a close pass cannot produce NaNs.
 */
export function blackHoleGravity(
  blackHoles: BlackHole[],
  pos: Vector3,
  target: Vector3 = new Vector3(),
): Vector3 {
  target.set(0, 0, 0)
  for (const bh of blackHoles) {
    toBody.copy(bh.position).sub(pos)
    const distSq = toBody.lengthSq()
    const dist = Math.sqrt(distSq)
    // Outside the influence radius: no pull at all.
    if (dist > bh.pullRadius) continue
    const softening = bh.radius * SOFTENING_FACTOR
    const denom = distSq + softening * softening
    if (denom <= 1e-6) continue
    // a = strength / (r^2 + soft^2), directed from pos toward the black hole.
    const accel = bh.strength / denom
    const invDist = dist > 1e-6 ? 1 / dist : 0
    target.addScaledVector(toBody, accel * invDist)
  }
  return target
}

/**
 * Returns true if `pos` is inside any black hole's event horizon (its
 * `radius`). Crossing the horizon is the point of no return.
 */
export function blackHoleCollision(blackHoles: BlackHole[], pos: Vector3): boolean {
  for (const bh of blackHoles) {
    const r = bh.radius
    if (bh.position.distanceToSquared(pos) <= r * r) return true
  }
  return false
}
