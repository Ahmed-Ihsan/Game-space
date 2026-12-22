/**
 * Constants and helpers extracted from SurfaceController.tsx to reduce
 * the god-file size and make the code more maintainable.
 */

import type { Vector3 } from 'three'
import { isSolidAt } from '../game/voxelWorld'

/**
 * Player physics constants.
 */
export const PLAYER_HEIGHT = 1.8
export const PLAYER_WIDTH = 0.6
export const MOVE_SPEED = 5
export const JUMP_SPEED = 8
export const GRAVITY = 25
export const REACH = 5
export const DAY_CYCLE = 120 // seconds for a full day/night cycle

/**
 * Movement constants.
 */
export const SPRINT_MULTIPLIER = 1.5
export const CROUCH_MULTIPLIER = 0.5
export const DOUBLE_TAP_MS = 300
export const RESPAWN_Y = -5
export const HIGHLIGHT_SCALE = 1.001

/**
 * Check if the player AABB collides with any solid block.
 */
export function collides(blocks: Uint8Array, pos: Vector3): boolean {
  const half = PLAYER_WIDTH / 2
  const minX = Math.floor(pos.x - half)
  const maxX = Math.floor(pos.x + half)
  const minY = Math.floor(pos.y - PLAYER_HEIGHT)
  const maxY = Math.floor(pos.y)
  const minZ = Math.floor(pos.z - half)
  const maxZ = Math.floor(pos.z + half)
  for (let x = minX; x <= maxX; x += 1) {
    for (let y = minY; y <= maxY; y += 1) {
      for (let z = minZ; z <= maxZ; z += 1) {
        if (isSolidAt(blocks, x, y, z)) return true
      }
    }
  }
  return false
}
