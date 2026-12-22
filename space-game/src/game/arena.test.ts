import { Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { arenaSnapshot, createArena, joinArena, leaveArena, OUT_OF_SHIPS_TIME, receiveInput, RESPAWN_TIME, stepArena } from './arena'
import { ENEMY_STATS, createEnemy } from './enemies'
import { PLAYER_KILL_SCORE, PLAYER_LIVES, PLAYER_MAX_HP } from './player'
import { createPlanets } from './planets'
import { createRng } from './rng'
import { createProjectile } from './weapons'

const TICK = 0.05

/** An arena with nothing in it but the pilots, so only they can act. */
function emptyArena() {
  const arena = createArena(7)
  arena.planets.length = 0
  arena.orbs.length = 0
  return arena
}

function run(arena: ReturnType<typeof createArena>, seconds: number) {
  for (let t = 0; t < seconds; t += TICK) {
    arena.enemies.length = 0
    stepArena(arena, TICK)
  }
}

describe('arena', () => {
  it('builds the planets a client gets from the same seed', () => {
    const arena = createArena(42)
    const planets = createPlanets(createRng(42))
    expect(arena.planets.map((p) => p.position.toArray())).toEqual(planets.map((p) => p.position.toArray()))
  })

  it('has no ship for someone who has not joined', () => {
    expect(arenaSnapshot(createArena(1)).players).toEqual([])
  })

  it('flies the ship of the pilot who thrusts', () => {
    const arena = emptyArena()
    const pilot = joinArena(arena, 3, 'Ada')
    const start = pilot.ship.position.clone()
    receiveInput(arena, 3, { thrust: true })
    run(arena, 1)
    expect(pilot.ship.position.distanceTo(start)).toBeGreaterThan(5)
    const [player] = arenaSnapshot(arena).players
    expect(player).toMatchObject({ id: 3, name: 'Ada' })
    expect(new Vector3(...player.position).distanceTo(pilot.ship.position)).toBeLessThan(0.1)
  })

  it('does not let a pilot shoot themselves', () => {
    const arena = emptyArena()
    const pilot = joinArena(arena, 0, 'Ada')
    pilot.player.invuln = 0
    receiveInput(arena, 0, { thrust: true })
    for (let i = 0; i < 60; i += 1) {
      receiveInput(arena, 0, { thrust: true, fire: true })
      stepArena(arena, TICK)
      arena.enemies.length = 0
    }
    expect(pilot.player.hp).toBe(PLAYER_MAX_HP)
  })

  it('keeps a shot asked for between two ticks', () => {
    const arena = emptyArena()
    joinArena(arena, 0, 'Ada')
    receiveInput(arena, 0, { fire: true })
    receiveInput(arena, 0, { fire: false })
    stepArena(arena, TICK)
    expect(arena.projectiles).toHaveLength(1)
    stepArena(arena, TICK)
    expect(arena.projectiles).toHaveLength(1)
  })

  it('boosts, and charges energy for it', () => {
    const arena = emptyArena()
    const pilot = joinArena(arena, 0, 'Ada')
    receiveInput(arena, 0, { boost: true })
    run(arena, 0.3)
    expect(pilot.ship.velocity.length()).toBeGreaterThan(15)
    expect(pilot.energy).toBeLessThan(80)
  })

  it('ignores input that is not a number', () => {
    const arena = emptyArena()
    const pilot = joinArena(arena, 0, 'Ada')
    receiveInput(arena, 0, { pointer: { x: 'left', y: 1e9 }, roll: null })
    receiveInput(arena, 0, 'nonsense')
    stepArena(arena, TICK)
    expect(pilot.input.pointer).toEqual({ x: 0, y: 1 })
    expect(Number.isFinite(pilot.ship.quaternion.x)).toBe(true)
  })

  it('scores an enemy for the pilot who shot it', () => {
    const arena = emptyArena()
    const pilot = joinArena(arena, 0, 'Ada')
    const enemy = createEnemy(new Vector3(), 'interceptor')
    enemy.position.set(0, 0, 0)
    arena.enemies.push(enemy)
    arena.projectiles.push(createProjectile(new Vector3(0, 0, 5), new Vector3(0, 0, -1), [], 0)!)
    stepArena(arena, TICK)
    expect(arena.enemies).not.toContain(enemy)
    expect(pilot.player.score).toBe(ENEMY_STATS.interceptor.score)
  })

  it('scores a rival for the pilot who shot them down', () => {
    const arena = emptyArena()
    const shooter = joinArena(arena, 0, 'Ada')
    const target = joinArena(arena, 1, 'Bo')
    target.player.invuln = 0
    target.player.hp = 1
    const from = target.ship.position.clone().add(new Vector3(0, 6, 0))
    arena.projectiles.push(createProjectile(from, new Vector3(0, -1, 0), [], 0)!)
    stepArena(arena, TICK)
    expect(target.player.alive).toBe(false)
    expect(shooter.player.score).toBe(PLAYER_KILL_SCORE)
  })

  it('brings a lost ship back, and starts a pilot with none left over from zero', () => {
    const arena = emptyArena()
    const { player } = joinArena(arena, 0, 'Ada')
    Object.assign(player, { alive: false, hp: 0, lives: 1, score: 30 })
    run(arena, RESPAWN_TIME + 0.1)
    expect(player).toMatchObject({ alive: true, lives: 1, score: 30 })

    Object.assign(player, { alive: false, hp: 0, lives: 0 })
    run(arena, RESPAWN_TIME + 0.1)
    expect(player.alive).toBe(false)
    run(arena, OUT_OF_SHIPS_TIME - RESPAWN_TIME)
    expect(player).toMatchObject({ alive: true, lives: PLAYER_LIVES, score: 0 })
  })

  it('mends the world for the first pilot into an empty arena', () => {
    const arena = createArena(7)
    joinArena(arena, 0, 'Ada')
    arena.planets[4].destroyed = true
    leaveArena(arena, 0)
    joinArena(arena, 1, 'Bo')
    expect(arena.planets[4].destroyed).toBe(false)
  })
})
