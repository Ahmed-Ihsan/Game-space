import { describe, expect, it } from 'vitest'
import { DETAILS, DetailGovernor, firstDetail } from './detail'

const run = (governor: DetailGovernor, delta: number | (() => number), frames = 400) => {
  for (let i = 0; i < frames; i += 1) governor.feed(typeof delta === 'number' ? delta : delta())
}

describe('firstDetail', () => {
  it('starts high on a desktop, lower on a phone, lowest on a weak one', () => {
    expect(firstDetail('auto', { cores: 12, memory: 8, touch: false })).toBe(0)
    expect(firstDetail('auto', { cores: 8, memory: 8, touch: true })).toBe(1)
    expect(firstDetail('auto', { cores: 2, memory: 2, touch: true })).toBe(2)
  })

  it('does as it is told', () => {
    expect(firstDetail('high', { cores: 2, memory: 1, touch: true })).toBe(0)
    expect(firstDetail('low', { cores: 16, touch: false })).toBe(2)
  })
})

describe('DetailGovernor', () => {
  it('leaves a smooth picture alone', () => {
    const governor = new DetailGovernor(0)
    run(governor, 1 / 60)
    expect(governor.level).toBe(0)
  })

  it('steps down until frames are smooth, then stops', () => {
    const governor = new DetailGovernor(0)
    run(governor, () => [0.06, 0.04, 0.018, 0.012][governor.level], 2000)
    expect(governor.level).toBe(2)
  })

  it('reaches the lowest level within seconds on a very slow machine', () => {
    const governor = new DetailGovernor(0)
    let seconds = 0
    while (governor.level < DETAILS.length - 1 && seconds < 60) {
      const delta = 0.25 / (governor.level + 1)
      governor.feed(delta)
      seconds += delta
    }
    expect(seconds).toBeLessThan(12)
  })

  it('gives the detail back when the screen itself is capped at 30', () => {
    const governor = new DetailGovernor(0)
    run(governor, 1 / 30, 2000)
    expect(governor.level).toBe(0)
  })

  it('stops at the lowest level, ignores a hidden tab, and keeps a chosen level', () => {
    const slow = new DetailGovernor(0)
    run(slow, () => 0.2 / (slow.level + 1), 4000)
    expect(slow.level).toBe(DETAILS.length - 1)
    const hidden = new DetailGovernor(0)
    run(hidden, 5)
    expect(hidden.level).toBe(0)
    const fixed = new DetailGovernor(0, true)
    run(fixed, 0.1)
    expect(fixed.level).toBe(0)
  })
})
