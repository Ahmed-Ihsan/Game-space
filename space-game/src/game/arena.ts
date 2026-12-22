import { Quaternion, Vector3 } from 'three'
import {
  BOOST_COST, BOOST_DURATION, BOOST_MIN_ENERGY, ENERGY_MAX, ENERGY_RECHARGE, PICKUP_RADIUS, SHIP_RADIUS, SHOT_COST, SHOT_MIN_ENERGY,
} from './constants'
import {
  createEnemy, enemiesHitShip, ENEMY_KINDS, ENEMY_STATS, MAX_ENEMIES, removeEnemies, SPAWN_INTERVAL, stepEnemies, type Enemy,
} from './enemies'
import { forwardDirection, neutralInput, stepBoost, stepFlight, type FlightInput, type ShipState } from './flight'
import type { Quat, SnapshotMessage, Vec3 } from './net'
import { collectPickups, createOrbs, randomOrbPosition, type Orb } from './pickups'
import {
  BOSS_SHOT_DAMAGE, bossUpdate, createPlanets, damagePlanet, restorePlanets, type Planet,
} from './planets'
import {
  createPlayer, damagePlayer, HIT_INVULN, ORB_SCORE, PLANET_SCORE_VALUE, PLAYER_KILL_SCORE, PLAYER_LIVES, respawnPlayer, tickPlayer,
  type PlayerState,
} from './player'
import { createRng, type Rng } from './rng'
import {
  createProjectile, HOSTILE, projectileHits, removeProjectiles, SHOT_DAMAGE, stepProjectiles, type Projectile,
} from './weapons'

/** Seconds before a lost ship is replaced. */
export const RESPAWN_TIME = 2
/** Seconds a pilot with no ships left watches before starting over from zero. */
export const OUT_OF_SHIPS_TIME = 6

export interface Pilot {
  player: PlayerState
  ship: ShipState
  input: FlightInput
  energy: number
  boostLeft: number
  /** Seconds since the ship was lost. */
  downFor: number
}

/** One multiplayer world. The server steps it; tests can too. */
export interface Arena {
  seed: number
  rng: Rng
  planets: Planet[]
  orbs: Orb[]
  enemies: Enemy[]
  projectiles: Projectile[]
  pilots: Map<number, Pilot>
  spawnTimer: number
}

export function createArena(seed: number): Arena {
  // Clients rebuild the planets from the same seed, so they must come first.
  const rng = createRng(seed)
  const planets = createPlanets(rng)
  return {
    seed,
    rng,
    planets,
    orbs: createOrbs(rng, new Vector3(), undefined, planets),
    enemies: [],
    projectiles: [],
    pilots: new Map(),
    spawnTimer: 0,
  }
}

export function joinArena(arena: Arena, id: number, name: string): Pilot {
  if (arena.pilots.size === 0) {
    restorePlanets(arena.planets)
    arena.enemies.length = 0
    arena.projectiles.length = 0
    arena.spawnTimer = 0
  }
  const player = createPlayer(id, name)
  const pilot: Pilot = {
    player,
    ship: { position: new Vector3(), quaternion: new Quaternion(), velocity: new Vector3(), bank: 0 },
    input: neutralInput(),
    energy: ENERGY_MAX,
    boostLeft: 0,
    downFor: 0,
  }
  launch(pilot)
  arena.pilots.set(id, pilot)
  return pilot
}

export function leaveArena(arena: Arena, id: number): void {
  arena.pilots.delete(id)
}

const NOSE = new Vector3(0, 0, -1)

/** A fresh ship where the player now is, facing the middle of the system. */
function launch(pilot: Pilot): void {
  const { ship, player } = pilot
  ship.position.copy(player.position)
  ship.velocity.set(0, 0, 0)
  ship.quaternion.setFromUnitVectors(NOSE, player.position.clone().negate().normalize())
  ship.bank = 0
  pilot.energy = ENERGY_MAX
  pilot.boostLeft = 0
  pilot.downFor = 0
}

/** A client-sent axis, or 0 for anything that is not a number. */
function axis(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? Math.min(1, Math.max(-1, value)) : 0
}

/** Takes one input message, which may hold anything at all. */
export function receiveInput(arena: Arena, id: number, message: unknown): void {
  const pilot = arena.pilots.get(id)
  if (!pilot || typeof message !== 'object' || message === null) return
  const raw = message as Record<string, unknown>
  const pointer = (typeof raw.pointer === 'object' && raw.pointer !== null ? raw.pointer : {}) as Record<string, unknown>
  pilot.input = {
    ...neutralInput(),
    pointer: { x: axis(pointer.x), y: axis(pointer.y) },
    thrust: raw.thrust === true,
    brake: raw.brake === true,
    roll: axis(raw.roll),
    // One-shots stay set until a tick acts on them.
    fire: pilot.input.fire || raw.fire === true,
    boost: pilot.input.boost || raw.boost === true,
  }
}

export function stepArena(arena: Arena, dt: number): void {
  if (arena.pilots.size === 0) return
  for (const pilot of arena.pilots.values()) {
    if (pilot.player.alive) stepPilot(arena, pilot, dt)
    else waitForShip(pilot, dt)
  }
  removeProjectiles(arena.projectiles, stepProjectiles(arena.projectiles, dt))

  shootOrbs(arena)
  spawnEnemies(arena, dt)
  chaseNearestPilot(arena, dt)
  shootEnemies(arena)
  shootPlanets(arena)
  fireBosses(arena, dt)
  shootPilots(arena)
  ramPilots(arena)
  collectOrbs(arena)
}

function waitForShip(pilot: Pilot, dt: number): void {
  const { player } = pilot
  pilot.downFor += dt
  if (pilot.downFor < (player.lives > 0 ? RESPAWN_TIME : OUT_OF_SHIPS_TIME)) return
  if (player.lives <= 0) {
    player.lives = PLAYER_LIVES
    player.score = 0
  }
  respawnPlayer(player)
  launch(pilot)
}

function stepPilot(arena: Arena, pilot: Pilot, dt: number): void {
  const { player, ship, input } = pilot
  tickPlayer(player, dt)
  pilot.energy = Math.min(ENERGY_MAX, pilot.energy + ENERGY_RECHARGE * dt)

  if (input.fire && pilot.energy >= SHOT_MIN_ENERGY) {
    const forward = forwardDirection(ship)
    const muzzle = ship.position.clone().addScaledVector(forward, SHIP_RADIUS)
    const shot = createProjectile(muzzle, forward, arena.projectiles, player.id)
    if (shot) {
      arena.projectiles.push(shot)
      pilot.energy -= SHOT_COST
    }
  }
  if (input.boost && pilot.boostLeft <= 0 && pilot.energy >= BOOST_MIN_ENERGY) {
    pilot.boostLeft = BOOST_DURATION
    pilot.energy -= BOOST_COST
  }
  input.fire = false
  input.boost = false

  pilot.boostLeft = stepBoost(ship, pilot.boostLeft, dt)
  // Ticks can run longer than the longest step stepFlight accepts.
  stepFlight(ship, input, dt / 2, arena.planets)
  stepFlight(ship, input, dt / 2, arena.planets)
  player.position.copy(ship.position)
  player.velocity.copy(ship.velocity)
}

function award(arena: Arena, ownerId: number, points: number): void {
  const pilot = arena.pilots.get(ownerId)
  if (pilot) pilot.player.score += points
}

/** Removes the shots that hit `target` and returns them. */
function takeHits(arena: Arena, target: Vector3, radius: number, spare?: number): Projectile[] {
  const ids = new Set(projectileHits(arena.projectiles, target, radius))
  const hits = arena.projectiles.filter((shot) => ids.has(shot.id) && shot.ownerId !== spare)
  removeProjectiles(arena.projectiles, hits.map((shot) => shot.id))
  return hits
}

function moveOrb(arena: Arena, orb: Orb): void {
  randomOrbPosition(arena.rng, orb.position.clone(), orb.position, arena.planets)
}

function shootOrbs(arena: Arena): void {
  for (const orb of arena.orbs) {
    const [shot] = takeHits(arena, orb.position, PICKUP_RADIUS, HOSTILE)
    if (!shot) continue
    award(arena, shot.ownerId, ORB_SCORE)
    moveOrb(arena, orb)
  }
}

function collectOrbs(arena: Arena): void {
  for (const { player } of arena.pilots.values()) {
    if (!player.alive) continue
    for (const id of collectPickups(arena.orbs, player.position, PICKUP_RADIUS)) {
      const orb = arena.orbs.find((candidate) => candidate.id === id)
      if (orb) moveOrb(arena, orb)
      player.score += ORB_SCORE
    }
  }
}

function spawnEnemies(arena: Arena, dt: number): void {
  arena.spawnTimer += dt
  if (arena.spawnTimer < SPAWN_INTERVAL || arena.enemies.length >= MAX_ENEMIES) return
  arena.spawnTimer = 0
  const pick = <T>(items: readonly T[]) => items[Math.floor(arena.rng() * items.length)]
  const targets = [...arena.pilots.values()].filter(({ player }) => player.alive)
  if (targets.length > 0) arena.enemies.push(createEnemy(pick(targets).player.position, pick(ENEMY_KINDS)))
}

function nearestPilot(arena: Arena, position: Vector3): Pilot | null {
  let nearest: Pilot | null = null
  let best = Infinity
  for (const pilot of arena.pilots.values()) {
    const distance = pilot.ship.position.distanceToSquared(position)
    if (pilot.player.alive && distance < best) {
      best = distance
      nearest = pilot
    }
  }
  return nearest
}

function chaseNearestPilot(arena: Arena, dt: number): void {
  for (const enemy of arena.enemies) {
    const target = nearestPilot(arena, enemy.position)
    if (target) stepEnemies([enemy], target.ship, dt)
  }
}

function shootEnemies(arena: Arena): void {
  const dead: number[] = []
  for (const enemy of arena.enemies) {
    const { radius, score } = ENEMY_STATS[enemy.kind]
    const hits = takeHits(arena, enemy.position, radius, HOSTILE)
    if (hits.length === 0) continue
    enemy.hp -= SHOT_DAMAGE * hits.length
    if (enemy.hp > 0) continue
    dead.push(enemy.id)
    award(arena, hits[0].ownerId, score)
  }
  removeEnemies(arena.enemies, dead)
}

function shootPlanets(arena: Arena): void {
  for (const planet of arena.planets) {
    if (planet.destroyed) continue
    for (const shot of takeHits(arena, planet.position, planet.radius)) {
      if (shot.ownerId === HOSTILE) continue
      if (damagePlanet(planet, SHOT_DAMAGE)) award(arena, shot.ownerId, PLANET_SCORE_VALUE)
    }
  }
}

function fireBosses(arena: Arena, dt: number): void {
  for (const planet of arena.planets) {
    const target = planet.isBoss ? nearestPilot(arena, planet.position) : null
    const aim = target && bossUpdate(planet, target.ship.position, dt)
    if (!aim) continue
    const muzzle = planet.position.clone().addScaledVector(aim, planet.radius + 2)
    const shot = createProjectile(muzzle, aim, arena.projectiles, HOSTILE)
    if (shot) arena.projectiles.push(shot)
  }
}

function shootPilots(arena: Arena): void {
  for (const { player } of arena.pilots.values()) {
    if (!player.alive) continue
    for (const shot of takeHits(arena, player.position, SHIP_RADIUS, player.id)) {
      const damage = shot.ownerId === HOSTILE ? BOSS_SHOT_DAMAGE : SHOT_DAMAGE
      if (damagePlayer(player, damage)) award(arena, shot.ownerId, PLAYER_KILL_SCORE)
    }
  }
}

function ramPilots(arena: Arena): void {
  for (const pilot of arena.pilots.values()) {
    const { player } = pilot
    if (!player.alive || player.invuln > 0) continue
    const touching = new Set(enemiesHitShip(arena.enemies, player.position))
    let damage = 0
    for (const enemy of arena.enemies) {
      if (touching.has(enemy.id)) damage += ENEMY_STATS[enemy.kind].contactDamage
    }
    if (damage === 0) continue
    if (!damagePlayer(player, damage)) player.invuln = HIT_INVULN
    pilot.energy = Math.max(0, pilot.energy - damage)
  }
}

// Whole-number precision to the centimetre keeps snapshots small.
const round = (value: number, scale = 100) => Math.round(value * scale) / scale
const vec = (v: Vector3): Vec3 => [round(v.x), round(v.y), round(v.z)]
const quat = (q: Quaternion): Quat => [round(q.x, 1e4), round(q.y, 1e4), round(q.z, 1e4), round(q.w, 1e4)]

export function arenaSnapshot(arena: Arena): SnapshotMessage {
  return {
    type: 'state',
    players: [...arena.pilots.values()].map(({ player, ship, energy }) => ({
      id: player.id,
      name: player.name,
      color: player.color,
      position: vec(ship.position),
      velocity: vec(ship.velocity),
      quaternion: quat(ship.quaternion),
      bank: round(ship.bank),
      hp: round(player.hp),
      lives: player.lives,
      score: player.score,
      energy: round(energy),
      alive: player.alive,
      invuln: round(player.invuln),
    })),
    orbs: arena.orbs.map((orb) => ({ id: orb.id, position: vec(orb.position) })),
    planets: arena.planets.map(({ id, hp, shieldHp, destroyed }) => ({ id, hp, shieldHp, destroyed })),
    enemies: arena.enemies.map((enemy) => ({
      id: enemy.id,
      kind: enemy.kind,
      hp: enemy.hp,
      position: vec(enemy.position),
      velocity: vec(enemy.velocity),
      quaternion: quat(enemy.quaternion),
    })),
    projectiles: arena.projectiles.map((shot) => ({
      id: shot.id,
      ownerId: shot.ownerId,
      position: vec(shot.position),
      velocity: vec(shot.velocity),
    })),
  }
}
