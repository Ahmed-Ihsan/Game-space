import { describe, expect, it } from 'vitest'
import { Vector3 } from 'three'
import { collectPickups, createOrbs, randomOrbPosition } from './pickups'
import { MIN_SPAWN_DISTANCE, ORB_COUNT, PICKUP_RADIUS, SPAWN_RADIUS } from './constants'
import { createPlanets, isInsideAnyPlanet } from './planets'
import { createRng } from './rng'

describe('createOrbs', () => {
  it('creates the configured number of orbs with unique ids inside the world', () => {
    const orbs = createOrbs(createRng(1), new Vector3())
    expect(orbs).toHaveLength(ORB_COUNT)
    expect(new Set(orbs.map((o) => o.id)).size).toBe(ORB_COUNT)
    for (const orb of orbs) {
      expect(orb.position.length()).toBeLessThanOrEqual(SPAWN_RADIUS)
      expect(orb.position.length()).toBeGreaterThanOrEqual(MIN_SPAWN_DISTANCE)
    }
  })

  it('is deterministic for a given seed', () => {
    const a = createOrbs(createRng(42), new Vector3())
    const b = createOrbs(createRng(42), new Vector3())
    const c = createOrbs(createRng(43), new Vector3())
    expect(a.map((o) => o.position.toArray())).toEqual(b.map((o) => o.position.toArray()))
    expect(a.map((o) => o.position.toArray())).not.toEqual(c.map((o) => o.position.toArray()))
  })

  it('gives orbs varied pulse phases so they do not blink in unison', () => {
    const orbs = createOrbs(createRng(7), new Vector3())
    expect(new Set(orbs.map((o) => o.phase)).size).toBeGreaterThan(1)
  })
})

describe('collectPickups', () => {
  const orbAt = (id: number, x: number, y = 0, z = 0) => ({ id, position: new Vector3(x, y, z), phase: 0 })

  it('collects an orb inside the pickup radius', () => {
    const orbs = [orbAt(1, PICKUP_RADIUS * 0.5)]
    expect(collectPickups(orbs, new Vector3(), PICKUP_RADIUS)).toEqual([1])
  })

  it('leaves an orb outside the pickup radius alone', () => {
    const orbs = [orbAt(1, PICKUP_RADIUS * 1.5)]
    expect(collectPickups(orbs, new Vector3(), PICKUP_RADIUS)).toEqual([])
  })

  it('measures distance in all three axes, not just one', () => {
    const diagonal = PICKUP_RADIUS * 0.7
    const orbs = [orbAt(1, diagonal, diagonal, diagonal)]
    expect(orbs[0].position.length()).toBeGreaterThan(PICKUP_RADIUS)
    expect(collectPickups(orbs, new Vector3(), PICKUP_RADIUS)).toEqual([])
  })

  it('collects every orb in range at once and reports only those', () => {
    const orbs = [orbAt(1, 0), orbAt(2, 500), orbAt(3, PICKUP_RADIUS * 0.9)]
    expect(collectPickups(orbs, new Vector3(), PICKUP_RADIUS)).toEqual([1, 3])
  })

  it('measures from the ship, not the origin', () => {
    const orbs = [orbAt(1, 100)]
    expect(collectPickups(orbs, new Vector3(100, 0, 0), PICKUP_RADIUS)).toEqual([1])
  })
})

describe('randomOrbPosition', () => {
  it('respawns inside the world and away from the ship', () => {
    const rng = createRng(99)
    const ship = new Vector3(120, -40, 80)
    for (let i = 0; i < 200; i += 1) {
      const position = randomOrbPosition(rng, ship)
      expect(position.length()).toBeLessThanOrEqual(SPAWN_RADIUS)
      expect(position.distanceTo(ship)).toBeGreaterThanOrEqual(MIN_SPAWN_DISTANCE)
    }
  })

  it('never returns the same position twice in a row', () => {
    const rng = createRng(5)
    const ship = new Vector3()
    const first = randomOrbPosition(rng, ship)
    const second = randomOrbPosition(rng, ship)
    expect(first.distanceTo(second)).toBeGreaterThan(0)
  })

  it('keeps orbs out of planet bodies when planets are supplied', () => {
    const rng = createRng(99)
    const ship = new Vector3()
    const planets = createPlanets(rng, 9)
    for (let i = 0; i < 200; i += 1) {
      const position = randomOrbPosition(rng, ship, new Vector3(), planets)
      expect(isInsideAnyPlanet(planets, position, 4)).toBe(false)
      expect(position.length()).toBeLessThanOrEqual(SPAWN_RADIUS)
      expect(position.distanceTo(ship)).toBeGreaterThanOrEqual(MIN_SPAWN_DISTANCE)
    }
  })

  it('clusters some orbs near planets so they act as landmarks', () => {
    const rng = createRng(42)
    const ship = new Vector3()
    const planets = createPlanets(rng, 9)
    let nearPlanet = 0
    for (let i = 0; i < 200; i += 1) {
      const position = randomOrbPosition(rng, ship, new Vector3(), planets)
      const closest = Math.min(...planets.map((p) => position.distanceTo(p.position) - p.radius))
      if (closest < 40) nearPlanet += 1
    }
    // With ORB_NEAR_PLANET_CHANCE = 0.55 we expect a clear majority clustered.
    expect(nearPlanet).toBeGreaterThan(80)
  })
})
