import { Vector3 } from 'three'
import type { Rng } from '../rng'

export type TargetKind = 'drone' | 'gold' | 'duck'

export interface Target {
  id: number
  kind: TargetKind
  position: Vector3
  velocity: Vector3
  radius: number
  /** Seconds until it gives up and leaves. */
  life: number
}

export interface RangeState {
  targets: Target[]
  timeLeft: number
  score: number
  streak: number
  shots: number
  hits: number
  nextSpawn: number
  nextId: number
}

export const RANGE_TIME = 40
/** The lane targets fly in, at the far end of the training bay. */
export const LANE = { minX: -5.2, maxX: -0.9, minY: 0.9, maxY: 4.6, minZ: 12.5, maxZ: 16.5 }

const POINTS: Record<TargetKind, number> = { drone: 10, gold: 30, duck: -20 }
const RADIUS: Record<TargetKind, number> = { drone: 0.36, gold: 0.24, duck: 0.4 }
/** Each hit in a row adds this share, up to double. */
const STREAK_BONUS = 0.25
const MAX_STREAK_BONUS = 1
const FIRST_GAP = 1.1
const LAST_GAP = 0.5

export function createRange(): RangeState {
  return { targets: [], timeLeft: RANGE_TIME, score: 0, streak: 0, shots: 0, hits: 0, nextSpawn: 0.3, nextId: 1 }
}

function spawn(range: RangeState, rng: Rng): Target {
  const roll = rng()
  const kind: TargetKind = roll < 0.16 ? 'duck' : roll < 0.3 ? 'gold' : 'drone'
  const between = (min: number, max: number) => min + rng() * (max - min)
  const speed = kind === 'gold' ? 2.4 : between(0.6, 1.7)
  const angle = rng() * Math.PI * 2
  return {
    id: range.nextId++,
    kind,
    position: new Vector3(between(LANE.minX, LANE.maxX), between(LANE.minY, LANE.maxY), between(LANE.minZ, LANE.maxZ)),
    velocity: new Vector3(Math.cos(angle) * speed, Math.sin(angle) * speed * 0.6, 0),
    radius: RADIUS[kind],
    life: kind === 'gold' ? 2.6 : 4.5,
  }
}

export function stepRange(range: RangeState, dt: number, rng: Rng): void {
  range.timeLeft = Math.max(0, range.timeLeft - dt)
  if (range.timeLeft === 0) return

  for (const { position, velocity } of range.targets) {
    position.addScaledVector(velocity, dt)
    if ((position.x < LANE.minX && velocity.x < 0) || (position.x > LANE.maxX && velocity.x > 0)) velocity.x *= -1
    if ((position.y < LANE.minY && velocity.y < 0) || (position.y > LANE.maxY && velocity.y > 0)) velocity.y *= -1
  }
  for (const target of range.targets) target.life -= dt
  range.targets = range.targets.filter(({ life }) => life > 0)

  range.nextSpawn -= dt
  if (range.nextSpawn <= 0) {
    range.targets.push(spawn(range, rng))
    const elapsed = 1 - range.timeLeft / RANGE_TIME
    range.nextSpawn = FIRST_GAP + (LAST_GAP - FIRST_GAP) * elapsed
  }
}

/** How far along a unit ray a sphere is hit, or Infinity. */
export function rayToSphere(origin: Vector3, direction: Vector3, center: Vector3, radius: number): number {
  const to = center.clone().sub(origin)
  const along = to.dot(direction)
  return along > 0 && to.lengthSq() - along * along <= radius * radius ? along : Infinity
}

/** Fires along a unit direction. Returns what was hit. */
export function shootRange(range: RangeState, origin: Vector3, direction: Vector3): Target | null {
  range.shots += 1
  let hit: Target | null = null
  let nearest = Infinity
  for (const target of range.targets) {
    const distance = rayToSphere(origin, direction, target.position, target.radius)
    if (distance < nearest) {
      nearest = distance
      hit = target
    }
  }
  if (!hit) {
    range.streak = 0
    return null
  }
  range.targets = range.targets.filter((target) => target !== hit)
  if (hit.kind === 'duck') {
    range.streak = 0
    range.score = Math.max(0, range.score + POINTS.duck)
  } else {
    range.hits += 1
    range.score += Math.round(POINTS[hit.kind] * (1 + Math.min(MAX_STREAK_BONUS, range.streak * STREAK_BONUS)))
    range.streak += 1
  }
  return hit
}
