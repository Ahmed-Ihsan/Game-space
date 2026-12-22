import { Vector3 } from 'three'
import {
  BOUNCE_RESTITUTION,
  GRAVITY_G,
  GRAVITY_MAX_ACCEL,
  GRAVITY_SOFTENING_FACTOR,
  ORB_PLANET_CLEARANCE,
  PLANET_COUNT,
  PLANET_MIN_RADIUS,
  SHIP_RADIUS,
  SPAWN_RADIUS,
} from './constants'
import type { Rng } from './rng'
import type { ShipState } from './flight'

export type PlanetKind = 'rocky' | 'gas' | 'ice' | 'lava'

export interface Planet {
  id: number
  position: Vector3
  radius: number
  /** radius^2; stored so gravity does not recompute it every frame. */
  mass: number
  kind: PlanetKind
  /** Axis of spin, normalised. */
  axis: Vector3
  /** Spin speed in rad/s. */
  spin: number
  /** Random seed for the renderer's procedural texture. */
  seed: number
  /** Hit points. At 0 the planet is destroyed and its gravity well vanishes. */
  hp: number
  /** Max HP, stored so the renderer can show damage as a fraction. */
  maxHp: number
  /** True once hp reaches 0; removed from the scene and gravity calculations. */
  destroyed: boolean
  /** Shield HP — some planets have shields that must be depleted first. 0 = no shield. */
  shieldHp: number
  /** Max shield HP. */
  shieldMaxHp: number
  /** Team that has captured this planet (for capture mode). -1 = neutral. */
  capturedBy: number
  /** Capture progress 0..1. */
  captureProgress: number
  /** Whether this planet is a boss planet (high HP, fires back). */
  isBoss: boolean
  /** Boss fire timer. */
  bossFireTimer: number
  /** Whether this planet has been scanned by the player. */
  scanned: boolean
  /** Mining yield accumulated. */
  miningYield: number
}

const KINDS: readonly PlanetKind[] = ['rocky', 'gas', 'ice', 'lava']

/**
 * Concentric orbital shells around the sun (at the world origin). Each shell
 * hosts multiple planets evenly distributed around it at different angles.
 * Shells are spaced far enough apart that planets on adjacent orbits never
 * violate PLANET_SPACING, even at the same angle. Small Y inclination gives
 * each orbit a subtle tilt so the system reads as 3D rather than perfectly flat.
 *
 * Layout mirrors a real solar system: inner orbits get smaller rocky/lava
 * planets, middle orbits get gas/ice giants, outer orbits get a mix.
 */
const ORBITAL_SHELLS = [
  { radius: 300, count: 5, maxRadius: 28, kinds: ['rocky', 'lava', 'rocky', 'lava', 'rocky'] as PlanetKind[] },
  { radius: 525, count: 5, maxRadius: 35, kinds: ['rocky', 'ice', 'gas', 'ice', 'rocky'] as PlanetKind[] },
  { radius: 750, count: 5, maxRadius: 45, kinds: ['gas', 'ice', 'gas', 'ice', 'gas'] as PlanetKind[] },
  { radius: 975, count: 5, maxRadius: 50, kinds: ['ice', 'gas', 'ice', 'gas', 'ice'] as PlanetKind[] },
  { radius: 1200, count: 5, maxRadius: 40, kinds: ['rocky', 'ice', 'lava', 'gas', 'rocky'] as PlanetKind[] },
] as const

/**
 * Places planets in concentric circular orbits around the sun (world origin),
 * like a real solar system. Each orbital shell hosts multiple planets at
 * evenly spaced angles. Shells are spaced far enough apart that surface gap
 * always satisfies PLANET_SPACING. A small per-shell inclination tilts the
 * orbit plane slightly for visual depth.
 */
export function createPlanets(
  rng: Rng,
  count = PLANET_COUNT,
): Planet[] {
  const planets: Planet[] = []
  let id = 0

  // Random starting angle for each shell so the system doesn't look aligned.
  for (let s = 0; s < ORBITAL_SHELLS.length && id < count; s += 1) {
    const shell = ORBITAL_SHELLS[s]
    const startAngle = rng() * Math.PI * 2
    // Small inclination: tilt the orbit plane by up to ±8°.
    const inclination = (rng() * 2 - 1) * 0.14
    // Slight eccentricity offset (visual only, keeps orbits roughly circular).
    const yOffset = Math.sin(inclination) * shell.radius * 0.1

    for (let p = 0; p < shell.count && id < count; p += 1) {
      const angle = startAngle + (p / shell.count) * Math.PI * 2
      const orbitRadius = shell.radius
      // Small per-planet radial jitter (±2%) so orbits aren't perfectly uniform.
      const rJitter = 1 + (rng() * 2 - 1) * 0.02
      const r = orbitRadius * rJitter
      // Small Y variation for 3D depth.
      const y = yOffset + (rng() * 2 - 1) * 12

      const position = new Vector3(
        Math.cos(angle) * r,
        y,
        Math.sin(angle) * r,
      )

      // Planet radius: scale down for inner orbits, up for middle, moderate for outer.
      const radius = PLANET_MIN_RADIUS + rng() * (shell.maxRadius - PLANET_MIN_RADIUS)
      const kind = shell.kinds[p % shell.kinds.length]
      planets.push(makePlanet(rng, id, position, radius, kind))
      id += 1
    }
  }

  crownBoss(planets)
  return planets
}

/** Makes the largest planet the boss: tougher, always shielded, and armed. */
function crownBoss(planets: Planet[]): void {
  if (planets.length === 0) return
  const boss = planets.reduce((largest, planet) => (planet.radius > largest.radius ? planet : largest))
  boss.isBoss = true
  boss.shieldHp = boss.shieldMaxHp = Math.round(boss.hp * 0.5)
  boss.hp = boss.maxHp = boss.hp * 5
}

/** Puts every planet back as it was generated. Mutates them in place. */
export function restorePlanets(planets: readonly Planet[]): void {
  for (const planet of planets) {
    planet.hp = planet.maxHp
    planet.shieldHp = planet.shieldMaxHp
    planet.destroyed = false
    planet.bossFireTimer = 0
    planet.miningYield = 0
  }
}

function makePlanet(rng: Rng, id: number, position: Vector3, radius: number, kind?: PlanetKind): Planet {
  const axis = new Vector3(rng() * 2 - 1, rng() * 2 - 1, rng() * 2 - 1)
  if (axis.lengthSq() < 1e-6) axis.set(0, 1, 0)
  axis.normalize()
  const hp = Math.round(radius * 3)
  // 20% of planets have shields.
  const shieldHp = rng() < 0.2 ? Math.round(hp * 0.5) : 0
  return {
    id,
    position,
    radius,
    mass: radius * radius,
    kind: kind ?? KINDS[Math.floor(rng() * KINDS.length)],
    axis,
    spin: 0.05 + rng() * 0.25,
    seed: Math.floor(rng() * 1e9),
    hp,
    maxHp: hp,
    destroyed: false,
    shieldHp,
    shieldMaxHp: shieldHp,
    capturedBy: -1,
    captureProgress: 0,
    isBoss: false,
    bossFireTimer: 0,
    scanned: false,
    miningYield: 0,
  }
}

const toShip = new Vector3()

/**
 * Sum of gravitational acceleration on the ship from all planets, written into
 * `target`. Inverse-square with softening, capped so a close pass cannot fling
 * the ship faster than the engine can recover. Returns `target`.
 */
export function gravityAcceleration(
  planets: readonly Planet[],
  shipPosition: Vector3,
  target = new Vector3(),
): Vector3 {
  target.set(0, 0, 0)
  for (const planet of planets) {
    if (planet.destroyed) continue
    toShip.copy(shipPosition).sub(planet.position)
    const distSq = toShip.lengthSq()
    const softening = planet.radius * GRAVITY_SOFTENING_FACTOR
    const denom = distSq + softening * softening
    if (denom <= 1e-6) continue
    // a = G * M / (r^2 + soft^2), directed from ship toward planet.
    const accel = Math.min(GRAVITY_MAX_ACCEL, (GRAVITY_G * planet.mass) / denom)
    const invDist = 1 / Math.sqrt(distSq) || 0
    target.addScaledVector(toShip, (-accel * invDist))
  }
  return target
}

/**
 * Resolves soft-bounce collisions against every planet. Mutates `state` in
 * place: pushes the ship just outside the surface and reflects the inbound
 * velocity component along the contact normal, scaled by BOUNCE_RESTITUTION.
 * Returns true if any contact was resolved this step.
 */
export function resolvePlanetCollisions(planets: readonly Planet[], state: ShipState): boolean {
  let collided = false
  for (const planet of planets) {
    if (planet.destroyed) continue
    toShip.copy(state.position).sub(planet.position)
    const dist = toShip.length()
    const minDist = planet.radius + SHIP_RADIUS
    if (dist >= minDist) continue
    collided = true
    const normal = dist > 1e-6 ? toShip.multiplyScalar(1 / dist) : new Vector3(0, 1, 0)
    // Push the ship back to the surface.
    state.position.copy(planet.position).addScaledVector(normal, minDist)
    // Reflect the inbound velocity, kill any residual inward drift.
    const vDotN = state.velocity.dot(normal)
    if (vDotN < 0) {
      state.velocity.addScaledVector(normal, -(1 + BOUNCE_RESTITUTION) * vDotN)
    }
  }
  return collided
}

/**
 * Picks a point near a random planet's surface, on a sphere of
 * (radius + ORB_PLANET_CLEARANCE). Used as an orb spawn zone so planets act as
 * landmarks: fly toward a planet and orbs cluster around it.
 */
export function randomOrbNearPlanet(rng: Rng, planets: readonly Planet[], target: Vector3): Vector3 {
  if (planets.length === 0) return target.set(0, 0, 0)
  const planet = planets[Math.floor(rng() * planets.length)]
  const shell = planet.radius + ORB_PLANET_CLEARANCE
  for (let i = 0; i < 16; i += 1) {
    target.set(rng() * 2 - 1, rng() * 2 - 1, rng() * 2 - 1)
    if (target.lengthSq() > 1e-6 && target.lengthSq() <= 1) break
  }
  target.normalize().multiplyScalar(shell)
  return target.add(planet.position)
}

/** True when `point` lies inside any planet's surface plus a safety margin. */
export function isInsideAnyPlanet(
  planets: readonly Planet[],
  point: Vector3,
  margin = 0,
): boolean {
  for (const planet of planets) {
    const r = planet.radius + margin
    if (planet.position.distanceToSquared(point) <= r * r) return true
  }
  return false
}

/** Convenience: planets placed within SPAWN_RADIUS by construction. */
export function planetsInWorld(planets: readonly Planet[]): boolean {
  return planets.every((p) => p.position.length() + p.radius <= SPAWN_RADIUS + 1e-6)
}

/**
 * Applies damage to a planet. Mutates `planet.hp` in place and sets
 * `destroyed` to true when hp reaches 0. Returns true if the planet was
 * destroyed by this damage (i.e. it was alive before and is now at 0).
 */
export function damagePlanet(planet: Planet, damage: number): boolean {
  if (planet.destroyed) return false
  // Shields absorb damage first.
  if (planet.shieldHp > 0) {
    planet.shieldHp = Math.max(0, planet.shieldHp - damage)
    return false // shield absorbed, planet not destroyed
  }
  planet.hp = Math.max(0, planet.hp - damage)
  if (planet.hp === 0) {
    planet.destroyed = true
    return true
  }
  return false
}

// Re-export gameplay functions for backward compatibility.
export * from './planetGameplay'

/**
 * How many moons a planet has, 0 to 3. It follows from the seed, so the moons
 * seen from orbit are the ones in the sky after landing.
 */
export function moonCount({ seed, kind }: Pick<Planet, 'seed' | 'kind'>): number {
  // The giants are more likely to host a whole system.
  return Math.min(3, (seed % 3) + (kind === 'gas' || kind === 'ice' ? 1 : 0))
}
