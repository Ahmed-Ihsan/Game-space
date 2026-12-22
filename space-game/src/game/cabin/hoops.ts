import { Vector3 } from 'three'

export interface Ball {
  position: Vector3
  velocity: Vector3
  scored: boolean
  age: number
}

export interface HoopsState {
  balls: Ball[]
  timeLeft: number
  score: number
  made: number
  hoopX: number
  clock: number
}

export const HOOPS_TIME = 60
export const BALL_RADIUS = 0.16
/** Height and depth of the ring; it slides along x. */
export const HOOP = { x: 3, y: 3.05, z: 15.9, radius: 0.46 }
const BACKBOARD = { z: 16.45, halfWidth: 0.95, minY: 2.85, maxY: 4.15 }
/** About a third of what a ball falls with on Earth. */
const GRAVITY = 3.2
const THROW_SPEED = 7
/** A throw leaves the hand rising, so looking at the ring is nearly right. */
const LOFT = 0.12
const BOUNCE = 0.62
const FLOOR_GRIP = 0.85
const BAY = { minX: -5.7, maxX: 5.7, minZ: 4.4, maxZ: 17.6, maxY: 5.8 }
const MAX_AGE = 7
/** Baskets before the hoop starts to move, and how far it goes. */
const STEADY_BASKETS = 3
const SWAY = 1.3
/** A basket from beyond this far pays three. */
const LONG_THROW = 7.5

export function createHoops(): HoopsState {
  return { balls: [], timeLeft: HOOPS_TIME, score: 0, made: 0, hoopX: HOOP.x, clock: 0 }
}

export function throwBall(hoops: HoopsState, origin: Vector3, direction: Vector3): void {
  const velocity = direction.clone()
  velocity.y += LOFT
  velocity.normalize().multiplyScalar(THROW_SPEED)
  hoops.balls.push({ position: origin.clone().addScaledVector(direction, 0.5), velocity, scored: false, age: 0 })
}

/** Points a basket is worth from where the player stands. */
export function basketPoints(fromZ: number): number {
  return HOOP.z - fromZ > LONG_THROW ? 3 : 2
}

/** Steps the balls. Returns how many went in. */
export function stepHoops(hoops: HoopsState, dt: number, points = 2): number {
  hoops.timeLeft = Math.max(0, hoops.timeLeft - dt)
  if (hoops.made >= STEADY_BASKETS) {
    hoops.clock += dt
    hoops.hoopX = HOOP.x + Math.sin(hoops.clock * 0.9) * SWAY
  }

  let made = 0
  for (const ball of hoops.balls) {
    const { position, velocity } = ball
    const wasAbove = position.y > HOOP.y
    const wasInFront = position.z < BACKBOARD.z - BALL_RADIUS
    velocity.y -= GRAVITY * dt
    position.addScaledVector(velocity, dt)
    ball.age += dt

    if (wasAbove && position.y <= HOOP.y && !ball.scored
      && Math.hypot(position.x - hoops.hoopX, position.z - HOOP.z) < HOOP.radius - BALL_RADIUS * 0.4) {
      ball.scored = true
      made += 1
      // The net takes the pace off it.
      velocity.set(0, -1.2, 0)
    }
    if (wasInFront && position.z >= BACKBOARD.z - BALL_RADIUS && velocity.z > 0
      && Math.abs(position.x - hoops.hoopX) < BACKBOARD.halfWidth && position.y > BACKBOARD.minY && position.y < BACKBOARD.maxY) {
      position.z = BACKBOARD.z - BALL_RADIUS
      velocity.z *= -BOUNCE
    }
    bounceOffBay(ball)
  }
  hoops.balls = hoops.balls.filter(({ age }) => age < MAX_AGE)
  hoops.made += made
  hoops.score += made * points
  return made
}

function bounceOffBay({ position, velocity }: Ball): void {
  if (position.y < BALL_RADIUS && velocity.y < 0) {
    position.y = BALL_RADIUS
    velocity.y *= -BOUNCE
    velocity.x *= FLOOR_GRIP
    velocity.z *= FLOOR_GRIP
  } else if (position.y > BAY.maxY && velocity.y > 0) {
    position.y = BAY.maxY
    velocity.y *= -BOUNCE
  }
  for (const [axis, min, max] of [['x', BAY.minX, BAY.maxX], ['z', BAY.minZ, BAY.maxZ]] as const) {
    if ((position[axis] < min && velocity[axis] < 0) || (position[axis] > max && velocity[axis] > 0)) {
      position[axis] = Math.min(max, Math.max(min, position[axis]))
      velocity[axis] *= -BOUNCE
    }
  }
}
