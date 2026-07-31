import { describe, expect, it } from 'vitest'
import { Vector3 } from 'three'
import {
  BOUNCE_RESTITUTION,
  GRAVITY_G,
  GRAVITY_MAX_ACCEL,
  GRAVITY_SOFTENING_FACTOR,
  ORB_PLANET_CLEARANCE,
  PLANET_COUNT,
  PLANET_MAX_RADIUS,
  PLANET_MIN_RADIUS,
  PLANET_SPACING,
  SHIP_RADIUS,
  WORLD_RADIUS,
} from './constants'
import { createShipState } from './flight'
import {
  createPlanets,
  damagePlanet,
  gravityAcceleration,
  isInsideAnyPlanet,
  planetsInWorld,
  randomOrbNearPlanet,
  resolvePlanetCollisions,
} from './planets'
import { createRng } from './rng'

describe('createPlanets', () => {
  it('creates the configured number of planets with unique ids', () => {
    const planets = createPlanets(createRng(1))
    expect(planets).toHaveLength(PLANET_COUNT)
    expect(new Set(planets.map((p) => p.id)).size).toBe(PLANET_COUNT)
  })

  it('keeps planet surfaces at least PLANET_SPACING apart', () => {
    const planets = createPlanets(createRng(7))
    for (let i = 0; i < planets.length; i += 1) {
      for (let j = i + 1; j < planets.length; j += 1) {
        const gap = planets[i].position.distanceTo(planets[j].position)
        const surfaces = planets[i].radius + planets[j].radius + PLANET_SPACING
        expect(gap).toBeGreaterThanOrEqual(surfaces - 1e-6)
      }
    }
  })

  it('places every planet fully inside the world', () => {
    const planets = createPlanets(createRng(99))
    for (const p of planets) {
      expect(p.position.length() + p.radius).toBeLessThanOrEqual(WORLD_RADIUS)
    }
    expect(planetsInWorld(planets)).toBe(true)
  })

  it('keeps radii within the configured range', () => {
    const planets = createPlanets(createRng(3))
    for (const p of planets) {
      expect(p.radius).toBeGreaterThanOrEqual(PLANET_MIN_RADIUS)
      expect(p.radius).toBeLessThanOrEqual(PLANET_MAX_RADIUS)
    }
  })

  it('stores mass as radius squared so gravity is consistent', () => {
    const planets = createPlanets(createRng(2))
    for (const p of planets) {
      expect(p.mass).toBeCloseTo(p.radius * p.radius, 6)
    }
  })

  it('is deterministic for a given seed', () => {
    const a = createPlanets(createRng(42))
    const b = createPlanets(createRng(42))
    expect(a.map((p) => p.position.toArray())).toEqual(b.map((p) => p.position.toArray()))
    expect(a.map((p) => p.radius)).toEqual(b.map((p) => p.radius))
  })

  it('gives every planet a normalised spin axis', () => {
    const planets = createPlanets(createRng(11))
    for (const p of planets) {
      expect(p.axis.length()).toBeCloseTo(1, 6)
    }
  })
})

describe('gravityAcceleration', () => {
  const planet = (radius: number, x = 0, y = 0, z = 0) => ({
    id: 0,
    position: new Vector3(x, y, z),
    radius,
    mass: radius * radius,
    kind: 'rocky' as const,
    axis: new Vector3(0, 1, 0),
    spin: 0.1,
    seed: 1,
    hp: Math.round(radius * 3),
    maxHp: Math.round(radius * 3),
    destroyed: false,
    shieldHp: 0,
    shieldMaxHp: 0,
    capturedBy: -1,
    captureProgress: 0,
    isBoss: false,
    bossFireTimer: 0,
    scanned: false,
    miningYield: 0,
  })

  it('pulls the ship toward the planet', () => {
    const p = planet(20, 100, 0, 0)
    const accel = gravityAcceleration([p], new Vector3(0, 0, 0))
    // Ship at origin, planet at +X: acceleration must point toward +X.
    expect(accel.x).toBeGreaterThan(0)
    expect(Math.abs(accel.y)).toBeLessThan(1e-9)
    expect(Math.abs(accel.z)).toBeLessThan(1e-9)
  })

  it('falls off with distance by the inverse-square law (plus softening)', () => {
    const p = planet(20)
    const near = gravityAcceleration([p], new Vector3(40, 0, 0)).length()
    const far = gravityAcceleration([p], new Vector3(200, 0, 0)).length()
    expect(near).toBeGreaterThan(far)
    // Roughly 1/r^2: 5x the distance -> ~25x weaker (softening blurs this a bit).
    expect(near / far).toBeGreaterThan(10)
  })

  it('matches the closed-form value at the surface', () => {
    const r = 20
    const p = planet(r)
    const at = gravityAcceleration([p], new Vector3(r, 0, 0)).length()
    const soft = r * GRAVITY_SOFTENING_FACTOR
    const expected = (GRAVITY_G * p.mass) / (r * r + soft * soft)
    expect(at).toBeCloseTo(expected, 6)
  })

  it('stays below the cap even very close to the centre', () => {
    const p = planet(20)
    const accel = gravityAcceleration([p], new Vector3(0.01, 0, 0)).length()
    expect(accel).toBeLessThanOrEqual(GRAVITY_MAX_ACCEL + 1e-9)
  })

  it('sums contributions from multiple planets', () => {
    const a = planet(20, -100, 0, 0)
    const b = planet(20, 100, 0, 0)
    // Symmetric: at the origin the two pulls cancel.
    const atOrigin = gravityAcceleration([a, b], new Vector3(0, 0, 0))
    expect(atOrigin.length()).toBeLessThan(1e-9)
    // Off-centre: net pull toward the closer planet.
    const off = gravityAcceleration([a, b], new Vector3(50, 0, 0))
    expect(off.x).toBeGreaterThan(0)
  })

  it('returns zero for an empty planet list', () => {
    const accel = gravityAcceleration([], new Vector3(1, 2, 3))
    expect(accel.length()).toBe(0)
  })
})

describe('resolvePlanetCollisions', () => {
  const planet = (radius: number, x = 0, y = 0, z = 0) => ({
    id: 0,
    position: new Vector3(x, y, z),
    radius,
    mass: radius * radius,
    kind: 'rocky' as const,
    axis: new Vector3(0, 1, 0),
    spin: 0.1,
    seed: 1,
    hp: Math.round(radius * 3),
    maxHp: Math.round(radius * 3),
    destroyed: false,
    shieldHp: 0,
    shieldMaxHp: 0,
    capturedBy: -1,
    captureProgress: 0,
    isBoss: false,
    bossFireTimer: 0,
    scanned: false,
    miningYield: 0,
  })

  it('reports no collision when the ship is clear of the surface', () => {
    const p = planet(20)
    const state = createShipState()
    state.position.set(50, 0, 0)
    expect(resolvePlanetCollisions([p], state)).toBe(false)
  })

  it('pushes a penetrating ship just outside the surface', () => {
    const p = planet(20)
    const state = createShipState()
    state.position.set(10, 0, 0) // inside the planet
    resolvePlanetCollisions([p], state)
    const surface = p.radius + SHIP_RADIUS
    expect(state.position.length()).toBeCloseTo(surface, 5)
  })

  it('reflects inbound velocity along the contact normal', () => {
    const p = planet(20)
    const state = createShipState()
    state.position.set(10, 0, 0)
    state.velocity.set(-50, 0, 0) // flying deeper into the planet (-X)
    resolvePlanetCollisions([p], state)
    // After the bounce the X component must reverse and lose energy.
    expect(state.velocity.x).toBeGreaterThan(0)
    expect(state.velocity.x).toBeLessThan(50)
    // Restitution: outbound speed along normal = restitution * inbound speed.
    expect(state.velocity.x).toBeCloseTo(50 * BOUNCE_RESTITUTION, 5)
  })

  it('leaves tangential velocity intact so the ship slides along the surface', () => {
    const p = planet(20)
    const state = createShipState()
    state.position.set(10, 0, 0)
    state.velocity.set(-50, 30, 0) // inbound + tangential
    resolvePlanetCollisions([p], state)
    expect(state.velocity.y).toBeCloseTo(30, 5)
  })

  it('does not add energy: outbound speed <= inbound speed', () => {
    const p = planet(20)
    const state = createShipState()
    state.position.set(10, 0, 0)
    state.velocity.set(-80, 20, -10)
    const inbound = state.velocity.length()
    resolvePlanetCollisions([p], state)
    expect(state.velocity.length()).toBeLessThanOrEqual(inbound + 1e-6)
  })

  it('handles a ship exactly at the planet centre without NaNs', () => {
    const p = planet(20)
    const state = createShipState()
    state.position.set(0, 0, 0)
    state.velocity.set(10, 0, 0)
    resolvePlanetCollisions([p], state)
    expect(Number.isNaN(state.position.x)).toBe(false)
    expect(state.position.length()).toBeGreaterThan(0)
  })
})

describe('randomOrbNearPlanet', () => {
  it('places orbs on the shell around a planet', () => {
    const planets = createPlanets(createRng(5))
    const target = new Vector3()
    for (let i = 0; i < 100; i += 1) {
      randomOrbNearPlanet(createRng(i), planets, target)
      // Must be near some planet at the clearance distance.
      const closest = Math.min(...planets.map((p) => target.distanceTo(p.position)))
      expect(closest).toBeGreaterThan(ORB_PLANET_CLEARANCE - 1)
    }
  })

  it('returns the origin for an empty planet list', () => {
    const target = new Vector3(9, 9, 9)
    randomOrbNearPlanet(createRng(1), [], target)
    expect(target.length()).toBe(0)
  })
})

describe('isInsideAnyPlanet', () => {
  it('detects a point inside a planet', () => {
    const planets = createPlanets(createRng(1))
    const p = planets[0]
    expect(isInsideAnyPlanet(planets, p.position.clone())).toBe(true)
  })

  it('rejects a point clear of every planet', () => {
    const planets = createPlanets(createRng(1))
    expect(isInsideAnyPlanet(planets, new Vector3(0, 0, 0))).toBe(false)
  })
})

describe('damagePlanet', () => {
  it('reduces hp by the damage amount', () => {
    const planets = createPlanets(createRng(1))
    const p = planets[0]
    p.shieldHp = 0 // ensure no shield for this test
    const initialHp = p.hp
    damagePlanet(p, 10)
    expect(p.hp).toBe(initialHp - 10)
    expect(p.destroyed).toBe(false)
  })

  it('marks the planet destroyed when hp reaches 0', () => {
    const planets = createPlanets(createRng(1))
    const p = planets[0]
    p.shieldHp = 0
    damagePlanet(p, p.hp)
    expect(p.hp).toBe(0)
    expect(p.destroyed).toBe(true)
  })

  it('returns true only when the planet is destroyed by this damage', () => {
    const planets = createPlanets(createRng(1))
    const p = planets[0]
    p.shieldHp = 0
    expect(damagePlanet(p, 1)).toBe(false)
    expect(damagePlanet(p, p.hp)).toBe(true)
  })

  it('is a no-op on an already-destroyed planet', () => {
    const planets = createPlanets(createRng(1))
    const p = planets[0]
    p.shieldHp = 0
    damagePlanet(p, p.hp)
    expect(damagePlanet(p, 50)).toBe(false)
    expect(p.hp).toBe(0)
  })

  it('sets hp proportional to radius (non-boss)', () => {
    const planets = createPlanets(createRng(1))
    for (const p of planets) {
      if (p.isBoss) continue
      expect(p.hp).toBeCloseTo(p.radius * 3, 0)
      expect(p.maxHp).toBe(p.hp)
    }
  })
})

describe('destroyed planets', () => {
  it('exerts no gravity once destroyed', () => {
    const planets = createPlanets(createRng(1))
    const p = planets[0]
    p.shieldHp = 0
    const before = gravityAcceleration([p], new Vector3(0, 0, 0)).length()
    damagePlanet(p, p.hp)
    const after = gravityAcceleration([p], new Vector3(0, 0, 0)).length()
    expect(before).toBeGreaterThan(0)
    expect(after).toBe(0)
  })

  it('does not collide once destroyed', () => {
    const planets = createPlanets(createRng(1))
    const p = planets[0]
    p.shieldHp = 0
    const state = createShipState()
    state.position.copy(p.position)
    damagePlanet(p, p.hp)
    expect(resolvePlanetCollisions([p], state)).toBe(false)
  })
})
