import type { Rng } from '../rng'
import { CHUNK_SIZE, WORLD_HEIGHT, TYPE_INDEX, blockIndex, type BlockType } from '../voxelTypes'

/** Nothing is built above this height, so there is always sky over the tallest peak. */
export const CEILING = WORLD_HEIGHT - 5

type Pick3D = BlockType | ((x: number, y: number, z: number) => BlockType)

/** Shapes made of blocks. Everything outside the world is quietly dropped. */
export class Brush {
  readonly blocks: Uint8Array
  readonly rng: Rng

  constructor(blocks: Uint8Array, rng: Rng) {
    this.blocks = blocks
    this.rng = rng
  }

  inside(x: number, y: number, z: number): boolean {
    return x >= 0 && x < CHUNK_SIZE && z >= 0 && z < CHUNK_SIZE && y >= 0 && y < WORLD_HEIGHT
  }

  set(x: number, y: number, z: number, type: BlockType): void {
    if (this.inside(x, y, z) && y > 0 && y <= CEILING) this.blocks[blockIndex(x, y, z)] = TYPE_INDEX[type]
  }

  /** Fills only where there is nothing yet. */
  add(x: number, y: number, z: number, type: BlockType): void {
    if (this.is(x, y, z, 'air')) this.set(x, y, z, type)
  }

  is(x: number, y: number, z: number, type: BlockType): boolean {
    return this.inside(x, y, z) && this.blocks[blockIndex(x, y, z)] === TYPE_INDEX[type]
  }

  /** The first open block above whatever stands in a column, or 0 over nothing. */
  top(x: number, z: number): number {
    for (let y = CEILING; y > 0; y -= 1) {
      if (this.inside(x, y, z) && !this.is(x, y, z, 'air')) return y + 1
    }
    return 0
  }

  /** An axis-aligned ellipsoid around a point. */
  blob(x: number, y: number, z: number, rx: number, ry: number, rz: number, type: Pick3D, onlyAir = false): void {
    for (let i = Math.floor(x - rx); i <= x + rx; i += 1) {
      for (let k = Math.floor(z - rz); k <= z + rz; k += 1) {
        for (let j = Math.floor(y - ry); j <= y + ry; j += 1) {
          const d = ((i + 0.5 - x) / rx) ** 2 + ((j + 0.5 - y) / ry) ** 2 + ((k + 0.5 - z) / rz) ** 2
          if (d > 1) continue
          const block = typeof type === 'string' ? type : type(i, j, k)
          if (onlyAir) this.add(i, j, k, block)
          else this.set(i, j, k, block)
        }
      }
    }
  }

  /** A round rod that tapers from one radius to another. */
  rod(from: readonly number[], to: readonly number[], r0: number, r1: number, type: Pick3D, onlyAir = false): void {
    const length = Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2])
    const steps = Math.max(1, Math.ceil(length * 1.6))
    for (let s = 0; s <= steps; s += 1) {
      const t = s / steps
      const r = r0 + (r1 - r0) * t
      this.blob(
        from[0] + (to[0] - from[0]) * t,
        from[1] + (to[1] - from[1]) * t,
        from[2] + (to[2] - from[2]) * t,
        r, r, r, type, onlyAir,
      )
    }
  }

  /** Hangs a strand down from a point until it meets something. */
  strand(x: number, y: number, z: number, length: number, type: BlockType, tip: BlockType = type): void {
    for (let i = 0; i < length; i += 1) {
      if (!this.is(x, y - i, z, 'air')) return
      this.set(x, y - i, z, i === length - 1 ? tip : type)
    }
  }
}

/** Visits one random spot in every square of a grid, so things spread out without touching. */
export function scatter(rng: Rng, spacing: number, visit: (x: number, z: number) => void): void {
  for (let x = 0; x < CHUNK_SIZE; x += spacing) {
    for (let z = 0; z < CHUNK_SIZE; z += spacing) {
      visit(x + Math.floor(rng() * (spacing - 2)) + 1, z + Math.floor(rng() * (spacing - 2)) + 1)
    }
  }
}
