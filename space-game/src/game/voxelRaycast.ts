import { CHUNK_SIZE, WORLD_HEIGHT, getBlock, isSolid } from './voxelTypes'

/**
 * Raycast through voxels to find the first solid block hit.
 * Returns the block position and the face normal for placement, or null.
 * Water lets the ray through, so a pilot standing in it can still reach the seabed.
 */
export function raycastVoxel(
  blocks: Uint8Array,
  origin: { x: number; y: number; z: number },
  direction: { x: number; y: number; z: number },
  maxDistance: number,
): { x: number; y: number; z: number; nx: number; ny: number; nz: number } | null {
  // DDA voxel traversal.
  let x = Math.floor(origin.x)
  let y = Math.floor(origin.y)
  let z = Math.floor(origin.z)
  const stepX = Math.sign(direction.x)
  const stepY = Math.sign(direction.y)
  const stepZ = Math.sign(direction.z)
  const tDeltaX = stepX !== 0 ? Math.abs(1 / direction.x) : Infinity
  const tDeltaY = stepY !== 0 ? Math.abs(1 / direction.y) : Infinity
  const tDeltaZ = stepZ !== 0 ? Math.abs(1 / direction.z) : Infinity
  const fracX = origin.x - x
  const fracY = origin.y - y
  const fracZ = origin.z - z
  let tMaxX = stepX === 0 ? Infinity : stepX > 0 ? (1 - fracX) * tDeltaX : fracX * tDeltaX
  let tMaxY = stepY === 0 ? Infinity : stepY > 0 ? (1 - fracY) * tDeltaY : fracY * tDeltaY
  let tMaxZ = stepZ === 0 ? Infinity : stepZ > 0 ? (1 - fracZ) * tDeltaZ : fracZ * tDeltaZ
  let nx = 0, ny = 0, nz = 0
  let t = 0

  while (t < maxDistance) {
    if (x >= 0 && x < CHUNK_SIZE && y >= 0 && y < WORLD_HEIGHT && z >= 0 && z < CHUNK_SIZE) {
      const type = getBlock(blocks, x, y, z)
      if (isSolid(type)) {
        return { x, y, z, nx, ny, nz }
      }
    }
    if (tMaxX < tMaxY && tMaxX < tMaxZ) {
      x += stepX
      t = tMaxX
      tMaxX += tDeltaX
      nx = -stepX; ny = 0; nz = 0
    } else if (tMaxY < tMaxZ) {
      y += stepY
      t = tMaxY
      tMaxY += tDeltaY
      nx = 0; ny = -stepY; nz = 0
    } else {
      z += stepZ
      t = tMaxZ
      tMaxZ += tDeltaZ
      nx = 0; ny = 0; nz = -stepZ
    }
  }
  return null
}
