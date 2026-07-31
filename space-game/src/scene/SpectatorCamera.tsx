import { useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { MathUtils, PerspectiveCamera, Vector3 } from 'three'
import { useGameStore } from '../game/store'

const targetPos = new Vector3()
const lookAt = new Vector3()

/**
 * Free-flying camera used when the player is dead and has no lives left.
 * Slowly orbits the world origin, or follows the nearest alive player.
 * Activated automatically when lives reach 0.
 */
export function SpectatorCamera() {
  const camera = useThree((state) => state.camera)
  const lives = useGameStore((state) => state.lives)
  const remotePlayers = useGameStore((state) => state.remotePlayers)
  const angle = useRef(0)
  const isSpectating = lives <= 0

  useFrame((_, delta) => {
    if (!isSpectating) return

    // Find nearest alive player to follow.
    const alivePlayers = remotePlayers.filter((p) => p.alive)
    if (alivePlayers.length > 0) {
      // Follow the first alive player.
      const target = alivePlayers[0]
      targetPos.set(target.position[0], target.position[1], target.position[2])
      // Orbit around the target.
      angle.current += delta * 0.3
      const orbitRadius = 30
      const camX = targetPos.x + Math.cos(angle.current) * orbitRadius
      const camY = targetPos.y + 15
      const camZ = targetPos.z + Math.sin(angle.current) * orbitRadius
      camera.position.lerp(lookAt.set(camX, camY, camZ), 0.05)
      camera.lookAt(targetPos)
    } else {
      // No players to follow — orbit the world origin.
      angle.current += delta * 0.1
      const orbitRadius = 500
      camera.position.set(
        Math.cos(angle.current) * orbitRadius,
        200,
        Math.sin(angle.current) * orbitRadius,
      )
      camera.lookAt(0, 0, 0)
    }

    // Keep FOV at base.
    if (camera instanceof PerspectiveCamera) {
      camera.fov = MathUtils.lerp(camera.fov, 60, 0.1)
      camera.updateProjectionMatrix()
    }
  })

  return null
}
