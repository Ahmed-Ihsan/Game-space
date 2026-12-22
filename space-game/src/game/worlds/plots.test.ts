import { describe, expect, it } from 'vitest'
import type { PlanetKind } from '../planets'
import { generateWorld } from '../voxelGen'
import { getBlock, groundHeight } from '../voxelTypes'
import { CENTRE } from './landform'
import { findPlots } from './plots'

/** Corners and middles of the square that structures are scattered over. */
const PLANNED = [-30, 0, 30].flatMap((x) => [-30, 0, 30].map((z) => ({ x, z })))
const KINDS: PlanetKind[] = ['rocky', 'ice', 'lava', 'gas']

describe.each(KINDS)('findPlots on %s worlds', (kind) => {
  it.each([1, 2, 618_033_988, 596_747_752])('seed %i puts every structure on firm ground of its own', (seed) => {
    const blocks = generateWorld(seed, kind)
    const plots = findPlots(blocks, PLANNED)
    const landing = groundHeight(blocks, CENTRE, CENTRE)
    for (const [i, { x, y, z }] of plots.entries()) {
      expect(['air', 'water', 'lava', 'leaves', 'bladder']).not.toContain(getBlock(blocks, x, y - 1, z))
      expect(getBlock(blocks, x, y, z)).toBe('air')
      expect(Math.abs(y - landing)).toBeLessThanOrEqual(7)
      expect(Math.hypot(x - CENTRE, z - CENTRE)).toBeGreaterThanOrEqual(4)
      for (const other of plots.slice(0, i)) expect(Math.hypot(other.x - x, other.z - z)).toBeGreaterThanOrEqual(3.5)
    }
  })
})
