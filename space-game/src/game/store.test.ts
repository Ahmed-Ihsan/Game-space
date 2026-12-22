import { afterEach, describe, expect, it, vi } from 'vitest'
import { STRUCTURE_DEFS } from './base'
import { MIN_SPAWN_DISTANCE, PICKUP_RADIUS } from './constants'
import { createEnemy } from './enemies'
import { collectPickups } from './pickups'
import { PLAYER_LIVES, PLAYER_MAX_HP } from './player'
import { loadLeaderboard } from './progression'
import { ship, SHIP_START } from './shipState'
import { useGameStore } from './store'
import { createProjectile } from './weapons'

afterEach(() => {
  ship.position.set(0, 0, 0)
  ship.velocity.set(0, 0, 0)
})

describe('game store', () => {
  it('scores and respawns an orb, the way the game loop drives it', () => {
    const store = useGameStore.getState()
    const orb = store.orbs[0]
    const origin = orb.position.clone()
    const scoreBefore = store.score

    // Fly the ship right onto the orb.
    ship.position.copy(orb.position)
    const collected = collectPickups(store.orbs, ship.position, PICKUP_RADIUS)
    expect(collected).toContain(orb.id)

    store.collect(collected)
    expect(useGameStore.getState().score).toBe(scoreBefore + collected.length)
    expect(orb.position.distanceTo(origin)).toBeGreaterThan(0)
    expect(orb.position.distanceTo(ship.position)).toBeGreaterThanOrEqual(MIN_SPAWN_DISTANCE)
    // ...and it is no longer collectable from where it was picked up.
    expect(collectPickups([orb], ship.position, PICKUP_RADIUS)).toEqual([])
  })

  it('keeps the orb array identity stable so the instanced renderer is not rebuilt', () => {
    const orbs = useGameStore.getState().orbs
    useGameStore.getState().collect([orbs[1].id])
    expect(useGameStore.getState().orbs).toBe(orbs)
  })

  it('ignores an empty pickup batch instead of touching the score', () => {
    const scoreBefore = useGameStore.getState().score
    useGameStore.getState().collect([])
    expect(useGameStore.getState().score).toBe(scoreBefore)
  })

  it('ignores an unknown orb id', () => {
    const scoreBefore = useGameStore.getState().score
    expect(() => useGameStore.getState().collect([9999])).not.toThrow()
    expect(useGameStore.getState().score).toBe(scoreBefore)
  })

  it('publishes speed as a rounded value and skips no-op updates', () => {
    const { setSpeed } = useGameStore.getState()
    setSpeed(42.4)
    expect(useGameStore.getState().speed).toBe(42)

    let updates = 0
    const unsubscribe = useGameStore.subscribe(() => {
      updates += 1
    })
    setSpeed(42.1)
    expect(updates).toBe(0)
    setSpeed(43.9)
    expect(updates).toBe(1)
    unsubscribe()
  })
})

describe('round bookkeeping', () => {
  it('counts kills and remembers the best combo after it is lost', () => {
    const store = useGameStore.getState()
    store.startGame()
    store.registerKills(['fighter', 'bomber'])
    store.registerKills(['interceptor'])
    store.registerDeath()
    store.registerKills(['fighter'])
    const state = useGameStore.getState()
    expect(state.combo).toBe(1)
    expect(state.roundStats).toEqual({ kills: 4, deaths: 1, maxCombo: 3 })
  })

  it('lists each kill in the kill feed', () => {
    useGameStore.getState().startGame()
    useGameStore.getState().registerKills(['fighter', 'bomber'])
    expect(useGameStore.getState().killFeed.map((k) => k.victim)).toEqual(['Fighter', 'Bomber'])
  })

  it('starts a new game without anything left from the last one', () => {
    const store = useGameStore.getState()
    store.setEnemies([createEnemy(ship.position)])
    store.setProjectiles([createProjectile(ship.position, ship.position, [])!])
    store.registerKills(['fighter'])
    store.registerDeath()
    store.restartGame()
    const state = useGameStore.getState()
    expect(state.enemies).toEqual([])
    expect(state.projectiles).toEqual([])
    expect(state.killFeed).toEqual([])
    expect(state.roundStats).toEqual({ kills: 0, deaths: 0, maxCombo: 0 })
  })
})

describe('menus', () => {
  it('starts a new game unpaused, even from the pause menu', () => {
    const store = useGameStore.getState()
    store.startGame()
    store.setPaused(true)
    store.restartGame()
    expect(useGameStore.getState().paused).toBe(false)
  })

  it('restarts in space, wherever the player was', () => {
    const store = useGameStore.getState()
    store.enterSurface(3, 'Keban', 'ice')
    store.enterShipInterior()
    store.startGame()
    const { surfaceMode, shipInteriorMode } = useGameStore.getState()
    expect([surfaceMode.active, shipInteriorMode.active]).toEqual([false, false])
  })

  it('carries nothing from a solo run into the next game', () => {
    const store = useGameStore.getState()
    store.startGame()
    store.addScore(50)
    store.registerKills(['fighter', 'fighter'])
    store.quitToMenu()
    const { score, combo, killFeed, objective } = useGameStore.getState()
    expect({ score, combo, killFeed, objective }).toEqual({ score: 0, combo: 0, killFeed: [], objective: null })
  })

  it('returns to the main menu with a fresh ship', () => {
    const store = useGameStore.getState()
    store.setHp(0, 0)
    store.setPaused(true)
    ship.position.set(900, 5, 5)
    store.quitToMenu()
    const state = useGameStore.getState()
    expect([state.gamePhase, state.paused, state.online]).toEqual(['menu', false, false])
    expect([state.hp, state.lives]).toEqual([PLAYER_MAX_HP, PLAYER_LIVES])
    expect(ship.position.x).toBe(SHIP_START[0])
  })
})

describe('ending a run', () => {
  it('saves the run once and keeps the best score from before it', () => {
    const saved = new Map<string, string>()
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => saved.get(key) ?? null,
      setItem: (key: string, value: string) => saved.set(key, value),
    })
    const store = useGameStore.getState()

    store.startGame()
    store.addScore(40)
    store.endGame()
    expect(useGameStore.getState().previousBest).toBe(0)

    store.startGame()
    store.addScore(25)
    store.endGame()
    store.endGame()
    expect(useGameStore.getState().previousBest).toBe(40)
    expect(loadLeaderboard().map((run) => run.score)).toEqual([40, 25])
    vi.unstubAllGlobals()
  })
})

describe('claiming a planet', () => {
  it('costs what the button says', () => {
    const store = useGameStore.getState()
    const price = STRUCTURE_DEFS.command.cost
    useGameStore.setState({ bases: [], score: price - 1 })
    store.claimBase(3, 'Outpost')
    expect(useGameStore.getState().bases).toHaveLength(0)

    useGameStore.setState({ score: price + 20 })
    store.claimBase(3, 'Outpost')
    expect(useGameStore.getState().bases).toHaveLength(1)
    expect(useGameStore.getState().score).toBe(20)
  })

  it('leaves the surface when quitting to the menu', () => {
    const store = useGameStore.getState()
    store.enterSurface(3, 'Keban', 'ice')
    store.quitToMenu()
    expect(useGameStore.getState().surfaceMode.active).toBe(false)
  })
})
