import { Vector3 } from 'three'
import { SHIP_RADIUS } from './constants'
import type { Planet, PlanetKind } from './planets'

const toShip = new Vector3()

/** Check if a planet has an active shield. */
export function hasShield(planet: Planet): boolean {
  return !planet.destroyed && planet.shieldHp > 0
}

/**
 * Planet docking: if the ship is within docking range of a planet,
 * return the planet id. Docking range = radius + DOCKING_RANGE.
 */
export const DOCKING_RANGE = 20

export function getDockingPlanet(planets: readonly Planet[], shipPos: Vector3): Planet | null {
  for (const planet of planets) {
    if (planet.destroyed) continue
    const dist = planet.position.distanceTo(shipPos)
    if (dist <= planet.radius + DOCKING_RANGE) return planet
  }
  return null
}

/**
 * Planet slingshot: if flying close to a planet at speed, add a gravity
 * assist boost in the direction of travel. Returns the boost vector.
 */
export function planetSlingshot(
  planets: readonly Planet[],
  shipPos: Vector3,
  shipVel: Vector3,
  target = new Vector3(),
): Vector3 {
  target.set(0, 0, 0)
  for (const planet of planets) {
    if (planet.destroyed) continue
    toShip.copy(shipPos).sub(planet.position)
    const dist = toShip.length()
    const slingshotRange = planet.radius * 3
    if (dist > slingshotRange || dist < planet.radius) continue
    // Boost proportional to proximity and speed.
    const proximity = 1 - (dist - planet.radius) / (slingshotRange - planet.radius)
    const speed = shipVel.length()
    if (speed < 1) continue
    // Add boost in the direction of travel.
    const boost = proximity * speed * 0.5
    target.addScaledVector(shipVel.clone().normalize(), boost)
  }
  return target
}

/**
 * Planet collision damage: if the ship is inside a planet's surface,
 * return the damage to apply. More damage for faster impacts.
 */
export function planetCollisionDamage(
  planets: readonly Planet[],
  shipPos: Vector3,
  shipVel: Vector3,
): number {
  let totalDamage = 0
  for (const planet of planets) {
    if (planet.destroyed) continue
    const dist = planet.position.distanceTo(shipPos)
    if (dist < planet.radius + SHIP_RADIUS) {
      const speed = shipVel.length()
      totalDamage += Math.min(50, speed * 2)
    }
  }
  return totalDamage
}

/**
 * Planet capture: increment capture progress when a player is near
 * a neutral planet. Returns the planet if it was just captured.
 */
export const CAPTURE_RANGE = 40
export const CAPTURE_RATE = 0.5 // per second

export function tickCapture(planet: Planet, dt: number, teamId: number): boolean {
  if (planet.destroyed || planet.capturedBy === teamId) return false
  if (planet.captureProgress === 0 || Math.floor(planet.captureProgress / 0.34) === teamId) {
    planet.captureProgress = Math.min(1, planet.captureProgress + CAPTURE_RATE * dt)
    if (planet.captureProgress >= 1) {
      planet.capturedBy = teamId
      return true
    }
  } else {
    // Decay if another team was capturing.
    planet.captureProgress = Math.max(0, planet.captureProgress - CAPTURE_RATE * dt)
  }
  return false
}

/**
 * Terraforming: change a planet's type after enough hits.
 * rocky → ice → gas → lava → rocky (cycle).
 */
export function terraform(planet: Planet): void {
  if (planet.destroyed) return
  const order: PlanetKind[] = ['rocky', 'ice', 'gas', 'lava']
  const idx = order.indexOf(planet.kind)
  planet.kind = order[(idx + 1) % order.length]
}

/**
 * Get the power-up type a planet would grant based on its kind.
 */
export function planetPowerUpType(kind: PlanetKind): 'shield' | 'speed' | 'rapidfire' | 'tripleShot' | null {
  switch (kind) {
    case 'ice': return 'shield'
    case 'lava': return 'speed'
    case 'gas': return 'rapidfire'
    case 'rocky': return 'tripleShot'
    default: return null
  }
}

/**
 * Boss planet: fire a projectile toward the ship.
 * Returns direction if it's time to fire, null otherwise.
 */
export const BOSS_FIRE_INTERVAL = 2.0 // seconds
/** Height above the surface it can hit; its shots fade out just past this. */
export const BOSS_RANGE = 450
export const BOSS_SHOT_DAMAGE = 20

export function bossUpdate(planet: Planet, shipPos: Vector3, dt: number): Vector3 | null {
  if (!planet.isBoss || planet.destroyed) return null
  if (planet.position.distanceTo(shipPos) > planet.radius + BOSS_RANGE) return null
  planet.bossFireTimer += dt
  if (planet.bossFireTimer >= BOSS_FIRE_INTERVAL) {
    planet.bossFireTimer = 0
    const dir = shipPos.clone().sub(planet.position).normalize()
    return dir
  }
  return null
}

/**
 * Mining: increment mining yield when shooting a planet.
 * Returns the score to add based on accumulated yield.
 */
export function tickMining(planet: Planet, damage: number): number {
  if (planet.destroyed) return 0
  planet.miningYield += damage * 0.1
  if (planet.miningYield >= 10) {
    const score = Math.floor(planet.miningYield)
    planet.miningYield -= score
    return score
  }
  return 0
}
