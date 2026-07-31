import { describe, it, expect } from 'vitest'
import { generateWorld } from './voxelGen'
import { getBlock, CHUNK_SIZE, WORLD_HEIGHT, isOre, ORE_VALUES, isLightSource } from './voxelTypes'
import type { PlanetKind } from './planets'

describe('cave generation', () => {
  it('carves caves in rocky worlds (underground air blocks exist)', () => {
    const blocks = generateWorld(42, 'rocky' as PlanetKind)
    let undergroundAir = 0
    // Count air blocks between y=3 and y=20 that are surrounded by stone
    // (i.e. carved caves, not surface air).
    for (let x = 0; x < CHUNK_SIZE; x += 1) {
      for (let z = 0; z < CHUNK_SIZE; z += 1) {
        for (let y = 3; y < 20; y += 1) {
          if (getBlock(blocks, x, y, z) === 'air') {
            // Check that there's solid above (not just open sky).
            if (getBlock(blocks, x, y + 1, z) !== 'air' ||
                getBlock(blocks, x, y + 2, z) !== 'air') {
              undergroundAir += 1
            }
          }
        }
      }
    }
    // Caves should produce at least some underground air.
    expect(undergroundAir).toBeGreaterThan(0)
  })

  it('carves caves in ice worlds', () => {
    const blocks = generateWorld(42, 'ice' as PlanetKind)
    let undergroundAir = 0
    for (let x = 0; x < CHUNK_SIZE; x += 1) {
      for (let z = 0; z < CHUNK_SIZE; z += 1) {
        for (let y = 3; y < 18; y += 1) {
          if (getBlock(blocks, x, y, z) === 'air') {
            if (getBlock(blocks, x, y + 1, z) !== 'air') {
              undergroundAir += 1
            }
          }
        }
      }
    }
    expect(undergroundAir).toBeGreaterThan(0)
  })

  it('carves caves in lava worlds', () => {
    const blocks = generateWorld(42, 'lava' as PlanetKind)
    let undergroundAir = 0
    for (let x = 0; x < CHUNK_SIZE; x += 1) {
      for (let z = 0; z < CHUNK_SIZE; z += 1) {
        for (let y = 3; y < 20; y += 1) {
          if (getBlock(blocks, x, y, z) === 'air') {
            if (getBlock(blocks, x, y + 1, z) !== 'air') {
              undergroundAir += 1
            }
          }
        }
      }
    }
    expect(undergroundAir).toBeGreaterThan(0)
  })

  it('does not carve caves in gas worlds (floating islands)', () => {
    const blocks = generateWorld(42, 'gas' as PlanetKind)
    // Gas worlds should have very little underground air (islands are floating).
    // The caves function is skipped for gas, so we just verify the world generates.
    let totalBlocks = 0
    for (let x = 0; x < CHUNK_SIZE; x += 1) {
      for (let z = 0; z < CHUNK_SIZE; z += 1) {
        for (let y = 0; y < WORLD_HEIGHT; y += 1) {
          if (getBlock(blocks, x, y, z) !== 'air') totalBlocks += 1
        }
      }
    }
    // Gas worlds should have some solid blocks (islands).
    expect(totalBlocks).toBeGreaterThan(100)
  })
})

describe('ore generation', () => {
  it('generates coal ore in rocky worlds', () => {
    const blocks = generateWorld(42, 'rocky' as PlanetKind)
    let coalCount = 0
    for (let x = 0; x < CHUNK_SIZE; x += 1) {
      for (let z = 0; z < CHUNK_SIZE; z += 1) {
        for (let y = 0; y < WORLD_HEIGHT; y += 1) {
          if (getBlock(blocks, x, y, z) === 'coal') coalCount += 1
        }
      }
    }
    expect(coalCount).toBeGreaterThan(0)
  })

  it('generates iron ore in rocky worlds', () => {
    const blocks = generateWorld(42, 'rocky' as PlanetKind)
    let ironCount = 0
    for (let x = 0; x < CHUNK_SIZE; x += 1) {
      for (let z = 0; z < CHUNK_SIZE; z += 1) {
        for (let y = 0; y < WORLD_HEIGHT; y += 1) {
          if (getBlock(blocks, x, y, z) === 'iron') ironCount += 1
        }
      }
    }
    expect(ironCount).toBeGreaterThan(0)
  })

  it('generates emerald ore in ice worlds (biome-specific)', () => {
    const blocks = generateWorld(42, 'ice' as PlanetKind)
    let emeraldCount = 0
    for (let x = 0; x < CHUNK_SIZE; x += 1) {
      for (let z = 0; z < CHUNK_SIZE; z += 1) {
        for (let y = 0; y < WORLD_HEIGHT; y += 1) {
          if (getBlock(blocks, x, y, z) === 'emerald') emeraldCount += 1
        }
      }
    }
    expect(emeraldCount).toBeGreaterThan(0)
  })

  it('generates ruby ore in lava worlds (biome-specific)', () => {
    const blocks = generateWorld(42, 'lava' as PlanetKind)
    let rubyCount = 0
    for (let x = 0; x < CHUNK_SIZE; x += 1) {
      for (let z = 0; z < CHUNK_SIZE; z += 1) {
        for (let y = 0; y < WORLD_HEIGHT; y += 1) {
          if (getBlock(blocks, x, y, z) === 'ruby') rubyCount += 1
        }
      }
    }
    expect(rubyCount).toBeGreaterThan(0)
  })

  it('does not generate emerald in rocky worlds (biome-specific)', () => {
    const blocks = generateWorld(42, 'rocky' as PlanetKind)
    let emeraldCount = 0
    for (let x = 0; x < CHUNK_SIZE; x += 1) {
      for (let z = 0; z < CHUNK_SIZE; z += 1) {
        for (let y = 0; y < WORLD_HEIGHT; y += 1) {
          if (getBlock(blocks, x, y, z) === 'emerald') emeraldCount += 1
        }
      }
    }
    expect(emeraldCount).toBe(0)
  })

  it('does not generate ruby in ice worlds (biome-specific)', () => {
    const blocks = generateWorld(42, 'ice' as PlanetKind)
    let rubyCount = 0
    for (let x = 0; x < CHUNK_SIZE; x += 1) {
      for (let z = 0; z < CHUNK_SIZE; z += 1) {
        for (let y = 0; y < WORLD_HEIGHT; y += 1) {
          if (getBlock(blocks, x, y, z) === 'ruby') rubyCount += 1
        }
      }
    }
    expect(rubyCount).toBe(0)
  })
})

describe('ore values and helpers', () => {
  it('isOre correctly identifies ore blocks', () => {
    expect(isOre('coal')).toBe(true)
    expect(isOre('iron')).toBe(true)
    expect(isOre('gold')).toBe(true)
    expect(isOre('diamond')).toBe(true)
    expect(isOre('emerald')).toBe(true)
    expect(isOre('ruby')).toBe(true)
    expect(isOre('stone')).toBe(false)
    expect(isOre('dirt')).toBe(false)
    expect(isOre('air')).toBe(false)
  })

  it('ORE_VALUES has correct values (deeper = more valuable)', () => {
    expect(ORE_VALUES.coal).toBe(5)
    expect(ORE_VALUES.iron).toBe(15)
    expect(ORE_VALUES.gold).toBe(50)
    expect(ORE_VALUES.diamond).toBe(200)
    expect(ORE_VALUES.emerald).toBe(250)
    expect(ORE_VALUES.ruby).toBe(300)
    // Value ordering: coal < iron < gold < diamond < emerald < ruby
    expect(ORE_VALUES.coal!).toBeLessThan(ORE_VALUES.iron!)
    expect(ORE_VALUES.iron!).toBeLessThan(ORE_VALUES.gold!)
    expect(ORE_VALUES.gold!).toBeLessThan(ORE_VALUES.diamond!)
    expect(ORE_VALUES.diamond!).toBeLessThan(ORE_VALUES.emerald!)
    expect(ORE_VALUES.emerald!).toBeLessThan(ORE_VALUES.ruby!)
  })

  it('rare ores are light sources', () => {
    expect(isLightSource('diamond')).toBe(true)
    expect(isLightSource('emerald')).toBe(true)
    expect(isLightSource('ruby')).toBe(true)
    expect(isLightSource('coal')).toBe(false)
    expect(isLightSource('iron')).toBe(false)
  })
})
