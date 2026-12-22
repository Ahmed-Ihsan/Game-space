import type { Planet } from './planets'
import { generateWorld } from './voxelGen'

const worlds = new Map<number, Uint8Array>()

/**
 * The voxel world of a planet, generated on the first landing and kept for the
 * session. Block edits mutate the returned array, so they are still there on
 * the next landing. Planets are re-rolled on page load, so nothing is persisted.
 */
export function getPlanetWorld(planet: Pick<Planet, 'id' | 'seed' | 'kind'>): Uint8Array {
  let world = worlds.get(planet.id)
  if (!world) {
    world = generateWorld(planet.seed, planet.kind)
    worlds.set(planet.id, world)
  }
  return world
}
