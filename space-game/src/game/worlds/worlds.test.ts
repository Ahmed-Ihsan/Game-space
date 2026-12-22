import { describe, expect, it } from 'vitest'
import { SurfaceWorld } from '../surfaceWorld'
import { meshPatch } from '../voxelMesh'
import { generateWorld } from '../voxelGen'
import {
  ALL_TYPES, CHUNK_SIZE, WORLD_HEIGHT, blockIndex, findSpawnHeight, getBlock, groundHeight, isSolid, type BlockType,
} from '../voxelTypes'
import type { PlanetKind } from '../planets'
import { planetLook } from './looks'
import { CENTRE } from './landform'

const KINDS: PlanetKind[] = ['rocky', 'ice', 'lava', 'gas']
/** Real planets have seeds anywhere below a billion. */
const SEEDS = [1, 2, 77, 4_096, 123_456_789, 999_999_999]

const count = (blocks: Uint8Array, type: BlockType, above = 0) => {
  let n = 0
  const index = ALL_TYPES.indexOf(type)
  for (let x = 0; x < CHUNK_SIZE; x += 1) {
    for (let y = above; y < WORLD_HEIGHT; y += 1) {
      for (let z = 0; z < CHUNK_SIZE; z += 1) if (blocks[blockIndex(x, y, z)] === index) n += 1
    }
  }
  return n
}

/** Columns a pilot can reach from the landing spot by walking and jumping one block. */
function reachable(blocks: Uint8Array): number {
  const seen = new Set([CENTRE * CHUNK_SIZE + CENTRE])
  for (const at of seen) {
    const [x, z] = [Math.floor(at / CHUNK_SIZE), at % CHUNK_SIZE]
    const h = groundHeight(blocks, x, z)
    for (const [i, k] of [[x + 1, z], [x - 1, z], [x, z + 1], [x, z - 1]]) {
      if (i < 0 || k < 0 || i >= CHUNK_SIZE || k >= CHUNK_SIZE) continue
      const to = groundHeight(blocks, i, k)
      if (to <= h + 1 && to > h - 6 && isSolid(getBlock(blocks, i, to - 1, k))) seen.add(i * CHUNK_SIZE + k)
    }
  }
  return seen.size
}

/** What each world is remembered for. */
const LANDMARK: Record<PlanetKind, (blocks: Uint8Array) => void> = {
  rocky: (blocks) => {
    const z = CENTRE - 36
    expect(groundHeight(blocks, CENTRE, z), 'the arch stands high').toBeGreaterThan(36)
    expect(getBlock(blocks, CENTRE, 20, z), 'and you can see through it').toBe('air')
  },
  ice: (blocks) => expect(count(blocks, 'bone')).toBeGreaterThan(1500),
  lava: (blocks) => expect(count(blocks, 'lava', 40)).toBeGreaterThan(100),
  gas: (blocks) => expect(count(blocks, 'bladder', 36)).toBeGreaterThan(300),
}

describe.each(KINDS)('%s worlds', (kind) => {
  it.each(SEEDS)('seed %i can be landed on, walked and drawn', (seed) => {
    const blocks = generateWorld(seed, kind)
    const feet = findSpawnHeight(blocks)
    for (let y = feet; y < feet + 6; y += 1) expect(getBlock(blocks, CENTRE, y, CENTRE)).toBe('air')
    expect(feet).toBeLessThan(34)
    expect(reachable(blocks)).toBeGreaterThan(kind === 'gas' ? 450 : 1500)
    LANDMARK[kind](blocks)

    const world = new SurfaceWorld(blocks)
    let triangles = 0
    for (let patch = 0; patch < 64; patch += 1) {
      const { solid, water } = meshPatch(world, patch)
      triangles += ((solid?.index.length ?? 0) + (water?.index.length ?? 0)) / 3
    }
    // The old block-by-block worlds took 170 000 to 270 000.
    expect(triangles).toBeLessThan(150_000)
  })
})

describe('planetLook', () => {
  it('gives planets of one kind more than one look, and the same planet always the same', () => {
    for (const kind of KINDS) {
      expect(planetLook({ seed: 2, kind })).not.toBe(planetLook({ seed: 3, kind }))
      expect(planetLook({ seed: 9, kind })).toBe(planetLook({ seed: 9, kind }))
    }
  })
})
