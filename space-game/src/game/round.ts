import { ROUND_TIME } from './storeHelpers'

/** Longest step counted, so a backgrounded tab does not use up the round. */
const MAX_ROUND_STEP = 0.25

// Kept outside React so it survives the space scene unmounting during a
// landing or a visit to the ship interior.
let remaining = ROUND_TIME

export function resetRoundClock(): void {
  remaining = ROUND_TIME
}

/** Advances the clock by one frame and returns the seconds left. */
export function tickRoundClock(dt: number): number {
  remaining = Math.max(0, remaining - Math.min(dt, MAX_ROUND_STEP))
  return remaining
}
