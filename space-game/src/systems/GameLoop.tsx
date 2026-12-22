import { useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { Vector3 } from 'three'
import { ENERGY_MAX, ENERGY_RECHARGE, HUD_INTERVAL, PICKUP_RADIUS, SHOT_COST, SHOT_MIN_ENERGY, BOOST_COST, BOOST_DURATION, BOOST_MIN_ENERGY } from '../game/constants'
import { damageShare, energyRate, hangarRepair, nearbyLevels, patrolClock, radarContact, stepBaseGuns } from '../game/baseEffects'
import { forwardDirection, neutralInput, stepBoost, stepFlight } from '../game/flight'
import { collectPickups } from '../game/pickups'
import { BOSS_SHOT_DAMAGE, damagePlanet, getDockingPlanet, hasShield, planetSlingshot, planetCollisionDamage, bossUpdate, tickMining, planetPowerUpType } from '../game/planets'
import { planetName } from '../game/planetNames'
import { nearestPlanet } from '../game/guidance'
import { ENEMY_LABELS } from '../game/storeHelpers'
import { stepAsteroids, asteroidShipCollisions, removeAsteroids, ASTEROID_DAMAGE, ASTEROID_SCORE } from '../game/asteroids'
import { blackHoleGravity, blackHoleCollision } from '../game/blackholes'
import { collectPowerUps, activeEffect, POWERUP_RADIUS, POWERUP_DURATION, type PowerUpType } from '../game/powerups'
import { resetShip, ship } from '../game/shipState'
import { DETAILS } from '../game/detail'
import { prepareWorld } from '../game/worldCache'
import { surfaceDetail } from '../hooks/surfaceDetail'
import { useGameStore } from '../game/store'
import { BASE_GUNS, createProjectile, HOSTILE, projectileHits, removeProjectiles, SOLO_PILOT, stepProjectiles, SHOT_DAMAGE } from '../game/weapons'
import {
  createEnemy,
  enemiesHitShip,
  ENEMY_KINDS,
  ENEMY_STATS,
  type EnemyKind,
  MAX_ENEMIES,
  removeEnemies,
  SPAWN_INTERVAL,
  stepEnemies,
} from '../game/enemies'
import { PLAYER_MAX_HP, PLAYER_LIVES, RESPAWN_INVULN, HIT_INVULN, takeHit } from '../game/player'
import { isBaseMenuOpen, useInput } from '../hooks/useInput'
import { audio } from '../audio/AudioEngine'
import { publishGuidance, type Rival } from './guidanceCompute'
import { publishOnlineHud, stepOnline } from './onlineStep'
import { getCrewBonuses } from '../game/shipInterior'
import {
  checkProjectileHits,
  applyHits,
  createDeathState,
  respawnPosition,
  damageDirection,
  SPEED_BOOST_FORCE,
  SLINGSHOT_SCALE,
  DOCKING_ENERGY_RATE,
  APPROACH,
  DOCKING_POWERUP_CHANCE,
  BOSS_DESTROY_SCORE,
  TRIPLE_SHOT_ANGLE,
  BLACKHOLE_GRAVITY_SCALE,
  PLANET_DESTROY_SCORE,
  SHIP_COLLISION_RADIUS,
} from './gameLoopHelpers'
import { resetRoundClock, tickRoundClock } from '../game/round'

const muzzle = new Vector3()
const forward = new Vector3()
let energy = ENERGY_MAX
let hp = PLAYER_MAX_HP
let lives = PLAYER_LIVES
let invuln = RESPAWN_INVULN
let respawnTimer = 0
let alive = true
let activePowerUp: PowerUpType | null = null
let powerUpTimer = 0
let orbsCollected = 0
let enemiesKilled = 0
let boostLeft = 0
/** Points earned but not yet whole, since crew bonuses are percentages. */
let scoreCarry = 0
const gunCooldowns = new Map<string, number>()

/** Reset module-level game state — called when a new game starts. */
function resetGameLoopState() {
  energy = ENERGY_MAX
  hp = PLAYER_MAX_HP
  lives = PLAYER_LIVES
  invuln = RESPAWN_INVULN
  respawnTimer = 0
  alive = true
  activePowerUp = null
  powerUpTimer = 0
  orbsCollected = 0
  enemiesKilled = 0
  boostLeft = 0
  scoreCarry = 0
  gunCooldowns.clear()
  patrolClock.time = 0
  resetShip()
  resetRoundClock()
}

/** Costs a life and starts the respawn timer. */
function killPlayer() {
  const death = createDeathState()
  alive = death.alive
  hp = death.hp
  lives += death.livesDelta
  respawnTimer = death.respawnTimer
  useGameStore.getState().registerDeath()
}

/**
 * One hit on the ship from `source`. A shield power-up stops it, a shield
 * generator nearby weakens it, and either way the next moment is safe.
 */
function hitShip(damage: number, source: Vector3) {
  if (invuln > 0) return
  const { bases, planets, triggerDamage } = useGameStore.getState()
  if (activePowerUp === 'shield') {
    invuln = HIT_INVULN
    audio.playShieldHit()
  } else {
    const share = damageShare(nearbyLevels(bases, planets, ship.position, 'shield'))
    const hit = takeHit({ hp, invuln }, damage * share)
    hp = hit.hp
    invuln = hit.invuln
    audio.playDamage()
    if (hp === 0) killPlayer()
  }
  triggerDamage(damageDirection(source, ship))
}

/** Adds points, keeping fractions for later. */
function award(points: number) {
  scoreCarry += points
  const whole = Math.floor(scoreCarry + 1e-6)
  scoreCarry -= whole
  useGameStore.getState().addScore(whole)
}

/** Collects orbs. Storage depots nearby and a quartermaster add to their worth. */
function gatherOrbs(ids: readonly number[], scoreGain: number) {
  const { orbs, bases, planets, collect } = useGameStore.getState()
  let bonus = 0
  for (const orb of orbs) {
    if (ids.includes(orb.id)) bonus += nearbyLevels(bases, planets, orb.position, 'storage')
  }
  collect(ids)
  award(ids.length * (scoreGain - 1) + bonus * scoreGain)
  audio.playPickup()
  orbsCollected += ids.length
}

/**
 * Drives the simulation. This must be the first child inside the Canvas: R3F
 * runs same-priority frame callbacks in subscription order, so mounting it
 * first means the ship is stepped before anything renders it.
 */
export function GameLoop() {
  const input = useInput()
  const orbs = useGameStore((state) => state.orbs)
  const planets = useGameStore((state) => state.planets)
  const projectiles = useGameStore((state) => state.projectiles)
  const enemies = useGameStore((state) => state.enemies)
  const setSpeed = useGameStore((state) => state.setSpeed)
  const setEnergy = useGameStore((state) => state.setEnergy)
  const setHp = useGameStore((state) => state.setHp)
  const asteroids = useGameStore((state) => state.asteroids)
  const blackHoles = useGameStore((state) => state.blackHoles)
  const powerups = useGameStore((state) => state.powerups)
  const setAsteroids = useGameStore((state) => state.setAsteroids)
  const setProjectiles = useGameStore((state) => state.setProjectiles)
  const setEnemies = useGameStore((state) => state.setEnemies)
  const triggerHitMarker = useGameStore((state) => state.triggerHitMarker)
  const registerKills = useGameStore((state) => state.registerKills)
  const enterSurface = useGameStore((state) => state.enterSurface)
  const toggleViewMode = useGameStore((state) => state.toggleViewMode)
  const setRoundTime = useGameStore((state) => state.setRoundTime)
  const gamePhase = useGameStore((state) => state.gamePhase)
  const tickCountdown = useGameStore((state) => state.tickCountdown)
  const endGame = useGameStore((state) => state.endGame)
  const objective = useGameStore((state) => state.objective)
  const updateObjectiveProgress = useGameStore((state) => state.updateObjectiveProgress)
  const setObjective = useGameStore((state) => state.setObjective)
  const prevPhase = useRef('menu')
  const sinceHudUpdate = useRef(0)
  const spawnTimer = useRef(0)

  useFrame(({ camera }, delta) => {
    // Landing is a one-frame request: pressing L far from a planet must not
    // land the ship at the next one it passes.
    const landRequested = input.land
    input.land = false

    // Toggle cockpit/chase view (V key) — works regardless of alive state.
    if (input.toggleView) {
      input.toggleView = false
      toggleViewMode()
    }

    // Handle game phase transitions.
    if (gamePhase !== prevPhase.current) {
      if (gamePhase === 'countdown') {
        // New game starting — reset all state.
        resetGameLoopState()
      }
      prevPhase.current = gamePhase
    }

    // During countdown, freeze the ship and tick the timer.
    if (gamePhase === 'countdown') {
      tickCountdown(delta)
      // Keep the ship still during countdown.
      ship.velocity.set(0, 0, 0)
      stepFlight(ship, neutralInput(), delta, planets)
      return
    }

    if (useGameStore.getState().online) {
      stepOnline(delta)
      sinceHudUpdate.current += delta
      if (sinceHudUpdate.current >= HUD_INTERVAL) {
        sinceHudUpdate.current = 0
        publishOnlineHud(camera)
      }
      return
    }

    // During gameover or menu, don't run game logic.
    if (gamePhase !== 'playing') return

    // Pause the simulation in menus and while the player is inside the ship.
    const { shipInteriorMode, paused } = useGameStore.getState()
    if (shipInteriorMode.active || paused || isBaseMenuOpen()) {
      input.fire = false
      return
    }

    const timeLeft = tickRoundClock(delta)
    if (timeLeft === 0) {
      setRoundTime(0)
      endGame()
      return
    }

    // Read fresh: both can change while the space scene is mounted.
    const { bases, crew } = useGameStore.getState()
    const crewBonuses = getCrewBonuses(crew)

    // A lost ship drifts nowhere until the next one arrives.
    if (alive) stepFlight(ship, input, delta, planets, crewBonuses.turnRate)
    else ship.velocity.set(0, 0, 0)

    // Apply speed boost power-up.
    if (alive && activePowerUp === 'speed') {
      forwardDirection(ship, forward)
      ship.velocity.addScaledVector(forward, SPEED_BOOST_FORCE * delta)
    }

    // Planet slingshot: gravity assist boost when flying close at speed.
    const slingshot = planetSlingshot(planets, ship.position, ship.velocity)
    if (slingshot.lengthSq() > 0) {
      ship.velocity.addScaledVector(slingshot, delta * SLINGSHOT_SCALE)
    }

    // Get the ground ready below before the pilot asks to land on it.
    const ahead = nearestPlanet(planets, ship.position)
    if (ahead && ahead.position.distanceTo(ship.position) < ahead.radius + APPROACH) {
      prepareWorld(ahead, () => DETAILS[surfaceDetail()].far)
    }

    // Planet docking: refuel energy slowly when near a planet.
    const dockingPlanet = getDockingPlanet(planets, ship.position)
    if (alive && dockingPlanet) {
      energy = Math.min(ENERGY_MAX, energy + DOCKING_ENERGY_RATE * delta)
      // Planet type grants a power-up when docking.
      if (activePowerUp === null) {
        const puType = planetPowerUpType(dockingPlanet.kind)
        if (puType && Math.random() < delta * DOCKING_POWERUP_CHANCE) {
          activePowerUp = puType
          powerUpTimer = POWERUP_DURATION
        }
      }
      // Land on planet: press L to enter surface mode.
      if (landRequested) {
        const base = bases.filter((b) => b.planetId === dockingPlanet.id)
        hp = Math.min(PLAYER_MAX_HP, hp + hangarRepair(nearbyLevels(base, planets, ship.position, 'hangar')))
        useGameStore.getState().setHp(Math.ceil(hp), lives)
        enterSurface(dockingPlanet.id, planetName(dockingPlanet.seed, dockingPlanet.kind), dockingPlanet.kind)
      }
    }

    // Planet collision damage.
    if (alive) {
      const collisionDmg = planetCollisionDamage(planets, ship.position, ship.velocity)
      if (collisionDmg > 0) hitShip(collisionDmg, nearestPlanet(planets, ship.position)?.position ?? ship.position)
    }

    // Recharge energy, boost, and fire — only when alive.
    if (alive) {
      // Recharge energy.
      const reactors = nearbyLevels(bases, planets, ship.position, 'reactor')
      energy = Math.min(ENERGY_MAX, energy + ENERGY_RECHARGE * energyRate(reactors) * delta)
      hp = Math.min(PLAYER_MAX_HP, hp + crewBonuses.hullRepair * delta)

      // Boost: forward speed burst, costs energy.
      if (input.boost && boostLeft <= 0 && energy >= BOOST_MIN_ENERGY) {
        boostLeft = BOOST_DURATION * crewBonuses.boostDuration
        energy -= BOOST_COST
        audio.playBoost()
      }
      boostLeft = stepBoost(ship, boostLeft, delta)

      // Fire: one-shot, consumed immediately.
      if (input.fire && energy >= SHOT_MIN_ENERGY) {
        forwardDirection(ship, forward)
        const effect = activePowerUp ? activeEffect(activePowerUp) : null
        const fireRateMult = effect?.fireRateMult ?? 1
        const tripleShot = effect?.tripleShot ?? false
        // Spawn just ahead of the nose so it doesn't collide with the ship.
        muzzle.copy(ship.position).addScaledVector(forward, 3)
        const projectile = createProjectile(muzzle, forward, projectiles, SOLO_PILOT)
        if (projectile) {
          projectiles.push(projectile)
          audio.playLaser()
          // Triple shot: add two angled projectiles.
          if (tripleShot) {
            const left = forward.clone().applyAxisAngle(new Vector3(0, 1, 0), TRIPLE_SHOT_ANGLE)
            const right = forward.clone().applyAxisAngle(new Vector3(0, 1, 0), -TRIPLE_SHOT_ANGLE)
            const pL = createProjectile(muzzle, left, projectiles, SOLO_PILOT)
            const pR = createProjectile(muzzle, right, projectiles, SOLO_PILOT)
            if (pL) projectiles.push(pL)
            if (pR) projectiles.push(pR)
          }
          energy -= SHOT_COST / fireRateMult
        }
      }
    }
    input.fire = false
    input.boost = false

    // Step projectiles and remove expired ones.
    const expired = stepProjectiles(projectiles, delta)
    if (expired.length > 0) removeProjectiles(projectiles, expired)
    const shotsBy = (owner: number) => projectiles.filter((shot) => shot.ownerId === owner)

    // Shooting an orb collects it.
    const orbHits = checkProjectileHits(shotsBy(SOLO_PILOT), orbs, (orb) => orb.position, () => PICKUP_RADIUS, () => true)
    if (orbHits.killedIds.length > 0) {
      gatherOrbs(orbHits.killedIds, crewBonuses.scoreGain)
      applyHits(projectiles, orbHits)
    }

    // Spawn enemies on a timer, up to the cap.
    spawnTimer.current += delta
    if (spawnTimer.current >= SPAWN_INTERVAL && enemies.length < MAX_ENEMIES) {
      spawnTimer.current = 0
      const kind = ENEMY_KINDS[Math.floor(Math.random() * ENEMY_KINDS.length)]
      enemies.push(createEnemy(ship.position, kind))
    }

    // Step enemy AI.
    stepEnemies(enemies, ship, delta)

    patrolClock.time += delta
    if (stepBaseGuns({ bases, planets, enemies, projectiles, cooldowns: gunCooldowns, time: patrolClock.time }, delta)) {
      audio.playLaser()
    }

    // Shots at enemies. Base guns earn the points too, but not the streak.
    let anyEnemyHit = false
    for (const owner of [SOLO_PILOT, BASE_GUNS]) {
      const kills: EnemyKind[] = []
      const hits = checkProjectileHits(
        shotsBy(owner), enemies,
        (enemy) => enemy.position,
        (enemy) => ENEMY_STATS[enemy.kind].radius,
        (enemy, hitCount) => {
          enemy.hp -= SHOT_DAMAGE * hitCount
          if (enemy.hp <= 0) kills.push(enemy.kind)
          return enemy.hp <= 0
        },
      )
      if (!applyHits(projectiles, hits)) continue
      anyEnemyHit = true
      removeEnemies(enemies, hits.killedIds)
      if (kills.length === 0) continue
      award(kills.reduce((sum, kind) => sum + ENEMY_STATS[kind].score, 0) * crewBonuses.scoreGain)
      audio.playExplosion()
      if (owner !== SOLO_PILOT) continue
      triggerHitMarker()
      enemiesKilled += kills.length
      registerKills(kills)
      audio.playKill()
    }

    // Check projectile hits against asteroids: damage and destroy.
    const asteroidHits = checkProjectileHits(
      shotsBy(SOLO_PILOT), asteroids,
      (a) => a.position,
      (a) => a.radius,
      (a, hitCount) => {
        a.hp -= SHOT_DAMAGE * hitCount
        return a.hp <= 0
      },
    )
    applyHits(projectiles, asteroidHits)
    if (asteroidHits.killedIds.length > 0) {
      removeAsteroids(asteroids, asteroidHits.killedIds)
      award(ASTEROID_SCORE * asteroidHits.killedIds.length * crewBonuses.scoreGain)
      triggerHitMarker()
    }

    // Check enemy contact with the player: damages HP (and drains energy).
    if (alive) {
      const contacted = enemiesHitShip(enemies, ship.position)
      if (contacted.length > 0 && invuln <= 0) {
        // Sum contact damage across the kinds of the enemies that hit.
        let contactDamage = 0
        for (const id of contacted) {
          const enemy = enemies.find((e) => e.id === id)
          if (enemy) contactDamage += ENEMY_STATS[enemy.kind].contactDamage
        }
        energy = Math.max(0, energy - contactDamage)
        const enemy = enemies.find((e) => e.id === contacted[0])
        hitShip(contactDamage, enemy?.position ?? ship.position)
      }

      // Shots from boss planets.
      const hostile = projectileHits(shotsBy(HOSTILE), ship.position, SHIP_COLLISION_RADIUS)
      if (hostile.length > 0) {
        const shot = projectiles.find((p) => p.id === hostile[0])
        const from = shot ? shot.position.clone().sub(shot.velocity) : ship.position
        removeProjectiles(projectiles, hostile)
        hitShip(BOSS_SHOT_DAMAGE * hostile.length, from)
      }
    }

    // Tick invulnerability and handle respawn.
    if (invuln > 0) invuln = Math.max(0, invuln - delta)
    if (!alive) {
      respawnTimer -= delta
      if (respawnTimer <= 0 && lives > 0) {
        // Respawn at a random edge.
        ship.position.copy(respawnPosition())
        ship.velocity.set(0, 0, 0)
        hp = PLAYER_MAX_HP
        alive = true
        invuln = RESPAWN_INVULN
        energy = ENERGY_MAX
        activePowerUp = null
        powerUpTimer = 0
      }
      // Game over: no lives left and respawn timer expired.
      if (lives <= 0 && respawnTimer <= 0) {
        endGame()
        return
      }
    }

    // Step asteroids and check collisions.
    stepAsteroids(asteroids, delta)
    if (alive) {
      const hitAsteroids = asteroidShipCollisions(asteroids, ship.position, SHIP_COLLISION_RADIUS)
      if (hitAsteroids.length > 0) {
        const asteroid = asteroids.find((a) => a.id === hitAsteroids[0])
        hitShip(ASTEROID_DAMAGE * hitAsteroids.length, asteroid?.position ?? ship.position)
      }
    }

    // Black hole gravity and collision.
    if (alive) {
      const bhGravity = blackHoleGravity(blackHoles, ship.position)
      ship.velocity.addScaledVector(bhGravity, delta * BLACKHOLE_GRAVITY_SCALE)
      if (blackHoleCollision(blackHoles, ship.position)) {
        killPlayer()
      }
    }

    // Power-up collection.
    if (alive) {
      const collected = collectPowerUps(powerups, ship.position, POWERUP_RADIUS)
      if (collected.length > 0) {
        const pu = powerups.find((p) => p.id === collected[0])
        if (pu) {
          activePowerUp = pu.type
          powerUpTimer = POWERUP_DURATION
          audio.playPickup()
        }
      }
      // Tick active power-up timer.
      if (powerUpTimer > 0) {
        powerUpTimer -= delta
        if (powerUpTimer <= 0) activePowerUp = null
      }
    }

    // Check projectile hits against planets: damage them, destroy at 0 hp.
    const hitPlanetShotIds = new Set<number>()
    for (const planet of planets) {
      if (planet.destroyed) continue
      const owned = bases.some((base) => base.planetId === planet.id)
      const hits = projectileHits(projectiles, planet.position, planet.radius)
      for (const id of hits) hitPlanetShotIds.add(id)
      const pilotHits = projectiles.filter((shot) => shot.ownerId === SOLO_PILOT && hits.includes(shot.id)).length
      // Your own planet takes no harm from stray shots.
      if (pilotHits > 0 && !owned) {
        const damage = SHOT_DAMAGE * crewBonuses.weaponDamage * pilotHits
        const shielded = hasShield(planet)
        const destroyed = damagePlanet(planet, damage)
        if (destroyed) {
          award((planet.isBoss ? BOSS_DESTROY_SCORE : PLANET_DESTROY_SCORE) * crewBonuses.scoreGain)
          audio.playExplosion()
        }
        if (destroyed || shielded !== hasShield(planet)) useGameStore.getState().refreshPlanets()
        // Mining: accumulate yield from shooting planets.
        const miningScore = tickMining(planet, damage)
        if (miningScore > 0) award(miningScore * crewBonuses.scoreGain)
      }
      // Boss planet: fire at the player.
      if (planet.isBoss && !planet.destroyed && !owned) {
        const bossDir = bossUpdate(planet, ship.position, delta)
        if (bossDir && alive) {
          // Spawn an enemy projectile toward the player.
          const bossMuzzle = planet.position.clone().addScaledVector(bossDir, planet.radius + 2)
          const proj = createProjectile(bossMuzzle, bossDir, projectiles, HOSTILE)
          if (proj) {
            projectiles.push(proj)
            audio.playLaser()
          }
        }
      }
    }
    if (hitPlanetShotIds.size > 0) removeProjectiles(projectiles, [...hitPlanetShotIds])

    // Keep the store's array references in sync (mutated in place).
    const anyProjectileHits = orbHits.shotIds.length > 0 || anyEnemyHit || hitPlanetShotIds.size > 0
    if (projectiles.length > 0 || expired.length > 0 || anyProjectileHits) {
      setProjectiles(projectiles)
    }
    if (enemies.length > 0 || anyEnemyHit) setEnemies(enemies)

    const collected = alive ? collectPickups(orbs, ship.position, PICKUP_RADIUS) : []
    if (collected.length > 0) gatherOrbs(collected, crewBonuses.scoreGain)

    // Update objective progress.
    if (objective) {
      if (objective.text.startsWith('Collect') && orbsCollected > objective.progress) {
        const newProgress = Math.min(orbsCollected, objective.target)
        updateObjectiveProgress(newProgress)
        if (newProgress >= objective.target) {
          // Objective complete — set next objective.
          enemiesKilled = 0
          setObjective({ text: 'Destroy 5 enemies', progress: 0, target: 5 })
        }
      } else if (objective.text.startsWith('Destroy') && enemiesKilled > objective.progress) {
        const newProgress = Math.min(enemiesKilled, objective.target)
        updateObjectiveProgress(newProgress)
        if (newProgress >= objective.target) {
          orbsCollected = 0
          setObjective({ text: 'Collect 15 orbs', progress: 0, target: 15 })
        }
      }
    }

    // The HUD is React DOM, so it is refreshed on an interval rather than per frame.
    sinceHudUpdate.current += delta
    if (sinceHudUpdate.current < HUD_INTERVAL) return
    sinceHudUpdate.current = 0

    setSpeed(ship.velocity.length())
    setEnergy(energy)
    // Impact damage is fractional; round up so 0 HP only ever means dead.
    setHp(Math.ceil(hp), lives)
    setAsteroids(asteroids)

    setRoundTime(timeLeft)

    // A radar station points out the nearest enemy, the way rivals are online.
    const contact = radarContact(bases, planets, enemies, ship.position)
    const rivals: Rival[] = contact
      ? [{ alive: true, name: ENEMY_LABELS[contact.kind], color: '', position: contact.position.toArray() }]
      : []
    publishGuidance(camera, ship.position, orbs, planets, rivals)
  })

  return null
}
