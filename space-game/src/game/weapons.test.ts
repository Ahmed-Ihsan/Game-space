import { describe, expect, it } from 'vitest'
import { Vector3 } from 'three'
import {
  MAX_PROJECTILES,
  SHOT_DAMAGE,
  SHOT_LIFETIME,
  SHOT_SPEED,
  createProjectile,
  projectileHits,
  removeProjectiles,
  stepProjectiles,
} from './weapons'

describe('createProjectile', () => {
  it('spawns at the origin travelling along the given direction', () => {
    const p = createProjectile(new Vector3(1, 2, 3), new Vector3(0, 0, -1), [])
    expect(p).not.toBeNull()
    expect(p!.position).toEqual(new Vector3(1, 2, 3))
    expect(p!.velocity).toEqual(new Vector3(0, 0, -SHOT_SPEED))
    expect(p!.life).toBe(SHOT_LIFETIME)
  })

  it('normalises a non-unit direction', () => {
    const p = createProjectile(new Vector3(), new Vector3(0, 0, -5), [])
    expect(p!.velocity.length()).toBeCloseTo(SHOT_SPEED, 6)
    expect(p!.velocity.z).toBeLessThan(0)
  })

  it('defaults to -Z when given a zero direction', () => {
    const p = createProjectile(new Vector3(), new Vector3(0, 0, 0), [])
    expect(p!.velocity.z).toBeCloseTo(-SHOT_SPEED, 6)
  })

  it('returns null when the cap is reached', () => {
    const existing = Array.from({ length: MAX_PROJECTILES }, (_, i) => ({
      id: i,
      position: new Vector3(),
      velocity: new Vector3(),
      life: 1,
      ownerId: -1,
    }))
    expect(createProjectile(new Vector3(), new Vector3(0, 0, -1), existing)).toBeNull()
  })

  it('assigns unique ids', () => {
    const a = createProjectile(new Vector3(), new Vector3(0, 0, -1), [])!
    const b = createProjectile(new Vector3(), new Vector3(0, 0, -1), [])!
    expect(a.id).not.toBe(b.id)
  })
})

describe('stepProjectiles', () => {
  it('moves each projectile by velocity * dt', () => {
    const p = createProjectile(new Vector3(0, 0, 0), new Vector3(0, 0, -1), [])!
    stepProjectiles([p], 0.1)
    expect(p.position.z).toBeCloseTo(-SHOT_SPEED * 0.1, 5)
  })

  it('decrements life and reports expired ids', () => {
    const p = createProjectile(new Vector3(), new Vector3(0, 0, -1), [])!
    p.life = 0.05
    const expired = stepProjectiles([p], 0.1)
    expect(expired).toContain(p.id)
    expect(p.life).toBeLessThanOrEqual(0)
  })

  it('does not report still-living projectiles as expired', () => {
    const p = createProjectile(new Vector3(), new Vector3(0, 0, -1), [])!
    const expired = stepProjectiles([p], 0.1)
    expect(expired).toEqual([])
  })
})

describe('removeProjectiles', () => {
  it('removes the given ids in place', () => {
    const a = createProjectile(new Vector3(), new Vector3(0, 0, -1), [])!
    const b = createProjectile(new Vector3(), new Vector3(0, 0, -1), [])!
    const c = createProjectile(new Vector3(), new Vector3(0, 0, -1), [])!
    const list = [a, b, c]
    removeProjectiles(list, [b.id])
    expect(list).toHaveLength(2)
    expect(list.map((p) => p.id)).not.toContain(b.id)
  })

  it('is a no-op for an empty id list', () => {
    const a = createProjectile(new Vector3(), new Vector3(0, 0, -1), [])!
    const list = [a]
    removeProjectiles(list, [])
    expect(list).toHaveLength(1)
  })
})

describe('projectileHits', () => {
  it('finds projectiles within the radius of a target', () => {
    const a = createProjectile(new Vector3(0, 0, 0), new Vector3(0, 0, -1), [])!
    const b = createProjectile(new Vector3(100, 0, 0), new Vector3(0, 0, -1), [])!
    expect(projectileHits([a, b], new Vector3(0, 0, 0), 5)).toEqual([a.id])
  })

  it('returns an empty array when nothing is in range', () => {
    const a = createProjectile(new Vector3(100, 0, 0), new Vector3(0, 0, -1), [])!
    expect(projectileHits([a], new Vector3(0, 0, 0), 5)).toEqual([])
  })

  it('measures distance in 3D, not just one axis', () => {
    const p = createProjectile(new Vector3(3, 3, 3), new Vector3(0, 0, -1), [])!
    expect(p.position.length()).toBeGreaterThan(5)
    expect(projectileHits([p], new Vector3(0, 0, 0), 5)).toEqual([])
  })
})

describe('constants', () => {
  it('exports the expected damage value', () => {
    expect(SHOT_DAMAGE).toBe(25)
  })
})
