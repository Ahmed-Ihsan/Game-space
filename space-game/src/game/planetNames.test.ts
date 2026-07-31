import { describe, it, expect } from 'vitest'
import { planetName, planetShortName } from './planetNames'

describe('planetName', () => {
  it('produces a non-empty string', () => {
    const name = planetName(12345, 'rocky')
    expect(name.length).toBeGreaterThan(3)
  })

  it('is deterministic for the same seed and kind', () => {
    const a = planetName(42, 'ice')
    const b = planetName(42, 'ice')
    expect(a).toBe(b)
  })

  it('differs for different seeds', () => {
    const names = new Set<string>()
    for (let i = 0; i < 50; i += 1) {
      names.add(planetName(i * 1000, 'rocky'))
    }
    // At least 40 unique names out of 50.
    expect(names.size).toBeGreaterThan(40)
  })

  it('differs for different kinds with the same seed', () => {
    const rocky = planetName(99, 'rocky')
    const gas = planetName(99, 'gas')
    const ice = planetName(99, 'ice')
    const lava = planetName(99, 'lava')
    // At least 3 of the 4 should be different (suffix changes).
    const unique = new Set([rocky, gas, ice, lava])
    expect(unique.size).toBeGreaterThanOrEqual(3)
  })

  it('contains a space (two-part name)', () => {
    const name = planetName(7, 'gas')
    expect(name).toContain(' ')
  })

  it('uses type-appropriate suffixes', () => {
    // Run many seeds and check that rocky names use rocky suffixes.
    const rockySuffixes = ['Prime', 'Rock', 'Stone', 'Terra', 'Crag', 'Boulder', 'Dust', 'Shale', 'Granite', 'Flint']
    let foundRocky = false
    for (let i = 0; i < 100; i += 1) {
      const name = planetName(i * 777, 'rocky')
      if (rockySuffixes.some((s) => name.includes(s))) {
        foundRocky = true
        break
      }
    }
    expect(foundRocky).toBe(true)
  })

  it('uses ice suffixes for ice planets', () => {
    const iceSuffixes = ['Frost', 'Glaze', 'Rime', 'Crystal', 'Winter', 'Polar', 'Snow', 'Hail', 'Aurora', 'Floe']
    let found = false
    for (let i = 0; i < 100; i += 1) {
      const name = planetName(i * 333, 'ice')
      if (iceSuffixes.some((s) => name.includes(s))) {
        found = true
        break
      }
    }
    expect(found).toBe(true)
  })

  it('uses lava suffixes for lava planets', () => {
    const lavaSuffixes = ['Forge', 'Ember', 'Magma', 'Pyre', 'Cinder', 'Scorch', 'Blaze', 'Crucible', 'Inferno', 'Smolder']
    let found = false
    for (let i = 0; i < 100; i += 1) {
      const name = planetName(i * 555, 'lava')
      if (lavaSuffixes.some((s) => name.includes(s))) {
        found = true
        break
      }
    }
    expect(found).toBe(true)
  })

  it('can produce roman numeral variants', () => {
    const romans = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII']
    let foundRoman = false
    for (let i = 0; i < 200; i += 1) {
      const name = planetName(i * 111, 'gas')
      const parts = name.split(' ')
      if (romans.includes(parts[parts.length - 1])) {
        foundRoman = true
        break
      }
    }
    expect(foundRoman).toBe(true)
  })
})

describe('planetShortName', () => {
  it('produces a short string', () => {
    const short = planetShortName(12345, 'rocky')
    expect(short.length).toBeLessThanOrEqual(10)
  })

  it('is deterministic', () => {
    expect(planetShortName(42, 'ice')).toBe(planetShortName(42, 'ice'))
  })

  it('contains a space', () => {
    const short = planetShortName(7, 'gas')
    expect(short).toContain(' ')
  })
})
