/**
 * Authoritative multiplayer server. Runs the game simulation using the same
 * pure logic core as the client, receives inputs over WebSocket, and broadcasts
 * world state snapshots at 20Hz.
 *
 * Start with: npx tsx server/server.ts
 */
import { WebSocketServer, WebSocket } from 'ws'
import { Vector3, Quaternion } from 'three'
import {
  createOrbs,
  randomOrbPosition,
  collectPickups,
  type Orb,
} from '../src/game/pickups'
import { createPlanets, damagePlanet, type Planet } from '../src/game/planets'
import { stepFlight, neutralInput, type FlightInput, type ShipState } from '../src/game/flight'
import {
  createProjectile,
  projectileHits,
  removeProjectiles,
  stepProjectiles,
  SHOT_DAMAGE,
  type Projectile,
} from '../src/game/weapons'
import {
  createEnemy,
  enemiesHitShip,
  ENEMY_CONTACT_DAMAGE,
  ENEMY_RADIUS,
  MAX_ENEMIES,
  removeEnemies,
  SPAWN_INTERVAL,
  stepEnemies,
  type Enemy,
} from '../src/game/enemies'
import {
  createPlayer,
  damagePlayer,
  respawnPlayer,
  tickPlayer,
  HIT_INVULN,
  PLAYER_KILL_SCORE,
  type PlayerState,
} from '../src/game/player'
import { createRng } from '../src/game/rng'
import {
  ENERGY_MAX,
  ENERGY_RECHARGE,
  PICKUP_RADIUS,
  SHIP_RADIUS,
  SHOT_COST,
  SHOT_MIN_ENERGY,
} from '../src/game/constants'

const PORT = 3001
const TICK_RATE = 20 // Hz

interface Client {
  ws: WebSocket
  player: PlayerState
  input: FlightInput
  energy: number
  /** Ship transform, separate from PlayerState position (which is for hit detection). */
  ship: ShipState
}

const rng = createRng(Date.now() >>> 0)
const planets: Planet[] = createPlanets(rng)
const orbs: Orb[] = createOrbs(rng, new Vector3(), undefined, planets)
const enemies: Enemy[] = []
const projectiles: Projectile[] = []
const clients = new Map<WebSocket, Client>()
let nextPlayerId = 0
let spawnTimer = 0

const wss = new WebSocketServer({ port: PORT })
console.log(`Space game server listening on ws://localhost:${PORT}`)

wss.on('connection', (ws) => {
  const id = nextPlayerId++
  const name = `Player ${id + 1}`
  const player = createPlayer(id, name)
  const ship: ShipState = {
    position: player.position.clone(),
    quaternion: new Quaternion(),
    velocity: new Vector3(),
    bank: 0,
  }
  const client: Client = { ws, player, input: neutralInput(), energy: ENERGY_MAX, ship }
  clients.set(ws, client)

  console.log(`${name} joined (${clients.size} players)`)

  ws.on('message', (data) => {
    try {
      const msg = JSON.parse(data.toString())
      if (msg.type === 'input') {
        client.input = { ...client.input, ...msg.input }
      } else if (msg.type === 'join') {
        if (msg.name) client.player.name = String(msg.name).slice(0, 16)
      }
    } catch {
      // Ignore malformed messages.
    }
  })

  ws.on('close', () => {
    clients.delete(ws)
    console.log(`${player.name} left (${clients.size} players)`)
  })
})

// Main simulation loop.
let lastTick = Date.now()

function tick() {
  const now = Date.now()
  let dt = (now - lastTick) / 1000
  lastTick = now
  if (dt > 0.1) dt = 0.1 // Clamp

  // Step each player's ship.
  for (const client of clients.values()) {
    if (!client.player.alive) {
      // Handle respawn timer.
      client.player.invuln -= dt
      if (client.player.invuln <= -2 && client.player.lives > 0) {
        respawnPlayer(client.player)
        client.ship.position.copy(client.player.position)
        client.ship.velocity.set(0, 0, 0)
        client.energy = ENERGY_MAX
      }
      continue
    }

    tickPlayer(client.player, dt)

    // Recharge energy.
    client.energy = Math.min(ENERGY_MAX, client.energy + ENERGY_RECHARGE * dt)

    // Fire.
    if (client.input.fire && client.energy >= SHOT_MIN_ENERGY) {
      const forward = new Vector3(0, 0, -1).applyQuaternion(client.ship.quaternion)
      const muzzle = client.ship.position.clone().addScaledVector(forward, 3)
      const proj = createProjectile(muzzle, forward, projectiles, client.player.id)
      if (proj) {
        projectiles.push(proj)
        client.energy -= SHOT_COST
      }
    }
    client.input.fire = false

    stepFlight(client.ship, client.input, dt, planets)
    client.player.position.copy(client.ship.position)
    client.player.velocity.copy(client.ship.velocity)
  }

  // Step projectiles.
  const expired = stepProjectiles(projectiles, dt)
  if (expired.length > 0) removeProjectiles(projectiles, expired)

  // Projectile hits on orbs.
  const hitOrbIds = new Set<number>()
  const hitShotIds = new Set<number>()
  for (const orb of orbs) {
    const hits = projectileHits(projectiles, orb.position, PICKUP_RADIUS)
    if (hits.length > 0) {
      hitOrbIds.add(orb.id)
      for (const id of hits) hitShotIds.add(id)
    }
  }
  if (hitOrbIds.size > 0) {
    for (const id of hitOrbIds) {
      const orb = orbs.find((o) => o.id === id)
      if (orb) randomOrbPosition(rng, new Vector3(0, 0, 0), orb.position, planets)
    }
    removeProjectiles(projectiles, [...hitShotIds])
  }

  // Spawn and step enemies.
  spawnTimer += dt
  if (spawnTimer >= SPAWN_INTERVAL && enemies.length < MAX_ENEMIES) {
    spawnTimer = 0
    // Spawn relative to a random alive player so enemies appear near the action.
    const alivePlayers = [...clients.values()].filter((c) => c.player.alive)
    const spawnRef = alivePlayers.length > 0
      ? alivePlayers[Math.floor(rng() * alivePlayers.length)].player.position
      : new Vector3(0, 0, 0)
    enemies.push(createEnemy(spawnRef))
  }
  // Step enemies toward the nearest player.
  const playerList = [...clients.values()].map((c) => c.player)
  if (playerList.length > 0) {
    stepEnemiesTowardPlayers(enemies, playerList, dt)
  }

  // Projectile hits on enemies.
  const hitEnemyIds = new Set<number>()
  const hitEnemyShotIds = new Set<number>()
  for (const enemy of enemies) {
    const hits = projectileHits(projectiles, enemy.position, ENEMY_RADIUS)
    if (hits.length > 0) {
      hitEnemyIds.add(enemy.id)
      for (const id of hits) hitEnemyShotIds.add(id)
    }
  }
  if (hitEnemyIds.size > 0) {
    removeEnemies(enemies, [...hitEnemyIds])
    removeProjectiles(projectiles, [...hitEnemyShotIds])
  }

  // Projectile hits on planets.
  const hitPlanetShotIds = new Set<number>()
  for (const planet of planets) {
    if (planet.destroyed) continue
    const hits = projectileHits(projectiles, planet.position, planet.radius)
    if (hits.length > 0) {
      for (const id of hits) hitPlanetShotIds.add(id)
      damagePlanet(planet, SHOT_DAMAGE * hits.length)
    }
  }
  if (hitPlanetShotIds.size > 0) removeProjectiles(projectiles, [...hitPlanetShotIds])

  // Projectile hits on players (PvP).
  const hitPlayerShotIds = new Set<number>()
  for (const client of clients.values()) {
    if (!client.player.alive) continue
    const hits = projectileHits(projectiles, client.player.position, SHIP_RADIUS)
    if (hits.length > 0) {
      for (const id of hits) hitPlayerShotIds.add(id)
      const died = damagePlayer(client.player, SHOT_DAMAGE * hits.length)
      if (died) {
        // Award score to the player who fired the killing projectile.
        // Find the projectile that hit — use its ownerId for attribution.
        for (const id of hits) {
          const proj = projectiles.find((p) => p.id === id)
          if (proj && proj.ownerId >= 0) {
            const shooter = [...clients.values()].find((c) => c.player.id === proj.ownerId)
            if (shooter) {
              shooter.player.score += PLAYER_KILL_SCORE
              break
            }
          }
        }
      }
    }
  }
  if (hitPlayerShotIds.size > 0) removeProjectiles(projectiles, [...hitPlayerShotIds])

  // Enemy contact with players.
  for (const client of clients.values()) {
    if (!client.player.alive) continue
    const contacted = enemiesHitShip(enemies, client.player.position)
    if (contacted.length > 0 && client.player.invuln <= 0) {
      const died = damagePlayer(client.player, ENEMY_CONTACT_DAMAGE * contacted.length)
      // While dead, invuln doubles as the respawn timer, so leave it alone.
      if (!died) client.player.invuln = HIT_INVULN
      client.energy = Math.max(0, client.energy - ENEMY_CONTACT_DAMAGE * contacted.length)
    }
  }

  // Orb collection by players.
  for (const client of clients.values()) {
    if (!client.player.alive) continue
    const collected = collectPickups(orbs, client.player.position, PICKUP_RADIUS)
    if (collected.length > 0) {
      for (const id of collected) {
        const orb = orbs.find((o) => o.id === id)
        if (orb) randomOrbPosition(rng, new Vector3(0, 0, 0), orb.position, planets)
      }
      client.player.score += collected.length
    }
  }

  // Broadcast state to all clients.
  broadcastState()
}

function stepEnemiesTowardPlayers(enemies: Enemy[], players: PlayerState[], dt: number) {
  // Find nearest alive player for each enemy.
  for (const enemy of enemies) {
    let nearest: PlayerState | null = null
    let minDist = Infinity
    for (const p of players) {
      if (!p.alive) continue
      const d = enemy.position.distanceToSquared(p.position)
      if (d < minDist) {
        minDist = d
        nearest = p
      }
    }
    if (nearest) {
      stepEnemies([enemy], { position: nearest.position, velocity: nearest.velocity, quaternion: new Quaternion(), bank: 0 } as ShipState, dt)
    }
  }
}

function broadcastState() {
  const state = {
    type: 'state',
    players: [...clients.values()].map((c) => ({
      id: c.player.id,
      name: c.player.name,
      color: c.player.color,
      position: c.player.position.toArray(),
      velocity: c.player.velocity.toArray(),
      hp: c.player.hp,
      lives: c.player.lives,
      score: c.player.score,
      alive: c.player.alive,
      invuln: c.player.invuln,
    })),
    orbs: orbs.map((o) => ({ id: o.id, position: o.position.toArray() })),
    planets: planets.map((p) => ({ id: p.id, position: p.position.toArray(), radius: p.radius, destroyed: p.destroyed, hp: p.hp, maxHp: p.maxHp })),
    enemies: enemies.map((e) => ({ id: e.id, position: e.position.toArray() })),
    projectiles: projectiles.map((p) => ({ id: p.id, position: p.position.toArray() })),
  }

  const json = JSON.stringify(state)
  for (const client of clients.values()) {
    if (client.ws.readyState === WebSocket.OPEN) {
      client.ws.send(json)
    }
  }
}

setInterval(tick, 1000 / TICK_RATE)
console.log(`Simulation running at ${TICK_RATE}Hz`)
