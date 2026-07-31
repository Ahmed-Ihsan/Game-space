import { useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { Vector3 } from 'three'
import { ENERGY_MAX, ENERGY_RECHARGE, HUD_INTERVAL, PICKUP_RADIUS, SHOT_COST, SHOT_MIN_ENERGY, BOOST_COST, BOOST_MIN_ENERGY, BOOST_FORCE } from '../game/constants'
import { forwardDirection, neutralInput, stepFlight } from '../game/flight'
import { collectPickups } from '../game/pickups'
import { damagePlanet, getDockingPlanet, planetSlingshot, planetCollisionDamage, bossUpdate, tickMining, planetPowerUpType } from '../game/planets'
import { planetName } from '../game/planetNames'
import { stepAsteroids, asteroidShipCollisions, removeAsteroids, ASTEROID_DAMAGE, ASTEROID_SCORE } from '../game/asteroids'
import { blackHoleGravity, blackHoleCollision } from '../game/blackholes'
import { collectPowerUps, activeEffect, POWERUP_RADIUS, POWERUP_DURATION, type PowerUpType } from '../game/powerups'
import { ship } from '../game/shipState'
import { useGameStore } from '../game/store'
import { createProjectile, projectileHits, removeProjectiles, stepProjectiles, SHOT_DAMAGE } from '../game/weapons'
import {
  createEnemy,
  enemiesHitShip,
  ENEMY_STATS,
  type EnemyKind,
  MAX_ENEMIES,
  removeEnemies,
  SPAWN_INTERVAL,
  stepEnemies,
} from '../game/enemies'
import { PLAYER_MAX_HP, PLAYER_LIVES, RESPAWN_INVULN } from '../game/player'
import { useInput } from '../hooks/useInput'
import { audio } from '../audio/AudioEngine'
import { computeGuidance } from './guidanceCompute'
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
  DOCKING_POWERUP_CHANCE,
  BOOST_SCALE,
  TRIPLE_SHOT_ANGLE,
  BLACKHOLE_GRAVITY_SCALE,
  PLANET_DESTROY_SCORE,
  SHIP_COLLISION_RADIUS,
} from './gameLoopHelpers'
import { ROUND_TIME } from '../game/storeHelpers'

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
  ship.position.set(420, 0, 0)
  ship.velocity.set(0, 0, 0)
  ship.quaternion.identity()
  ship.bank = 0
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
  const collect = useGameStore((state) => state.collect)
  const setSpeed = useGameStore((state) => state.setSpeed)
  const setEnergy = useGameStore((state) => state.setEnergy)
  const setHp = useGameStore((state) => state.setHp)
  const setGuide = useGameStore((state) => state.setGuide)
  const setPlayerGuide = useGameStore((state) => state.setPlayerGuide)
  const setPlanetGuide = useGameStore((state) => state.setPlanetGuide)
  const remotePlayers = useGameStore((state) => state.remotePlayers)
  const asteroids = useGameStore((state) => state.asteroids)
  const blackHoles = useGameStore((state) => state.blackHoles)
  const powerups = useGameStore((state) => state.powerups)
  const setAsteroids = useGameStore((state) => state.setAsteroids)
  const setProjectiles = useGameStore((state) => state.setProjectiles)
  const setEnemies = useGameStore((state) => state.setEnemies)
  const addScore = useGameStore((state) => state.addScore)
  const triggerDamage = useGameStore((state) => state.triggerDamage)
  const triggerHitMarker = useGameStore((state) => state.triggerHitMarker)
  const setCombo = useGameStore((state) => state.setCombo)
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
  const roundTime = useRef(ROUND_TIME)
  const sinceHudUpdate = useRef(0)
  const spawnTimer = useRef(0)

  useFrame(({ camera }, delta) => {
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
        roundTime.current = ROUND_TIME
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

    // During gameover or menu, don't run game logic.
    if (gamePhase !== 'playing') return

    // Pause the simulation while the player is inside the ship interior.
    const { shipInteriorMode } = useGameStore.getState()
    if (shipInteriorMode.active) return

    // Crew bonuses — applied as multipliers to flight and combat stats.
    const crewBonuses = getCrewBonuses(useGameStore.getState().crew)

    // Apply turn rate bonus by scaling the pointer input.
    if (crewBonuses.turnRate !== 1) {
      const scaled = {
        ...input,
        pointer: {
          x: Math.max(-1, Math.min(1, input.pointer.x * crewBonuses.turnRate)),
          y: Math.max(-1, Math.min(1, input.pointer.y * crewBonuses.turnRate)),
        },
      }
      stepFlight(ship, scaled, delta, planets)
    } else {
      stepFlight(ship, input, delta, planets)
    }

    // Apply speed boost power-up.
    if (activePowerUp === 'speed') {
      forwardDirection(ship, forward)
      ship.velocity.addScaledVector(forward, SPEED_BOOST_FORCE * delta)
    }

    // Planet slingshot: gravity assist boost when flying close at speed.
    const slingshot = planetSlingshot(planets, ship.position, ship.velocity)
    if (slingshot.lengthSq() > 0) {
      ship.velocity.addScaledVector(slingshot, delta * SLINGSHOT_SCALE)
    }

    // Planet docking: refuel energy slowly when near a planet.
    const dockingPlanet = getDockingPlanet(planets, ship.position)
    if (dockingPlanet) {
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
      if (input.land) {
        input.land = false
        enterSurface(dockingPlanet.id, planetName(dockingPlanet.seed, dockingPlanet.kind), dockingPlanet.kind)
      }
    }

    // Planet collision damage.
    if (alive) {
      const collisionDmg = planetCollisionDamage(planets, ship.position, ship.velocity)
      if (collisionDmg > 0 && invuln <= 0) {
        const shieldActive = activePowerUp === 'shield'
        if (!shieldActive) {
          hp = Math.max(0, hp - collisionDmg)
          audio.playDamage()
          triggerDamage(0)
          if (hp === 0) {
            const death = createDeathState()
            alive = death.alive
            hp = death.hp
            lives += death.livesDelta
            respawnTimer = death.respawnTimer
            setCombo(0)
          }
        }
      }
    }

    // Recharge energy, boost, and fire — only when alive.
    if (alive) {
      // Recharge energy.
      energy = Math.min(ENERGY_MAX, energy + ENERGY_RECHARGE * delta)

      // Boost: forward speed burst, costs energy.
      if (input.boost && energy >= BOOST_MIN_ENERGY) {
        forwardDirection(ship, forward)
        ship.velocity.addScaledVector(forward, BOOST_FORCE * delta * BOOST_SCALE)
        energy -= BOOST_COST
        audio.playBoost()
      }

      // Fire: one-shot, consumed immediately.
      if (input.fire && energy >= SHOT_MIN_ENERGY) {
        forwardDirection(ship, forward)
        const effect = activePowerUp ? activeEffect(activePowerUp) : null
        const fireRateMult = effect?.fireRateMult ?? 1
        const tripleShot = effect?.tripleShot ?? false
        // Spawn just ahead of the nose so it doesn't collide with the ship.
        muzzle.copy(ship.position).addScaledVector(forward, 3)
        const projectile = createProjectile(muzzle, forward, projectiles)
        if (projectile) {
          projectiles.push(projectile)
          audio.playLaser()
          // Triple shot: add two angled projectiles.
          if (tripleShot) {
            const left = forward.clone().applyAxisAngle(new Vector3(0, 1, 0), TRIPLE_SHOT_ANGLE)
            const right = forward.clone().applyAxisAngle(new Vector3(0, 1, 0), -TRIPLE_SHOT_ANGLE)
            const pL = createProjectile(muzzle, left, projectiles)
            const pR = createProjectile(muzzle, right, projectiles)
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

    // Check projectile hits against orbs: a hit collects the orb.
    const orbHits = checkProjectileHits(
      projectiles, orbs,
      (orb) => orb.position,
      () => PICKUP_RADIUS,
      () => true, // orbs are always "killed" (collected) on hit
    )
    if (orbHits.killedIds.length > 0) {
      collect(orbHits.killedIds)
      applyHits(projectiles, orbHits)
      audio.playPickup()
      orbsCollected += orbHits.killedIds.length
    }

    // Spawn enemies on a timer, up to the cap.
    spawnTimer.current += delta
    if (spawnTimer.current >= SPAWN_INTERVAL && enemies.length < MAX_ENEMIES) {
      spawnTimer.current = 0
      const kinds: EnemyKind[] = ['fighter', 'interceptor', 'bomber']
      const kind = kinds[Math.floor(Math.random() * kinds.length)]
      enemies.push(createEnemy(ship.position, kind))
    }

    // Step enemy AI.
    stepEnemies(enemies, ship, delta)

    // Check projectile hits against enemies.
    let enemyKillScore = 0
    const enemyHits = checkProjectileHits(
      projectiles, enemies,
      (enemy) => enemy.position,
      (enemy) => ENEMY_STATS[enemy.kind].radius,
      (enemy, hitCount) => {
        enemy.hp -= SHOT_DAMAGE * crewBonuses.weaponDamage * hitCount
        if (enemy.hp <= 0) {
          enemyKillScore += ENEMY_STATS[enemy.kind].score
          return true
        }
        return false
      },
    )
    if (enemyHits.killedIds.length > 0) {
      removeEnemies(enemies, enemyHits.killedIds)
      applyHits(projectiles, enemyHits)
      addScore(Math.round(enemyKillScore * crewBonuses.scoreGain))
      triggerHitMarker()
      enemiesKilled += enemyHits.killedIds.length
      const combo = useGameStore.getState().combo + enemyHits.killedIds.length
      setCombo(combo)
      audio.playExplosion()
      audio.playKill()
    }

    // Check projectile hits against asteroids: damage and destroy.
    const asteroidHits = checkProjectileHits(
      projectiles, asteroids,
      (a) => a.position,
      (a) => a.radius,
      (a, hitCount) => {
        a.hp -= SHOT_DAMAGE * hitCount
        return a.hp <= 0
      },
    )
    if (asteroidHits.killedIds.length > 0) {
      removeAsteroids(asteroids, asteroidHits.killedIds)
      applyHits(projectiles, asteroidHits)
      addScore(Math.round(ASTEROID_SCORE * asteroidHits.killedIds.length * crewBonuses.scoreGain))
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
        const shieldActive = activePowerUp === 'shield'
        if (!shieldActive) {
          hp = Math.max(0, hp - contactDamage)
          audio.playDamage()
        } else {
          audio.playShieldHit()
        }
        energy = Math.max(0, energy - contactDamage)
        // Trigger damage feedback: direction from nearest enemy.
        const enemy = enemies.find((e) => e.id === contacted[0])
        if (enemy) {
          triggerDamage(damageDirection(enemy.position, ship.position))
        } else {
          triggerDamage(0)
        }
        if (hp === 0) {
          const death = createDeathState()
          alive = death.alive
          hp = death.hp
          lives += death.livesDelta
          respawnTimer = death.respawnTimer
          setCombo(0)
        }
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
      if (hitAsteroids.length > 0 && invuln <= 0) {
        hp = Math.max(0, hp - ASTEROID_DAMAGE * hitAsteroids.length)
        triggerDamage(0)
        if (hp === 0) {
          const death = createDeathState()
          alive = death.alive
          hp = death.hp
          lives += death.livesDelta
          respawnTimer = death.respawnTimer
          setCombo(0)
        }
      }
    }

    // Black hole gravity and collision.
    if (alive) {
      const bhGravity = blackHoleGravity(blackHoles, ship.position)
      ship.velocity.addScaledVector(bhGravity, delta * BLACKHOLE_GRAVITY_SCALE)
      if (blackHoleCollision(blackHoles, ship.position)) {
        const death = createDeathState()
        hp = death.hp
        alive = death.alive
        lives += death.livesDelta
        respawnTimer = death.respawnTimer
        setCombo(0)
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
    let planetsDestroyed = 0
    for (const planet of planets) {
      if (planet.destroyed) continue
      const hits = projectileHits(projectiles, planet.position, planet.radius)
      if (hits.length > 0) {
        for (const id of hits) hitPlanetShotIds.add(id)
        const destroyed = damagePlanet(planet, SHOT_DAMAGE * hits.length)
        if (destroyed) {
          planetsDestroyed += 1
          audio.playExplosion()
        }
        // Mining: accumulate yield from shooting planets.
        const miningScore = tickMining(planet, SHOT_DAMAGE * hits.length)
        if (miningScore > 0) addScore(miningScore)
      }
      // Boss planet: fire at the player.
      if (planet.isBoss && !planet.destroyed) {
        const bossDir = bossUpdate(planet, ship.position, delta)
        if (bossDir && alive) {
          // Spawn an enemy projectile toward the player.
          const bossMuzzle = planet.position.clone().addScaledVector(bossDir, planet.radius + 2)
          const proj = createProjectile(bossMuzzle, bossDir, projectiles)
          if (proj) {
            projectiles.push(proj)
            audio.playLaser()
          }
        }
      }
    }
    if (hitPlanetShotIds.size > 0) removeProjectiles(projectiles, [...hitPlanetShotIds])
    if (planetsDestroyed > 0) addScore(Math.round(PLANET_DESTROY_SCORE * planetsDestroyed * crewBonuses.scoreGain))

    // Keep the store's array references in sync (mutated in place).
    const anyProjectileHits = orbHits.shotIds.length > 0 || enemyHits.shotIds.length > 0 || hitPlanetShotIds.size > 0
    if (projectiles.length > 0 || expired.length > 0 || anyProjectileHits) {
      setProjectiles(projectiles)
    }
    if (enemies.length > 0 || enemyHits.killedIds.length > 0) setEnemies(enemies)

    const collected = collectPickups(orbs, ship.position, PICKUP_RADIUS)
    if (collected.length > 0) {
      collect(collected)
      orbsCollected += collected.length
    }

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
    setHp(hp, lives)
    setAsteroids(asteroids)

    // Round timer countdown.
    roundTime.current = Math.max(0, roundTime.current - delta)
    setRoundTime(roundTime.current)

    // Guidance computation extracted to guidanceCompute.ts.
    const { orb, player, planet } = computeGuidance(camera, ship.position, orbs, planets, remotePlayers)
    if (orb) setGuide(orb)
    if (player) setPlayerGuide(player)
    if (planet) setPlanetGuide(planet)
  })

  return null
}
