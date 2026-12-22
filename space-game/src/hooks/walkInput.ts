const STILL = {
  /** Thumb stick, -1..1. */
  forward: 0,
  strafe: 0,
  /** Radians to turn the view since the last frame. The controller zeroes them. */
  left: 0,
  up: 0,
  jump: false,
  /** One-shots: the controller clears them after acting. */
  dig: false,
  place: false,
  /** Fire or throw, in the ship's training drills. */
  act: false,
}

/** What the touch controls ask of a player on foot; the counterpart of `input` in flight. */
export const walkInput = { ...STILL }

export function stopWalking(): void {
  Object.assign(walkInput, STILL)
}
