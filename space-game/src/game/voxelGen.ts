import type { PlanetKind } from './planets'
import { CHUNK_SIZE, WORLD_HEIGHT, SEA_LEVEL, TYPE_INDEX, type BlockType } from './voxelTypes'

/**
 * Voxel world generation for planet surfaces — Minecraft-style procedural terrain.
 * Each planet type generates a different biome with unique blocks and terrain features.
 *
 * World is 32x32 columns, 48 blocks tall. Uses multi-octave value noise for
 * natural-looking mountains and valleys, plus 3D noise for caves.
 */

/**
 * Mulberry32 PRNG for deterministic world generation.
 */
function seededRng(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/**
 * 2D value noise with smooth interpolation.
 */
function valueNoise2D(x: number, z: number, scale: number): number {
  const gx = Math.floor(x / scale)
  const gz = Math.floor(z / scale)
  const fx = (x / scale) - gx
  const fz = (z / scale) - gz
  const hash = (gx: number, gz: number) => {
    const h = (gx * 374761393 + gz * 668265263) >>> 0
    return ((h ^ (h >>> 13)) >>> 0) / 4294967296
  }
  const a = hash(gx, gz)
  const b = hash(gx + 1, gz)
  const c = hash(gx, gz + 1)
  const d = hash(gx + 1, gz + 1)
  const sx = fx * fx * (3 - 2 * fx)
  const sz = fz * fz * (3 - 2 * fz)
  return (a + (b - a) * sx) + ((c + (d - c) * sx) - (a + (b - a) * sx)) * sz
}

/**
 * Multi-octave fractal noise — sums multiple noise layers for natural terrain.
 */
function fractalNoise2D(x: number, z: number, octaves: number, baseScale: number): number {
  let value = 0
  let amplitude = 1
  let frequency = 1
  let maxAmplitude = 0
  for (let o = 0; o < octaves; o += 1) {
    value += valueNoise2D(x * frequency, z * frequency, baseScale) * amplitude
    maxAmplitude += amplitude
    amplitude *= 0.5
    frequency *= 2
  }
  return value / maxAmplitude
}

/**
 * 3D value noise for cave generation. Uses a hash-based approach similar
 * to the 2D version but with an extra dimension.
 */
function valueNoise3D(x: number, y: number, z: number, scale: number): number {
  const gx = Math.floor(x / scale)
  const gy = Math.floor(y / scale)
  const gz = Math.floor(z / scale)
  const fx = (x / scale) - gx
  const fy = (y / scale) - gy
  const fz = (z / scale) - gz
  const hash = (gx: number, gy: number, gz: number) => {
    const h = (gx * 374761393 + gy * 668265263 + gz * 1274126177) >>> 0
    return ((h ^ (h >>> 13)) >>> 0) / 4294967296
  }
  // Trilinear interpolation of 8 corner values.
  const sx = fx * fx * (3 - 2 * fx)
  const sy = fy * fy * (3 - 2 * fy)
  const sz = fz * fz * (3 - 2 * fz)
  const c000 = hash(gx, gy, gz)
  const c100 = hash(gx + 1, gy, gz)
  const c010 = hash(gx, gy + 1, gz)
  const c110 = hash(gx + 1, gy + 1, gz)
  const c001 = hash(gx, gy, gz + 1)
  const c101 = hash(gx + 1, gy, gz + 1)
  const c011 = hash(gx, gy + 1, gz + 1)
  const c111 = hash(gx + 1, gy + 1, gz + 1)
  const c00 = c000 + (c100 - c000) * sx
  const c10 = c010 + (c110 - c010) * sx
  const c01 = c001 + (c101 - c001) * sx
  const c11 = c011 + (c111 - c011) * sx
  const c0 = c00 + (c10 - c00) * sy
  const c1 = c01 + (c11 - c01) * sy
  return c0 + (c1 - c0) * sz
}

/**
 * Carve caves into the world using 3D noise. A block is carved (set to air)
 * if the noise value falls within a threshold band, creating worm-like tunnels.
 * Caves only appear below the surface and above bedrock.
 */
function carveCaves(
  blocks: Uint8Array, idx: IdxFn, seed: number,
  surfaceHeight: (x: number, z: number) => number,
): void {
  const caveScale = 8
  const threshold = 0.38 // lower = more caves, higher = fewer
  for (let x = 0; x < CHUNK_SIZE; x += 1) {
    for (let z = 0; z < CHUNK_SIZE; z += 1) {
      const surfaceY = surfaceHeight(x, z)
      // Caves from y=2 down to 5 blocks below the surface.
      const caveTop = Math.max(3, surfaceY - 5)
      for (let y = 2; y < caveTop; y += 1) {
        // Skip if already air (water, lava, etc).
        const current = blocks[idx(x, y, z)]
        if (current === TYPE_INDEX.air || current === TYPE_INDEX.water || current === TYPE_INDEX.lava) continue
        // Two noise layers offset for more organic tunnel shapes.
        const n1 = valueNoise3D(x + seed, y * 2 + seed, z + seed, caveScale)
        const n2 = valueNoise3D(x + seed * 7, y * 2 + seed * 3, z + seed * 5, caveScale * 0.5)
        // Deeper = wider caves (more threshold).
        const depthFactor = 1 - (y / caveTop) * 0.3
        const t = threshold * depthFactor
        const cave = (n1 > 0.5 - t && n1 < 0.5 + t) ||
                     (n2 > 0.5 - t * 0.7 && n2 < 0.5 + t * 0.7)
        if (cave) {
          blocks[idx(x, y, z)] = TYPE_INDEX.air
        }
      }
    }
  }
}

/**
 * Ore vein definitions per biome. Each ore has a depth range (ymin, ymax),
 * a rarity chance, and the block type it replaces (usually stone/basalt/frozen).
 */
interface OreDef {
  type: BlockType
  ymin: number
  ymax: number
  chance: number
  veinSize: number
  replaceBlock: number // TYPE_INDEX value
}

const ORE_DEFS: Record<PlanetKind, OreDef[]> = {
  rocky: [
    { type: 'coal', ymin: 2, ymax: 40, chance: 0.04, veinSize: 4, replaceBlock: TYPE_INDEX.stone },
    { type: 'iron', ymin: 2, ymax: 32, chance: 0.025, veinSize: 3, replaceBlock: TYPE_INDEX.stone },
    { type: 'gold', ymin: 2, ymax: 20, chance: 0.012, veinSize: 3, replaceBlock: TYPE_INDEX.stone },
    { type: 'diamond', ymin: 2, ymax: 14, chance: 0.006, veinSize: 2, replaceBlock: TYPE_INDEX.stone },
  ],
  ice: [
    { type: 'coal', ymin: 2, ymax: 36, chance: 0.03, veinSize: 3, replaceBlock: TYPE_INDEX.frozen },
    { type: 'iron', ymin: 2, ymax: 28, chance: 0.02, veinSize: 3, replaceBlock: TYPE_INDEX.frozen },
    { type: 'gold', ymin: 2, ymax: 18, chance: 0.01, veinSize: 2, replaceBlock: TYPE_INDEX.frozen },
    { type: 'emerald', ymin: 2, ymax: 20, chance: 0.008, veinSize: 2, replaceBlock: TYPE_INDEX.frozen },
  ],
  lava: [
    { type: 'coal', ymin: 2, ymax: 38, chance: 0.03, veinSize: 3, replaceBlock: TYPE_INDEX.basalt },
    { type: 'iron', ymin: 2, ymax: 30, chance: 0.02, veinSize: 3, replaceBlock: TYPE_INDEX.basalt },
    { type: 'gold', ymin: 2, ymax: 20, chance: 0.012, veinSize: 2, replaceBlock: TYPE_INDEX.basalt },
    { type: 'ruby', ymin: 2, ymax: 16, chance: 0.008, veinSize: 2, replaceBlock: TYPE_INDEX.basalt },
  ],
  gas: [
    { type: 'coal', ymin: 2, ymax: 50, chance: 0.03, veinSize: 3, replaceBlock: TYPE_INDEX.stone },
    { type: 'iron', ymin: 2, ymax: 40, chance: 0.02, veinSize: 3, replaceBlock: TYPE_INDEX.stone },
    { type: 'gold', ymin: 2, ymax: 28, chance: 0.01, veinSize: 2, replaceBlock: TYPE_INDEX.stone },
    { type: 'diamond', ymin: 2, ymax: 18, chance: 0.005, veinSize: 2, replaceBlock: TYPE_INDEX.stone },
  ],
}

/**
 * Generate ore veins throughout the world. Ores replace stone/basalt/frozen
 * blocks based on depth and rarity. Called after terrain generation and
 * cave carving so ores appear in the remaining solid blocks.
 */
function generateOres(
  blocks: Uint8Array, idx: IdxFn, rng: () => number, kind: PlanetKind,
): void {
  const defs = ORE_DEFS[kind]
  if (!defs) return
  for (let x = 0; x < CHUNK_SIZE; x += 1) {
    for (let z = 0; z < CHUNK_SIZE; z += 1) {
      for (let y = 2; y < WORLD_HEIGHT - 1; y += 1) {
        const current = blocks[idx(x, y, z)]
        for (const def of defs) {
          if (y < def.ymin || y > def.ymax) continue
          if (current !== def.replaceBlock) continue
          if (rng() < def.chance) {
            // Place a small vein cluster.
            const oreTypeIndex = TYPE_INDEX[def.type]
            const size = def.veinSize + Math.floor(rng() * 2)
            placeVein(blocks, idx, x, y, z, oreTypeIndex, def.replaceBlock, size, rng)
          }
        }
      }
    }
  }
}

/**
 * Place a small cluster of ore blocks radiating from a center point.
 * Veins spread in random directions and only replace the host block type.
 */
function placeVein(
  blocks: Uint8Array, idx: IdxFn,
  cx: number, cy: number, cz: number,
  oreType: number, replaceType: number,
  size: number, rng: () => number,
): void {
  let placed = 0
  let x = cx, y = cy, z = cz
  for (let i = 0; i < size * 3 && placed < size; i += 1) {
    if (x < 0 || x >= CHUNK_SIZE || y < 0 || y >= WORLD_HEIGHT || z < 0 || z >= CHUNK_SIZE) break
    if (blocks[idx(x, y, z)] === replaceType) {
      blocks[idx(x, y, z)] = oreType
      placed += 1
    }
    // Random walk: move in a random direction.
    x += Math.floor(rng() * 3) - 1
    y += Math.floor(rng() * 3) - 1
    z += Math.floor(rng() * 3) - 1
  }
}

type IdxFn = (x: number, y: number, z: number) => number

/**
 * Generate a voxel world for a planet surface.
 * Returns a flat Uint8Array of block type indices.
 */
export function generateWorld(seed: number, kind: PlanetKind): Uint8Array {
  const rng = seededRng(seed ^ 0x776f726c64)
  const blocks = new Uint8Array(CHUNK_SIZE * CHUNK_SIZE * WORLD_HEIGHT)
  const idx: IdxFn = (x, y, z) => x * WORLD_HEIGHT * CHUNK_SIZE + y * CHUNK_SIZE + z

  // Track surface height per column for cave carving.
  const surfaceMap = new Int16Array(CHUNK_SIZE * CHUNK_SIZE)
  const surfaceHeight = (x: number, z: number) => surfaceMap[x * CHUNK_SIZE + z] || SEA_LEVEL

  switch (kind) {
    case 'rocky':
      generateRockyWorld(blocks, idx, rng, seed, surfaceMap)
      break
    case 'ice':
      generateIceWorld(blocks, idx, rng, seed, surfaceMap)
      break
    case 'gas':
      generateGasWorld(blocks, idx, rng, surfaceMap)
      break
    case 'lava':
      generateLavaWorld(blocks, idx, rng, seed, surfaceMap)
      break
  }

  // Carve caves (skip gas worlds — floating islands don't have underground).
  if (kind !== 'gas') {
    carveCaves(blocks, idx, seed, surfaceHeight)
  }

  // Generate ore veins after caves so ores appear in remaining solid blocks.
  generateOres(blocks, idx, rng, kind)

  return blocks
}

function generateRockyWorld(
  blocks: Uint8Array, idx: IdxFn, rng: () => number, seed: number,
  surfaceMap: Int16Array,
): void {
  for (let x = 0; x < CHUNK_SIZE; x += 1) {
    for (let z = 0; z < CHUNK_SIZE; z += 1) {
      // Mostly flat terrain with occasional gentle hills.
      // Large-scale noise creates wide flat plains separated by shallow valleys.
      const n = fractalNoise2D(x + seed, z + seed, 3, 24)
      const h = Math.floor(SEA_LEVEL + (n - 0.5) * 12) // 10 to 22 — very gentle
      surfaceMap[x * CHUNK_SIZE + z] = h
      for (let y = 0; y < WORLD_HEIGHT; y += 1) {
        if (y === 0) {
          blocks[idx(x, y, z)] = TYPE_INDEX.obsidian // bedrock
        } else if (y < h - 3) {
          blocks[idx(x, y, z)] = TYPE_INDEX.stone
        } else if (y < h - 1) {
          blocks[idx(x, y, z)] = TYPE_INDEX.dirt
        } else if (y < h) {
          // Grass on top, sand near water.
          blocks[idx(x, y, z)] = h <= SEA_LEVEL + 1 ? TYPE_INDEX.sand : TYPE_INDEX.grass
        } else if (y <= SEA_LEVEL) {
          // Water fills up to sea level.
          blocks[idx(x, y, z)] = TYPE_INDEX.water
        } else {
          blocks[idx(x, y, z)] = TYPE_INDEX.air
        }
      }
      // Trees on grass tops above water — sparse (2%).
      if (h > SEA_LEVEL + 1 && h < WORLD_HEIGHT - 8 && rng() < 0.02) {
        placeTree(blocks, idx, x, h, z, rng)
      }
      // Cactus on sand — rare (1%).
      if (h <= SEA_LEVEL + 1 && h > 2 && rng() < 0.01) {
        for (let y = h; y < h + 3 && y < WORLD_HEIGHT; y += 1) {
          blocks[idx(x, y, z)] = TYPE_INDEX.wood // cactus uses wood colour
        }
      }
    }
  }
}

function generateIceWorld(
  blocks: Uint8Array, idx: IdxFn, rng: () => number, seed: number,
  surfaceMap: Int16Array,
): void {
  for (let x = 0; x < CHUNK_SIZE; x += 1) {
    for (let z = 0; z < CHUNK_SIZE; z += 1) {
      const n = fractalNoise2D(x + seed, z + seed, 3, 28)
      const h = Math.floor(SEA_LEVEL + (n - 0.5) * 10) // 11 to 21 — mostly flat
      surfaceMap[x * CHUNK_SIZE + z] = h
      for (let y = 0; y < WORLD_HEIGHT; y += 1) {
        if (y === 0) {
          blocks[idx(x, y, z)] = TYPE_INDEX.obsidian
        } else if (y < h - 4) {
          blocks[idx(x, y, z)] = TYPE_INDEX.frozen
        } else if (y < h) {
          blocks[idx(x, y, z)] = TYPE_INDEX.ice
        } else if (y < h + 1) {
          blocks[idx(x, y, z)] = TYPE_INDEX.snow
        } else if (y <= SEA_LEVEL) {
          blocks[idx(x, y, z)] = TYPE_INDEX.ice // frozen water
        } else {
          blocks[idx(x, y, z)] = TYPE_INDEX.air
        }
      }
      // Ice crystal formations — rare (2%).
      if (h > SEA_LEVEL && h < WORLD_HEIGHT - 6 && rng() < 0.02) {
        const height = 2 + Math.floor(rng() * 4)
        for (let y = h; y < h + height && y < WORLD_HEIGHT; y += 1) {
          blocks[idx(x, y, z)] = TYPE_INDEX.crystal
        }
      }
      // Igloo-like snow mounds — rare (1%).
      if (h > SEA_LEVEL && rng() < 0.01) {
        for (let dx = -1; dx <= 1; dx += 1) {
          for (let dz = -1; dz <= 1; dz += 1) {
            const lx = x + dx, lz = z + dz
            if (lx >= 0 && lx < CHUNK_SIZE && lz >= 0 && lz < CHUNK_SIZE) {
              if (blocks[idx(lx, h, lz)] === TYPE_INDEX.air) {
                blocks[idx(lx, h, lz)] = TYPE_INDEX.snow
              }
            }
          }
        }
      }
    }
  }
}

function generateGasWorld(
  blocks: Uint8Array, idx: IdxFn, rng: () => number,
  surfaceMap: Int16Array,
): void {
  // Multiple floating islands at different heights with varied sizes.
  const islandCount = 8 + Math.floor(rng() * 5) // 8-12 islands in bigger world
  for (let i = 0; i < islandCount; i += 1) {
    const cx = Math.floor(rng() * CHUNK_SIZE)
    const cz = Math.floor(rng() * CHUNK_SIZE)
    const cy = 8 + Math.floor(rng() * 40)
    const radius = 4 + Math.floor(rng() * 8) // bigger islands
    const height = 3 + Math.floor(rng() * 5)

    for (let x = Math.max(0, cx - radius); x < Math.min(CHUNK_SIZE, cx + radius + 1); x += 1) {
      for (let z = Math.max(0, cz - radius); z < Math.min(CHUNK_SIZE, cz + radius + 1); z += 1) {
        const dist = Math.hypot(x - cx, z - cz)
        if (dist > radius) continue
        // Tapered bottom (island shape).
        for (let y = cy; y < cy + height; y += 1) {
          if (y >= WORLD_HEIGHT) break
          const taper = 1 - (y - cy) / height * 0.3
          if (dist > radius * taper) continue
          if (y === cy + height - 1) {
            blocks[idx(x, y, z)] = TYPE_INDEX.gasrock
          } else {
            blocks[idx(x, y, z)] = TYPE_INDEX.stone
          }
        }
        // Grass on top of some islands.
        if (rng() < 0.3 && cy + height < WORLD_HEIGHT) {
          blocks[idx(x, cy + height - 1, z)] = TYPE_INDEX.grass
          // Trees on grass islands — sparse (3%).
          if (rng() < 0.03 && dist < radius * 0.5) {
            placeTree(blocks, idx, x, cy + height, z, rng)
          }
        }
      }
    }
  }

  // Guarantee a spawn platform at the centre so the player doesn't fall
  // through the gas giant's floating islands.
  placeCentralIsland(blocks, idx, rng)

  // Set surface map for the central island area (caves are skipped for gas,
  // but ore generation still uses the surface map to limit ore depth).
  const ccx = Math.floor(CHUNK_SIZE / 2)
  const ccz = Math.floor(CHUNK_SIZE / 2)
  for (let x = ccx - 6; x <= ccx + 6; x += 1) {
    for (let z = ccz - 6; z <= ccz + 6; z += 1) {
      if (x >= 0 && x < CHUNK_SIZE && z >= 0 && z < CHUNK_SIZE) {
        surfaceMap[x * CHUNK_SIZE + z] = 20
      }
    }
  }

  // Cloud layer at bottom.
  for (let x = 0; x < CHUNK_SIZE; x += 1) {
    for (let z = 0; z < CHUNK_SIZE; z += 1) {
      for (let y = 0; y < 4; y += 1) {
        if (rng() < 0.25) blocks[idx(x, y, z)] = TYPE_INDEX.cloud
      }
    }
  }
}

/**
 * Place a small island at the chunk centre so findSpawnHeight always finds
 * solid ground. Used by gas worlds whose random islands may miss the centre.
 */
function placeCentralIsland(blocks: Uint8Array, idx: IdxFn, rng: () => number): void {
  const cx = Math.floor(CHUNK_SIZE / 2)
  const cz = Math.floor(CHUNK_SIZE / 2)
  const cy = 12 + Math.floor(rng() * 8)
  const radius = 6
  const height = 5
  for (let x = cx - radius; x <= cx + radius; x += 1) {
    for (let z = cz - radius; z <= cz + radius; z += 1) {
      if (x < 0 || x >= CHUNK_SIZE || z < 0 || z >= CHUNK_SIZE) continue
      const dist = Math.hypot(x - cx, z - cz)
      if (dist > radius) continue
      for (let y = cy; y < cy + height; y += 1) {
        if (y >= WORLD_HEIGHT) break
        const taper = 1 - (y - cy) / height * 0.3
        if (dist > radius * taper) continue
        blocks[idx(x, y, z)] = y === cy + height - 1 ? TYPE_INDEX.gasrock : TYPE_INDEX.stone
      }
      // Grass on top.
      if (cy + height < WORLD_HEIGHT) {
        blocks[idx(x, cy + height - 1, z)] = TYPE_INDEX.grass
      }
    }
  }
}

function generateLavaWorld(
  blocks: Uint8Array, idx: IdxFn, rng: () => number, seed: number,
  surfaceMap: Int16Array,
): void {
  for (let x = 0; x < CHUNK_SIZE; x += 1) {
    for (let z = 0; z < CHUNK_SIZE; z += 1) {
      const n = fractalNoise2D(x + seed, z + seed, 3, 20)
      const h = Math.floor(SEA_LEVEL + (n - 0.5) * 14) // 9 to 23 — mostly flat with shallow volcanic bumps
      surfaceMap[x * CHUNK_SIZE + z] = h
      for (let y = 0; y < WORLD_HEIGHT; y += 1) {
        if (y === 0) {
          blocks[idx(x, y, z)] = TYPE_INDEX.obsidian
        } else if (y < h - 6) {
          blocks[idx(x, y, z)] = TYPE_INDEX.obsidian
        } else if (y < h - 1) {
          blocks[idx(x, y, z)] = TYPE_INDEX.basalt
        } else if (y < h) {
          // Lava lakes in low areas.
          blocks[idx(x, y, z)] = h <= SEA_LEVEL + 2 ? TYPE_INDEX.lava : TYPE_INDEX.basalt
        } else if (y <= SEA_LEVEL + 2) {
          blocks[idx(x, y, z)] = TYPE_INDEX.lava
        } else {
          blocks[idx(x, y, z)] = TYPE_INDEX.air
        }
      }
      // Lava vents: columns of lava shooting up.
      if (h > SEA_LEVEL + 2 && rng() < 0.04) {
        for (let y = h; y < Math.min(h + 5, WORLD_HEIGHT); y += 1) {
          blocks[idx(x, y, z)] = TYPE_INDEX.lava
        }
      }
      // Glowstone deposits in walls.
      if (h > SEA_LEVEL + 4 && rng() < 0.025) {
        const y = h - 2 - Math.floor(rng() * 4)
        if (y > 0) blocks[idx(x, y, z)] = TYPE_INDEX.glowstone
      }
    }
  }
}

/**
 * Place a tree at the given position.
 */
function placeTree(
  blocks: Uint8Array, idx: IdxFn, x: number, baseY: number, z: number, rng: () => number,
): void {
  const height = 4 + Math.floor(rng() * 3)
  // Trunk.
  for (let y = baseY; y < baseY + height && y < WORLD_HEIGHT; y += 1) {
    blocks[idx(x, y, z)] = TYPE_INDEX.wood
  }
  // Leaves: sphere-ish canopy.
  const canopyY = baseY + height
  for (let dx = -2; dx <= 2; dx += 1) {
    for (let dz = -2; dz <= 2; dz += 1) {
      for (let dy = -1; dy <= 2; dy += 1) {
        const lx = x + dx, ly = canopyY + dy, lz = z + dz
        if (lx < 0 || lx >= CHUNK_SIZE || lz < 0 || lz >= CHUNK_SIZE || ly >= WORLD_HEIGHT) continue
        const dist = Math.abs(dx) + Math.abs(dz) + Math.abs(dy)
        if (dist > 3) continue
        if (blocks[idx(lx, ly, lz)] === TYPE_INDEX.air) {
          blocks[idx(lx, ly, lz)] = TYPE_INDEX.leaves
        }
      }
    }
  }
}
