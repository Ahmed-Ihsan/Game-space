import { beforeEach, describe, expect, it } from 'vitest'
import { PRANKS, SMALL_TALK, SNACKS } from './lines'
import { VIEWS } from './views'
import { useCabin } from './store'
import { INITIAL_CREW } from '../shipInterior'

describe('cabin store', () => {
  beforeEach(() => useCabin.getState().reset())

  it('does something different each time the button is pressed, then starts over', () => {
    const kinds = PRANKS.map(() => {
      useCabin.getState().pressButton()
      return useCabin.getState().prank?.kind
    })
    expect(new Set(kinds).size).toBe(PRANKS.length)
    useCabin.getState().pressButton()
    expect(useCabin.getState().prank?.kind).toBe(kinds[0])
  })

  it('ends a prank when its time is up', () => {
    useCabin.getState().pressButton()
    const { left } = useCabin.getState().prank!
    useCabin.getState().tick(left / 2)
    expect(useCabin.getState().prank).not.toBeNull()
    useCabin.getState().tick(left)
    expect(useCabin.getState().prank).toBeNull()
  })

  it('goes round every view and back to the first', () => {
    const seen = VIEWS.map(() => {
      useCabin.getState().nextView()
      return useCabin.getState().view
    })
    expect(new Set(seen).size).toBe(VIEWS.length)
    expect(seen.at(-1)).toBe(VIEWS[0].id)
  })

  it('never serves the same snack twice running', () => {
    let last = ''
    for (let i = 0; i < SNACKS.length * 2; i += 1) {
      useCabin.getState().buySnack()
      const { text } = useCabin.getState().line!
      expect(text).not.toBe(last)
      last = text
    }
  })

  it('has something for every crew member to say', () => {
    for (const { id } of INITIAL_CREW) expect(SMALL_TALK[id].length).toBeGreaterThan(2)
  })

  it('keeps a result up long enough to be seen, whatever is still being clicked', () => {
    const { startDrill, playDrill, updateDrill, finishDrill, tick } = useCabin.getState()
    startDrill('range')
    playDrill()
    updateDrill({ score: 90 })
    finishDrill()
    tick(0.4)
    playDrill()
    expect(useCabin.getState().drill).toMatchObject({ phase: 'over', score: 90 })
    tick(1)
    playDrill()
    expect(useCabin.getState().drill).toMatchObject({ phase: 'playing', score: 0 })
  })

  it('leaves nothing running when the player leaves the ship', () => {
    const { pressButton, startDrill, reset } = useCabin.getState()
    pressButton()
    startDrill('range')
    reset()
    const { prank, drill, music, view } = useCabin.getState()
    expect([prank, drill, music]).toEqual([null, null, 'off'])
    expect(view).toBe(VIEWS[0].id)
  })
})
