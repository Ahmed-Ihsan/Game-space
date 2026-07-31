import { describe, expect, it } from 'vitest'
import { Vector3 } from 'three'
import { chaseTarget } from './chase'
import { createShipState, neutralInput, stepFlight } from './flight'
import { CAMERA_OFFSET, CAMERA_SMOOTHING } from './constants'

const OFFSET = new Vector3(...CAMERA_OFFSET)

/**
 * Flies the ship at a fixed speed while running the same smoothing the camera
 * uses, then reports the chase distance it settles at. Passing 0 for the lead
 * reproduces the naive version, where the lag grows with speed.
 */
function settledDistance(cruiseSpeed: number, lead = CAMERA_SMOOTHING) {
  const state = createShipState()
  const camera = new Vector3().copy(OFFSET)
  const target = new Vector3()
  const dt = 1 / 60

  for (let i = 0; i < 600; i += 1) {
    // Hold a constant speed, so we measure the filter and not the drag curve.
    state.velocity.set(0, 0, -cruiseSpeed)
    stepFlight(state, neutralInput(), dt)
    chaseTarget(state, OFFSET, lead, target)
    camera.lerp(target, 1 - Math.exp(-CAMERA_SMOOTHING * dt))
  }
  return camera.distanceTo(state.position)
}

describe('chaseTarget', () => {
  it('sits at the offset behind a stationary ship', () => {
    const state = createShipState()
    const target = chaseTarget(state, OFFSET, CAMERA_SMOOTHING, new Vector3())
    expect(target.distanceTo(state.position)).toBeCloseTo(OFFSET.length(), 6)
  })

  it('rotates the offset with the ship, staying behind it', () => {
    const state = createShipState()
    state.position.set(0, 0, 0)
    // A yaw of -90 degrees points the nose toward +X, so behind is -X.
    state.quaternion.setFromAxisAngle(new Vector3(0, 1, 0), -Math.PI / 2)
    const target = chaseTarget(state, OFFSET, CAMERA_SMOOTHING, new Vector3())
    expect(target.x).toBeLessThan(-1)
    expect(Math.abs(target.z)).toBeLessThan(1e-6)
  })

  it('holds the same chase distance at any cruising speed', () => {
    // Not exact: the lead cancels the lag of the continuous filter, while the
    // renderer steps it discretely. Under a unit of drift is imperceptible,
    // against the eight to ten units it removes.
    const slow = settledDistance(10)
    const fast = settledDistance(95)
    expect(Math.abs(slow - OFFSET.length())).toBeLessThan(1)
    expect(Math.abs(fast - OFFSET.length())).toBeLessThan(1)
    expect(Math.abs(fast - slow)).toBeLessThan(1)
  })

  it('without the lead the camera falls further behind the faster it goes', () => {
    // The regression this guards: a plain lerp settles v / k behind its target,
    // so the ship shrank into the distance as it sped up.
    const naiveSlow = settledDistance(10, 0)
    const naiveFast = settledDistance(95, 0)
    expect(naiveFast - naiveSlow).toBeGreaterThan(6)
    // ...and the corrected version must be dramatically steadier than that.
    expect(Math.abs(settledDistance(95) - settledDistance(10))).toBeLessThan((naiveFast - naiveSlow) / 5)
  })

  it('leads by more when the ship is faster', () => {
    const still = createShipState()
    const moving = createShipState()
    moving.velocity.set(0, 0, -100)
    const a = chaseTarget(still, OFFSET, CAMERA_SMOOTHING, new Vector3())
    const b = chaseTarget(moving, OFFSET, CAMERA_SMOOTHING, new Vector3())
    expect(b.z).toBeLessThan(a.z)
  })
})
