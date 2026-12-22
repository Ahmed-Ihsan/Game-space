import { describe, expect, it } from 'vitest'
import { isLandingPress } from './landing'

const flying = { repeat: false, onSurface: false, inInterior: false }

describe('isLandingPress', () => {
  it('requests a landing from space', () => {
    expect(isLandingPress(flying)).toBe(true)
  })

  it('ignores the press that launches off a surface, or the ship lands right back', () => {
    expect(isLandingPress({ ...flying, onSurface: true })).toBe(false)
  })

  it('ignores presses made inside the ship', () => {
    expect(isLandingPress({ ...flying, inInterior: true })).toBe(false)
  })

  it('ignores auto-repeat from a key still held after launching', () => {
    expect(isLandingPress({ ...flying, repeat: true })).toBe(false)
  })
})
