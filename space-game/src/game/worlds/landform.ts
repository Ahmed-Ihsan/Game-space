import type { BlockType } from '../voxelTypes'
import { CHUNK_SIZE } from '../voxelTypes'
import type { Brush } from './brush'
import { ease, lerp } from './noise'

/** The player lands here, looking towards -Z. */
export const CENTRE = CHUNK_SIZE / 2

/**
 * The shape of one planet's land. `height` and `block` answer for any point,
 * not only inside the walkable square, so the distance can be drawn from the
 * same land the player walks on.
 */
export interface Landform {
  /** The first open block above the ground. */
  height(x: number, z: number): number
  /** What the ground is made of at `y`, given the column's height. */
  block(x: number, y: number, z: number, height: number): BlockType
  /** Hollows below this fill with `liquid`. */
  level: number
  liquid: 'water' | 'lava'
  /** Everything that is not a heightmap: arches, bones, trees. */
  build(brush: Brush): void
}

/** Eases the land to a level clearing around the landing spot. */
export function clearing(x: number, z: number, height: number, level: number, radius = 5): number {
  const d = Math.hypot(x - CENTRE, z - CENTRE)
  return lerp(level, height, ease(radius, radius + 9, d))
}
