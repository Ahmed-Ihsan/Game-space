/**
 * Shared helpers extracted from store.ts to reduce duplication.
 *
 * The store is the central state container — it should only hold state shape
 * and simple setters. Business logic lives in domain modules (base.ts, etc.).
 */

import type { Guide } from './store'

/**
 * Game phase constants — used by startGame/restartGame.
 */
export const ROUND_TIME = 180
export const COUNTDOWN_TIME = 3
export const OBJECTIVE_TARGET = 10
export const OBJECTIVE_TEXT = 'Collect 10 orbs'
export const KILL_FEED_LIMIT = 6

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
  a: Guide & { kind: string; isBoss: boolean; hasShield: boolean; name: string },
  b: Guide & { kind: string; isBoss: boolean; hasShield: boolean; name: string },
): boolean {
  return (
    guideEqual(a, b) &&
    a.kind === b.kind &&
    a.isBoss === b.isBoss &&
    a.hasShield === b.hasShield &&
    a.name === b.name
  )
}

/**
 * The shared state reset for starting/restarting a game.
 * Both startGame and restartGame use this — they're identical.
 */
export function getGameStartState() {
  return {
    gamePhase: 'countdown' as const,
    countdownTime: COUNTDOWN_TIME,
    score: 0,
    combo: 0,
    roundTime: ROUND_TIME,
    objective: { text: OBJECTIVE_TEXT, progress: 0, target: OBJECTIVE_TARGET },
  }
}
