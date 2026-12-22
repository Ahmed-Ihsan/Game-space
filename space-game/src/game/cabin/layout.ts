import type { CrewMember } from '../shipInterior'
import { DRILLS, type DrillId } from './drills'

/**
 * Floor plan of the ship, in metres. The hub is in the middle, with the bridge
 * ahead (-z), the training bay behind (+z), the reactor to the left and the
 * lounge to the right. The scene builds the hull from the same numbers.
 */
export const HUB = { half: 4, height: 3.5, domeRadius: 3.1, floorRadius: 2.1 }
export const BRIDGE = { halfWidth: 5, frontZ: -7.3, backZ: -4, radius: 5, height: 3.5 }
export const REACTOR = { x: -7.6, z: 0, radius: 3.6, core: 0.95, height: 4.2 }
export const LOUNGE = { minX: 4, maxX: 11, halfDepth: 3.5, height: 3.1 }
export const BAY = { halfWidth: 6, minZ: 4, maxZ: 18, height: 6 }
export const DOOR = { width: 2.4, height: 2.75 }

const PLAYER_RADIUS = 0.35
const CREW_RADIUS = 0.3

interface Rect { x: number; z: number; halfX: number; halfZ: number }
interface Circle { x: number; z: number; radius: number }

/** Furniture that blocks the way. The scene places it from here. */
export const FURNITURE = {
  pilotSeat: { x: 0, z: -9.4, radius: 0.45 },
  reactorDesk: { x: -6.3, z: 2.6, radius: 0.35 },
  button: { x: -10, z: -1.5, radius: 0.28 },
  viewDial: { x: 2.8, z: -2.8, radius: 0.35 },
  lounger: { x: -2.75, z: 2.45, halfX: 0.42, halfZ: 1 },
  sofa: { x: 8.2, z: 0.7, halfX: 0.5, halfZ: 1.6 },
  table: { x: 9.6, z: 0.7, radius: 0.4 },
  jukebox: { x: 6, z: -3.05, halfX: 0.5, halfZ: 0.4 },
  vending: { x: 8, z: -3.05, halfX: 0.55, halfZ: 0.4 },
  plantLeft: { x: 4.75, z: 2.8, radius: 0.32 },
  plantRight: { x: 10.4, z: -2.9, radius: 0.32 },
  counter: { x: -3.1, z: 8, halfX: 2.1, halfZ: 0.25 },
  ballRack: { x: 5.3, z: 9.4, halfX: 0.32, halfZ: 0.7 },
  crates: { x: 4.8, z: 5.1, halfX: 0.75, halfZ: 0.6 },
} satisfies Record<string, Rect | Circle>

const BLOCKS: readonly (Rect | Circle)[] = Object.values(FURNITURE)

/** Half the clear width of a doorway, for the middle of the player. */
const DOOR_CLEAR = DOOR.width / 2 - PLAYER_RADIUS
/** How far a doorway reaches into the rooms on both sides of its wall. */
const DOOR_REACH = 0.8
const wall = HUB.half
const DOORWAYS: readonly Rect[] = [
  { x: 0, z: -wall, halfX: DOOR_CLEAR, halfZ: DOOR_REACH },
  { x: 0, z: wall, halfX: DOOR_CLEAR, halfZ: DOOR_REACH },
  { x: -wall, z: 0, halfX: DOOR_REACH, halfZ: DOOR_CLEAR },
  { x: wall, z: 0, halfX: DOOR_REACH, halfZ: DOOR_CLEAR },
]
/** The curved dashboard under the windscreen is this deep. */
const DASHBOARD = 0.95

const inside = (x: number, z: number, rect: Rect) => Math.abs(x - rect.x) <= rect.halfX && Math.abs(z - rect.z) <= rect.halfZ
const between = (value: number, min: number, max: number) => value >= min + PLAYER_RADIUS && value <= max - PLAYER_RADIUS

function onFloor(x: number, z: number): boolean {
  if (between(x, -HUB.half, HUB.half) && between(z, -HUB.half, HUB.half)) return true
  if (DOORWAYS.some((door) => inside(x, z, door))) return true
  if (between(x, -BRIDGE.halfWidth, BRIDGE.halfWidth) && between(z, BRIDGE.frontZ - PLAYER_RADIUS, BRIDGE.backZ)) return true
  if (z < BRIDGE.frontZ && Math.hypot(x, z - BRIDGE.frontZ) <= BRIDGE.radius - DASHBOARD - PLAYER_RADIUS) return true
  if (Math.hypot(x - REACTOR.x, z - REACTOR.z) <= REACTOR.radius - PLAYER_RADIUS) return true
  if (between(x, LOUNGE.minX, LOUNGE.maxX) && between(z, -LOUNGE.halfDepth, LOUNGE.halfDepth)) return true
  return between(x, -BAY.halfWidth, BAY.halfWidth) && between(z, BAY.minZ, BAY.maxZ)
}

function blocked(x: number, z: number): boolean {
  if (Math.hypot(x - REACTOR.x, z - REACTOR.z) < REACTOR.core + PLAYER_RADIUS) return true
  if (CREW_SPOTS.some(([cx, , cz]) => Math.hypot(x - cx, z - cz) < CREW_RADIUS + PLAYER_RADIUS)) return true
  return BLOCKS.some((block) => 'radius' in block
    ? Math.hypot(x - block.x, z - block.z) < block.radius + PLAYER_RADIUS
    : inside(x, z, { ...block, halfX: block.halfX + PLAYER_RADIUS, halfZ: block.halfZ + PLAYER_RADIUS }))
}

/** Where the crew stand. `shipInterior.ts` gives each of them one. */
export const CREW_SPOTS: readonly [number, number, number][] = [
  [2.3, 0, -8.6],
  [-9.3, 0, 2],
  [6.6, 0, 2.5],
  [-5.2, 0, 6.6],
  [4.9, 0, 7.3],
]

export function isWalkable(x: number, z: number): boolean {
  return onFloor(x, z) && !blocked(x, z)
}

/** Moves as far as the walls allow, one axis at a time so the player slides along them. */
export function moveInside(x: number, z: number, dx: number, dz: number): [number, number] {
  const nextX = isWalkable(x + dx, z) ? x + dx : x
  return [nextX, isWalkable(nextX, z + dz) ? z + dz : z]
}

/** Something the player can walk up to and use. */
export interface Station {
  id: string
  x: number
  z: number
  /** How close the player has to be. */
  range: number
  /** What using it does, as said on the prompt. */
  prompt: string
}

const drill = (id: DrillId, x: number, z: number, range = 1.9): Station => ({ id, x, z, range, prompt: `Start ${DRILLS[id].name.toLowerCase()}` })
const at = ({ x, z }: { x: number; z: number }) => ({ x, z })

export const STATIONS: readonly Station[] = [
  drill('docking', FURNITURE.pilotSeat.x, FURNITURE.pilotSeat.z),
  drill('range', -3.1, 7.2, 1.6),
  drill('hoops', 2.4, 8.6, 1.6),
  drill('reactor', FURNITURE.reactorDesk.x, FURNITURE.reactorDesk.z, 1.7),
  { id: 'view', ...at(FURNITURE.viewDial), range: 1.9, prompt: 'Change the view' },
  { id: 'lounger', ...at(FURNITURE.lounger), range: 1.9, prompt: 'Lie back and look up' },
  { id: 'button', ...at(FURNITURE.button), range: 1.6, prompt: 'Press the button anyway' },
  { id: 'jukebox', ...at(FURNITURE.jukebox), range: 1.8, prompt: 'Change the music' },
  { id: 'vending', ...at(FURNITURE.vending), range: 1.7, prompt: 'Buy a snack' },
]

/** Station ids for crew are the crew member's id. */
export function stationsWithCrew(crew: readonly CrewMember[]): Station[] {
  return [
    ...STATIONS,
    ...crew.map(({ id, name, stationPosition: [x, , z] }) => ({ id, x, z, range: 1.9, prompt: `Talk to ${name}` })),
  ]
}

/** Metres of distance that looking straight at something is worth. */
const LOOK_WEIGHT = 1.4

/** What a player at (x, z) facing (lookX, lookZ) would use. */
export function nearestStation(stations: readonly Station[], x: number, z: number, lookX: number, lookZ: number): Station | null {
  let best: Station | null = null
  let bestCost = Infinity
  for (const station of stations) {
    const dx = station.x - x
    const dz = station.z - z
    const distance = Math.hypot(dx, dz)
    if (distance > station.range) continue
    const facing = distance > 0.01 ? (dx * lookX + dz * lookZ) / distance : 1
    const cost = distance - facing * LOOK_WEIGHT
    if (cost < bestCost) {
      bestCost = cost
      best = station
    }
  }
  return best
}

/** The ship's cat walks this loop, corner to corner. */
export const CAT_WALK: readonly { x: number; z: number; rest: number }[] = [
  { x: 6.6, z: -1.4, rest: 9 },
  { x: 9.6, z: -1.5, rest: 12 },
  { x: 6.6, z: -1.4, rest: 0 },
  { x: 4, z: 0, rest: 0 },
  { x: 2.7, z: 0.8, rest: 7 },
  { x: 0.4, z: 3, rest: 5 },
  { x: -2.8, z: 0, rest: 0 },
  { x: 0, z: -2.9, rest: 8 },
  { x: 2.6, z: 0, rest: 0 },
  { x: 4, z: 0, rest: 0 },
]
