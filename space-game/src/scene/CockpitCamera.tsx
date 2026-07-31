import { useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { MathUtils, PerspectiveCamera, Vector3 } from 'three'
import { BASE_FOV, FOV_SPEED_BOOST, TOP_SPEED } from '../game/constants'
import { ship } from '../game/shipState'
import { useGameStore } from '../game/store'

const EYE_OFFSET = new Vector3(0, 0.3, -0.3)
const shakeOffset = new Vector3()
const eyeWorld = new Vector3()

/**
 * First-person cockpit camera. The camera is bolted to the ship at the pilot's
 * eye position — no smoothing, no lag. Orientation matches the ship exactly so
 * what you see is what the ship is pointing at. Damage shake is applied for
 * feedback. FOV widens with speed just like the chase camera.
 */
export function CockpitCamera() {
  const camera = useThree((state) => state.camera)
  const damageTime = useGameStore((state) => state.damageTime)
  const prevDamageTime = useRef(0)
  const shakeAmount = useRef(0)

  useFrame((_, delta) => {
    // Detect new damage and trigger shake.
    if (damageTime !== prevDamageTime.current) {
      prevDamageTime.current = damageTime
      shakeAmount.current = 1
    }
    shakeAmount.current = Math.max(0, shakeAmount.current - delta * 2.5)

    // Eye position in world space: ship position + offset rotated by ship orientation.
    eyeWorld.copy(EYE_OFFSET).applyQuaternion(ship.quaternion).add(ship.position)
    camera.position.copy(eyeWorld)

    // Apply shake.
    if (shakeAmount.current > 0) {
      const s = shakeAmount.current * 0.3
      shakeOffset.set(
        (Math.random() - 0.5) * s,
        (Math.random() - 0.5) * s,
        (Math.random() - 0.5) * s,
      )
      camera.position.add(shakeOffset)
    }

    // Look straight ahead — camera orientation = ship orientation.
    camera.quaternion.copy(ship.quaternion)

    // FOV speed boost.
    if (camera instanceof PerspectiveCamera) {
      const throttle = MathUtils.clamp(ship.velocity.length() / TOP_SPEED, 0, 1)
      const targetFov = BASE_FOV + FOV_SPEED_BOOST * throttle
      const fov = MathUtils.damp(camera.fov, targetFov, 3, delta)
      if (Math.abs(fov - camera.fov) > 0.01) {
        camera.fov = fov
        camera.updateProjectionMatrix()
      }
    }
  })

  return null
}
