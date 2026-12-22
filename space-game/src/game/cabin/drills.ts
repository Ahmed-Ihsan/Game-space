/** The training drills aboard, their medal marks, and the saved best scores. */
export type DrillId = 'range' | 'hoops' | 'reactor' | 'docking'
/** 0 none, then bronze, silver, gold. */
export type Medal = 0 | 1 | 2 | 3

export interface Drill {
  id: DrillId
  name: string
  /** What the player reads before starting. */
  rules: string
  /** Scores for bronze, silver and gold. */
  marks: readonly [number, number, number]
}

export const DRILLS: Record<DrillId, Drill> = {
  range: {
    id: 'range',
    name: 'Target range',
    rules: 'Shoot the drones for 40 seconds. Gold ones pay triple, and hits in a row pay more. Leave the ducks alone.',
    marks: [150, 300, 500],
  },
  hoops: {
    id: 'hoops',
    name: 'Low-gravity hoops',
    rules: 'Look where you want to throw. The ball floats, so aim lower than you think. After three baskets the hoop starts to move.',
    marks: [6, 14, 24],
  },
  reactor: {
    id: 'reactor',
    name: 'Reactor sequence',
    rules: 'Watch the bands light up, then repeat them in order. The sequence grows by one each time.',
    marks: [4, 7, 10],
  },
  docking: {
    id: 'docking',
    name: 'Docking simulator',
    rules: 'Fly toward the ring so it sits in the middle of the window when it arrives. Thrusters push, and only more thrust slows you down.',
    marks: [250, 400, 520],
  },
}

export function medalFor(id: DrillId, score: number): Medal {
  return DRILLS[id].marks.filter((mark) => score >= mark).length as Medal
}

export type Bests = Record<DrillId, number>

const STORAGE_KEY = 'orbrunner-drills'

export function loadBests(): Bests {
  const bests: Bests = { range: 0, hoops: 0, reactor: 0, docking: 0 }
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}') as Partial<Record<DrillId, unknown>>
    for (const id of Object.keys(bests) as DrillId[]) {
      const score = saved[id]
      if (typeof score === 'number' && Number.isFinite(score)) bests[id] = score
    }
  } catch {
    // Storage is blocked or damaged: start from zero.
  }
  return bests
}

/** Saves the score if it beats the best, and says whether it did. */
export function saveBest(id: DrillId, score: number): boolean {
  const bests = loadBests()
  if (score <= bests[id]) return false
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...bests, [id]: score }))
  } catch {
    // Storage is blocked: the record still counts for this visit.
  }
  return true
}
