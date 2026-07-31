import type { Vector3 } from 'three'
import type { ShipState } from './flight'

/**
 * Where the chase camera should aim for, in world space.
 *
 * The camera is smoothed with a first-order filter, which settles `v / k`
 * behind whatever it is chasing. Without compensation the chase distance would
 * therefore grow with speed and the ship would shrink into the distance, so the
 * target leads by exactly that amount and the lag cancels out.
 */
export function chaseTarget(state: ShipState, offset: Vector3, smoothing: number, target: Vector3): Vector3 {
  target.copy(offset).applyQuaternion(state.quaternion).add(state.position)
  if (smoothing > 0) target.addScaledVector(state.velocity, 1 / smoothing)
  return target
}
