import { describe, expect, it } from 'vitest'
import { wrapAround } from './space'

describe('wrapAround', () => {
  it('leaves a value that is already inside the box alone', () => {
    expect(wrapAround(5, 0, 100)).toBe(5)
    expect(wrapAround(-49, 0, 100)).toBe(-49)
  })

  it('wraps a value that fell behind the box to the far side', () => {
    // 60 is 10 past the +50 edge, so it reappears 10 past the -50 edge.
    expect(wrapAround(60, 0, 100)).toBeCloseTo(-40, 10)
    expect(wrapAround(-60, 0, 100)).toBeCloseTo(40, 10)
  })

  it('wraps relative to a moving centre', () => {
    expect(wrapAround(0, 1000, 100)).toBeCloseTo(1000, 10)
    expect(wrapAround(1060, 1000, 100)).toBeCloseTo(960, 10)
  })

  it('keeps the result within half a box of the centre however far off it starts', () => {
    for (const value of [-100000, -777, 3, 512, 98765]) {
      const wrapped = wrapAround(value, 40, 100)
      expect(Math.abs(wrapped - 40)).toBeLessThanOrEqual(50 + 1e-9)
    }
  })

  it('preserves position modulo the box size', () => {
    const wrapped = wrapAround(1234, 0, 100)
    expect(Math.abs((wrapped - 1234) % 100)).toBeLessThan(1e-9)
  })

  it('returns the value unchanged for a non-positive box size', () => {
    expect(wrapAround(7, 0, 0)).toBe(7)
    expect(wrapAround(7, 0, -5)).toBe(7)
  })
})
