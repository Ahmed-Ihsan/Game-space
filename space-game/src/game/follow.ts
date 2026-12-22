import { Quaternion, Vector3 } from 'three'
import type { ShipState } from './flight'
import type { Quat, Vec3 } from './net'

/** Past this gap the server has moved the ship on purpose, as a respawn does. */
export const SNAP_DISTANCE = 80
/** How fast the ship on screen closes the gap to the server's, in 1/s. */
const CATCH_UP = 10

const position = new Vector3()
const quaternion = new Quaternion()

/** Moves something seen in a snapshot along its course until the next one. */
export function coast(target: { position: Vec3; velocity: Vec3 }, dt: number): void {
  for (let axis = 0; axis < 3; axis += 1) target.position[axis] += target.velocity[axis] * dt
}

/** Flies the local ship to where the server's copy of it is by now. */
export function followServer(
  ship: ShipState,
  target: { position: Vec3; velocity: Vec3; quaternion: Quat; bank: number },
  dt: number,
): void {
  coast(target, dt)
  position.fromArray(target.position)
  quaternion.fromArray(target.quaternion)
  ship.velocity.fromArray(target.velocity)
  const jump = ship.position.distanceTo(position) > SNAP_DISTANCE
  const alpha = jump ? 1 : 1 - Math.exp(-CATCH_UP * dt)
  if (!jump) ship.position.addScaledVector(ship.velocity, dt)
  ship.position.lerp(position, alpha)
  ship.quaternion.slerp(quaternion, alpha)
  ship.bank += (target.bank - ship.bank) * alpha
}
