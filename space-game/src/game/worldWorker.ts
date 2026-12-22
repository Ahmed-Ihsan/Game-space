import type { PlanetKind } from './planets'
import { SurfaceWorld, type Light } from './surfaceWorld'
import { generateWorld, landform } from './voxelGen'
import { meshFarLand, type MeshData } from './voxelMesh'

/** Runs beside the game: makes a planet's world without holding up a frame. */

export interface WorldOrder {
  id: number
  seed: number
  kind: PlanetKind
  /** How far to draw the land past the edge of the world. */
  reach: number
}

export interface WorldParcel {
  id: number
  reach: number
  blocks: Uint8Array
  light: Light
  far: MeshData | null
}

const scope = self as unknown as {
  onmessage: (event: MessageEvent<WorldOrder>) => void
  postMessage: (parcel: WorldParcel, transfer: Transferable[]) => void
}

scope.onmessage = ({ data: { id, seed, kind, reach } }) => {
  const world = new SurfaceWorld(generateWorld(seed, kind))
  const land = landform(seed, kind)
  const far = land && meshFarLand(land, reach)
  const { blocks, sky, glow, open } = world
  const arrays = [blocks, sky, glow, open, ...(far ? [far.position, far.surface, far.index] : [])]
  // Handed over, not copied.
  scope.postMessage({ id, reach, blocks, light: { sky, glow, open }, far }, arrays.map((array) => array.buffer as ArrayBuffer))
}
