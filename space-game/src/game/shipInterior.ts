/**
 * Ship interior rooms and crew system.
 *
 * The ship has 4 rooms connected by a central corridor. Each room contains
 * one or more crew NPCs that the player can assign to roles, providing
 * passive bonuses during flight.
 */

export type CrewRole = 'pilot' | 'engineer' | 'medic' | 'gunner' | 'quartermaster'
export type RoomId = 'bridge' | 'engine' | 'quarters' | 'cargo'

export interface CrewMember {
  id: string
  name: string
  role: CrewRole
  room: RoomId
  assigned: boolean
  /** Uniform color, role-specific. */
  color: string
  /** Station position in interior world coordinates [x, y, z]. */
  stationPosition: [number, number, number]
}

export interface RoomDef {
  id: RoomId
  name: string
  /** Room bounds in interior world coordinates. */
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number; minY: number; maxY: number }
  /** Entry point from the corridor. */
  doorPosition: [number, number, number]
  /** Ambient light color for this room. */
  lightColor: string
  lightIntensity: number
}

// ── Room definitions ──
// The interior is laid out along a vertical corridor (Z axis).
// Bridge is at the top (negative Z), cargo bay at the bottom (positive Z).

export const ROOMS: Record<RoomId, RoomDef> = {
  bridge: {
    id: 'bridge',
    name: 'Bridge',
    bounds: { minX: -5, maxX: 5, minZ: -12, maxZ: -4, minY: 0, maxY: 4 },
    doorPosition: [0, 0, -4],
    lightColor: '#3b82f6',
    lightIntensity: 0.6,
  },
  engine: {
    id: 'engine',
    name: 'Engine Room',
    bounds: { minX: -10, maxX: -4, minZ: -2, maxZ: 4, minY: 0, maxY: 4 },
    doorPosition: [-4, 0, 0],
    lightColor: '#f97316',
    lightIntensity: 0.7,
  },
  quarters: {
    id: 'quarters',
    name: 'Crew Quarters',
    bounds: { minX: 4, maxX: 10, minZ: -2, maxZ: 4, minY: 0, maxY: 4 },
    doorPosition: [4, 0, 0],
    lightColor: '#fbbf24',
    lightIntensity: 0.5,
  },
  cargo: {
    id: 'cargo',
    name: 'Cargo Bay',
    bounds: { minX: -5, maxX: 5, minZ: 4, maxZ: 12, minY: 0, maxY: 4 },
    doorPosition: [0, 0, 4],
    lightColor: '#a3a3a3',
    lightIntensity: 0.4,
  },
}

// Corridor bounds (the central passage connecting all rooms).
export const CORRIDOR = { minX: -4, maxX: 4, minZ: -4, maxZ: 4, minY: 0, maxY: 4 }

// ── Crew definitions ──

export const CREW_ROLE_INFO: Record<CrewRole, { label: string; bonus: string; multiplier: number; color: string }> = {
  pilot: { label: 'Pilot', bonus: '+15% turn rate', multiplier: 1.15, color: '#3b82f6' },
  engineer: { label: 'Engineer', bonus: '+20% boost duration', multiplier: 1.20, color: '#f97316' },
  medic: { label: 'Medic', bonus: '+1 hull a second', multiplier: 1, color: '#10b981' },
  gunner: { label: 'Gunner', bonus: '+30% damage to planets', multiplier: 1.30, color: '#ef4444' },
  quartermaster: { label: 'Quartermaster', bonus: '+25% score gain', multiplier: 1.25, color: '#fbbf24' },
}

export const INITIAL_CREW: CrewMember[] = [
  {
    id: 'pilot-1',
    name: 'Cmdr. Vega',
    role: 'pilot',
    room: 'bridge',
    assigned: false,
    color: CREW_ROLE_INFO.pilot.color,
    stationPosition: [0, 0, -10],
  },
  {
    id: 'engineer-1',
    name: 'Chief Rorik',
    role: 'engineer',
    room: 'engine',
    assigned: false,
    color: CREW_ROLE_INFO.engineer.color,
    stationPosition: [-7, 0, 1],
  },
  {
    id: 'medic-1',
    name: 'Dr. Solis',
    role: 'medic',
    room: 'quarters',
    assigned: false,
    color: CREW_ROLE_INFO.medic.color,
    stationPosition: [7, 0, -1],
  },
  {
    id: 'gunner-1',
    name: 'Sgt. Kaine',
    role: 'gunner',
    room: 'quarters',
    assigned: false,
    color: CREW_ROLE_INFO.gunner.color,
    stationPosition: [7, 0, 2],
  },
  {
    id: 'quartermaster-1',
    name: 'Qm. Hale',
    role: 'quartermaster',
    room: 'cargo',
    assigned: false,
    color: CREW_ROLE_INFO.quartermaster.color,
    stationPosition: [0, 0, 10],
  },
]

// ── Bonus helpers ──

/**
 * Returns the aggregate bonuses from all assigned crew: multipliers, except
 * `hullRepair`, which is hull points per second.
 * Used by the game loop to apply passive bonuses during flight.
 */
export function getCrewBonuses(crew: CrewMember[]) {
  let turnRate = 1
  let boostDuration = 1
  let hullRepair = 0
  let weaponDamage = 1
  let scoreGain = 1

  for (const member of crew) {
    if (!member.assigned) continue
    const info = CREW_ROLE_INFO[member.role]
    switch (member.role) {
      case 'pilot': turnRate *= info.multiplier; break
      case 'engineer': boostDuration *= info.multiplier; break
      case 'medic': hullRepair += info.multiplier; break
      case 'gunner': weaponDamage *= info.multiplier; break
      case 'quartermaster': scoreGain *= info.multiplier; break
    }
  }

  return { turnRate, boostDuration, hullRepair, weaponDamage, scoreGain }
}

/** Player spawn position in the interior (bridge entrance). */
export const INTERIOR_SPAWN: [number, number, number] = [0, 1.7, -5]

/** Interaction range for talking to NPCs. */
export const INTERACT_RANGE = 2.5
