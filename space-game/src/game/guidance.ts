import type { Vector3 } from 'three'
import type { Orb } from './pickups'
import type { Planet } from './planets'

/** The orb the player should chase, or null if there are none. */
export function nearestOrb(orbs: readonly Orb[], shipPosition: Vector3): Orb | null {
  let closest: Orb | null = null
  let closestDistance = Infinity
  for (const orb of orbs) {
    const distance = orb.position.distanceToSquared(shipPosition)
    if (distance < closestDistance) {
      closestDistance = distance
      closest = orb
    }
  }
  return closest
}

/** The nearest non-destroyed planet to the ship, or null if none exist. */
export function nearestPlanet(planets: readonly Planet[], shipPosition: Vector3): Planet | null {
  let closest: Planet | null = null
  let closestDistance = Infinity
  for (const planet of planets) {
    if (planet.destroyed) continue
    const distance = planet.position.distanceToSquared(shipPosition)
    if (distance < closestDistance) {
      closestDistance = distance
      closest = planet
    }
  }
  return closest
}

/**
 * Screen-space direction of a target as a CSS rotation in degrees: 0 points
 * straight up and the angle grows clockwise. `x` and `y` are the target's
 * offsets in camera space, with y positive upward.
 */
export function guideAngle(x: number, y: number): number {
  if (x === 0 && y === 0) return 0
  return (Math.atan2(x, y) * 180) / Math.PI
}

/**
 * How far off the nose a target sits, as a fraction of a half turn: 0 is dead
 * ahead, 0.5 is straight out to the side, 1 is directly behind. Camera space,
 * where forward is -Z. Drives the lock-on indicator.
 */
export function guideOffset(x: number, y: number, z: number): number {
  const lateral = Math.hypot(x, y)
  if (lateral === 0 && z === 0) return 0
  return Math.atan2(lateral, -z) / Math.PI
}
