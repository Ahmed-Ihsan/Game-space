import type { Rng } from '../rng'

export interface DockingState {
  /** Where the port is from the middle of the window, in metres, and its drift. */
  x: number
  y: number
  vx: number
  vy: number
  distance: number
  approach: number
  score: number
  over: boolean
  /** How the last approach went, for the HUD. */
  last: { points: number } | null
}

export const APPROACHES = 6
/** The ship fits through the port when it is this close to the middle. */
export const DOCK_RADIUS = 1.1
/** This close counts as perfect. */
const BULLSEYE = 0.12
export const START_DISTANCE = 40
const THRUST = 2.4
const FIRST_TIME = 8
const LAST_TIME = 5
/** The port never leaves the window. */
const MAX_OFFSET = 4.5

function nextApproach(game: DockingState, rng: Rng): void {
  const angle = rng() * Math.PI * 2
  const offset = 2 + rng() * 1.6
  game.x = Math.cos(angle) * offset
  game.y = Math.sin(angle) * offset * 0.6
  game.vx = (rng() - 0.5) * 1.2
  game.vy = (rng() - 0.5) * 0.8
  game.distance = START_DISTANCE
}

export function createDocking(rng: Rng): DockingState {
  const game: DockingState = { x: 0, y: 0, vx: 0, vy: 0, distance: 0, approach: 1, score: 0, over: false, last: null }
  nextApproach(game, rng)
  return game
}

export function closingSpeed(approach: number): number {
  const time = FIRST_TIME + (LAST_TIME - FIRST_TIME) * ((approach - 1) / (APPROACHES - 1))
  return START_DISTANCE / time
}

/** `push` is -1..1 on each axis: which way to move the port. */
export function stepDocking(
  game: DockingState, dt: number, push: { x: number; y: number }, rng: Rng,
): 'docked' | 'missed' | null {
  if (game.over) return null
  game.vx += push.x * THRUST * dt
  game.vy += push.y * THRUST * dt
  game.x += game.vx * dt
  game.y += game.vy * dt
  if (Math.abs(game.x) > MAX_OFFSET) { game.x = Math.sign(game.x) * MAX_OFFSET; game.vx = 0 }
  if (Math.abs(game.y) > MAX_OFFSET) { game.y = Math.sign(game.y) * MAX_OFFSET; game.vy = 0 }
  game.distance -= closingSpeed(game.approach) * dt
  if (game.distance > 0) return null

  const off = Math.hypot(game.x, game.y)
  const docked = off <= DOCK_RADIUS
  const points = docked ? Math.round(100 * (1 - 0.7 * Math.max(0, off - BULLSEYE) / (DOCK_RADIUS - BULLSEYE))) : 0
  game.score += points
  game.last = { points }
  if (game.approach >= APPROACHES) game.over = true
  else {
    game.approach += 1
    nextApproach(game, rng)
  }
  return docked ? 'docked' : 'missed'
}
