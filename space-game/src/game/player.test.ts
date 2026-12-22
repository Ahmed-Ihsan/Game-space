import { describe, expect, it } from 'vitest'
import { WORLD_RADIUS } from './constants'
import {
  createPlayer,
  damagePlayer,
  PLAYER_KILL_SCORE,
  PLAYER_LIVES,
  PLAYER_MAX_HP,
  respawnPlayer,
  HIT_INVULN,
  RESPAWN_INVULN,
  takeHit,
  tickPlayer,
} from './player'

describe('createPlayer', () => {
  it('creates a player with full HP and lives', () => {
    const p = createPlayer(0, 'Alice')
    expect(p.hp).toBe(PLAYER_MAX_HP)
    expect(p.lives).toBe(PLAYER_LIVES)
    expect(p.alive).toBe(true)
    expect(p.score).toBe(0)
    expect(p.invuln).toBe(RESPAWN_INVULN)
  })

  it('places the player inside the world', () => {
    const p = createPlayer(0, 'Alice')
    expect(p.position.length()).toBeLessThan(WORLD_RADIUS)
  })

  it('spreads players around the world by id', () => {
    const a = createPlayer(0, 'A')
    const b = createPlayer(1, 'B')
    expect(a.position.distanceTo(b.position)).toBeGreaterThan(100)
  })

  it('assigns different colours to different ids', () => {
    const a = createPlayer(0, 'A')
    const b = createPlayer(1, 'B')
    expect(a.color).not.toBe(b.color)
  })
})

describe('damagePlayer', () => {
  it('reduces HP by the damage amount', () => {
    const p = createPlayer(0, 'A')
    p.invuln = 0
    damagePlayer(p, 30)
    expect(p.hp).toBe(70)
    expect(p.alive).toBe(true)
  })

  it('kills the player when HP reaches 0', () => {
    const p = createPlayer(0, 'A')
    p.invuln = 0
    const died = damagePlayer(p, PLAYER_MAX_HP)
    expect(died).toBe(true)
    expect(p.alive).toBe(false)
    expect(p.lives).toBe(PLAYER_LIVES - 1)
  })

  it('does not damage an invulnerable player', () => {
    const p = createPlayer(0, 'A')
    // Fresh player has invuln > 0
    damagePlayer(p, 50)
    expect(p.hp).toBe(PLAYER_MAX_HP)
  })

  it('does not damage a dead player', () => {
    const p = createPlayer(0, 'A')
    p.invuln = 0
    p.alive = false
    damagePlayer(p, 50)
    expect(p.hp).toBe(PLAYER_MAX_HP)
  })
})

describe('respawnPlayer', () => {
  it('respawns a dead player with lives left', () => {
    const p = createPlayer(0, 'A')
    p.invuln = 0
    damagePlayer(p, PLAYER_MAX_HP)
    expect(p.alive).toBe(false)
    const respawned = respawnPlayer(p)
    expect(respawned).toBe(true)
    expect(p.alive).toBe(true)
    expect(p.hp).toBe(PLAYER_MAX_HP)
    expect(p.invuln).toBe(RESPAWN_INVULN)
  })

  it('does not respawn a player with no lives', () => {
    const p = createPlayer(0, 'A')
    p.lives = 0
    p.alive = false
    expect(respawnPlayer(p)).toBe(false)
    expect(p.alive).toBe(false)
  })

  it('resets velocity on respawn', () => {
    const p = createPlayer(0, 'A')
    p.velocity.set(100, 100, 100)
    p.invuln = 0
    damagePlayer(p, PLAYER_MAX_HP)
    respawnPlayer(p)
    expect(p.velocity.length()).toBe(0)
  })
})

describe('tickPlayer', () => {
  it('decrements invulnerability timer', () => {
    const p = createPlayer(0, 'A')
    tickPlayer(p, 1)
    expect(p.invuln).toBe(RESPAWN_INVULN - 1)
  })

  it('clamps invulnerability at 0', () => {
    const p = createPlayer(0, 'A')
    p.invuln = 0.5
    tickPlayer(p, 1)
    expect(p.invuln).toBe(0)
  })
})

describe('constants', () => {
  it('exports expected values', () => {
    expect(PLAYER_MAX_HP).toBe(100)
    expect(PLAYER_LIVES).toBe(3)
    expect(PLAYER_KILL_SCORE).toBe(10)
  })
})

describe('takeHit', () => {
  it('takes damage and grants a moment of protection', () => {
    expect(takeHit({ hp: 100, invuln: 0 }, 15)).toEqual({ hp: 85, invuln: HIT_INVULN })
  })

  it('ignores damage while protected', () => {
    expect(takeHit({ hp: 85, invuln: 0.5 }, 15)).toEqual({ hp: 85, invuln: 0.5 })
  })

  it('never goes below zero', () => {
    expect(takeHit({ hp: 10, invuln: 0 }, 25).hp).toBe(0)
  })

  it('survives a second of continuous contact at any frame rate', () => {
    for (const fps of [18, 60, 144]) {
      let state = { hp: 100, invuln: 0 }
      for (let i = 0; i < fps; i += 1) {
        state = takeHit(state, 25)
        state.invuln = Math.max(0, state.invuln - 1 / fps)
      }
      expect(state.hp).toBeGreaterThanOrEqual(50)
    }
  })
})
