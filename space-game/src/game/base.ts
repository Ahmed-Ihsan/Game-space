/**
 * Military base system. A player can claim one planet as their home base and
 * build military structures on it. Structures cost resources (score) and
 * provide passive benefits or defensive capabilities.
 */

export type StructureType =
  | 'command'    // Command center — required, enables base
  | 'turret'     // Auto-turret — shoots nearby enemies
  | 'shield'     // Shield generator — protects the ship nearby
  | 'barracks'   // Barracks — spawns AI defenders
  | 'reactor'    // Power reactor — boosts energy regen
  | 'hangar'     // Hangar — repairs the ship on landing
  | 'radar'      // Radar — points out enemies
  | 'storage'    // Storage — makes orbs worth more

export interface Structure {
  id: string
  type: StructureType
  /** Level 1-3, higher = more powerful. */
  level: number
  /** Position on the planet surface (local X, Z). */
  x: number
  z: number
  /** Rotation in radians. */
  rotation: number
  /** HP of the structure. */
  hp: number
  maxHp: number
}

export interface PlanetBase {
  /** Planet ID this base is on. */
  planetId: number
  /** Base name chosen by the player. */
  name: string
  /** All structures on this base. */
  structures: Structure[]
  /** Base level = number of structures / 2 (rounded up). */
  level: number
  /** Total HP of all structures combined. */
  totalHp: number
}

export interface StructureDef {
  type: StructureType
  name: string
  description: string
  cost: number
  maxHp: number
  maxLevel: number
  color: string
}

export const STRUCTURE_DEFS: Record<StructureType, StructureDef> = {
  command: {
    type: 'command',
    name: 'Command Center',
    description: 'Core of your base. Every other structure needs it.',
    cost: 500,
    maxHp: 300,
    maxLevel: 3,
    color: '#22d3ee',
  },
  turret: {
    type: 'turret',
    name: 'Defense Turret',
    description: 'Fires at enemy ships that come near. Reaches further with each level.',
    cost: 200,
    maxHp: 150,
    maxLevel: 3,
    color: '#ef4444',
  },
  shield: {
    type: 'shield',
    name: 'Shield Generator',
    description: 'Protects your ship near this planet. Each level stops a quarter of the damage, up to three quarters.',
    cost: 350,
    maxHp: 200,
    maxLevel: 3,
    color: '#38bdf8',
  },
  barracks: {
    type: 'barracks',
    name: 'Barracks',
    description: 'Sends out defender ships that circle the planet and shoot at enemies. One ship per level.',
    cost: 300,
    maxHp: 180,
    maxLevel: 3,
    color: '#a78bfa',
  },
  reactor: {
    type: 'reactor',
    name: 'Power Reactor',
    description: 'Recharges your energy faster near this planet. Each level adds half the normal speed.',
    cost: 250,
    maxHp: 120,
    maxLevel: 3,
    color: '#fbbf24',
  },
  hangar: {
    type: 'hangar',
    name: 'Hangar Bay',
    description: 'Repairs your ship when you land here. Each level mends a third of the hull.',
    cost: 275,
    maxHp: 160,
    maxLevel: 3,
    color: '#34d399',
  },
  radar: {
    type: 'radar',
    name: 'Radar Station',
    description: 'Points out the nearest enemy while you fly. Watches further around this planet with each level.',
    cost: 225,
    maxHp: 100,
    maxLevel: 3,
    color: '#f59e0b',
  },
  storage: {
    type: 'storage',
    name: 'Storage Depot',
    description: 'Makes orbs near this planet worth more. Each level adds a point per orb.',
    cost: 200,
    maxHp: 140,
    maxLevel: 3,
    color: '#94a3b8',
  },
}

export const STRUCTURE_ORDER: StructureType[] = [
  'command', 'turret', 'shield', 'barracks', 'reactor', 'hangar', 'radar', 'storage',
]

/**
 * Create a new base on a planet. Starts with a level-1 command center.
 */
export function createBase(planetId: number, name: string): PlanetBase {
  const command: Structure = {
    id: `struct-${Date.now()}-command`,
    type: 'command',
    level: 1,
    x: 0,
    z: 0,
    rotation: 0,
    hp: STRUCTURE_DEFS.command.maxHp,
    maxHp: STRUCTURE_DEFS.command.maxHp,
  }
  return {
    planetId,
    name,
    structures: [command],
    level: 1,
    totalHp: command.hp,
  }
}

/**
 * Add a structure to a base. Returns false if the base doesn't have a command
 * center yet (unless this IS the command center) or if the player can't afford it.
 */
export function canBuild(base: PlanetBase, type: StructureType): boolean {
  if (type === 'command') {
    // Can only have one command center.
    return !base.structures.some((s) => s.type === 'command')
  }
  // Must have a command center first.
  if (!base.structures.some((s) => s.type === 'command')) return false
  // Can't exceed max level for this structure type.
  const existing = base.structures.filter((s) => s.type === type)
  if (existing.length >= STRUCTURE_DEFS[type].maxLevel) return false
  return true
}

/**
 * Get the cost to build or upgrade a structure.
 */
export function getStructureCost(base: PlanetBase, type: StructureType): number {
  const existing = base.structures.filter((s) => s.type === type)
  const nextLevel = existing.length + 1
  // Cost scales with level: base cost * level.
  return STRUCTURE_DEFS[type].cost * nextLevel
}

/**
 * Add a new structure (level 1) or upgrade an existing one (add another instance).
 */
export function buildStructure(base: PlanetBase, type: StructureType, x: number, z: number): PlanetBase {
  const def = STRUCTURE_DEFS[type]
  const structure: Structure = {
    id: `struct-${Date.now()}-${type}-${base.structures.length}`,
    type,
    level: 1,
    x,
    z,
    rotation: Math.random() * Math.PI * 2,
    hp: def.maxHp,
    maxHp: def.maxHp,
  }
  const structures = [...base.structures, structure]
  return recalcBase({ ...base, structures })
}

/**
 * Upgrade a structure by increasing its level and HP.
 */
export function upgradeStructure(base: PlanetBase, structureId: string): PlanetBase {
  const structures = base.structures.map((s) => {
    if (s.id !== structureId) return s
    const def = STRUCTURE_DEFS[s.type]
    const newLevel = s.level + 1
    const newMaxHp = def.maxHp * newLevel
    return {
      ...s,
      level: newLevel,
      maxHp: newMaxHp,
      hp: newMaxHp,
    }
  })
  return recalcBase({ ...base, structures })
}

/**
 * Remove a structure from the base.
 */
export function removeStructure(base: PlanetBase, structureId: string): PlanetBase {
  // Can't remove the command center if other structures exist.
  const target = base.structures.find((s) => s.id === structureId)
  if (target?.type === 'command' && base.structures.length > 1) return base
  const structures = base.structures.filter((s) => s.id !== structureId)
  return recalcBase({ ...base, structures })
}

/**
 * Recalculate base level and total HP from structures.
 */
function recalcBase(base: PlanetBase): PlanetBase {
  const level = Math.max(1, Math.ceil(base.structures.length / 2))
  const totalHp = base.structures.reduce((sum, s) => sum + s.hp, 0)
  return { ...base, level, totalHp }
}

/**
 * Get a summary of the base for display.
 */
export function getBaseSummary(base: PlanetBase) {
  const counts: Partial<Record<StructureType, number>> = {}
  for (const s of base.structures) {
    counts[s.type] = (counts[s.type] ?? 0) + 1
  }
  const defenseRating = (counts.turret ?? 0) * 50 + (counts.shield ?? 0) * 40 + (counts.barracks ?? 0) * 30
  const powerRating = (counts.reactor ?? 0) * 30 + (counts.radar ?? 0) * 20
  const economyRating = (counts.storage ?? 0) * 25 + (counts.hangar ?? 0) * 15
  return {
    counts,
    defenseRating,
    powerRating,
    economyRating,
    totalRating: defenseRating + powerRating + economyRating,
  }
}
