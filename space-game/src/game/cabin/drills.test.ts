import { beforeEach, describe, expect, it, vi } from 'vitest'
import { Vector3 } from 'three'
import { createRng } from '../rng'
import { DOCK_RADIUS, createDocking, stepDocking } from './docking'
import { HOOP, createHoops, stepHoops, throwBall } from './hoops'
import { createSequence, pressBand, stepSequence } from './reactorSequence'
import { RANGE_TIME, createRange, shootRange, stepRange, type Target } from './targetRange'
import { DRILLS, loadBests, medalFor, saveBest } from './drills'

const target = (kind: Target['kind'], x: number): Target => ({
  id: 1, kind, position: new Vector3(x, 2, 15), velocity: new Vector3(), radius: 0.4, life: 9,
})
const STAND = new Vector3(-3, 1.7, 7)
const aimAt = (point: Vector3) => point.clone().sub(STAND).normalize()

describe('target range', () => {
  it('scores a hit on a drone and removes it', () => {
    const range = createRange()
    range.targets.push(target('drone', -3))
    expect(shootRange(range, STAND, aimAt(range.targets[0].position))?.kind).toBe('drone')
    expect(range.score).toBeGreaterThan(0)
    expect(range.targets).toHaveLength(0)
  })

  it('pays more for a longer streak, and a miss ends the streak', () => {
    const range = createRange()
    const hit = () => {
      range.targets = [target('drone', -3)]
      const before = range.score
      shootRange(range, STAND, aimAt(range.targets[0].position))
      return range.score - before
    }
    const first = hit()
    hit(); hit()
    expect(hit()).toBeGreaterThan(first)
    shootRange(range, STAND, new Vector3(0, 1, 0))
    expect(hit()).toBe(first)
  })

  it('takes points for hitting a duck, but never goes below zero', () => {
    const range = createRange()
    range.score = 5
    range.targets.push(target('duck', -3))
    shootRange(range, STAND, aimAt(range.targets[0].position))
    expect(range.score).toBe(0)
  })

  it('hits the nearer of two targets in line', () => {
    const range = createRange()
    const near = target('drone', -3)
    near.position.z = 12
    range.targets.push(target('duck', -3), near)
    expect(shootRange(range, STAND, new Vector3(0, near.position.y - STAND.y, 5).normalize())).toBe(near)
  })

  it('keeps targets coming inside the lane until time runs out', () => {
    const range = createRange()
    const rng = createRng(4)
    let seen = 0
    for (let t = 0; t < RANGE_TIME + 1; t += 0.05) {
      stepRange(range, 0.05, rng)
      seen = Math.max(seen, range.targets.length)
      for (const { position } of range.targets) {
        expect(position.x).toBeLessThan(0)
        expect(position.y).toBeGreaterThan(0.4)
      }
    }
    expect(seen).toBeGreaterThan(1)
    expect(range.timeLeft).toBe(0)
  })
})

describe('hoops', () => {
  const settle = (hoops: ReturnType<typeof createHoops>) => {
    for (let i = 0; i < 400; i += 1) stepHoops(hoops, 1 / 60)
  }

  it('counts a ball that drops through the ring once', () => {
    const hoops = createHoops()
    throwBall(hoops, STAND, new Vector3(0, 0, 1))
    hoops.balls[0].position.set(hoops.hoopX, HOOP.y + 1, HOOP.z)
    hoops.balls[0].velocity.set(0, -1, 0)
    settle(hoops)
    expect(hoops.made).toBe(1)
    expect(hoops.score).toBeGreaterThan(0)
  })

  it('does not count a ball coming up from below', () => {
    const hoops = createHoops()
    throwBall(hoops, STAND, new Vector3(0, 0, 1))
    hoops.balls[0].position.set(hoops.hoopX, HOOP.y - 0.5, HOOP.z)
    hoops.balls[0].velocity.set(0, 1.5, 0)
    for (let i = 0; i < 25; i += 1) stepHoops(hoops, 1 / 60)
    expect(hoops.made).toBe(0)
  })

  it('can be won from the throwing line', () => {
    const line = new Vector3(3.2, 1.7, 9)
    let made = 0
    for (let up = 0; up < 0.9; up += 0.02) {
      const hoops = createHoops()
      throwBall(hoops, line, new Vector3(hoops.hoopX - line.x, up * (HOOP.z - line.z), HOOP.z - line.z).normalize())
      settle(hoops)
      made += hoops.made
    }
    expect(made).toBeGreaterThan(2)
  })

  it('keeps every ball inside the bay', () => {
    const hoops = createHoops()
    throwBall(hoops, new Vector3(5, 1.7, 9), new Vector3(1, 0.5, 0.2).normalize())
    settle(hoops)
    for (const { position } of hoops.balls) expect(Math.abs(position.x)).toBeLessThan(6)
  })
})

describe('reactor sequence', () => {
  const watch = (game: ReturnType<typeof createSequence>) => {
    for (let i = 0; i < 2000 && game.phase === 'show'; i += 1) stepSequence(game, 0.02)
  }

  it('grows by one each time the player repeats it', () => {
    const game = createSequence(createRng(1))
    for (let round = 1; round <= 4; round += 1) {
      watch(game)
      expect(game.steps).toHaveLength(round)
      for (const band of [...game.steps]) pressBand(game, band)
      expect(game.score).toBe(round)
    }
  })

  it('ends on a wrong band', () => {
    const game = createSequence(createRng(1))
    watch(game)
    expect(pressBand(game, (game.steps[0] + 1) % 4)).toBe('wrong')
    expect(game.phase).toBe('over')
  })

  it('ignores presses while it is showing the sequence', () => {
    const game = createSequence(createRng(1))
    expect(pressBand(game, 0)).toBe('ignored')
    expect(game.phase).toBe('show')
  })

  it('lights each band in turn, with a gap so repeats can be told apart', () => {
    const game = createSequence(createRng(1))
    game.steps = [2, 2]
    const seen: (number | null)[] = []
    for (let i = 0; i < 400 && game.phase === 'show'; i += 1) {
      stepSequence(game, 0.02)
      if (seen.at(-1) !== game.lit) seen.push(game.lit)
    }
    expect(seen.filter((lit) => lit === 2)).toHaveLength(2)
  })
})

describe('docking', () => {
  it('scores a centred ship and brings the next port', () => {
    const game = createDocking(createRng(2))
    game.x = game.y = game.vx = game.vy = 0
    game.distance = 0.01
    expect(stepDocking(game, 0.1, { x: 0, y: 0 }, createRng(3))).toBe('docked')
    expect(game.score).toBe(100)
    expect(game.approach).toBe(2)
    expect(game.distance).toBeGreaterThan(5)
  })

  it('counts a ship outside the port as a miss', () => {
    const game = createDocking(createRng(2))
    game.x = DOCK_RADIUS + 0.5
    game.vx = 0
    game.distance = 0.01
    expect(stepDocking(game, 0.1, { x: 0, y: 0 }, createRng(3))).toBe('missed')
    expect(game.score).toBe(0)
  })

  it('keeps drifting when the thrusters are off', () => {
    const game = createDocking(createRng(2))
    game.vx = 1
    const from = game.x
    stepDocking(game, 0.5, { x: 0, y: 0 }, createRng(3))
    expect(game.x).toBeCloseTo(from + 0.5)
  })

  it('can be flown to a good score, and ends after the last port', () => {
    const rng = createRng(9)
    const game = createDocking(rng)
    // Lean toward the port and brake against the drift, as a player learns to.
    for (let i = 0; i < 6000 && !game.over; i += 1) {
      const push = (at: number, v: number) => Math.max(-1, Math.min(1, -at * 1.5 - v * 1.8))
      stepDocking(game, 1 / 60, { x: push(game.x, game.vx), y: push(game.y, game.vy) }, rng)
    }
    expect(game.over).toBe(true)
    expect(medalFor('docking', game.score)).toBe(3)
  })
})

describe('medals and bests', () => {
  beforeEach(() => {
    const saved = new Map<string, string>()
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => saved.get(key) ?? null,
      setItem: (key: string, value: string) => void saved.set(key, value),
    })
  })

  it('gives a better medal at each mark', () => {
    for (const { id, marks } of Object.values(DRILLS)) {
      expect(medalFor(id, marks[0] - 1)).toBe(0)
      expect(marks.map((mark) => medalFor(id, mark))).toEqual([1, 2, 3])
    }
  })

  it('remembers only a better score', () => {
    expect(saveBest('range', 120)).toBe(true)
    expect(saveBest('range', 80)).toBe(false)
    expect(loadBests().range).toBe(120)
    expect(loadBests().hoops).toBe(0)
  })

  it('starts from zero when the saved scores are damaged', () => {
    localStorage.setItem('orbrunner-drills', '{"range":"lots"')
    expect(loadBests().range).toBe(0)
  })
})
