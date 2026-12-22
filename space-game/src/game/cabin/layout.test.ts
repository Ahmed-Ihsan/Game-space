import { describe, expect, it } from 'vitest'
import { INITIAL_CREW, INTERIOR_SPAWN } from '../shipInterior'
import { CAT_WALK, isWalkable, moveInside, nearestStation, STATIONS, stationsWithCrew } from './layout'

const STEP = 0.25
const key = (x: number, z: number) => `${x},${z}`

/** Every grid point a player can walk to from where they come aboard. */
function reachable() {
  const start: [number, number] = [INTERIOR_SPAWN[0], INTERIOR_SPAWN[2]]
  const seen = new Set([key(...start)])
  const queue = [start]
  const points: [number, number][] = []
  while (queue.length > 0) {
    const [x, z] = queue.pop()!
    points.push([x, z])
    for (const [dx, dz] of [[STEP, 0], [-STEP, 0], [0, STEP], [0, -STEP]]) {
      const next: [number, number] = [x + dx, z + dz]
      if (seen.has(key(...next)) || !isWalkable(...next)) continue
      seen.add(key(...next))
      queue.push(next)
    }
  }
  return points
}

describe('cabin layout', () => {
  const points = reachable()

  it('starts the player somewhere they can stand', () => {
    expect(isWalkable(INTERIOR_SPAWN[0], INTERIOR_SPAWN[2])).toBe(true)
  })

  it('lets the player reach every crew member and everything that can be used', () => {
    const unreachable = stationsWithCrew(INITIAL_CREW).filter(({ x, z, range }) =>
      !points.some(([px, pz]) => Math.hypot(px - x, pz - z) < range))
    expect(unreachable.map(({ id }) => id)).toEqual([])
  })

  it('keeps the player inside the hull', () => {
    for (const [x, z] of points) {
      expect(Math.abs(x)).toBeLessThan(11.4)
      expect(z).toBeGreaterThan(-12.4)
      expect(z).toBeLessThan(18)
    }
  })

  it('does not let the player stand in the crew or the reactor', () => {
    expect(isWalkable(-7.6, 0)).toBe(false)
    for (const { stationPosition: [x, , z] } of INITIAL_CREW) expect(isWalkable(x, z)).toBe(false)
  })

  it('gives the cat a loop that never goes through furniture', () => {
    CAT_WALK.forEach((from, i) => {
      const to = CAT_WALK[(i + 1) % CAT_WALK.length]
      for (let t = 0; t <= 1; t += 0.02) {
        const [x, z] = [from.x + (to.x - from.x) * t, from.z + (to.z - from.z) * t]
        expect(isWalkable(x, z), `${x.toFixed(1)}, ${z.toFixed(1)}`).toBe(true)
      }
    })
  })

  it('slides along a wall instead of stopping dead', () => {
    // The left wall of the training bay, walked into at an angle.
    const [x, z] = moveInside(-5.6, 12, -0.3, 0.3)
    expect(x).toBe(-5.6)
    expect(z).toBeCloseTo(12.3)
  })
})

describe('nearestStation', () => {
  it('picks what the player is looking at when two things are in reach', () => {
    const two = [{ ...STATIONS[0], id: 'left', x: -1, z: -1, range: 3 }, { ...STATIONS[0], id: 'right', x: 1, z: -1, range: 3 }]
    expect(nearestStation(two, 0, 0, 0.7, -0.7)?.id).toBe('right')
    expect(nearestStation(two, 0, 0, -0.7, -0.7)?.id).toBe('left')
  })

  it('finds nothing out of reach', () => {
    expect(nearestStation([{ ...STATIONS[0], x: 50, z: 0 }], 0, 0, 0, -1)).toBeNull()
  })
})
