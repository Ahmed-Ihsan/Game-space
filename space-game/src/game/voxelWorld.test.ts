import { describe, it, expect } from 'vitest'
import {
  generateWorld,
  getBlock,
  setBlock,
  isSolid,
  isTransparent,
  findSpawnHeight,
  isSolidAt,
  raycastVoxel,
  CHUNK_SIZE,
  WORLD_HEIGHT,
  SEA_LEVEL,
  TYPE_INDEX,
} from './voxelWorld'

describe('voxelWorld', () => {
  describe('generateWorld', () => {
    it('generates a world of the correct size', () => {
      const world = generateWorld(12345, 'rocky')
      expect(world.length).toBe(CHUNK_SIZE * CHUNK_SIZE * WORLD_HEIGHT)
    })

    it('is deterministic for the same seed and kind', () => {
      const a = generateWorld(42, 'rocky')
      const b = generateWorld(42, 'rocky')
      expect(Array.from(a)).toEqual(Array.from(b))
    })

    it('differs for different seeds', () => {
      const a = generateWorld(1, 'rocky')
      const b = generateWorld(2, 'rocky')
      expect(Array.from(a)).not.toEqual(Array.from(b))
    })

    it('has solid ground at the bottom for rocky/ice/lava biomes', () => {
      for (const kind of ['rocky', 'ice', 'lava'] as const) {
        const world = generateWorld(100, kind)
        let foundSolid = false
        for (let x = 0; x < CHUNK_SIZE && !foundSolid; x += 1) {
          if (isSolid(getBlock(world, x, 0, 0))) foundSolid = true
        }
        expect(foundSolid).toBe(true)
      }
    })

    it('gas world has floating islands (solid blocks somewhere)', () => {
      const world = generateWorld(100, 'gas')
      let foundSolid = false
      for (let x = 0; x < CHUNK_SIZE && !foundSolid; x += 1) {
        for (let y = 0; y < WORLD_HEIGHT && !foundSolid; y += 1) {
          for (let z = 0; z < CHUNK_SIZE && !foundSolid; z += 1) {
            if (isSolid(getBlock(world, x, y, z))) foundSolid = true
          }
        }
      }
      expect(foundSolid).toBe(true)
    })

    it('has air at the top for all biomes', () => {
      for (const kind of ['rocky', 'ice', 'gas', 'lava'] as const) {
        const world = generateWorld(100, kind)
        const top = getBlock(world, 0, WORLD_HEIGHT - 1, 0)
        expect(top).toBe('air')
      }
    })

    it('rocky world has grass or sand near surface', () => {
      const world = generateWorld(50, 'rocky')
      let foundGrass = false
      for (let x = 0; x < CHUNK_SIZE; x += 1) {
        for (let z = 0; z < CHUNK_SIZE; z += 1) {
          for (let y = WORLD_HEIGHT - 1; y >= 0; y -= 1) {
            const t = getBlock(world, x, y, z)
            if (t === 'grass' || t === 'sand') {
              foundGrass = true
              break
            }
          }
        }
      }
      expect(foundGrass).toBe(true)
    })

    it('rocky world has water at or below sea level', () => {
      const world = generateWorld(50, 'rocky')
      let foundWater = false
      for (let x = 0; x < CHUNK_SIZE; x += 1) {
        for (let z = 0; z < CHUNK_SIZE; z += 1) {
          for (let y = 0; y <= SEA_LEVEL; y += 1) {
            if (getBlock(world, x, y, z) === 'water') {
              foundWater = true
              break
            }
          }
        }
      }
      expect(foundWater).toBe(true)
    })

    it('ice world has snow and ice', () => {
      const world = generateWorld(50, 'ice')
      let foundSnow = false
      let foundIce = false
      for (let x = 0; x < CHUNK_SIZE; x += 1) {
        for (let z = 0; z < CHUNK_SIZE; z += 1) {
          for (let y = 0; y < WORLD_HEIGHT; y += 1) {
            const t = getBlock(world, x, y, z)
            if (t === 'snow') foundSnow = true
            if (t === 'ice') foundIce = true
          }
        }
      }
      expect(foundSnow).toBe(true)
      expect(foundIce).toBe(true)
    })

    it('lava world has basalt and lava', () => {
      const world = generateWorld(50, 'lava')
      let foundBasalt = false
      let foundLava = false
      for (let x = 0; x < CHUNK_SIZE; x += 1) {
        for (let z = 0; z < CHUNK_SIZE; z += 1) {
          for (let y = 0; y < WORLD_HEIGHT; y += 1) {
            const t = getBlock(world, x, y, z)
            if (t === 'basalt') foundBasalt = true
            if (t === 'lava') foundLava = true
          }
        }
      }
      expect(foundBasalt).toBe(true)
      expect(foundLava).toBe(true)
    })

    it('rocky world has trees (wood blocks)', () => {
      const world = generateWorld(50, 'rocky')
      let foundWood = false
      for (let x = 0; x < CHUNK_SIZE; x += 1) {
        for (let z = 0; z < CHUNK_SIZE; z += 1) {
          for (let y = 0; y < WORLD_HEIGHT; y += 1) {
            if (getBlock(world, x, y, z) === 'wood') {
              foundWood = true
              break
            }
          }
        }
      }
      expect(foundWood).toBe(true)
    })

    it('has varied terrain heights (mountains and valleys)', () => {
      const world = generateWorld(50, 'rocky')
      const heights: number[] = []
      for (let x = 0; x < CHUNK_SIZE; x += 4) {
        for (let z = 0; z < CHUNK_SIZE; z += 4) {
          for (let y = WORLD_HEIGHT - 1; y >= 0; y -= 1) {
            const t = getBlock(world, x, y, z)
            if (isSolid(t) || t === 'water') {
              heights.push(y)
              break
            }
          }
        }
      }
      // Terrain should have variation — not all the same height.
      const min = Math.min(...heights)
      const max = Math.max(...heights)
      expect(max - min).toBeGreaterThan(3)
    })
  })

  describe('getBlock / setBlock', () => {
    it('returns air for out-of-bounds positions', () => {
      const world = generateWorld(1, 'rocky')
      expect(getBlock(world, -1, 0, 0)).toBe('air')
      expect(getBlock(world, CHUNK_SIZE, 0, 0)).toBe('air')
      expect(getBlock(world, 0, -1, 0)).toBe('air')
      expect(getBlock(world, 0, WORLD_HEIGHT, 0)).toBe('air')
    })

    it('setBlock places a block and getBlock reads it', () => {
      const world = generateWorld(1, 'rocky')
      setBlock(world, 5, 20, 5, 'crystal')
      expect(getBlock(world, 5, 20, 5)).toBe('crystal')
    })

    it('setBlock is a no-op out of bounds', () => {
      const world = generateWorld(1, 'rocky')
      setBlock(world, -1, 0, 0, 'stone')
      expect(getBlock(world, -1, 0, 0)).toBe('air')
    })
  })

  describe('isSolid', () => {
    it('air is not solid', () => {
      expect(isSolid('air')).toBe(false)
    })

    it('cloud is not solid (walk-through)', () => {
      expect(isSolid('cloud')).toBe(false)
    })

    it('water is not solid (swim-through)', () => {
      expect(isSolid('water')).toBe(false)
    })

    it('stone is solid', () => {
      expect(isSolid('stone')).toBe(true)
    })
  })

  describe('isTransparent', () => {
    it('air is transparent', () => {
      expect(isTransparent('air')).toBe(true)
    })

    it('stone is not transparent', () => {
      expect(isTransparent('stone')).toBe(false)
    })

    it('water is transparent', () => {
      expect(isTransparent('water')).toBe(true)
    })

    it('glowstone hides what is behind it', () => {
      expect(isTransparent('glowstone')).toBe(false)
    })
  })

  describe('findSpawnHeight', () => {
    it('returns a positive height', () => {
      const world = generateWorld(1, 'rocky')
      const h = findSpawnHeight(world)
      expect(h).toBeGreaterThan(0)
      expect(h).toBeLessThan(WORLD_HEIGHT)
    })

    it('spawn position has air above', () => {
      const world = generateWorld(1, 'ice')
      const h = findSpawnHeight(world)
      expect(getBlock(world, Math.floor(CHUNK_SIZE / 2), h, Math.floor(CHUNK_SIZE / 2))).toBe('air')
    })

    it('spawn stands on solid ground in every biome', () => {
      for (const kind of ['rocky', 'ice', 'gas', 'lava'] as const) {
        const world = generateWorld(42, kind)
        const h = findSpawnHeight(world)
        const cx = Math.floor(CHUNK_SIZE / 2)
        const cz = Math.floor(CHUNK_SIZE / 2)
        // Block directly below spawn (h-1) must be solid so the player doesn't fall.
        expect(isSolid(getBlock(world, cx, h - 1, cz))).toBe(true)
      }
    })
  })

  describe('isSolidAt', () => {
    it('checks collision at float positions', () => {
      const world = generateWorld(1, 'rocky')
      expect(isSolidAt(world, 0, 0, 0)).toBe(true)
      expect(isSolidAt(world, 0, WORLD_HEIGHT - 1, 0)).toBe(false)
    })
  })

  describe('raycastVoxel', () => {
    it('returns null when no block is hit', () => {
      const world = generateWorld(1, 'rocky')
      // Ray straight up from the top — should hit nothing.
      const result = raycastVoxel(world, { x: 0, y: WORLD_HEIGHT - 1, z: 0 }, { x: 0, y: 1, z: 0 }, 5)
      expect(result).toBeNull()
    })

    it('returns the hit block position and normal', () => {
      const world = generateWorld(1, 'rocky')
      // Ray straight down from above — should hit terrain.
      const result = raycastVoxel(world, { x: 16, y: WORLD_HEIGHT - 1, z: 16 }, { x: 0, y: -1, z: 0 }, 100)
      expect(result).not.toBeNull()
      expect(result!.x).toBe(16)
      expect(result!.z).toBe(16)
      expect(result!.ny).toBe(1) // normal points up (we hit the top face)
    })

    it('respects max distance', () => {
      const world = generateWorld(1, 'rocky')
      // Very short ray from high up — should not reach terrain.
      const result = raycastVoxel(world, { x: 16, y: WORLD_HEIGHT - 1, z: 16 }, { x: 0, y: -1, z: 0 }, 2)
      expect(result).toBeNull()
    })

    it('reaches the seabed for a pilot standing in water', () => {
      const world = new Uint8Array(CHUNK_SIZE * CHUNK_SIZE * WORLD_HEIGHT)
      setBlock(world, 5, 3, 5, 'sand')
      for (const y of [4, 5, 6]) setBlock(world, 5, y, 5, 'water')
      const result = raycastVoxel(world, { x: 5.5, y: 5.8, z: 5.5 }, { x: 0, y: -1, z: 0 }, 5)
      expect(result).toEqual({ x: 5, y: 3, z: 5, nx: 0, ny: 1, nz: 0 })
    })
  })

  describe('TYPE_INDEX', () => {
    it('maps all types correctly', () => {
      expect(TYPE_INDEX.air).toBe(0)
      expect(TYPE_INDEX.grass).toBe(1)
      expect(TYPE_INDEX.water).toBeGreaterThan(0)
      expect(TYPE_INDEX.glowstone).toBeGreaterThan(0)
    })
  })
})
