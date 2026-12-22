/**
 * How much a planet's surface may cost to draw. The land, the light and the
 * colours never change with it, only how far and how finely they are drawn.
 */
export interface Detail {
  /** Most screen pixels per CSS pixel, squared for the real cost. */
  dpr: number
  /** Smooth edges. Fixed when the canvas is made. */
  antialias: boolean
  /** How far the land goes on past the edge of the world. */
  far: number
  motes: number
  tufts: number
  /** Samples through an aurora or a cloud bank. */
  sky: number
  /** Texture on each block, seen close up. */
  grain: boolean
}

/** From the best a machine can do to the least it is asked to do. */
export const DETAILS: readonly Detail[] = [
  { dpr: 2, antialias: true, far: 160, motes: 420, tufts: 6000, sky: 14, grain: true },
  { dpr: 1.35, antialias: true, far: 112, motes: 240, tufts: 3600, sky: 9, grain: true },
  { dpr: 1, antialias: false, far: 64, motes: 120, tufts: 1800, sky: 5, grain: true },
  { dpr: 0.7, antialias: false, far: 64, motes: 60, tufts: 700, sky: 4, grain: false },
]

export type DetailSetting = 'auto' | 'high' | 'low'

export interface Machine {
  cores?: number
  memory?: number
  touch: boolean
}

/** Where to start, before anything has been measured. */
export function firstDetail(setting: DetailSetting, { cores = 8, memory = 8, touch }: Machine): number {
  if (setting === 'high') return 0
  if (setting === 'low') return 2
  if (cores <= 2 || memory <= 2) return 2
  return touch || cores <= 4 || memory <= 4 ? 1 : 0
}

/** Slower than this and walking stops feeling smooth. */
const SLOW = 1 / 42
/** Frames thrown away after each change, while shaders compile and land is built. */
const SETTLE = 40
const SAMPLE = 60
/** Seconds after which either ends early: a slow machine should not wait longest. */
const ENOUGH = 1.2
const FEWEST = 8
/** A gap this long is a hidden tab, not a slow machine. */
const PAUSE = 0.4

/**
 * Watches the real frame time and lowers the detail until it is smooth. It
 * never raises it again, so the picture does not flicker between two levels.
 */
export class DetailGovernor {
  level: number
  private readonly fixed: boolean
  private settling = true
  private frames = 0
  private sum = 0
  /** Frame time at the level above, to tell whether stepping down helped. */
  private before = 0
  private done = false

  constructor(level: number, fixed = false) {
    this.level = level
    this.fixed = fixed
  }

  /** Takes one frame's length in seconds. Returns true when the level changed. */
  feed(delta: number): boolean {
    if (this.fixed || this.done || delta > PAUSE) return false
    this.frames += 1
    this.sum += delta
    const { frames, sum } = this
    if (frames < (this.settling ? SETTLE : SAMPLE) && (frames < FEWEST || sum < ENOUGH)) return false
    const average = sum / frames
    this.frames = 0
    this.sum = 0
    if (this.settling) {
      this.settling = false
      return false
    }
    if (average <= SLOW) return false

    if (this.before > 0 && average > this.before * 0.93) {
      // It made no difference: the screen itself is capped, so give the detail back.
      this.level -= 1
      this.done = true
      return true
    }
    if (this.level >= DETAILS.length - 1) {
      this.done = true
      return false
    }
    this.before = average
    this.level += 1
    this.settling = true
    return true
  }
}
