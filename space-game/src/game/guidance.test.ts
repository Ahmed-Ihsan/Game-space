import { describe, expect, it } from 'vitest'
import { Vector3 } from 'three'
import { guideAngle, guideOffset, nearestOrb } from './guidance'
import type { Orb } from './pickups'

const orbAt = (id: number, x: number, y = 0, z = 0): Orb => ({ id, position: new Vector3(x, y, z), phase: 0 })

describe('nearestOrb', () => {
  it('returns the closest orb to the ship', () => {
    const orbs = [orbAt(1, 200), orbAt(2, 30), orbAt(3, -80)]
    expect(nearestOrb(orbs, new Vector3())?.id).toBe(2)
  })

  it('measures from the ship, not the origin', () => {
    const orbs = [orbAt(1, 200), orbAt(2, 30)]
    expect(nearestOrb(orbs, new Vector3(210, 0, 0))?.id).toBe(1)
  })

  it('returns null when there is nothing to chase', () => {
    expect(nearestOrb([], new Vector3())).toBeNull()
  })
})

describe('guideAngle', () => {
  it('reads straight up as zero', () => {
    expect(guideAngle(0, 1)).toBe(0)
  })

  it('increases clockwise, matching a CSS rotation', () => {
    expect(guideAngle(1, 0)).toBeCloseTo(90, 6)
    expect(guideAngle(0, -1)).toBeCloseTo(180, 6)
    expect(guideAngle(-1, 0)).toBeCloseTo(-90, 6)
  })

  it('handles diagonals', () => {
    expect(guideAngle(1, 1)).toBeCloseTo(45, 6)
    expect(guideAngle(-1, 1)).toBeCloseTo(-45, 6)
  })

  it('ignores magnitude', () => {
    expect(guideAngle(500, 500)).toBeCloseTo(guideAngle(0.5, 0.5), 6)
  })

  it('falls back to zero when the target is dead centre', () => {
    expect(guideAngle(0, 0)).toBe(0)
  })
})

describe('guideOffset', () => {
  it('is zero for a target dead ahead', () => {
    expect(guideOffset(0, 0, -100)).toBe(0)
  })

  it('is a half for a target straight out to the side', () => {
    expect(guideOffset(100, 0, 0)).toBeCloseTo(0.5, 6)
    expect(guideOffset(0, -100, 0)).toBeCloseTo(0.5, 6)
  })

  it('is one for a target directly behind', () => {
    expect(guideOffset(0, 0, 100)).toBeCloseTo(1, 6)
  })

  it('grows as the target moves off the nose', () => {
    const slightly = guideOffset(5, 0, -100)
    const more = guideOffset(40, 0, -100)
    expect(slightly).toBeGreaterThan(0)
    expect(more).toBeGreaterThan(slightly)
    expect(more).toBeLessThan(0.5)
  })

  it('ignores distance, reporting only direction', () => {
    expect(guideOffset(10, 10, -10)).toBeCloseTo(guideOffset(100, 100, -100), 6)
  })

  it('returns zero rather than NaN for a target at the camera', () => {
    expect(guideOffset(0, 0, 0)).toBe(0)
  })
})
