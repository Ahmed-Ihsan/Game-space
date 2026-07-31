import { useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { MathUtils, PerspectiveCamera, Quaternion, Vector3 } from 'three'
import {
  BASE_FOV,
  CAMERA_BANK_FACTOR,
  CAMERA_OFFSET,
  CAMERA_SMOOTHING,
  CAMERA_TILT,
  FOV_SPEED_BOOST,
  TOP_SPEED,
} from '../game/constants'
import { chaseTarget } from '../game/chase'
import { ship } from '../game/shipState'
import { useGameStore } from '../game/store'

const BASE_OFFSET = new Vector3(...CAMERA_OFFSET)
const FORWARD_AXIS = new Vector3(0, 0, 1)
const RIGHT_AXIS = new Vector3(1, 0, 0)

const desiredPosition = new Vector3()
const desiredRotation = new Quaternion()
const bankRotation = new Quaternion()
const tiltRotation = new Quaternion().setFromAxisAngle(RIGHT_AXIS, CAMERA_TILT)
const shakeOffset = new Vector3()

/**
 * Follows the ship from behind with a soft lag. Orientation is slerped from the
 * ship's own quaternion — the camera and the ship share a -Z forward axis — which
 * keeps the view stable upside down, where a lookAt with a fixed up vector flips.
 *
 * Camera shake is applied when the player takes damage, decaying over ~400ms.
 */
export function ChaseCamera() {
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

    // Exponential smoothing, so the feel does not change with frame rate.
    const alpha = 1 - Math.exp(-CAMERA_SMOOTHING * delta)

    camera.position.lerp(chaseTarget(ship, BASE_OFFSET, CAMERA_SMOOTHING, desiredPosition), alpha)

    // Apply shake: random offset that decays.
    if (shakeAmount.current > 0) {
      const s = shakeAmount.current * 0.5
      shakeOffset.set(
        (Math.random() - 0.5) * s,
        (Math.random() - 0.5) * s,
        (Math.random() - 0.5) * s,
      )
      camera.position.add(shakeOffset)
    }

    bankRotation.setFromAxisAngle(FORWARD_AXIS, ship.bank * CAMERA_BANK_FACTOR)
    desiredRotation.copy(ship.quaternion).multiply(bankRotation).multiply(tiltRotation)
    camera.quaternion.slerp(desiredRotation, alpha)

    if (camera instanceof PerspectiveCamera) {
      // Widening the lens with speed is what actually reads as going fast.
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
