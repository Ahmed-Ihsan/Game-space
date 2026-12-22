import { describe, expect, it } from 'vitest'
import { getPlanetWorld } from './worldCache'
import { getBlock } from './voxelWorld'

describe('getPlanetWorld', () => {
  it('keeps what the player built when landing on the same planet again', () => {
    const planet = { id: 1, seed: 42, kind: 'ice' as const }
    getPlanetWorld(planet).set(5, 60, 5, 'brick')
    expect(getBlock(getPlanetWorld(planet).blocks, 5, 60, 5)).toBe('brick')
  })

  it('does not leak edits to another planet', () => {
    getPlanetWorld({ id: 2, seed: 42, kind: 'ice' }).set(6, 60, 6, 'brick')
    expect(getBlock(getPlanetWorld({ id: 3, seed: 42, kind: 'ice' }).blocks, 6, 60, 6)).toBe('air')
  })
})
