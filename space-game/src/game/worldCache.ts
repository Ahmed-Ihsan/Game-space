import type { Planet } from './planets'
import { SurfaceWorld } from './surfaceWorld'
import { generateWorld, landform } from './voxelGen'
import { meshFarLand, type MeshData } from './voxelMesh'
import type { WorldOrder, WorldParcel } from './worldWorker'

type PlanetKey = Pick<Planet, 'id' | 'seed' | 'kind'>

const worlds = new Map<number, SurfaceWorld>()
let worker: Worker | null = null
/** The planet whose world is being made in the background, or -1. */
let ordered = -1
let distance: { id: number; reach: number; mesh: MeshData | null } | null = null

/**
 * The voxel world of a planet, kept for the session once anything in it has
 * been changed. Planets are re-rolled on page load, so nothing is persisted.
 */
export function getPlanetWorld(planet: PlanetKey): SurfaceWorld {
  // Landed: a world still on order is no longer wanted, and must not push this one out.
  ordered = -1
  let world = worlds.get(planet.id)
  if (!world) {
    world = new SurfaceWorld(generateWorld(planet.seed, planet.kind))
    keep(planet.id, world)
  }
  return world
}

/** The land past the edge of a planet's world, or null for a gas giant. */
export function getFarLand(planet: PlanetKey, reach: number): MeshData | null {
  if (distance?.id !== planet.id || distance.reach !== reach) {
    const land = landform(planet.seed, planet.kind)
    distance = { id: planet.id, reach, mesh: land && meshFarLand(land, reach) }
  }
  return distance.mesh
}

/** Untouched worlds can be made again, so only one of those takes up memory. */
function keep(id: number, world: SurfaceWorld): void {
  for (const [other, { edits }] of worlds) if (edits === 0) worlds.delete(other)
  worlds.set(id, world)
}

/**
 * Builds a planet's world in the background while the ship is still flying
 * towards it, so landing does not stop the game. Safe to call every frame.
 */
export function prepareWorld(planet: PlanetKey, reach: () => number): void {
  if (ordered === planet.id || worlds.has(planet.id) || typeof Worker === 'undefined') return
  ordered = planet.id
  worker ??= startWorker()
  worker.postMessage({ id: planet.id, seed: planet.seed, kind: planet.kind, reach: reach() } satisfies WorldOrder)
}

function startWorker(): Worker {
  const started = new Worker(new URL('./worldWorker.ts', import.meta.url), { type: 'module' })
  started.onmessage = ({ data }: MessageEvent<WorldParcel>) => {
    // The pilot may have landed already, or turned towards another planet.
    if (ordered !== data.id) return
    ordered = -1
    keep(data.id, new SurfaceWorld(data.blocks, data.light))
    distance = { id: data.id, reach: data.reach, mesh: data.far }
  }
  return started
}
