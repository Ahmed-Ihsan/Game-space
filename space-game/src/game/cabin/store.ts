import { create } from 'zustand'
import { loadBests, medalFor, saveBest, type Bests, type DrillId, type Medal } from './drills'
import { CAT_LINES, CAT_NAME, PRANKS, SMALL_TALK, SNACKS, type PrankKind } from './lines'
import type { Station } from './layout'
import { VIEWS, type ViewId } from './views'

export type Music = 'off' | 'slow' | 'disco'
const TRACKS: readonly { id: Music; text: string }[] = [
  { id: 'off', text: 'The jukebox is off. The reactor hums instead.' },
  { id: 'slow', text: 'Now playing: Slow orbit.' },
  { id: 'disco', text: 'Now playing: Moon disco. The crew cannot help it.' },
]

export interface DrillRun {
  id: DrillId
  phase: 'ready' | 'playing' | 'over'
  score: number
  /** Seconds left, or null for a drill without a clock. */
  timeLeft: number | null
  /** What to do or what just happened. */
  note: string
  medal: Medal
  record: boolean
}

interface CabinState {
  nearby: Station | null
  drill: DrillRun | null
  /** Seconds before a finished drill can be played again. */
  resultHold: number
  bests: Bests
  view: ViewId
  prank: { kind: PrankKind; left: number } | null
  presses: number
  music: Music
  /** Lying on the lounger under the dome. */
  resting: boolean
  /** The latest thing said, and by whom. */
  line: { text: string; by?: string; id: number } | null
  /** Seconds the line stays up. */
  lineLeft: number

  setNearby: (station: Station | null) => void
  startDrill: (id: DrillId) => void
  playDrill: () => void
  updateDrill: (change: Partial<Pick<DrillRun, 'score' | 'timeLeft' | 'note'>>) => void
  finishDrill: () => void
  leaveDrill: () => void
  nextView: () => void
  pressButton: () => void
  nextTrack: () => void
  setResting: (resting: boolean) => void
  buySnack: () => void
  petCat: () => void
  chat: (crewId: string, name: string) => void
  say: (text: string, by?: string) => void
  tick: (dt: number) => void
  reset: () => void
}

/** Someone still shooting when time runs out would skip their own score. */
const RESULT_HOLD = 1

/** Long enough to read, and longer for longer lines. */
const readingTime = (text: string) => 2.5 + text.length * 0.045

/** A different entry from the last one said. */
function another(lines: readonly string[], last: string | undefined): string {
  const fresh = lines.filter((line) => line !== last)
  return fresh[Math.floor(Math.random() * fresh.length)]
}

const START = {
  nearby: null, drill: null, resultHold: 0, view: VIEWS[0].id, prank: null, presses: 0, music: 'off', resting: false, line: null, lineLeft: 0,
} satisfies Partial<CabinState>

let lineId = 0

/** Everything that goes on inside the ship. It starts afresh on every visit. */
export const useCabin = create<CabinState>((set, get) => ({
  ...START,
  bests: loadBests(),

  setNearby: (nearby) => set({ nearby }),

  startDrill: (id) => set({
    drill: { id, phase: 'ready', score: 0, timeLeft: null, note: '', medal: 0, record: false },
    resting: false,
    line: null,
  }),
  playDrill: () => {
    const { drill, resultHold } = get()
    if (!drill || (drill.phase === 'over' && resultHold > 0)) return
    set({ drill: { ...drill, phase: 'playing', score: 0, timeLeft: null, note: '', medal: 0, record: false } })
  },
  updateDrill: (change) => {
    const { drill } = get()
    if (drill) set({ drill: { ...drill, ...change } })
  },
  finishDrill: () => {
    const { drill } = get()
    if (drill?.phase !== 'playing') return
    const record = saveBest(drill.id, drill.score)
    set((state) => ({
      drill: { ...drill, phase: 'over', medal: medalFor(drill.id, drill.score), record },
      resultHold: RESULT_HOLD,
      bests: record ? { ...state.bests, [drill.id]: drill.score } : state.bests,
    }))
  },
  leaveDrill: () => set({ drill: null }),

  nextView: () => {
    const next = VIEWS[(VIEWS.findIndex(({ id }) => id === get().view) + 1) % VIEWS.length]
    set({ view: next.id })
    get().say(next.caption, next.name)
  },
  pressButton: () => {
    const { presses } = get()
    const { kind, time, text } = PRANKS[presses % PRANKS.length]
    set({ prank: { kind, left: time }, presses: presses + 1 })
    get().say(text)
  },
  nextTrack: () => {
    const next = TRACKS[(TRACKS.findIndex(({ id }) => id === get().music) + 1) % TRACKS.length]
    set({ music: next.id })
    get().say(next.text)
  },
  setResting: (resting) => set({ resting }),
  buySnack: () => get().say(another(SNACKS, get().line?.text)),
  petCat: () => get().say(another(CAT_LINES, get().line?.text), CAT_NAME),
  chat: (crewId, name) => get().say(another(SMALL_TALK[crewId], get().line?.text), name),
  say: (text, by) => set({ line: { text, by, id: ++lineId }, lineLeft: readingTime(text) }),

  tick: (dt) => {
    const { prank, line, lineLeft, resultHold } = get()
    if (resultHold > 0) set({ resultHold: resultHold - dt })
    if (prank) set({ prank: prank.left > dt ? { ...prank, left: prank.left - dt } : null })
    if (line) set(lineLeft > dt ? { lineLeft: lineLeft - dt } : { line: null })
  },
  reset: () => set(START),
}))
