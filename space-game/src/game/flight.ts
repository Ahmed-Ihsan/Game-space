import { Euler, Quaternion, Vector3 } from 'three'
import {
  BANK_SMOOTHING,
  BOOST_FORCE,
  BOUNDARY_PUSH,
  BRAKE_DRAG,
  DRAG,
  MAX_BANK,
  MAX_DT,
  PITCH_RATE,
  ROLL_RATE,
  THRUST,
  WORLD_RADIUS,
  YAW_RATE,
} from './constants'
import { gravityAcceleration, resolvePlanetCollisions, type Planet } from './planets'

/** The ship's own local forward axis. */
const FORWARD = new Vector3(0, 0, -1)

export interface ShipState {
  position: Vector3
  /** Orientation without the cosmetic bank, so steering stays predictable. */
  quaternion: Quaternion
  velocity: Vector3
  /** Cosmetic roll into turns, in radians. Applied by the renderer only. */
  bank: number
}

export interface FlightInput {
  /** Pointer offset from screen centre, normalised to -1..1 (y is +1 at the top). */
  pointer: { x: number; y: number }
  thrust: boolean
  brake: boolean
  /** Keyboard roll, -1..1. */
  roll: number
  /** True for one frame when the player taps fire. */
  fire: boolean
  /** True for one frame when the player taps boost. */
  boost: boolean
  /** True for one frame when the player taps land (L key). */
  land: boolean
  /** True for one frame when the player taps toggle view (V key). */
  toggleView: boolean
}

export function createShipState(): ShipState {
  // Ship spawns between the first and second orbital shells, clear of the sun.
  return {
    position: new Vector3(420, 0, 0),
    quaternion: new Quaternion(),
    velocity: new Vector3(0, 0, 0),
    bank: 0,
  }
}

export function neutralInput(): FlightInput {
  return { pointer: { x: 0, y: 0 }, thrust: false, brake: false, roll: 0, fire: false, boost: false, land: false, toggleView: false }
}

/** The direction the ship is pointing. Pass a target to avoid allocating. */
export function forwardDirection(state: ShipState, target = new Vector3()): Vector3 {
  return target.copy(FORWARD).applyQuaternion(state.quaternion)
}

/**
 * Pushes the ship forward for one step of a boost with `remaining` seconds to
 * go. Returns the seconds left after it.
 */
export function stepBoost(state: ShipState, remaining: number, dt: number): number {
  const burn = Math.min(Math.max(0, remaining), dt)
  if (burn > 0) state.velocity.addScaledVector(forwardDirection(state, heading), BOOST_FORCE * burn)
  return Math.max(0, remaining) - burn
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))

// Reused across frames so the hot loop allocates nothing.
const turn = new Euler()
const turnQuaternion = new Quaternion()
const heading = new Vector3()
const inward = new Vector3()
const gravity = new Vector3()

/**
 * Advances the ship by one step. Mutates and returns `state`, which is what the
 * render loop wants, and is still straightforward to assert on in tests.
 * Planets are optional: passing them adds gravity and soft-bounce collisions.
 * `turnRate` scales how fast the pointer turns the ship.
 */
export function stepFlight(
  state: ShipState,
  input: FlightInput,
  dt: number,
  planets: readonly Planet[] = [],
  turnRate = 1,
): ShipState {
  const step = clamp(dt, 0, MAX_DT)
  const pointerX = clamp(input.pointer.x, -1, 1)
  const pointerY = clamp(input.pointer.y, -1, 1)

  // Angular rates are applied in the ship's local frame, which keeps steering
  // consistent at any attitude and cannot gimbal-lock.
  turn.set(pointerY * PITCH_RATE * turnRate * step, -pointerX * YAW_RATE * turnRate * step, -clamp(input.roll, -1, 1) * ROLL_RATE * step)
  state.quaternion.multiply(turnQuaternion.setFromEuler(turn)).normalize()

  // Bank is cosmetic: the ship leans into the turn and levels out again.
  const targetBank = -pointerX * MAX_BANK
  state.bank += (targetBank - state.bank) * Math.min(1, BANK_SMOOTHING * step)

  if (input.thrust) {
    state.velocity.addScaledVector(forwardDirection(state, heading), THRUST * step)
  }

  // Gravity from planets. Applied before drag and the boundary so a deep well
  // still lets thrust climb out: gravity < THRUST by design.
  if (planets.length > 0) {
    gravityAcceleration(planets, state.position, gravity)
    state.velocity.addScaledVector(gravity, step)
  }

  // A soft pull back toward the play volume, so the player cannot get lost and
  // never hits an invisible wall.
  const distance = state.position.length()
  if (distance > WORLD_RADIUS) {
    const overshoot = (distance - WORLD_RADIUS) / WORLD_RADIUS
    inward.copy(state.position).divideScalar(distance)
    state.velocity.addScaledVector(inward, -BOUNDARY_PUSH * overshoot * step)
  }

  // Exponential decay: top speed settles at THRUST / DRAG with no hard clamp.
  const drag = input.brake ? DRAG + BRAKE_DRAG : DRAG
  state.velocity.multiplyScalar(Math.exp(-drag * step))

  state.position.addScaledVector(state.velocity, step)

  // Resolve planet collisions after the position update, so the ship never
  // visibly ends a frame inside a planet.
  if (planets.length > 0) resolvePlanetCollisions(planets, state)
  return state
}
