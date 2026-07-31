/**
 * Constants and helpers extracted from SurfaceController.tsx to reduce
 * the god-file size and make the code more maintainable.
 */

import { Vector3, Euler } from 'three'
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
 * Day/night cycle constants.
 */
export const SUN_RADIUS = 100
export const SUN_Z = 50
export const SUN_INTENSITY = 1.2
export const MOON_INTENSITY = 0.3
export const AMBIENT_BASE = 0.15
export const AMBIENT_DAY_SCALE = 0.55
export const STAR_OPACITY = 0.9
export const STAR_COUNT = 800
export const STAR_RADIUS = 220
export const STAR_SIZE = 0.9

/**
 * Movement constants.
 */
export const SPRINT_MULTIPLIER = 1.5
export const CROUCH_MULTIPLIER = 0.5
export const DOUBLE_TAP_MS = 300
export const RESPAWN_Y = -5
export const HIGHLIGHT_SCALE = 1.001

/**
 * Compute the camera's forward ray (normalized) from its rotation.
 * Used by both block breaking and block targeting.
 */
export function cameraForwardRay(camera: { rotation: { x: number; y: number; z: number } }): Vector3 {
  const ray = new Vector3(0, 0, -1).applyEuler(
    new Euler(camera.rotation.x, camera.rotation.y, camera.rotation.z, 'YXZ'),
  )
  ray.normalize()
  return ray
}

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
