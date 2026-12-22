import { describe, expect, it } from 'vitest'
import { CAT_WALK } from '../../game/cabin/layout'
import { cabinMotion, resetMotion } from './motion'

describe('cabin motion', () => {
  it('starts each visit afresh, with the cat at the start of its loop', () => {
    Object.assign(cabinMotion, { float: 0.8, dance: 1, heads: 2.3, active: true })
    cabinMotion.cat.set(0.4, 0, 3)
    resetMotion()
    expect(cabinMotion).toMatchObject({ float: 0, dance: 0, heads: 1, active: false })
    expect([cabinMotion.cat.x, cabinMotion.cat.z]).toEqual([CAT_WALK[0].x, CAT_WALK[0].z])
  })
})
