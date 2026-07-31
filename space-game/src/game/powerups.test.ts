import { describe, expect, it } from 'vitest'
import { Vector3 } from 'three'
import {
  activeEffect,
  collectPowerUps,
  createPowerUps,
  POWERUP_COUNT,
  POWERUP_DURATION,
  POWERUP_RADIUS,
  randomPowerUpPosition,
  type PowerUp,
  type PowerUpType,
} from './powerups'
import { WORLD_RADIUS } from './constants'
import { createRng } from './rng'

describe('createPowerUps', () => {
  it('creates the requested number of power-ups with unique ids', () => {
    const powerups = createPowerUps(createRng(1), POWERUP_COUNT)
    expect(powerups).toHaveLength(POWERUP_COUNT)
    expect(new Set(powerups.map((p) => p.id)).size).toBe(POWERUP_COUNT)
  })

  it('places every power-up within 80% of WORLD_RADIUS and away from the origin', () => {
    const powerups = createPowerUps(createRng(2), POWERUP_COUNT)
    const limit = WORLD_RADIUS * 0.8
    for (const pu of powerups) {
      expect(pu.position.length()).toBeLessThanOrEqual(limit)
      expect(pu.position.length()).toBeGreaterThan(0)
    }
  })

  it('assigns each power-up a valid type', () => {
    const validTypes: PowerUpType[] = ['shield', 'speed', 'rapidfire', 'tripleShot']
    const powerups = createPowerUps(createRng(3), POWERUP_COUNT)
    for (const pu of powerups) {
      expect(validTypes).toContain(pu.type)
    }
  })

  it('starts every power-up uncollected with zero active time', () => {
    const powerups = createPowerUps(createRng(4), POWERUP_COUNT)
    for (const pu of powerups) {
      expect(pu.collected).toBe(false)
      expect(pu.activeTime).toBe(0)
    }
  })

  it('is deterministic for a given seed', () => {
    const a = createPowerUps(createRng(42), 8)
    const b = createPowerUps(createRng(42), 8)
    // Positions and types match; ids differ because nextId is module-global,
    // so compare the placement-relevant fields only.
    expect(a.map((p) => p.position.toArray())).toEqual(b.map((p) => p.position.toArray()))
    expect(a.map((p) => p.type)).toEqual(b.map((p) => p.type))
  })

  it('produces a mix of types across a run', () => {
    const powerups = createPowerUps(createRng(7), 40)
    const types = new Set(powerups.map((p) => p.type))
    expect(types.size).toBeGreaterThan(1)
  })
})

describe('randomPowerUpPosition', () => {
  it('places within the given world radius', () => {
    const rng = createRng(99)
    const target = new Vector3()
    for (let i = 0; i < 200; i += 1) {
      randomPowerUpPosition(rng, target, WORLD_RADIUS)
      expect(target.length()).toBeLessThanOrEqual(WORLD_RADIUS * 0.8)
    }
  })

  it('keeps the position away from the origin', () => {
    const rng = createRng(100)
    const target = new Vector3()
    for (let i = 0; i < 200; i += 1) {
      randomPowerUpPosition(rng, target, WORLD_RADIUS)
      expect(target.length()).toBeGreaterThan(0)
    }
  })

  it('writes into the provided target vector', () => {
    const target = new Vector3(999, 999, 999)
    randomPowerUpPosition(createRng(1), target, WORLD_RADIUS)
    expect(target.length()).toBeLessThanOrEqual(WORLD_RADIUS * 0.8)
  })

  it('respects a custom world radius', () => {
    const rng = createRng(5)
    const target = new Vector3()
    const small = 200
    for (let i = 0; i < 100; i += 1) {
      randomPowerUpPosition(rng, target, small)
      expect(target.length()).toBeLessThanOrEqual(small * 0.8)
    }
  })
})

describe('collectPowerUps', () => {
  const puAt = (
    id: number,
    x: number,
    y = 0,
    z = 0,
    type: PowerUpType = 'shield',
  ): PowerUp => ({
    id,
    type,
    position: new Vector3(x, y, z),
    activeTime: 0,
    collected: false,
  })

  it('collects a power-up inside the radius', () => {
    const powerups = [puAt(1, POWERUP_RADIUS * 0.5)]
    expect(collectPowerUps(powerups, new Vector3(), POWERUP_RADIUS)).toEqual([1])
    expect(powerups[0].collected).toBe(true)
  })

  it('leaves a power-up outside the radius untouched', () => {
    const powerups = [puAt(1, POWERUP_RADIUS * 1.5)]
    expect(collectPowerUps(powerups, new Vector3(), POWERUP_RADIUS)).toEqual([])
    expect(powerups[0].collected).toBe(false)
  })

  it('measures distance in all three axes', () => {
    const off = POWERUP_RADIUS * 0.7
    const powerups = [puAt(1, off, off, off)]
    expect(powerups[0].position.length()).toBeGreaterThan(POWERUP_RADIUS)
    expect(collectPowerUps(powerups, new Vector3(), POWERUP_RADIUS)).toEqual([])
  })

  it('collects every power-up in range at once', () => {
    const powerups = [puAt(1, 0), puAt(2, 500), puAt(3, POWERUP_RADIUS * 0.9)]
    expect(collectPowerUps(powerups, new Vector3(), POWERUP_RADIUS)).toEqual([1, 3])
  })

  it('measures from the ship position, not the origin', () => {
    const powerups = [puAt(1, 100)]
    expect(collectPowerUps(powerups, new Vector3(100, 0, 0), POWERUP_RADIUS)).toEqual([1])
  })

  it('does not re-report an already-collected power-up', () => {
    const powerups = [puAt(1, 0)]
    expect(collectPowerUps(powerups, new Vector3(), POWERUP_RADIUS)).toEqual([1])
    expect(collectPowerUps(powerups, new Vector3(), POWERUP_RADIUS)).toEqual([])
  })

  it('skips power-ups marked collected before the call', () => {
    const powerups = [puAt(1, 0)]
    powerups[0].collected = true
    expect(collectPowerUps(powerups, new Vector3(), POWERUP_RADIUS)).toEqual([])
  })
})

describe('activeEffect', () => {
  it('shield grants a shield and no other modifiers', () => {
    const e = activeEffect('shield')
    expect(e.shield).toBe(true)
    expect(e.speedBoost).toBe(1)
    expect(e.fireRateMult).toBe(1)
    expect(e.tripleShot).toBe(false)
  })

  it('speed grants a speed boost and no shield', () => {
    const e = activeEffect('speed')
    expect(e.shield).toBe(false)
    expect(e.speedBoost).toBeGreaterThan(1)
    expect(e.fireRateMult).toBe(1)
    expect(e.tripleShot).toBe(false)
  })

  it('rapidfire grants a fire-rate multiplier and no shield', () => {
    const e = activeEffect('rapidfire')
    expect(e.shield).toBe(false)
    expect(e.speedBoost).toBe(1)
    expect(e.fireRateMult).toBeGreaterThan(1)
    expect(e.tripleShot).toBe(false)
  })

  it('tripleShot enables triple shot and no shield', () => {
    const e = activeEffect('tripleShot')
    expect(e.shield).toBe(false)
    expect(e.speedBoost).toBe(1)
    expect(e.fireRateMult).toBe(1)
    expect(e.tripleShot).toBe(true)
  })

  it('returns a fresh object per call', () => {
    expect(activeEffect('shield')).not.toBe(activeEffect('shield'))
  })
})

describe('constants', () => {
  it('exports a sensible duration', () => {
    expect(POWERUP_DURATION).toBeGreaterThan(0)
  })

  it('exports a positive radius', () => {
    expect(POWERUP_RADIUS).toBeGreaterThan(0)
  })
})
