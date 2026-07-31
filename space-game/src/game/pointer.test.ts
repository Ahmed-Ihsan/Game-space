import { describe, expect, it } from 'vitest'
import { normalizePointer, normalizeTilt } from './pointer'

const W = 800
const H = 600

describe('normalizePointer', () => {
  it('reads dead centre as no input', () => {
    expect(normalizePointer(W / 2, H / 2, W, H)).toEqual({ x: 0, y: 0 })
  })

  it('reaches full deflection at the edges', () => {
    expect(normalizePointer(W, H / 2, W, H).x).toBeCloseTo(1, 10)
    expect(normalizePointer(0, H / 2, W, H).x).toBeCloseTo(-1, 10)
  })

  it('flips the DOM y axis so upward is positive', () => {
    expect(normalizePointer(W / 2, 0, W, H).y).toBeCloseTo(1, 10)
    expect(normalizePointer(W / 2, H, W, H).y).toBeCloseTo(-1, 10)
  })

  it('ignores small movements inside the dead zone', () => {
    const deadZone = 0.2
    // 5% off centre is well inside a 20% dead zone.
    const barely = normalizePointer(W / 2 + W * 0.05, H / 2, W, H, deadZone)
    expect(barely.x).toBe(0)
  })

  it('ramps up smoothly from the dead zone edge rather than jumping', () => {
    const deadZone = 0.2
    const justOutside = normalizePointer(W / 2 + (W / 2) * 0.21, H / 2, W, H, deadZone)
    expect(justOutside.x).toBeGreaterThan(0)
    expect(justOutside.x).toBeLessThan(0.05)
  })

  it('still reaches 1 at the edge once the dead zone is subtracted', () => {
    expect(normalizePointer(W, H / 2, W, H, 0.3).x).toBeCloseTo(1, 10)
  })

  it('clamps a pointer dragged outside the window', () => {
    expect(normalizePointer(W * 3, -H, W, H).x).toBeCloseTo(1, 10)
    expect(normalizePointer(W * 3, -H, W, H).y).toBeCloseTo(1, 10)
  })

  it('returns no input for a zero-sized viewport instead of NaN', () => {
    expect(normalizePointer(0, 0, 0, 0)).toEqual({ x: 0, y: 0 })
  })
})

describe('normalizeTilt', () => {
  it('reads neutral tilt as no input', () => {
    expect(normalizeTilt(0, 0)).toEqual({ x: 0, y: 0 })
  })

  it('maps gamma to x and beta to y', () => {
    expect(normalizeTilt(0, 45).x).toBeCloseTo(1, 10)
    expect(normalizeTilt(45, 0).y).toBeCloseTo(1, 10)
  })

  it('clamps beyond maxTilt', () => {
    expect(normalizeTilt(0, 90).x).toBeCloseTo(1, 10)
    expect(normalizeTilt(-90, 0).y).toBeCloseTo(-1, 10)
  })

  it('ignores small movements inside the dead zone', () => {
    const barely = normalizeTilt(5, 5, 45, 0.2)
    expect(barely.x).toBe(0)
    expect(barely.y).toBe(0)
  })

  it('ramps up smoothly from the dead zone edge', () => {
    const justOutside = normalizeTilt(10, 0, 45, 0.12)
    expect(justOutside.y).toBeGreaterThan(0)
    expect(justOutside.y).toBeLessThan(0.15)
  })
})
