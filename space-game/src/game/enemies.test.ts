import { describe, expect, it } from 'vitest'
import { Vector3 } from 'three'
import { createShipState } from './flight'
import {
  createEnemy,
  enemiesHitShip,
  ENEMY_CONTACT_DAMAGE,
  ENEMY_RADIUS,
  ENEMY_SCORE,
  ENEMY_STATS,
  type EnemyKind,
  MAX_ENEMIES,
  removeEnemies,
  stepEnemies,
} from './enemies'
import { WORLD_RADIUS } from './constants'

describe('createEnemy', () => {
  it('spawns at the world edge', () => {
    const enemy = createEnemy(new Vector3(0, 0, 0))
    expect(enemy.position.length()).toBeGreaterThan(WORLD_RADIUS * 0.8)
  })

  it('spawns away from the player when the player is not at the origin', () => {
    const player = new Vector3(100, 0, 0)
    const enemy = createEnemy(player)
    // Enemy should be roughly opposite the player.
    expect(enemy.position.x).toBeLessThan(0)
  })

  it('assigns unique ids', () => {
    const a = createEnemy(new Vector3())
    const b = createEnemy(new Vector3())
    expect(a.id).not.toBe(b.id)
  })

  it('defaults to the fighter kind', () => {
    const enemy = createEnemy(new Vector3())
    expect(enemy.kind).toBe('fighter')
  })

  it('honors the requested kind', () => {
    const enemy = createEnemy(new Vector3(), 'bomber')
    expect(enemy.kind).toBe('bomber')
  })

  it('initializes hp and maxHp from the kind stats', () => {
    const bomber = createEnemy(new Vector3(), 'bomber')
    expect(bomber.hp).toBe(ENEMY_STATS.bomber.hp)
    expect(bomber.maxHp).toBe(ENEMY_STATS.bomber.hp)
  })
})

describe('ENEMY_STATS', () => {
  const kinds: EnemyKind[] = ['fighter', 'interceptor', 'bomber']

  it('fighter stats match the existing behavior', () => {
    expect(ENEMY_STATS.fighter).toEqual({
      speed: 80,
      radius: 2.5,
      hp: 1,
      contactDamage: 15,
      score: 10,
    })
  })

  it('interceptor is faster, smaller, and worth more', () => {
    expect(ENEMY_STATS.interceptor).toEqual({
      speed: 140,
      radius: 1.8,
      hp: 1,
      contactDamage: 10,
      score: 15,
    })
  })

  it('bomber is slow, tanky, and high damage', () => {
    expect(ENEMY_STATS.bomber).toEqual({
      speed: 50,
      radius: 3.5,
      hp: 3,
      contactDamage: 25,
      score: 25,
    })
  })

  it('covers every kind', () => {
    for (const kind of kinds) {
      expect(ENEMY_STATS[kind]).toBeDefined()
    }
  })
})

describe('stepEnemies', () => {
  it('turns the enemy toward the player', () => {
    const player = createShipState()
    player.position.set(0, 0, -200)
    const enemy = createEnemy(player.position)
    // Enemy spawns at world edge opposite the player (+Z), player is at -Z.
    // After stepping, enemy should face -Z (toward the player).
    for (let i = 0; i < 300; i += 1) stepEnemies([enemy], player, 1 / 60)
    const forward = new Vector3(0, 0, -1).applyQuaternion(enemy.quaternion)
    expect(forward.z).toBeLessThan(-0.8)
  })

  it('moves the enemy toward the player over time', () => {
    const player = createShipState()
    player.position.set(0, 0, -200)
    const enemy = createEnemy(player.position)
    const initialDist = enemy.position.distanceTo(player.position)
    for (let i = 0; i < 300; i += 1) stepEnemies([enemy], player, 1 / 60)
    const finalDist = enemy.position.distanceTo(player.position)
    expect(finalDist).toBeLessThan(initialDist)
  })

  it('does not produce NaNs over a long run', () => {
    const player = createShipState()
    player.position.set(50, -30, 100)
    const enemy = createEnemy(player.position)
    for (let i = 0; i < 2000; i += 1) stepEnemies([enemy], player, 1 / 60)
    expect(Number.isNaN(enemy.position.x)).toBe(false)
    expect(enemy.quaternion.length()).toBeCloseTo(1, 5)
  })

  it('handles an empty enemy list', () => {
    expect(() => stepEnemies([], createShipState(), 1 / 60)).not.toThrow()
  })

  it('moves faster kinds toward the player more quickly', () => {
    const player = createShipState()
    player.position.set(0, 0, -200)
    const fighter = createEnemy(player.position, 'fighter')
    const interceptor = createEnemy(player.position, 'interceptor')
    // They spawn at random distances, so compare how much each one closes.
    const distance = (enemy: typeof fighter) => enemy.position.distanceTo(player.position)
    const fighterStart = distance(fighter)
    const interceptorStart = distance(interceptor)
    for (let i = 0; i < 60; i += 1) {
      stepEnemies([fighter, interceptor], player, 1 / 60)
    }
    expect(interceptorStart - distance(interceptor)).toBeGreaterThan(fighterStart - distance(fighter))
  })
})

describe('enemiesHitShip', () => {
  it('detects contact when an enemy is at the ship position', () => {
    const enemy = createEnemy(new Vector3())
    enemy.position.set(0, 0, 0)
    expect(enemiesHitShip([enemy], new Vector3(0, 0, 0))).toContain(enemy.id)
  })

  it('detects contact within the radius', () => {
    const enemy = createEnemy(new Vector3())
    enemy.position.set(ENEMY_RADIUS * 0.5, 0, 0)
    expect(enemiesHitShip([enemy], new Vector3(0, 0, 0))).toContain(enemy.id)
  })

  it('does not report a hit when the enemy is far', () => {
    const enemy = createEnemy(new Vector3())
    enemy.position.set(100, 0, 0)
    expect(enemiesHitShip([enemy], new Vector3(0, 0, 0))).toEqual([])
  })

  it('uses the kind radius for contact detection', () => {
    const bomber = createEnemy(new Vector3(), 'bomber')
    const r = ENEMY_STATS.bomber.radius
    // Just inside the bomber radius should hit.
    bomber.position.set(r * 0.9, 0, 0)
    expect(enemiesHitShip([bomber], new Vector3(0, 0, 0))).toContain(bomber.id)
    // Just outside should miss.
    bomber.position.set(r * 1.2, 0, 0)
    expect(enemiesHitShip([bomber], new Vector3(0, 0, 0))).toEqual([])
  })
})

describe('removeEnemies', () => {
  it('removes the given ids in place', () => {
    const a = createEnemy(new Vector3())
    const b = createEnemy(new Vector3())
    const c = createEnemy(new Vector3())
    const list = [a, b, c]
    removeEnemies(list, [b.id])
    expect(list).toHaveLength(2)
    expect(list.map((e) => e.id)).not.toContain(b.id)
  })

  it('is a no-op for an empty id list', () => {
    const a = createEnemy(new Vector3())
    const list = [a]
    removeEnemies(list, [])
    expect(list).toHaveLength(1)
  })
})

describe('constants', () => {
  it('exports expected gameplay values', () => {
    expect(MAX_ENEMIES).toBe(15)
    expect(ENEMY_CONTACT_DAMAGE).toBe(30)
    expect(ENEMY_SCORE).toBe(5)
  })
})
