import { POINTER_DEAD_ZONE } from './constants'

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))

/** Rescales past the dead zone so control stays continuous at its edge. */
function applyDeadZone(value: number, deadZone: number): number {
  const magnitude = Math.abs(value)
  if (magnitude <= deadZone) return 0
  return Math.sign(value) * ((magnitude - deadZone) / (1 - deadZone))
}

/**
 * Turns a viewport pointer position into steering input in -1..1, where y is
 * positive toward the top of the screen. A resting cursor near the centre gives
 * exactly zero, so the ship holds its heading.
 */
export function normalizePointer(
  clientX: number,
  clientY: number,
  width: number,
  height: number,
  deadZone: number = POINTER_DEAD_ZONE,
): { x: number; y: number } {
  if (width <= 0 || height <= 0) return { x: 0, y: 0 }
  const x = clamp((clientX / width) * 2 - 1, -1, 1)
  const y = clamp(-((clientY / height) * 2 - 1), -1, 1)
  return { x: applyDeadZone(x, deadZone), y: applyDeadZone(y, deadZone) }
}

/** A thumb's offset from the middle of its stick, in pixels, as -1..1 (y is +1 forward). */
export function stickAxes(dx: number, dy: number, radius: number, deadZone = 0.2): { x: number; y: number } {
  const length = Math.hypot(dx, dy)
  const reach = applyDeadZone(clamp(length / radius, 0, 1), deadZone)
  if (reach === 0) return { x: 0, y: 0 }
  return { x: (dx / length) * reach, y: (-dy / length) * reach }
}

/**
 * Converts calibrated device-tilt angles (degrees) into the same -1..1 pointer
 * space. `gamma` is left/right tilt and maps to yaw (x); `beta` is front/back
 * tilt and maps to pitch (y). A `maxTilt` of 45 means tipping the phone 45
 * degrees in any direction reaches full deflection.
 */
export function normalizeTilt(
  beta: number,
  gamma: number,
  maxTilt = 45,
  deadZone = 0.12,
): { x: number; y: number } {
  const x = clamp(gamma / maxTilt, -1, 1)
  const y = clamp(beta / maxTilt, -1, 1)
  return { x: applyDeadZone(x, deadZone), y: applyDeadZone(y, deadZone) }
}
