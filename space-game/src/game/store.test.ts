import { afterEach, describe, expect, it } from 'vitest'
import { MIN_SPAWN_DISTANCE, PICKUP_RADIUS } from './constants'
import { collectPickups } from './pickups'
import { ship } from './shipState'
import { useGameStore } from './store'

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
