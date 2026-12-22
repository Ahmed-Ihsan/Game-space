/**
 * Voxel block types, constants, and block access helpers.
 * World is 128x128 columns, 64 blocks tall.
 */

export type BlockType =
  | 'air'
  | 'grass'
  | 'dirt'
  | 'stone'
  | 'sand'
  | 'snow'
  | 'ice'
  | 'frozen'
  | 'cloud'
  | 'gasrock'
  | 'lava'
  | 'basalt'
  | 'obsidian'
  | 'wood'
  | 'leaves'
  | 'crystal'
  | 'water'    // new: water for rocky biome
  | 'plank'    // new: building material
  | 'brick'    // new: building material
  | 'glowstone' // new: light source
  // Ores — mined for score rewards. Deeper = rarer + more valuable.
  | 'coal'     // common, shallow, low value
  | 'iron'     // common, medium depth, medium value
  | 'gold'     // uncommon, deep, high value
  | 'diamond'  // rare, very deep, very high value
  | 'emerald'  // rare, ice biome, very high value
  | 'ruby'     // rare, lava biome, very high value
  | 'redrock'  // rocky: the dark band in the strata
  | 'palerock' // rocky: the light band in the strata
  | 'glowice'  // ice: light trapped in a crack
  | 'bone'     // ice: what the leviathan left
  | 'ash'      // lava: dust on cold plates
  | 'sulphur'  // lava: crust on the banks of a river
  | 'bladder'  // gas: skin of a balloon tree, lit from inside

export const CHUNK_SIZE = 128
export const WORLD_HEIGHT = 64
export const SEA_LEVEL = 16

/** Block colours for rendering (hex) — base colour, texture uses this + noise. */
export const BLOCK_COLORS: Record<BlockType, string> = {
  air: '#000000',
  grass: '#5a8c3a',
  dirt: '#7b5a3b',
  stone: '#8d8d8d',
  sand: '#d2b888',
  snow: '#e8e8f0',
  ice: '#a8d8e8',
  frozen: '#7090a8',
  cloud: '#d0d0d8',
  gasrock: '#6a5a4c',
  lava: '#ff4a2a',
  basalt: '#3a3a3a',
  obsidian: '#1a1a2a',
  wood: '#5a4530',
  leaves: '#3d6a2d',
  crystal: '#b79bfa',
  water: '#3a6a9a',
  plank: '#a07a4a',
  brick: '#9a4a3a',
  glowstone: '#ffd44a',
  // Ore colors — dark base with bright mineral specks (rendered as solid color + emissive).
  coal: '#2a2a2a',
  iron: '#c8a878',
  gold: '#ffd700',
  diamond: '#7fdbff',
  emerald: '#50e070',
  ruby: '#e02050',
  redrock: '#8e3a35',
  palerock: '#f0c896',
  glowice: '#6ffff0',
  bone: '#f4e6cc',
  ash: '#7d7486',
  sulphur: '#e5c93a',
  bladder: '#ff9db0',
}

/** Which blocks are solid (collidable). */
export function isSolid(type: BlockType): boolean {
  return type !== 'air' && type !== 'cloud' && type !== 'water'
}

/** Which blocks you can see past. Everything else hides the faces behind it. */
export function isTransparent(type: BlockType): boolean {
  return type === 'air' || type === 'water'
}

/** How brightly a block lights the blocks around it, 0 to 15. */
export const LIGHT_LEVELS: Partial<Record<BlockType, number>> = {
  lava: 13,
  glowstone: 14,
  glowice: 11,
  crystal: 12,
  bladder: 9,
  diamond: 7,
  emerald: 7,
  ruby: 7,
}

/** Which blocks emit light. */
export function isLightSource(type: BlockType): boolean {
  return type in LIGHT_LEVELS
}

/** All block types in index order (0 = air). */
export const ALL_TYPES: BlockType[] = [
  'air', 'grass', 'dirt', 'stone', 'sand', 'snow', 'ice', 'frozen',
  'cloud', 'gasrock', 'lava', 'basalt', 'obsidian', 'wood', 'leaves', 'crystal',
  'water', 'plank', 'brick', 'glowstone',
  'coal', 'iron', 'gold', 'diamond', 'emerald', 'ruby',
  'redrock', 'palerock', 'glowice', 'bone', 'ash', 'sulphur', 'bladder',
]

/** Type → index map. */
export const TYPE_INDEX: Record<BlockType, number> = Object.fromEntries(
  ALL_TYPES.map((t, i) => [t, i]),
) as Record<BlockType, number>

/** Where a block lives in the flat world array. */
export function blockIndex(x: number, y: number, z: number): number {
  return (x * WORLD_HEIGHT + y) * CHUNK_SIZE + z
}

/**
 * Get the block type at a position. Returns 'air' if out of bounds.
 */
export function getBlock(blocks: Uint8Array, x: number, y: number, z: number): BlockType {
  if (x < 0 || x >= CHUNK_SIZE || y < 0 || y >= WORLD_HEIGHT || z < 0 || z >= CHUNK_SIZE) {
    return 'air'
  }
  return ALL_TYPES[blocks[blockIndex(x, y, z)]] || 'air'
}

/**
 * Set a block at a position. No-op if out of bounds.
 */
export function setBlock(blocks: Uint8Array, x: number, y: number, z: number, type: BlockType): void {
  if (x < 0 || x >= CHUNK_SIZE || y < 0 || y >= WORLD_HEIGHT || z < 0 || z >= CHUNK_SIZE) return
  blocks[blockIndex(x, y, z)] = TYPE_INDEX[type]
}

/** The first open block above the topmost solid one in a column, or just above sea level over a void. */
export function groundHeight(blocks: Uint8Array, x: number, z: number): number {
  for (let y = WORLD_HEIGHT - 1; y >= 0; y -= 1) {
    if (isSolid(getBlock(blocks, x, y, z))) return y + 1
  }
  return SEA_LEVEL + 1
}

/** Where the player's feet rest on landing. Callers add PLAYER_HEIGHT for the camera. */
export function findSpawnHeight(blocks: Uint8Array): number {
  return groundHeight(blocks, CHUNK_SIZE / 2, CHUNK_SIZE / 2)
}

/**
 * Check if a position is inside a solid block (for collision).
 */
export function isSolidAt(blocks: Uint8Array, x: number, y: number, z: number): boolean {
  return isSolid(getBlock(blocks, Math.floor(x), Math.floor(y), Math.floor(z)))
}

/** Ore blocks and their mining score values. */
export const ORE_VALUES: Partial<Record<BlockType, number>> = {
  coal: 5,
  iron: 15,
  gold: 50,
  diamond: 200,
  emerald: 250,
  ruby: 300,
}

/** Check if a block type is an ore. */
export function isOre(type: BlockType): boolean {
  return type in ORE_VALUES
}
