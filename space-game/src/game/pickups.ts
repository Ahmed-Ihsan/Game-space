import { Vector3 } from 'three'
import { MIN_SPAWN_DISTANCE, ORB_COUNT, ORB_NEAR_PLANET_CHANCE, SPAWN_RADIUS } from './constants'
import { isInsideAnyPlanet, randomOrbNearPlanet, type Planet } from './planets'
import type { Rng } from './rng'

export interface Orb {
  id: number
  position: Vector3
  /** Offsets the pulse animation so orbs do not blink in unison. */
  phase: number
}

const SAMPLE_ATTEMPTS = 16

/**
 * A point inside the play volume but at least MIN_SPAWN_DISTANCE from the ship.
 * When planets are supplied, a fraction of orbs spawn on the shell around a
 * random planet (the "spawn zone" landmark behaviour); the rest spread through
 * open space. Either way the result stays out of every planet body and at least
 * MIN_SPAWN_DISTANCE from the ship. Rejection sampling gives a uniform spread;
 * the fallback guarantees the distance rule even in the unlikely case every
 * sample lands too close.
 */
export function randomOrbPosition(
  rng: Rng,
  shipPosition: Vector3,
  target = new Vector3(),
  planets: readonly Planet[] = [],
): Vector3 {
  for (let attempt = 0; attempt < SAMPLE_ATTEMPTS; attempt += 1) {
    if (planets.length > 0 && rng() < ORB_NEAR_PLANET_CHANCE) {
      randomOrbNearPlanet(rng, planets, target)
    } else {
      target.set(rng() * 2 - 1, rng() * 2 - 1, rng() * 2 - 1)
      const length = target.length()
      if (length === 0 || length > 1) continue
      target.multiplyScalar(SPAWN_RADIUS)
    }
    if (isInsideAnyPlanet(planets, target, 4)) continue
    if (target.length() > SPAWN_RADIUS) continue
    if (target.distanceTo(shipPosition) >= MIN_SPAWN_DISTANCE) return target
  }

  // Fallback: step from the ship toward the origin, which is always in bounds.
  const shipDistance = shipPosition.length()
  if (shipDistance > 1e-6) {
    target.copy(shipPosition).divideScalar(shipDistance)
  } else {
    target.set(1, 0, 0)
  }
  return target.multiplyScalar(-MIN_SPAWN_DISTANCE * 1.05).add(shipPosition)
}

export function createOrbs(
  rng: Rng,
  shipPosition: Vector3,
  count = ORB_COUNT,
  planets: readonly Planet[] = [],
): Orb[] {
  return Array.from({ length: count }, (_, id) => ({
    id,
    position: randomOrbPosition(rng, shipPosition, new Vector3(), planets),
    phase: rng() * Math.PI * 2,
  }))
}

/** Ids of every orb within `radius` of the ship. Does not mutate the orbs. */
export function collectPickups(orbs: readonly Orb[], shipPosition: Vector3, radius: number): number[] {
  const collected: number[] = []
  const radiusSquared = radius * radius
  for (const orb of orbs) {
    if (orb.position.distanceToSquared(shipPosition) <= radiusSquared) collected.push(orb.id)
  }
  return collected
}
