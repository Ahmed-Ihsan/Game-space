import { describe, expect, it } from 'vitest'
import { Vector3 } from 'three'
import {
  ASTEROID_DAMAGE,
  ASTEROID_MAX_RADIUS,
  ASTEROID_MIN_RADIUS,
  ASTEROID_SCORE,
  ASTEROID_COUNT,
  asteroidShipCollisions,
  createAsteroids,
  removeAsteroids,
  stepAsteroids,
  type Asteroid,
} from './asteroids'
import { WORLD_RADIUS } from './constants'
import { createRng } from './rng'

/** Deterministic rng so spawn positions are reproducible. */
function makeRng() {
  return createRng(12345)
}

describe('createAsteroids', () => {
  it('spawns the requested number of asteroids', () => {
    const asteroids = createAsteroids(makeRng(), 10)
    expect(asteroids).toHaveLength(10)
  })

  it('spawns within 90% of WORLD_RADIUS', () => {
    const asteroids = createAsteroids(makeRng(), 50)
    for (const a of asteroids) {
      expect(a.position.length()).toBeLessThanOrEqual(WORLD_RADIUS * 0.9 + 1e-6)
    }
  })

  it('assigns unique ids', () => {
    const asteroids = createAsteroids(makeRng(), 20)
    const ids = new Set(asteroids.map((a) => a.id))
    expect(ids.size).toBe(20)
  })

  it('gives each asteroid a drift speed in [2, 8] u/s', () => {
    const asteroids = createAsteroids(makeRng(), 30)
    for (const a of asteroids) {
      const speed = a.velocity.length()
      expect(speed).toBeGreaterThanOrEqual(2 - 1e-6)
      expect(speed).toBeLessThanOrEqual(8 + 1e-6)
    }
  })

  it('clamps radii to the configured range', () => {
    const asteroids = createAsteroids(makeRng(), 40)
    for (const a of asteroids) {
      expect(a.radius).toBeGreaterThanOrEqual(ASTEROID_MIN_RADIUS - 1e-6)
      expect(a.radius).toBeLessThanOrEqual(ASTEROID_MAX_RADIUS + 1e-6)
    }
  })

  it('gives each asteroid a unit-length rotation axis', () => {
    const asteroids = createAsteroids(makeRng(), 20)
    for (const a of asteroids) {
      expect(a.rotation.length()).toBeCloseTo(1, 5)
    }
  })

  it('gives each asteroid positive hp', () => {
    const asteroids = createAsteroids(makeRng(), 20)
    for (const a of asteroids) {
      expect(a.hp).toBeGreaterThan(0)
    }
  })

  it('defaults to ASTEROID_COUNT when called with the canonical count', () => {
    // Sanity check that the exported constant matches the spec.
    expect(ASTEROID_COUNT).toBe(40)
    const asteroids = createAsteroids(makeRng(), ASTEROID_COUNT)
    expect(asteroids).toHaveLength(ASTEROID_COUNT)
  })
})

describe('stepAsteroids', () => {
  it('moves each asteroid by velocity*dt', () => {
    const asteroids = createAsteroids(makeRng(), 5)
    const expected = asteroids.map((a) => a.position.clone().addScaledVector(a.velocity, 0.5))
    stepAsteroids(asteroids, 0.5)
    for (let i = 0; i < asteroids.length; i += 1) {
      expect(asteroids[i].position.distanceTo(expected[i])).toBeLessThan(1e-5)
    }
  })

  it('wraps an asteroid that crosses +WORLD_RADIUS to the opposite side', () => {
    const asteroids = createAsteroids(makeRng(), 1)
    const a = asteroids[0]
    // Place just inside the +x boundary and drift outward.
    a.position.set(WORLD_RADIUS - 1, 0, 0)
    a.velocity.set(10, 0, 0)
    stepAsteroids(asteroids, 1)
    // After moving 10 units it would be at WORLD_RADIUS + 9, wrapped to -WORLD_RADIUS + 9.
    expect(a.position.x).toBeCloseTo(-WORLD_RADIUS + 9, 5)
  })

  it('wraps an asteroid that crosses -WORLD_RADIUS to the opposite side', () => {
    const asteroids = createAsteroids(makeRng(), 1)
    const a = asteroids[0]
    a.position.set(-WORLD_RADIUS + 1, 0, 0)
    a.velocity.set(-10, 0, 0)
    stepAsteroids(asteroids, 1)
    expect(a.position.x).toBeCloseTo(WORLD_RADIUS - 9, 5)
  })

  it('wraps on the y and z axes too', () => {
    const asteroids = createAsteroids(makeRng(), 1)
    const a = asteroids[0]
    a.position.set(0, WORLD_RADIUS - 1, -WORLD_RADIUS + 1)
    a.velocity.set(0, 10, -10)
    stepAsteroids(asteroids, 1)
    expect(a.position.y).toBeCloseTo(-WORLD_RADIUS + 9, 5)
    expect(a.position.z).toBeCloseTo(WORLD_RADIUS - 9, 5)
  })

  it('does nothing for dt <= 0', () => {
    const asteroids = createAsteroids(makeRng(), 3)
    const before = asteroids.map((a) => a.position.clone())
    stepAsteroids(asteroids, 0)
    for (let i = 0; i < asteroids.length; i += 1) {
      expect(asteroids[i].position.equals(before[i])).toBe(true)
    }
  })

  it('handles an empty list without throwing', () => {
    expect(() => stepAsteroids([], 1 / 60)).not.toThrow()
  })

  it('keeps asteroids inside the play volume over a long run', () => {
    const asteroids = createAsteroids(makeRng(), 20)
    for (let i = 0; i < 2000; i += 1) stepAsteroids(asteroids, 1 / 60)
    for (const a of asteroids) {
      expect(Math.abs(a.position.x)).toBeLessThanOrEqual(WORLD_RADIUS + 1e-5)
      expect(Math.abs(a.position.y)).toBeLessThanOrEqual(WORLD_RADIUS + 1e-5)
      expect(Math.abs(a.position.z)).toBeLessThanOrEqual(WORLD_RADIUS + 1e-5)
      expect(Number.isNaN(a.position.x)).toBe(false)
    }
  })
})

describe('asteroidShipCollisions', () => {
  it('reports an asteroid overlapping the ship', () => {
    const asteroids = createAsteroids(makeRng(), 1)
    const a = asteroids[0]
    a.position.set(0, 0, 0)
    expect(asteroidShipCollisions(asteroids, new Vector3(0, 0, 0), 1)).toContain(a.id)
  })

  it('reports a contact within asteroid.radius + shipRadius', () => {
    const asteroids = createAsteroids(makeRng(), 1)
    const a = asteroids[0]
    a.position.set(a.radius + 2, 0, 0)
    // shipRadius 3 => reach = radius + 3, distance is radius + 2 < reach.
    expect(asteroidShipCollisions(asteroids, new Vector3(0, 0, 0), 3)).toContain(a.id)
  })

  it('does not report an asteroid just outside reach', () => {
    const asteroids = createAsteroids(makeRng(), 1)
    const a = asteroids[0]
    const reach = a.radius + 3
    a.position.set(reach + 1, 0, 0)
    expect(asteroidShipCollisions(asteroids, new Vector3(0, 0, 0), 3)).toEqual([])
  })

  it('returns multiple ids when several asteroids overlap', () => {
    const asteroids: Asteroid[] = [
      {
        id: 1,
        position: new Vector3(0, 0, 0),
        velocity: new Vector3(),
        radius: 5,
        rotation: new Vector3(0, 1, 0),
        spin: 0,
        hp: 1,
      },
      {
        id: 2,
        position: new Vector3(2, 0, 0),
        velocity: new Vector3(),
        radius: 5,
        rotation: new Vector3(0, 1, 0),
        spin: 0,
        hp: 1,
      },
      {
        id: 3,
        position: new Vector3(1000, 0, 0),
        velocity: new Vector3(),
        radius: 5,
        rotation: new Vector3(0, 1, 0),
        spin: 0,
        hp: 1,
      },
    ]
    const hits = asteroidShipCollisions(asteroids, new Vector3(0, 0, 0), 1)
    expect(hits).toContain(1)
    expect(hits).toContain(2)
    expect(hits).not.toContain(3)
  })

  it('handles an empty list', () => {
    expect(asteroidShipCollisions([], new Vector3(), 5)).toEqual([])
  })
})

describe('removeAsteroids', () => {
  it('removes the given ids in place', () => {
    const asteroids = createAsteroids(makeRng(), 5)
    const ids = asteroids.map((a) => a.id)
    const toRemove = [ids[1], ids[3]]
    removeAsteroids(asteroids, toRemove)
    expect(asteroids).toHaveLength(3)
    const remaining = asteroids.map((a) => a.id)
    expect(remaining).not.toContain(ids[1])
    expect(remaining).not.toContain(ids[3])
  })

  it('returns the same array reference', () => {
    const asteroids = createAsteroids(makeRng(), 3)
    expect(removeAsteroids(asteroids, [asteroids[0].id])).toBe(asteroids)
  })

  it('is a no-op for an empty id list', () => {
    const asteroids = createAsteroids(makeRng(), 3)
    const before = asteroids.length
    removeAsteroids(asteroids, [])
    expect(asteroids).toHaveLength(before)
  })

  it('ignores ids that do not exist', () => {
    const asteroids = createAsteroids(makeRng(), 3)
    removeAsteroids(asteroids, [999999])
    expect(asteroids).toHaveLength(3)
  })
})

describe('constants', () => {
  it('exports expected gameplay values', () => {
    expect(ASTEROID_COUNT).toBe(40)
    expect(ASTEROID_MIN_RADIUS).toBe(3)
    expect(ASTEROID_MAX_RADIUS).toBe(12)
    expect(ASTEROID_DAMAGE).toBe(15)
    expect(ASTEROID_SCORE).toBe(3)
  })
})
