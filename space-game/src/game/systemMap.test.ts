import { describe, expect, it } from 'vitest'
import { Euler, Quaternion, Vector3 } from 'three'
import { mapHeading } from './systemMap'

describe('mapHeading', () => {
  it.each([0, 40, 90, 180, -60])('points where the ship flies at yaw %i', (deg) => {
    const q = new Quaternion().setFromEuler(new Euler(0, (deg * Math.PI) / 180, 0))
    const forward = new Vector3(0, 0, -1).applyQuaternion(q)
    const heading = mapHeading(q)
    // Map axes: right is world +x, down is world +z.
    expect(heading.x).toBeCloseTo(forward.x, 5)
    expect(heading.y).toBeCloseTo(forward.z, 5)
  })

  it('stays a unit vector while the ship climbs', () => {
    const { x, y } = mapHeading(new Quaternion().setFromEuler(new Euler(1.2, 0.5, 0, 'YXZ')))
    expect(Math.hypot(x, y)).toBeCloseTo(1, 5)
  })
})
