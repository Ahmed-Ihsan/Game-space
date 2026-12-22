import { Quaternion, Vector3 } from 'three'
import { afterEach, describe, expect, it } from 'vitest'
import { arenaSnapshot, createArena, joinArena } from './arena'
import { BOOST_DURATION, BOOST_FORCE } from './constants'
import { createShipState, neutralInput, stepBoost, stepFlight } from './flight'
import { followServer, SNAP_DISTANCE } from './follow'
import { BOSS_RANGE, bossUpdate, createPlanets, damagePlanet } from './planets'
import { stickAxes } from './pointer'
import { createRng } from './rng'
import { getCrewBonuses, INITIAL_CREW } from './shipInterior'
import { useGameStore } from './store'
import { lookDirection, turnView } from './walk'
import { createEnemy } from './enemies'

afterEach(() => useGameStore.getState().quitToMenu())

describe('boss planet', () => {
  it('is the largest planet of every system', () => {
    for (const seed of [1, 2, 3]) {
      const planets = createPlanets(createRng(seed))
      const bosses = planets.filter((p) => p.isBoss)
      expect(bosses).toHaveLength(1)
      expect(bosses[0].radius).toBe(Math.max(...planets.map((p) => p.radius)))
      expect(bosses[0].shieldHp).toBeGreaterThan(0)
    }
  })

  it('fires only at a ship in range', () => {
    const boss = createPlanets(createRng(1)).find((p) => p.isBoss)!
    const at = (height: number) => boss.position.clone().add(new Vector3(0, boss.radius + height, 0))
    expect(bossUpdate(boss, at(BOSS_RANGE + 10), 10)).toBeNull()
    expect(bossUpdate(boss, at(BOSS_RANGE - 10), 10)).not.toBeNull()
  })
})

describe('starting over', () => {
  it('brings back planets, asteroids and power-ups', () => {
    const { planets, asteroids, powerups, startGame } = useGameStore.getState()
    const counts = [asteroids.length, powerups.length]
    while (!planets[2].destroyed) damagePlanet(planets[2], 50)
    asteroids.length = 0
    powerups[0].collected = true

    startGame()
    const after = useGameStore.getState()
    expect(after.planets[2]).toMatchObject({ destroyed: false, hp: planets[2].maxHp, shieldHp: planets[2].shieldMaxHp })
    // Moons and rings are built from the array, so it has to be a new one.
    expect(after.planets).not.toBe(planets)
    expect([after.asteroids.length, after.powerups.length]).toEqual(counts)
    expect(after.powerups.some((p) => p.collected)).toBe(false)
  })
})

describe('online world', () => {
  const online = () => {
    const arena = createArena(11)
    const me = joinArena(arena, 4, 'Me')
    joinArena(arena, 5, 'Rival')
    useGameStore.getState().enterOnline(4, 11)
    return { arena, me }
  }

  it('flies among the planets of the server', () => {
    const { arena } = online()
    const { planets, asteroids, blackHoles, powerups } = useGameStore.getState()
    expect(planets.map((p) => p.position.toArray())).toEqual(arena.planets.map((p) => p.position.toArray()))
    expect([asteroids.length, blackHoles.length, powerups.length]).toEqual([0, 0, 0])
  })

  it('shows the pilot their own hull and score, and only others as rivals', () => {
    const { arena, me } = online()
    Object.assign(me.player, { hp: 40.2, score: 12, lives: 2 })
    me.energy = 55
    useGameStore.getState().applySnapshot(arenaSnapshot(arena))
    const state = useGameStore.getState()
    expect(state).toMatchObject({ hp: 41, score: 12, lives: 2, energy: 55 })
    expect(state.self?.name).toBe('Me')
    expect(state.remotePlayers.map((p) => p.name)).toEqual(['Rival'])
  })

  it('replaces the planet array only when a planet or its shield goes', () => {
    const { arena } = online()
    const before = useGameStore.getState().planets
    arena.planets[3].hp -= 5
    useGameStore.getState().applySnapshot(arenaSnapshot(arena))
    expect(useGameStore.getState().planets).toBe(before)
    arena.planets[3].destroyed = true
    useGameStore.getState().applySnapshot(arenaSnapshot(arena))
    expect(useGameStore.getState().planets).not.toBe(before)
    expect(useGameStore.getState().planets[3].destroyed).toBe(true)
  })

  it('keeps enemy kinds and headings', () => {
    const { arena } = online()
    arena.enemies.push(createEnemy(new Vector3(), 'bomber'))
    arena.enemies[0].quaternion.set(0, 1, 0, 0)
    useGameStore.getState().applySnapshot(arenaSnapshot(arena))
    const [enemy] = useGameStore.getState().enemies
    expect(enemy.kind).toBe('bomber')
    expect(enemy.quaternion.y).toBe(1)
  })

  it('returns to the solo world, and ignores a late message', () => {
    const solo = useGameStore.getState()
    const soloPlaces = solo.planets.map((p) => p.position.toArray())
    const { arena } = online()
    useGameStore.getState().quitToMenu()
    useGameStore.getState().applySnapshot(arenaSnapshot(arena))
    const state = useGameStore.getState()
    expect(state.planets.map((p) => p.position.toArray())).toEqual(soloPlaces)
    expect(state.blackHoles).toEqual(solo.blackHoles)
    expect(state.asteroids.length).toBeGreaterThan(0)
    expect(state).toMatchObject({ online: false, self: null, remotePlayers: [], score: 0 })
  })
})

describe('followServer', () => {
  const target = () => ({
    position: [10, 0, 0] as [number, number, number],
    velocity: [20, 0, 0] as [number, number, number],
    quaternion: [0, 1, 0, 0] as [number, number, number, number],
    bank: 0.2,
  })

  it('closes in on a server ship that keeps moving', () => {
    const ship = createShipState()
    ship.position.set(0, 0, 0)
    const server = target()
    for (let i = 0; i < 60; i += 1) followServer(ship, server, 1 / 60)
    expect(server.position[0]).toBeCloseTo(30)
    expect(ship.position.x).toBeGreaterThan(29.5)
    expect(ship.quaternion.angleTo(new Quaternion(0, 1, 0, 0))).toBeLessThan(0.01)
  })

  it('jumps when the server moves the ship, as a respawn does', () => {
    const ship = createShipState()
    ship.position.set(SNAP_DISTANCE * 3, 0, 0)
    followServer(ship, target(), 1 / 60)
    expect(ship.position.x).toBeLessThan(11)
  })
})

describe('ship handling', () => {
  it('gives a boost the same push at any frame rate', () => {
    const push = (fps: number) => {
      const ship = createShipState()
      let left = BOOST_DURATION
      while (left > 0) left = stepBoost(ship, left, 1 / fps)
      return ship.velocity.length()
    }
    expect(push(30)).toBeCloseTo(BOOST_FORCE * BOOST_DURATION)
    expect(push(144)).toBeCloseTo(BOOST_FORCE * BOOST_DURATION)
  })

  it('turns faster with a pilot on duty, even at full deflection', () => {
    const turned = (rate: number) => {
      const ship = createShipState()
      stepFlight(ship, { ...neutralInput(), pointer: { x: 1, y: 0 } }, 1 / 60, [], rate)
      return ship.quaternion.angleTo(new Quaternion())
    }
    expect(turned(1.15)).toBeCloseTo(turned(1) * 1.15)
  })

  it('has a medic on duty repair the hull', () => {
    expect(getCrewBonuses(INITIAL_CREW).hullRepair).toBe(0)
    expect(getCrewBonuses(INITIAL_CREW.map((c) => ({ ...c, assigned: true }))).hullRepair).toBeGreaterThan(0)
  })
})

describe('walking by touch', () => {
  it('turns the view without rolling it, and stops at straight up', () => {
    const view = new Quaternion()
    turnView(view, Math.PI / 2, 0)
    expect(lookDirection(view).x).toBeCloseTo(-1)
    turnView(view, 0, 9)
    expect(lookDirection(view).y).toBeGreaterThan(0.99)
    expect(new Vector3(1, 0, 0).applyQuaternion(view).y).toBeCloseTo(0)
  })

  it('reads a thumb stick as -1..1 with a still centre', () => {
    expect(stickAxes(2, -2, 50)).toEqual({ x: 0, y: 0 })
    const far = stickAxes(0, -500, 50)
    expect(far.x).toBeCloseTo(0)
    expect(far.y).toBeCloseTo(1)
  })
})
