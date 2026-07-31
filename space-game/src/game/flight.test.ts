import { describe, expect, it } from 'vitest'
import { Euler, Vector3 } from 'three'
import { createShipState, forwardDirection, neutralInput, stepFlight } from './flight'
import { BOUNDARY_PUSH, DRAG, MAX_DT, THRUST, WORLD_RADIUS } from './constants'
import { createPlanets } from './planets'
import { createRng } from './rng'

function advance(state = createShipState(), input = neutralInput(), steps = 1, dt = 1 / 60) {
  for (let i = 0; i < steps; i += 1) stepFlight(state, { ...input }, dt)
  return state
}

describe('stepFlight', () => {
  it('accelerates along the current heading while thrusting', () => {
    const state = advance(createShipState(), { ...neutralInput(), thrust: true }, 1, 0.1)
    // A fresh ship faces -Z, so thrust must produce -Z velocity and nothing else.
    expect(state.velocity.z).toBeLessThan(0)
    expect(Math.abs(state.velocity.x)).toBeLessThan(1e-9)
    expect(Math.abs(state.velocity.y)).toBeLessThan(1e-9)
    expect(state.position.z).toBeLessThan(0)
  })

  it('thrusts along the new heading after the ship turns', () => {
    const state = createShipState()
    advance(state, { ...neutralInput(), pointer: { x: 1, y: 0 } }, 60)
    advance(state, { ...neutralInput(), thrust: true }, 30)
    // Turning right then thrusting must build velocity toward +X.
    expect(state.velocity.x).toBeGreaterThan(0)
    expect(forwardDirection(state).x).toBeGreaterThan(0)
  })

  it('converges to the drag-determined top speed rather than growing forever', () => {
    const cap = THRUST / DRAG
    const state = createShipState()
    // Pinned to the origin so the boundary force cannot skew the speed reading.
    for (let i = 0; i < 2000; i += 1) {
      stepFlight(state, { ...neutralInput(), thrust: true }, 1 / 60)
      state.position.set(0, 0, 0)
    }
    expect(state.velocity.length()).toBeLessThanOrEqual(cap + 1e-6)
    expect(state.velocity.length()).toBeGreaterThan(cap * 0.95)
  })

  it('holds the ship at a bounded distance even under permanent full thrust', () => {
    const state = advance(createShipState(), { ...neutralInput(), thrust: true }, 4000)
    // Thrust and the boundary force balance out, so the ship cannot escape.
    expect(state.position.length()).toBeLessThan(WORLD_RADIUS * 1.5)
    expect(state.position.length()).toBeGreaterThan(WORLD_RADIUS)
  })

  it('decays velocity faster with the airbrake than while coasting', () => {
    const moving = () => {
      const s = createShipState()
      s.velocity.set(0, 0, -100)
      return s
    }
    const coasting = advance(moving(), neutralInput(), 60)
    const braking = advance(moving(), { ...neutralInput(), brake: true }, 60)
    expect(braking.velocity.length()).toBeLessThan(coasting.velocity.length())
    expect(coasting.velocity.length()).toBeLessThan(100)
  })

  it('yaws right for a right-of-centre pointer and left for left-of-centre', () => {
    const right = forwardDirection(advance(createShipState(), { ...neutralInput(), pointer: { x: 1, y: 0 } }, 30))
    const left = forwardDirection(advance(createShipState(), { ...neutralInput(), pointer: { x: -1, y: 0 } }, 30))
    expect(right.x).toBeGreaterThan(0)
    expect(left.x).toBeLessThan(0)
  })

  it('pitches the nose up for a pointer above centre', () => {
    const up = forwardDirection(advance(createShipState(), { ...neutralInput(), pointer: { x: 0, y: 1 } }, 30))
    expect(up.y).toBeGreaterThan(0)
  })

  it('banks into the turn and returns level when the pointer is centred', () => {
    const state = advance(createShipState(), { ...neutralInput(), pointer: { x: 1, y: 0 } }, 60)
    const banked = state.bank
    expect(Math.abs(banked)).toBeGreaterThan(0.1)
    advance(state, neutralInput(), 240)
    expect(Math.abs(state.bank)).toBeLessThan(Math.abs(banked) * 0.1)
  })

  it('pushes the ship back inward once it passes the world radius', () => {
    const state = createShipState()
    state.position.set(WORLD_RADIUS * 1.2, 0, 0)
    stepFlight(state, neutralInput(), 1 / 60)
    // Velocity gained must point back toward the origin.
    expect(state.velocity.x).toBeLessThan(0)
    expect(state.velocity.length()).toBeGreaterThan(0)
  })

  it('leaves the ship alone inside the world radius', () => {
    const state = createShipState()
    state.position.set(WORLD_RADIUS * 0.5, 0, 0)
    stepFlight(state, neutralInput(), 1 / 60)
    expect(state.velocity.length()).toBe(0)
  })

  it('scales the boundary force with how far out the ship is', () => {
    const at = (factor: number) => {
      const s = createShipState()
      s.position.set(WORLD_RADIUS * factor, 0, 0)
      stepFlight(s, neutralInput(), 1 / 60)
      return -s.velocity.x
    }
    expect(at(1.4)).toBeGreaterThan(at(1.1))
    expect(at(1.1)).toBeLessThan((BOUNDARY_PUSH * 0.4) / 60 + 1e-6)
  })

  it('clamps an oversized dt so a backgrounded tab cannot teleport the ship', () => {
    const huge = advance(createShipState(), { ...neutralInput(), thrust: true }, 1, 5)
    const clamped = advance(createShipState(), { ...neutralInput(), thrust: true }, 1, MAX_DT)
    expect(huge.position.z).toBeCloseTo(clamped.position.z, 10)
  })

  it('ignores a negative dt', () => {
    const state = createShipState()
    state.position.set(0, 0, 0)
    const result = advance(state, { ...neutralInput(), thrust: true }, 1, -1)
    expect(result.velocity.length()).toBe(0)
    expect(result.position.length()).toBe(0)
  })

  it('clamps out-of-range pointer values instead of spinning faster', () => {
    const sane = forwardDirection(advance(createShipState(), { ...neutralInput(), pointer: { x: 1, y: 0 } }, 30))
    const wild = forwardDirection(advance(createShipState(), { ...neutralInput(), pointer: { x: 9, y: 0 } }, 30))
    expect(wild.x).toBeCloseTo(sane.x, 10)
  })

  it('keeps the orientation quaternion normalised over long runs', () => {
    const state = advance(createShipState(), { ...neutralInput(), pointer: { x: 0.7, y: -0.4 }, roll: 1 }, 5000)
    expect(state.quaternion.length()).toBeCloseTo(1, 6)
  })
})

describe('forwardDirection', () => {
  it('reports -Z for an unrotated ship', () => {
    expect(forwardDirection(createShipState()).distanceTo(new Vector3(0, 0, -1))).toBeLessThan(1e-9)
  })
})

describe('stepFlight with planets', () => {
  const planetAt = (radius: number, x: number, y = 0, z = 0) => ({
    id: 0,
    position: new Vector3(x, y, z),
    radius,
    mass: radius * radius,
    kind: 'rocky' as const,
    axis: new Vector3(0, 1, 0),
    spin: 0.1,
    seed: 1,
    hp: Math.round(radius * 3),
    maxHp: Math.round(radius * 3),
    destroyed: false,
    shieldHp: 0,
    shieldMaxHp: 0,
    capturedBy: -1,
    captureProgress: 0,
    isBoss: false,
    bossFireTimer: 0,
    scanned: false,
    miningYield: 0,
  })

  it('pulls the ship toward a nearby planet when not thrusting', () => {
    const planet = planetAt(20, 60, 0, 0)
    const state = createShipState()
    state.position.set(0, 0, 0)
    stepFlight(state, neutralInput(), 1 / 60, [planet])
    // Ship at origin, planet at +X: gravity must build +X velocity.
    expect(state.velocity.x).toBeGreaterThan(0)
  })

  it('still lets thrust overcome gravity near the surface', () => {
    const planet = planetAt(20, 0, 0, 0)
    const state = createShipState()
    // Ship just outside the surface on +Z, rotated to face away (+Z).
    state.position.set(0, 0, planet.radius + 5)
    state.quaternion.setFromEuler(new Euler(0, Math.PI, 0))
    for (let i = 0; i < 600; i += 1) stepFlight(state, { ...neutralInput(), thrust: true }, 1 / 60, [planet])
    // Thrust (34) beats surface gravity (~22), so the ship must escape.
    expect(state.position.distanceTo(planet.position)).toBeGreaterThan(planet.radius + 20)
  })

  it('bounces off a planet instead of passing through', () => {
    const planet = planetAt(20, 0, 0, -200)
    const state = createShipState()
    state.velocity.set(0, 0, -200) // screaming toward the planet at -Z
    for (let i = 0; i < 400; i += 1) stepFlight(state, neutralInput(), 1 / 60, [planet])
    // After the encounter the ship must be outside the planet, not buried in it.
    expect(state.position.distanceTo(planet.position)).toBeGreaterThanOrEqual(planet.radius - 1)
  })

  it('produces no NaNs flying through a populated world', () => {
    const planets = createPlanets(createRng(123))
    const state = createShipState()
    for (let i = 0; i < 2000; i += 1) {
      stepFlight(state, { ...neutralInput(), thrust: true, pointer: { x: 0.3, y: -0.2 } }, 1 / 60, planets)
    }
    expect(Number.isNaN(state.position.x)).toBe(false)
    expect(state.quaternion.length()).toBeCloseTo(1, 6)
  })

  it('matches the no-planet path when planets is empty', () => {
    const a = createShipState()
    const b = createShipState()
    for (let i = 0; i < 100; i += 1) {
      stepFlight(a, { ...neutralInput(), thrust: true }, 1 / 60)
      stepFlight(b, { ...neutralInput(), thrust: true }, 1 / 60, [])
    }
    expect(a.position.distanceTo(b.position)).toBeLessThan(1e-6)
  })
})
