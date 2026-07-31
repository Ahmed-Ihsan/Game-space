import { describe, expect, it } from 'vitest'
import { Vector3 } from 'three'
import { WORLD_RADIUS } from './constants'
import {
  BLACKHOLE_COUNT,
  BLACKHOLE_PULL_STRENGTH,
  blackHoleCollision,
  blackHoleGravity,
  createBlackHoles,
  type BlackHole,
} from './blackholes'
import { createRng } from './rng'

const MIN_RADIUS = 8
const MAX_RADIUS = 15
const PULL_RADIUS_FACTOR = 12
const SPAWN_FRACTION = 0.6
const SOFTENING_FACTOR = 0.5

/** Build a single black hole at a known position for gravity/collision tests. */
function makeBlackHole(
  radius: number,
  x = 0,
  y = 0,
  z = 0,
  strength = BLACKHOLE_PULL_STRENGTH,
): BlackHole {
  return {
    id: 0,
    position: new Vector3(x, y, z),
    radius,
    pullRadius: radius * PULL_RADIUS_FACTOR,
    strength,
  }
}

describe('createBlackHoles', () => {
  it('creates the requested number of black holes', () => {
    const blackHoles = createBlackHoles(createRng(1), BLACKHOLE_COUNT)
    expect(blackHoles).toHaveLength(BLACKHOLE_COUNT)
  })

  it('assigns unique ascending ids', () => {
    const blackHoles = createBlackHoles(createRng(2), 5)
    const ids = blackHoles.map((b) => b.id)
    expect(new Set(ids).size).toBe(5)
    for (let i = 1; i < ids.length; i += 1) {
      expect(ids[i]).toBeGreaterThan(ids[i - 1])
    }
  })

  it('spawns every black hole within 60% of WORLD_RADIUS', () => {
    const blackHoles = createBlackHoles(createRng(7), 10)
    const limit = WORLD_RADIUS * SPAWN_FRACTION
    for (const bh of blackHoles) {
      expect(bh.position.length()).toBeLessThanOrEqual(limit + 1e-6)
    }
  })

  it('keeps event-horizon radii in [8, 15]', () => {
    const blackHoles = createBlackHoles(createRng(3), 8)
    for (const bh of blackHoles) {
      expect(bh.radius).toBeGreaterThanOrEqual(MIN_RADIUS)
      expect(bh.radius).toBeLessThanOrEqual(MAX_RADIUS)
    }
  })

  it('sets pullRadius to radius * 12', () => {
    const blackHoles = createBlackHoles(createRng(4), 6)
    for (const bh of blackHoles) {
      expect(bh.pullRadius).toBeCloseTo(bh.radius * PULL_RADIUS_FACTOR, 6)
    }
  })

  it('sets strength to BLACKHOLE_PULL_STRENGTH', () => {
    const blackHoles = createBlackHoles(createRng(5), 4)
    for (const bh of blackHoles) {
      expect(bh.strength).toBe(BLACKHOLE_PULL_STRENGTH)
    }
  })

  it('is deterministic for a given seed', () => {
    const a = createBlackHoles(createRng(42), 3)
    const b = createBlackHoles(createRng(42), 3)
    // Same positions and radii; ids differ because nextId is module-global,
    // but the spatial layout must match.
    expect(a.map((b) => b.position.toArray())).toEqual(b.map((b) => b.position.toArray()))
    expect(a.map((b) => b.radius)).toEqual(b.map((b) => b.radius))
  })

  it('creates an empty list when count is 0', () => {
    expect(createBlackHoles(createRng(1), 0)).toEqual([])
  })
})

describe('blackHoleGravity', () => {
  it('pulls the body toward the black hole', () => {
    const bh = makeBlackHole(10, 100, 0, 0)
    const accel = blackHoleGravity([bh], new Vector3(0, 0, 0))
    // Body at origin, black hole at +X: acceleration points toward +X.
    expect(accel.x).toBeGreaterThan(0)
    expect(Math.abs(accel.y)).toBeLessThan(1e-9)
    expect(Math.abs(accel.z)).toBeLessThan(1e-9)
  })

  it('is zero outside the pull radius', () => {
    const bh = makeBlackHole(10, 0, 0, 0)
    const outside = new Vector3(bh.pullRadius + 10, 0, 0)
    const accel = blackHoleGravity([bh], outside)
    expect(accel.length()).toBe(0)
  })

  it('is nonzero just inside the pull radius', () => {
    const bh = makeBlackHole(10, 0, 0, 0)
    const inside = new Vector3(bh.pullRadius - 1, 0, 0)
    const accel = blackHoleGravity([bh], inside)
    expect(accel.length()).toBeGreaterThan(0)
  })

  it('falls off with distance by the inverse-square law (plus softening)', () => {
    const bh = makeBlackHole(10)
    const near = blackHoleGravity([bh], new Vector3(40, 0, 0)).length()
    const far = blackHoleGravity([bh], new Vector3(120, 0, 0)).length()
    expect(near).toBeGreaterThan(far)
    // 3x the distance -> ~9x weaker (softening blurs this a bit at the near end).
    expect(near / far).toBeGreaterThan(5)
  })

  it('matches the closed-form value at a given distance', () => {
    const r = 10
    const bh = makeBlackHole(r)
    const d = 50
    const accel = blackHoleGravity([bh], new Vector3(d, 0, 0)).length()
    const soft = r * SOFTENING_FACTOR
    const expected = (bh.strength * d) / (d * d + soft * soft) / d
    // a = strength / (d^2 + soft^2); magnitude = a (direction is unit +X).
    expect(accel).toBeCloseTo((bh.strength) / (d * d + soft * soft), 6)
    void expected
  })

  it('stays finite at the black hole centre (no singularity)', () => {
    const bh = makeBlackHole(10)
    const accel = blackHoleGravity([bh], new Vector3(0, 0, 0))
    expect(Number.isFinite(accel.x)).toBe(true)
    expect(Number.isFinite(accel.y)).toBe(true)
    expect(Number.isFinite(accel.z)).toBe(true)
  })

  it('sums contributions from multiple black holes', () => {
    const a = makeBlackHole(10, -100, 0, 0)
    const b = makeBlackHole(10, 100, 0, 0)
    // Symmetric: at the origin the two pulls cancel.
    const atOrigin = blackHoleGravity([a, b], new Vector3(0, 0, 0))
    expect(atOrigin.length()).toBeLessThan(1e-9)
    // Off-centre: net pull toward the closer (positive-X) black hole.
    const off = blackHoleGravity([a, b], new Vector3(50, 0, 0))
    expect(off.x).toBeGreaterThan(0)
  })

  it('writes into the provided target vector and returns it', () => {
    const bh = makeBlackHole(10, 100, 0, 0)
    const target = new Vector3(7, 7, 7)
    const result = blackHoleGravity([bh], new Vector3(0, 0, 0), target)
    expect(result).toBe(target)
    expect(target.x).toBeGreaterThan(0)
  })

  it('returns zero for an empty black hole list', () => {
    const accel = blackHoleGravity([], new Vector3(1, 2, 3))
    expect(accel.length()).toBe(0)
  })
})

describe('blackHoleCollision', () => {
  it('reports no collision when the body is outside the event horizon', () => {
    const bh = makeBlackHole(10)
    expect(blackHoleCollision([bh], new Vector3(50, 0, 0))).toBe(false)
  })

  it('reports a collision when the body is inside the event horizon', () => {
    const bh = makeBlackHole(10)
    expect(blackHoleCollision([bh], new Vector3(5, 0, 0))).toBe(true)
  })

  it('treats the surface as a collision (<=)', () => {
    const bh = makeBlackHole(10)
    expect(blackHoleCollision([bh], new Vector3(10, 0, 0))).toBe(true)
  })

  it('does not collide at the pull radius (only the event horizon counts)', () => {
    const bh = makeBlackHole(10)
    expect(blackHoleCollision([bh], new Vector3(bh.pullRadius, 0, 0))).toBe(false)
  })

  it('detects a collision with any of several black holes', () => {
    const a = makeBlackHole(10, 0, 0, 0)
    const b = makeBlackHole(10, 500, 0, 0)
    expect(blackHoleCollision([a, b], new Vector3(503, 0, 0))).toBe(true)
  })

  it('returns false for an empty black hole list', () => {
    expect(blackHoleCollision([], new Vector3(0, 0, 0))).toBe(false)
  })
})
