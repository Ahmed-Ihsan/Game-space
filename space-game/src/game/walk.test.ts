import { describe, expect, it } from 'vitest'
import { Euler, PerspectiveCamera, Vector3 } from 'three'
import { lookDirection, walkDirection } from './walk'

/** A camera oriented the way PointerLockControls does it: YXZ, no roll. */
function cameraLooking(yaw: number, pitch = 0) {
  const camera = new PerspectiveCamera()
  camera.quaternion.setFromEuler(new Euler(pitch, yaw, 0, 'YXZ'))
  return camera
}

const YAWS = [0, 45, 90, 135, 180, -90, -150].map((deg) => (deg * Math.PI) / 180)

describe('walkDirection', () => {
  it.each(YAWS)('walks where the camera faces at yaw %f', (yaw) => {
    const camera = cameraLooking(yaw)
    const facing = camera.getWorldDirection(new Vector3())
    expect(walkDirection(camera.quaternion, 1, 0).dot(facing)).toBeCloseTo(1, 5)
    expect(walkDirection(camera.quaternion, -1, 0).dot(facing)).toBeCloseTo(-1, 5)
  })

  it.each(YAWS)('strafes to the right of the camera at yaw %f', (yaw) => {
    const camera = cameraLooking(yaw)
    const right = camera.getWorldDirection(new Vector3()).cross(new Vector3(0, 1, 0))
    expect(walkDirection(camera.quaternion, 0, 1).dot(right)).toBeCloseTo(1, 5)
  })

  it('stays horizontal and full speed while looking straight down', () => {
    const dir = walkDirection(cameraLooking(1, -Math.PI / 2).quaternion, 1, 0)
    expect(dir.y).toBeCloseTo(0, 6)
    expect(dir.length()).toBeCloseTo(1, 6)
  })

  it('does not go faster diagonally, and stands still without input', () => {
    const { quaternion } = cameraLooking(0.7)
    expect(walkDirection(quaternion, 1, 1).length()).toBeCloseTo(1, 6)
    expect(walkDirection(quaternion, 0, 0).length()).toBe(0)
  })
})

describe('lookDirection', () => {
  it.each(YAWS)('matches the real camera ray when also pitched, at yaw %f', (yaw) => {
    const camera = cameraLooking(yaw, -0.6)
    const expected = camera.getWorldDirection(new Vector3())
    expect(lookDirection(camera.quaternion).distanceTo(expected)).toBeCloseTo(0, 5)
  })
})
