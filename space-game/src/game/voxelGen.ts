import type { PlanetKind } from './planets'
import { createRng, type Rng } from './rng'
import { CHUNK_SIZE, WORLD_HEIGHT, TYPE_INDEX, blockIndex, type BlockType } from './voxelTypes'
import { Brush } from './worlds/brush'
import { buildGasWorld } from './worlds/gas'
import { iceLand } from './worlds/ice'
import { CENTRE, type Landform } from './worlds/landform'
import { lavaLand } from './worlds/lava'
import { rockyLand } from './worlds/rocky'

/**
 * Turns a planet's seed into its voxel world. Each kind of planet has its own
 * module in `worlds/`; this one lays the ground they describe, then digs the
 * tunnels and hides the ore.
 */

/** The land of a planet, or null for a gas giant, which has none. */
export function landform(seed: number, kind: PlanetKind): Landform | null {
  if (kind === 'rocky') return rockyLand(seed)
  if (kind === 'ice') return iceLand(seed)
  if (kind === 'lava') return lavaLand(seed)
  return null
}

/** Returns a flat array of block type indices; see `blockIndex` for the order. */
export function generateWorld(seed: number, kind: PlanetKind): Uint8Array {
  const blocks = new Uint8Array(CHUNK_SIZE * CHUNK_SIZE * WORLD_HEIGHT)
  const brush = new Brush(blocks, createRng(seed ^ 0x776f726c))
  const land = landform(seed, kind)
  if (land) {
    const heights = layGround(blocks, land)
    digTunnels(brush, heights, kind)
    land.build(brush)
  } else {
    buildGasWorld(brush, seed)
  }
  hideOre(brush, kind)
  return blocks
}

function layGround(blocks: Uint8Array, land: Landform): Uint8Array {
  const heights = new Uint8Array(CHUNK_SIZE * CHUNK_SIZE)
  const liquid = TYPE_INDEX[land.liquid]
  for (let x = 0; x < CHUNK_SIZE; x += 1) {
    for (let z = 0; z < CHUNK_SIZE; z += 1) {
      const h = land.height(x, z)
      heights[x * CHUNK_SIZE + z] = h
      blocks[blockIndex(x, 0, z)] = TYPE_INDEX.obsidian // bedrock
      for (let y = 1; y < h; y += 1) blocks[blockIndex(x, y, z)] = TYPE_INDEX[land.block(x, y, z, h)]
      for (let y = Math.max(1, h); y <= land.level; y += 1) blocks[blockIndex(x, y, z)] = liquid
    }
  }
  return heights
}

const TUNNELS = 30
/** This many of them break the surface, so there is a way in without digging. */
const MOUTHS = 8
/** Rock left over a tunnel's roof. */
const ROOF = 4

/** Winding tunnels, each lit here and there by something growing in the wall. */
function digTunnels(brush: Brush, heights: Uint8Array, kind: PlanetKind): void {
  const { rng } = brush
  const lamp: BlockType = kind === 'ice' ? 'crystal' : 'glowstone'
  for (let i = 0; i < TUNNELS; i += 1) {
    let x = rng() * CHUNK_SIZE
    let z = rng() * CHUNK_SIZE
    const ground = heights[Math.floor(x) * CHUNK_SIZE + Math.floor(z)]
    // Never open a pit in front of the pilot.
    const mouth = i < MOUTHS && Math.hypot(x - CENTRE, z - CENTRE) > 26 && Math.abs(x - CENTRE) > 16
    let y = mouth ? ground : 4 + rng() * Math.max(2, ground - 10)
    let heading = rng() * Math.PI * 2
    let pitch = mouth ? -0.7 : 0
    const length = 60 + rng() * 80
    for (let step = 0; step < length; step += 1) {
      const radius = 1.5 + Math.sin(step * 0.21 + i) * 0.7
      hollow(brush, heights, x, y, z, radius, mouth && step < 16)
      if (step % 17 === 9) brush.set(Math.floor(x), Math.floor(y - radius), Math.floor(z), lamp)
      x += Math.cos(heading) * Math.cos(pitch)
      z += Math.sin(heading) * Math.cos(pitch)
      y = Math.max(4, y + Math.sin(pitch))
      heading += (rng() - 0.5) * 0.5
      pitch = pitch * 0.94 + (rng() - 0.5) * 0.24
    }
  }
}

const LIQUID = new Set([TYPE_INDEX.water, TYPE_INDEX.lava])

function hollow(brush: Brush, heights: Uint8Array, x: number, y: number, z: number, r: number, open: boolean): void {
  for (let i = Math.floor(x - r); i <= x + r; i += 1) {
    for (let k = Math.floor(z - r); k <= z + r; k += 1) {
      if (!brush.inside(i, 1, k)) continue
      const roof = open ? WORLD_HEIGHT : heights[i * CHUNK_SIZE + k] - ROOF
      for (let j = Math.max(2, Math.floor(y - r)); j <= y + r && j < roof; j += 1) {
        if ((i + 0.5 - x) ** 2 + (j + 0.5 - y) ** 2 + (k + 0.5 - z) ** 2 > r * r) continue
        const at = blockIndex(i, j, k)
        // A liquid would hang in the air if the ground under it went.
        if (LIQUID.has(brush.blocks[at]) || LIQUID.has(brush.blocks[at + CHUNK_SIZE])) continue
        brush.blocks[at] = TYPE_INDEX.air
      }
    }
  }
}

interface Ore {
  type: BlockType
  /** Highest layer it is found in. Rarer ores lie deeper. */
  top: number
  /** Blocks of it in the whole world. */
  amount: number
  vein: number
}

const ORES: Record<PlanetKind, { host: BlockType[]; ores: Ore[] }> = {
  rocky: {
    host: ['stone', 'redrock', 'palerock'],
    ores: [
      { type: 'coal', top: 44, amount: 4700, vein: 5 },
      { type: 'iron', top: 32, amount: 2400, vein: 4 },
      { type: 'gold', top: 20, amount: 1150, vein: 4 },
      { type: 'diamond', top: 14, amount: 440, vein: 3 },
    ],
  },
  ice: {
    host: ['frozen'],
    ores: [
      { type: 'coal', top: 36, amount: 1500, vein: 4 },
      { type: 'iron', top: 28, amount: 1050, vein: 4 },
      { type: 'gold', top: 18, amount: 400, vein: 3 },
      { type: 'emerald', top: 20, amount: 300, vein: 3 },
    ],
  },
  lava: {
    host: ['basalt', 'obsidian'],
    ores: [
      { type: 'coal', top: 38, amount: 5000, vein: 4 },
      { type: 'iron', top: 30, amount: 3600, vein: 4 },
      { type: 'gold', top: 20, amount: 1600, vein: 3 },
      { type: 'ruby', top: 16, amount: 1100, vein: 3 },
    ],
  },
  gas: {
    host: ['stone', 'gasrock'],
    ores: [
      { type: 'coal', top: 50, amount: 600, vein: 4 },
      { type: 'iron', top: 40, amount: 290, vein: 4 },
      { type: 'gold', top: 28, amount: 80, vein: 3 },
      { type: 'diamond', top: 24, amount: 14, vein: 2 },
    ],
  },
}

function hideOre(brush: Brush, kind: PlanetKind): void {
  const { rng, blocks } = brush
  const { host, ores } = ORES[kind]
  const hosts = new Set(host.map((type) => TYPE_INDEX[type]))
  for (const ore of ores) {
    let left = ore.amount
    for (let tries = 0; tries < ore.amount * 12 && left > 0; tries += 1) {
      let x = Math.floor(rng() * CHUNK_SIZE)
      let y = 2 + Math.floor(rng() * (ore.top - 1))
      let z = Math.floor(rng() * CHUNK_SIZE)
      for (let i = 0; i < ore.vein && left > 0; i += 1) {
        if (!brush.inside(x, y, z) || !hosts.has(blocks[blockIndex(x, y, z)])) break
        blocks[blockIndex(x, y, z)] = TYPE_INDEX[ore.type]
        left -= 1
        x += roll(rng)
        y = Math.max(1, y + roll(rng))
        z += roll(rng)
      }
    }
  }
}

/** -1, 0 or 1. */
const roll = (rng: Rng) => Math.floor(rng() * 3) - 1
