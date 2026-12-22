import { CHUNK_SIZE, getBlock, groundHeight, type BlockType } from '../voxelTypes'
import { CENTRE } from './landform'

export interface Plot {
  x: number
  /** Height of the ground, where the building stands. */
  y: number
  z: number
}

/** Where a base stands, from the landing spot: in view, but not in the way. */
const YARD = { x: 7, z: -5 }
/** Structures are planned up to 30 blocks out; this draws them in to a settlement. */
const DRAW_IN = 0.45
/** Blocks kept clear around the landing spot, and between buildings. */
const LANDING = 4
const APART = 3.5
/** Steps up or down from the landing spot that a base may spread over. */
const RISE = 7
const REACH = 32

const UNFIT: ReadonlySet<BlockType> = new Set(['water', 'lava', 'leaves', 'wood', 'bladder', 'bone', 'glowstone'])

/** Every place within reach of a point, nearest first. */
const AROUND = (() => {
  const around: { x: number; z: number; far: number }[] = []
  for (let x = -REACH; x <= REACH; x += 1) {
    for (let z = -REACH; z <= REACH; z += 1) {
      const far = Math.hypot(x, z)
      if (far <= REACH) around.push({ x, z, far })
    }
  }
  return around.sort((a, b) => a.far - b.far)
})()

/**
 * Finds each structure the nearest firm, level ground to where it was planned,
 * so none ends up over the edge of an island, in lava or on top of a tree.
 */
export function findPlots(blocks: Uint8Array, planned: readonly { x: number; z: number }[]): Plot[] {
  const landing = groundHeight(blocks, CENTRE, CENTRE)
  const plots: Plot[] = []

  const fits = (x: number, z: number): boolean => {
    if (x < 2 || z < 2 || x >= CHUNK_SIZE - 2 || z >= CHUNK_SIZE - 2) return false
    if (Math.hypot(x - CENTRE, z - CENTRE) < LANDING) return false
    if (plots.some((plot) => Math.hypot(plot.x - x, plot.z - z) < APART)) return false
    const y = groundHeight(blocks, x, z)
    if (Math.abs(y - landing) > RISE) return false
    for (let i = -1; i <= 1; i += 1) {
      for (let k = -1; k <= 1; k += 1) {
        const beside = groundHeight(blocks, x + i, z + k)
        if (Math.abs(beside - y) > 1 || UNFIT.has(getBlock(blocks, x + i, beside - 1, z + k))) return false
        if (getBlock(blocks, x + i, beside, z + k) !== 'air') return false
      }
    }
    return true
  }

  for (const plan of planned) {
    const x = Math.round(CENTRE + YARD.x + plan.x * DRAW_IN)
    const z = Math.round(CENTRE + YARD.z + plan.z * DRAW_IN)
    const spot = AROUND.find((step) => fits(x + step.x, z + step.z)) ?? { x: 0, z: 0 }
    plots.push({ x: x + spot.x, y: groundHeight(blocks, x + spot.x, z + spot.z), z: z + spot.z })
  }
  return plots
}
