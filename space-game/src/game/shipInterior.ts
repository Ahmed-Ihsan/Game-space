/**
 * Ship interior rooms and crew system.
 *
 * Four rooms open off a central hub. Each has crew the player can put on
 * duty, for passive bonuses during flight.
 */
import { CREW_SPOTS } from './cabin/layout'

export type CrewRole = 'pilot' | 'engineer' | 'medic' | 'gunner' | 'quartermaster'
export type RoomId = 'bridge' | 'reactor' | 'lounge' | 'training'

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

/** The floor plan is in `cabin/layout.ts`. */
export const ROOM_NAMES: Record<RoomId, string> = {
  bridge: 'Bridge',
  reactor: 'Reactor',
  lounge: 'Lounge',
  training: 'Training bay',
}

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
    stationPosition: CREW_SPOTS[0],
  },
  {
    id: 'engineer-1',
    name: 'Chief Rorik',
    role: 'engineer',
    room: 'reactor',
    assigned: false,
    color: CREW_ROLE_INFO.engineer.color,
    stationPosition: CREW_SPOTS[1],
  },
  {
    id: 'medic-1',
    name: 'Dr. Solis',
    role: 'medic',
    room: 'lounge',
    assigned: false,
    color: CREW_ROLE_INFO.medic.color,
    stationPosition: CREW_SPOTS[2],
  },
  {
    id: 'gunner-1',
    name: 'Sgt. Kaine',
    role: 'gunner',
    room: 'training',
    assigned: false,
    color: CREW_ROLE_INFO.gunner.color,
    stationPosition: CREW_SPOTS[3],
  },
  {
    id: 'quartermaster-1',
    name: 'Qm. Hale',
    role: 'quartermaster',
    room: 'training',
    assigned: false,
    color: CREW_ROLE_INFO.quartermaster.color,
    stationPosition: CREW_SPOTS[4],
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

/** Where the player comes aboard: the back of the hub, facing the bridge. Eye height is y. */
export const INTERIOR_SPAWN: readonly [number, number, number] = [0, 1.7, 3.25]
