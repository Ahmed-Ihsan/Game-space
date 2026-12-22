import type { Rng } from '../rng'

export const BAND_COUNT = 4

export interface SequenceState {
  phase: 'show' | 'repeat' | 'over'
  steps: number[]
  /** How many of the steps the player has repeated. */
  repeated: number
  /** The band lit right now. */
  lit: number | null
  clock: number
  /** Rounds completed. */
  score: number
  rng: Rng
}

/** A breath before each showing, so it does not run into the last press. */
const LEAD_IN = 0.9
const FIRST_BEAT = 0.75
const FASTEST_BEAT = 0.34
/** Share of a beat the band is lit; the rest is the gap. */
const LIT_SHARE = 0.65
const PRESS_FLASH = 0.25

const nextBand = (rng: Rng) => Math.floor(rng() * BAND_COUNT)
const beat = (length: number) => Math.max(FASTEST_BEAT, FIRST_BEAT - length * 0.04)

export function createSequence(rng: Rng): SequenceState {
  return { phase: 'show', steps: [nextBand(rng)], repeated: 0, lit: null, clock: 0, score: 0, rng }
}

/** Returns the band that has just lit, if one has, so it can sound its note. */
export function stepSequence(game: SequenceState, dt: number): number | null {
  game.clock += dt
  const before = game.lit
  if (game.phase === 'show') {
    const at = (game.clock - LEAD_IN) / beat(game.steps.length)
    const index = Math.floor(at)
    if (index >= game.steps.length) {
      game.phase = 'repeat'
      game.repeated = 0
      game.lit = null
    } else {
      game.lit = at >= 0 && at - index < LIT_SHARE ? game.steps[index] : null
    }
  } else if (game.clock > PRESS_FLASH) {
    game.lit = null
  }
  return game.lit !== before ? game.lit : null
}

export function pressBand(game: SequenceState, band: number): 'good' | 'round' | 'wrong' | 'ignored' {
  if (game.phase !== 'repeat') return 'ignored'
  game.lit = band
  game.clock = 0
  if (game.steps[game.repeated] !== band) {
    game.phase = 'over'
    return 'wrong'
  }
  game.repeated += 1
  if (game.repeated < game.steps.length) return 'good'
  game.score += 1
  game.steps.push(nextBand(game.rng))
  game.phase = 'show'
  return 'round'
}
