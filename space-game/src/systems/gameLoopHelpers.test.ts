import { Quaternion, Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { damageDirection } from './gameLoopHelpers'

describe('damageDirection', () => {
  const position = new Vector3(100, 0, 0)

  it('is 0 for a hit from ahead and 90 for one from the right', () => {
    const ship = { position, quaternion: new Quaternion() }
    expect(damageDirection(new Vector3(100, 0, -50), ship)).toBeCloseTo(0)
    expect(damageDirection(new Vector3(150, 0, 0), ship)).toBeCloseTo(90)
  })

  it('turns with the ship', () => {
    // Facing +X, so what was to the right is now ahead.
    const quaternion = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), -Math.PI / 2)
    expect(damageDirection(new Vector3(150, 0, 0), { position, quaternion })).toBeCloseTo(0)
  })
})
