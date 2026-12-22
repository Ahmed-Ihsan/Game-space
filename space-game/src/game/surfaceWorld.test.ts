import { describe, expect, it } from 'vitest'
import { SurfaceWorld } from './surfaceWorld'
import { meshFarLand, meshPatch } from './voxelMesh'
import { generateWorld, landform } from './voxelGen'
import { CHUNK_SIZE, WORLD_HEIGHT, blockIndex, groundHeight, setBlock, type BlockType } from './voxelTypes'

const empty = () => new Uint8Array(CHUNK_SIZE * CHUNK_SIZE * WORLD_HEIGHT)
const triangles = (world: SurfaceWorld, patch: number) => (meshPatch(world, patch).solid?.index.length ?? 0) / 3

/** A solid slab 20 blocks thick under the first patch and its neighbours. */
function slab() {
  const blocks = empty()
  for (let x = 0; x < 48; x += 1) for (let z = 0; z < 48; z += 1) for (let y = 0; y < 20; y += 1) setBlock(blocks, x, y, z, 'stone')
  return blocks
}

describe('SurfaceWorld light', () => {
  it('after any edit is what it would be if worked out afresh', () => {
    const world = new SurfaceWorld(generateWorld(42, 'lava'))
    const edits: [number, number, BlockType][] = [[64, 60, 'glowstone'], [30, 90, 'air'], [31, 90, 'air'], [100, 20, 'stone'], [64, 60, 'air']]
    for (const [x, z, type] of edits) {
      const top = groundHeight(world.blocks, x, z)
      world.set(x, type === 'air' ? top - 1 : top, z, type)
    }
    const fresh = new SurfaceWorld(world.blocks)
    expect(world.sky.findIndex((level, i) => level !== fresh.sky[i])).toBe(-1)
    expect(world.glow.findIndex((level, i) => level !== fresh.glow[i])).toBe(-1)
  })

  it('is full in the open, dim under a roof, and warm by a lantern', () => {
    const blocks = slab()
    for (let x = 10; x < 30; x += 1) for (let z = 10; z < 30; z += 1) setBlock(blocks, x, 24, z, 'stone')
    const world = new SurfaceWorld(blocks)
    expect(world.sky[blockIndex(5, 20, 5)]).toBe(15)
    expect(world.sky[blockIndex(20, 20, 20)]).toBeLessThan(8)
    world.set(20, 20, 20, 'glowstone')
    expect(world.glow[blockIndex(22, 20, 20)]).toBe(12)
  })

  it('marks only the patches near an edit for redrawing', () => {
    const world = new SurfaceWorld(slab())
    world.set(8, 19, 8, 'air')
    expect([...world.stale]).toEqual([0])
    world.stale.clear()
    world.set(16, 19, 8, 'air')
    expect(world.stale.has(0) && world.stale.has(8)).toBe(true)
  })
})

describe('meshPatch', () => {
  it('draws a lone block as six squares', () => {
    const blocks = empty()
    setBlock(blocks, 5, 30, 5, 'stone')
    expect(triangles(new SurfaceWorld(blocks), 0)).toBe(12)
  })

  it('draws flat ground as one square, however wide', () => {
    expect(triangles(new SurfaceWorld(slab()), 1 * 8 + 1)).toBe(2)
  })

  it('leaves a sealed cave out until someone digs into it', () => {
    const blocks = slab()
    for (let y = 10; y < 14; y += 1) setBlock(blocks, 24, y, 24, 'air')
    const world = new SurfaceWorld(blocks)
    expect(triangles(world, 9)).toBe(2)
    for (let y = 19; y >= 14; y -= 1) world.set(24, y, 24, 'air')
    expect(world.open[blockIndex(24, 10, 24)]).toBe(1)
    expect(triangles(world, 9)).toBeGreaterThan(10)
  })

  it('keeps water apart, and draws only its surface', () => {
    const blocks = slab()
    for (const [x, z] of [[20, 20], [21, 20]]) for (const y of [18, 19]) setBlock(blocks, x, y, z, 'water')
    expect(meshPatch(new SurfaceWorld(blocks), 9).water!.index.length / 3).toBe(2)
  })
})

describe('meshFarLand', () => {
  it('surrounds the world without covering it', () => {
    const far = meshFarLand(landform(7, 'rocky')!, 64)!
    for (let i = 0; i < far.position.length; i += 4) {
      const [x, z] = [far.position[i], far.position[i + 2]]
      expect(x <= 0 || x >= CHUNK_SIZE || z <= 0 || z >= CHUNK_SIZE).toBe(true)
      expect(x >= -64 && x <= CHUNK_SIZE + 64).toBe(true)
    }
  })
})
