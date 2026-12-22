import { Vector3 } from 'three'
import { WORLD_RADIUS } from './constants'

/** Player health. */
export const PLAYER_MAX_HP = 100
/** Lives per round. */
export const PLAYER_LIVES = 3
/** Score for killing another player. */
export const PLAYER_KILL_SCORE = 10
/** Score for collecting an orb. */
export const ORB_SCORE = 1
/** Score for destroying an enemy. */
export const ENEMY_SCORE_VALUE = 5
/** Score for destroying a planet. */
export const PLANET_SCORE_VALUE = 20
/** Invulnerability time after respawn, in seconds. */
export const RESPAWN_INVULN = 3
/** Protection after taking a hit, so touching an enemy is one hit and not one per frame. */
export const HIT_INVULN = 1

export interface PlayerState {
  id: number
  name: string
  /** Hex colour string for the ship. */
  color: string
  position: Vector3
  velocity: Vector3
  hp: number
  lives: number
  score: number
  alive: boolean
  /** Seconds of invulnerability remaining (after respawn). */
  invuln: number
}

const COLORS = ['#22d3ee', '#f59e0b', '#a78bfa', '#34d399', '#f472b6']

export function playerColor(id: number): string {
  return COLORS[id % COLORS.length]
}

/**
 * Creates a player at the world edge with full HP and lives.
 */
export function createPlayer(id: number, name: string): PlayerState {
  const angle = (id / 5) * Math.PI * 2
  const position = new Vector3(
    Math.cos(angle) * WORLD_RADIUS * 0.8,
    0,
    Math.sin(angle) * WORLD_RADIUS * 0.8,
  )
  return {
    id,
    name,
    color: playerColor(id),
    position,
    velocity: new Vector3(),
    hp: PLAYER_MAX_HP,
    lives: PLAYER_LIVES,
    score: 0,
    alive: true,
    invuln: RESPAWN_INVULN,
  }
}

/**
 * Applies damage to a player. Returns true if the player died this hit.
 * Does not handle respawn — the caller does that via respawnPlayer.
 */
export function damagePlayer(player: PlayerState, damage: number): boolean {
  if (!player.alive || player.invuln > 0) return false
  player.hp = Math.max(0, player.hp - damage)
  if (player.hp === 0) {
    player.alive = false
    player.lives -= 1
    return true
  }
  return false
}

/**
 * Applies one hit to the solo player's hull. No effect while protected;
 * otherwise the hit starts a new HIT_INVULN window.
 */
export function takeHit(
  state: { hp: number; invuln: number },
  damage: number,
): { hp: number; invuln: number } {
  if (state.invuln > 0) return state
  return { hp: Math.max(0, state.hp - damage), invuln: HIT_INVULN }
}

/**
 * Respawns a dead player at a random edge position if they have lives left.
 * Returns true if respawned, false if out of lives.
 */
export function respawnPlayer(player: PlayerState): boolean {
  if (player.lives <= 0) return false
  const angle = Math.random() * Math.PI * 2
  player.position.set(
    Math.cos(angle) * WORLD_RADIUS * 0.8,
    0,
    Math.sin(angle) * WORLD_RADIUS * 0.8,
  )
  player.velocity.set(0, 0, 0)
  player.hp = PLAYER_MAX_HP
  player.alive = true
  player.invuln = RESPAWN_INVULN
  return true
}

/** Ticks invulnerability timer. */
export function tickPlayer(player: PlayerState, dt: number): void {
  if (player.invuln > 0) player.invuln = Math.max(0, player.invuln - dt)
}
