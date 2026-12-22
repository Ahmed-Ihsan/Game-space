/**
 * Shared helpers extracted from store.ts to reduce duplication.
 *
 * The store is the central state container — it should only hold state shape
 * and simple setters. Business logic lives in domain modules (base.ts, etc.).
 */

import type { Guide, KillFeedEntry, PlanetGuide } from './store'
import type { Enemy, EnemyKind } from './enemies'
import type { Projectile } from './weapons'

/**
 * Game phase constants — used by startGame/restartGame.
 */
export const ROUND_TIME = 180
export const COUNTDOWN_TIME = 3
export const OBJECTIVE_TARGET = 10
export const OBJECTIVE_TEXT = 'Collect 10 orbs'
export const KILL_FEED_LIMIT = 6

/** What happened this round, recorded to the career stats when it ends. */
export interface RoundStats {
  kills: number
  deaths: number
  maxCombo: number
}

export const ENEMY_LABELS: Record<EnemyKind, string> = {
  fighter: 'Fighter',
  interceptor: 'Interceptor',
  bomber: 'Bomber',
}

/** No rival or radar contact to point at. */
export const NO_RIVAL = { distance: 0, angle: 0, offset: 0, ahead: true, name: '', color: '' }

let killFeedId = 1

/** Kill feed line for an enemy the player shot down. */
export function enemyKillEntry(kind: EnemyKind): KillFeedEntry {
  return {
    id: killFeedId++,
    killer: 'You',
    victim: ENEMY_LABELS[kind],
    killerColor: '#67e8f9',
    victimColor: '#f87171',
    weapon: 'laser',
    time: Date.now(),
  }
}

/**
 * Compare two guide objects for shallow equality. Used by all three guide
 * setters to skip no-op updates so the HUD only re-renders on real changes.
 */
export function guideEqual(a: Guide, b: Guide): boolean {
  return (
    a.distance === b.distance &&
    a.angle === b.angle &&
    a.offset === b.offset &&
    a.ahead === b.ahead
  )
}

/**
 * Compare two player guide objects (guide + name + color).
 */
export function playerGuideEqual(
  a: Guide & { name: string; color: string },
  b: Guide & { name: string; color: string },
): boolean {
  return guideEqual(a, b) && a.name === b.name && a.color === b.color
}

/**
 * Compare two planet guide objects (guide + kind + isBoss + hasShield + name).
 */
export function planetGuideEqual(
  a: PlanetGuide,
  b: PlanetGuide,
): boolean {
  return (
    guideEqual(a, b) &&
    a.kind === b.kind &&
    a.isBoss === b.isBoss &&
    a.hasShield === b.hasShield &&
    a.name === b.name &&
    a.canLand === b.canLand
  )
}

/** Off any planet and out of the ship's interior: where the game loop runs. */
export const IN_SPACE = {
  surfaceMode: { active: false, planetId: -1, planetName: '', planetKind: '' },
  shipInteriorMode: { active: false },
}

/**
 * The shared state reset for starting/restarting a game.
 * Both startGame and restartGame use this — they're identical.
 */
export function getGameStartState() {
  return {
    gamePhase: 'countdown' as const,
    paused: false,
    ...IN_SPACE,
    countdownTime: COUNTDOWN_TIME,
    score: 0,
    combo: 0,
    roundTime: ROUND_TIME,
    roundStats: { kills: 0, deaths: 0, maxCombo: 0 } as RoundStats,
    killFeed: [] as KillFeedEntry[],
    enemies: [] as Enemy[],
    projectiles: [] as Projectile[],
    damageTime: 0,
    hitMarkerTime: 0,
    playerGuide: NO_RIVAL,
    objective: { text: OBJECTIVE_TEXT, progress: 0, target: OBJECTIVE_TARGET },
  }
}
