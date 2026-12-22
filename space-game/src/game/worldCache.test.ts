import { describe, expect, it } from 'vitest'
import { getPlanetWorld } from './worldCache'
import { getBlock, setBlock } from './voxelWorld'

describe('getPlanetWorld', () => {
  it('keeps what the player built when landing on the same planet again', () => {
    const planet = { id: 1, seed: 42, kind: 'ice' as const }
    setBlock(getPlanetWorld(planet), 5, 60, 5, 'brick')
    expect(getBlock(getPlanetWorld(planet), 5, 60, 5)).toBe('brick')
  })

  it('does not leak edits to another planet', () => {
    setBlock(getPlanetWorld({ id: 2, seed: 42, kind: 'ice' }), 6, 60, 6, 'brick')
    expect(getBlock(getPlanetWorld({ id: 3, seed: 42, kind: 'ice' }), 6, 60, 6)).toBe('air')
  })
})
