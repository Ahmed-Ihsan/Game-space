import { Vector3, type Quaternion } from 'three'

const right = new Vector3()

/**
 * Horizontal walking direction for a first-person camera: `forward` and
 * `strafe` are -1..1 key axes, the result is a unit vector (or zero).
 *
 * Derived from the camera's right axis, which is horizontal for any roll-free
 * camera. Reading `camera.rotation.y` instead would be wrong: with three's
 * default XYZ order it is not the yaw once the player turns past 90 degrees.
 */
export function walkDirection(
  cameraQuaternion: Quaternion,
  forward: number,
  strafe: number,
  target = new Vector3(),
): Vector3 {
  right.set(1, 0, 0).applyQuaternion(cameraQuaternion)
  // up x right = the horizontal direction the camera faces.
  target.set(right.x * strafe + right.z * forward, 0, right.z * strafe - right.x * forward)
  return target.normalize()
}

/** Unit vector through the centre of the camera's view. */
export function lookDirection(cameraQuaternion: Quaternion, target = new Vector3()): Vector3 {
  return target.set(0, 0, -1).applyQuaternion(cameraQuaternion)
}
