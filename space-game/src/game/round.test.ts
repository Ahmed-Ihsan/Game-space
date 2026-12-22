import { beforeEach, describe, expect, it } from 'vitest'
import { resetRoundClock, tickRoundClock } from './round'
import { ROUND_TIME } from './storeHelpers'

describe('round clock', () => {
  beforeEach(resetRoundClock)

  it.each([18, 60, 144])('loses 30 seconds in 30 seconds at %i fps', (fps) => {
    let remaining = ROUND_TIME
    for (let i = 0; i < 30 * fps; i += 1) remaining = tickRoundClock(1 / fps)
    expect(remaining).toBeCloseTo(ROUND_TIME - 30, 3)
  })

  it('stops at zero', () => {
    let remaining = ROUND_TIME
    for (let i = 0; i < ROUND_TIME * 11; i += 1) remaining = tickRoundClock(0.1)
    expect(remaining).toBe(0)
  })

  it('does not burn the round while the tab is in the background', () => {
    expect(tickRoundClock(60)).toBeGreaterThan(ROUND_TIME - 1)
  })
})
