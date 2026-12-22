import { ALL_TYPES, CHUNK_SIZE, LIGHT_LEVELS, TYPE_INDEX, WORLD_HEIGHT, blockIndex, isTransparent, type BlockType } from './voxelTypes'

/** The world is drawn in square patches this many blocks wide. */
export const PATCH = 16
export const PATCHES = CHUNK_SIZE / PATCH

/** By block index: does it stop light and hide what is behind it? */
export const OPAQUE = Uint8Array.from(ALL_TYPES, (type) => (isTransparent(type) ? 0 : 1))
const EMITS = Uint8Array.from(ALL_TYPES, (type) => LIGHT_LEVELS[type] ?? 0)

const FULL = 15
const SX = WORLD_HEIGHT * CHUNK_SIZE
const SY = CHUNK_SIZE
const CELLS = CHUNK_SIZE * CHUNK_SIZE * WORLD_HEIGHT

/**
 * Cells waiting to pass their light on. A ring: it holds as many as there are
 * cells, which is a power of two, and the wave of light is always far smaller.
 */
const queue = new Int32Array(CELLS)
const RING = CELLS - 1

interface Span { x0: number; x1: number; z0: number; z1: number }
const EVERYWHERE: Span = { x0: 0, x1: CHUNK_SIZE - 1, z0: 0, z1: CHUNK_SIZE - 1 }

/** See the fields of the same names in `SurfaceWorld`. */
export type Light = Pick<SurfaceWorld, 'sky' | 'glow' | 'open'>

/**
 * A planet's blocks together with the light that falls on them.
 *
 * Light is worked out once, here, and again only around a block that changes.
 * Drawing then costs nothing extra: no shadow maps and no lamps, so a slow
 * phone gets the same light as a fast desktop.
 */
export class SurfaceWorld {
  readonly blocks: Uint8Array
  /** Daylight reaching each open cell, 0 to 15. */
  readonly sky: Uint8Array
  /** Light from lava, crystals and lanterns, 0 to 15. */
  readonly glow: Uint8Array
  /** 1 where the outside air reaches. Sealed caves are not drawn until opened. */
  readonly open: Uint8Array
  /** Patches whose look has changed since they were last drawn. */
  readonly stale = new Set<number>()
  /** How many blocks have been changed since landing first. */
  edits = 0
  /** One above the highest block. Over that there is only plain daylight. */
  private roof = 0

  /** Takes light worked out earlier for the same blocks, or works it out now. */
  constructor(blocks: Uint8Array, light?: Light) {
    this.blocks = blocks
    this.sky = light?.sky ?? new Uint8Array(CELLS)
    this.glow = light?.glow ?? new Uint8Array(CELLS)
    this.open = light?.open ?? new Uint8Array(CELLS)
    this.roof = this.findRoof()
    if (light) return
    this.light(EVERYWHERE)
    this.air()
  }

  private findRoof(): number {
    for (let y = WORLD_HEIGHT - 1; y > 0; y -= 1) {
      for (let x = 0; x < CHUNK_SIZE; x += 1) {
        const row = blockIndex(x, y, 0)
        for (let z = 0; z < CHUNK_SIZE; z += 1) if (this.blocks[row + z] !== 0) return Math.min(WORLD_HEIGHT - 1, y + 1)
      }
    }
    return 1
  }

  /** Changes a block, the light around it, and which patches must be redrawn. */
  set(x: number, y: number, z: number, type: BlockType): void {
    if (x < 0 || x >= CHUNK_SIZE || y < 0 || y >= WORLD_HEIGHT || z < 0 || z >= CHUNK_SIZE) return
    this.edits += 1
    const at = blockIndex(x, y, z)
    this.blocks[at] = TYPE_INDEX[type]
    this.roof = Math.max(this.roof, Math.min(WORLD_HEIGHT - 1, y + 1))
    this.touch(x, z)

    if (OPAQUE[this.blocks[at]]) this.open[at] = 0
    else if (y === WORLD_HEIGHT - 1 || this.besideOpen(x, y, z)) {
      this.open[at] = 1
      queue[0] = at
      this.flood(this.open, 1, EVERYWHERE, true)
    }

    // Light cannot reach further than its own strength.
    const span = {
      x0: Math.max(0, x - FULL), x1: Math.min(CHUNK_SIZE - 1, x + FULL),
      z0: Math.max(0, z - FULL), z1: Math.min(CHUNK_SIZE - 1, z + FULL),
    }
    const before = this.copyLight(span)
    this.light(span)
    this.markChanges(span, before)
  }

  private touch(x: number, z: number): void {
    // A face takes its light from the cells around it, so neighbours count too.
    for (const px of [x - 1, x + 1]) {
      for (const pz of [z - 1, z + 1]) {
        if (px < 0 || pz < 0 || px >= CHUNK_SIZE || pz >= CHUNK_SIZE) continue
        this.stale.add(Math.floor(px / PATCH) * PATCHES + Math.floor(pz / PATCH))
      }
    }
  }

  private besideOpen(x: number, y: number, z: number): boolean {
    const at = blockIndex(x, y, z)
    return (
      (x > 0 && this.open[at - SX] === 1) || (x < CHUNK_SIZE - 1 && this.open[at + SX] === 1) ||
      (y > 0 && this.open[at - SY] === 1) || this.open[at + SY] === 1 ||
      (z > 0 && this.open[at - 1] === 1) || (z < CHUNK_SIZE - 1 && this.open[at + 1] === 1)
    )
  }

  private copyLight({ x0, x1, z0, z1 }: Span): Uint8Array {
    const copy = new Uint8Array((x1 - x0 + 1) * WORLD_HEIGHT * (z1 - z0 + 1))
    let i = 0
    for (let x = x0; x <= x1; x += 1) {
      for (let y = 0; y < WORLD_HEIGHT; y += 1) {
        const row = blockIndex(x, y, 0)
        for (let z = z0; z <= z1; z += 1) copy[i++] = this.sky[row + z] * 16 + this.glow[row + z]
      }
    }
    return copy
  }

  private markChanges({ x0, x1, z0, z1 }: Span, before: Uint8Array): void {
    let i = 0
    for (let x = x0; x <= x1; x += 1) {
      for (let y = 0; y < WORLD_HEIGHT; y += 1) {
        const row = blockIndex(x, y, 0)
        for (let z = z0; z <= z1; z += 1) {
          if (before[i++] !== this.sky[row + z] * 16 + this.glow[row + z]) this.touch(x, z)
        }
      }
    }
  }

  /** Works out both kinds of light inside a span, from the sky, the lamps and its rim. */
  private light(span: Span): void {
    const { blocks, sky, glow } = this
    const { x0, x1, z0, z1 } = span
    for (let x = x0; x <= x1; x += 1) {
      for (let z = z0; z <= z1; z += 1) {
        let level = FULL
        for (let y = WORLD_HEIGHT - 1; y >= 0; y -= 1) {
          const at = blockIndex(x, y, z)
          const type = blocks[at]
          if (OPAQUE[type]) level = 0
          else if (type !== 0) level = Math.max(0, level - 2) // water
          sky[at] = level
          glow[at] = EMITS[type]
        }
      }
    }
    this.flood(sky, this.seed(sky, span), span)
    this.flood(glow, this.seed(glow, span), span)
  }

  /** Queues every cell that is brighter than something beside it. */
  private seed(field: Uint8Array, { x0, x1, z0, z1 }: Span): number {
    let tail = 0
    const push = (x: number, z: number) => {
      for (let y = 0; y <= this.roof; y += 1) {
        const at = blockIndex(x, y, z)
        const level = field[at] - 1
        if (level <= 0) continue
        if (
          (x > x0 && field[at - SX] < level) || (x < x1 && field[at + SX] < level) ||
          (z > z0 && field[at - 1] < level) || (z < z1 && field[at + 1] < level) ||
          (y > 0 && field[at - SY] < level) || (y < WORLD_HEIGHT - 1 && field[at + SY] < level)
        ) queue[tail++] = at
      }
    }
    const loX = Math.max(0, x0 - 1)
    const hiX = Math.min(CHUNK_SIZE - 1, x1 + 1)
    const loZ = Math.max(0, z0 - 1)
    const hiZ = Math.min(CHUNK_SIZE - 1, z1 + 1)
    for (let x = loX; x <= hiX; x += 1) for (let z = loZ; z <= hiZ; z += 1) push(x, z)
    return tail
  }

  /**
   * Spreads a field outwards from the first `tail` queued cells, one step
   * weaker each time, or at full strength when it is only marking open air.
   */
  private flood(field: Uint8Array, tail: number, { x0, x1, z0, z1 }: Span, mark = false): void {
    const { blocks } = this
    let head = 0
    while (head !== tail) {
      const at = queue[head & RING]
      head += 1
      const level = mark ? 1 : field[at] - 1
      if (level <= 0) continue
      const x = (at / SX) | 0
      const y = ((at / SY) | 0) % WORLD_HEIGHT
      const z = at % CHUNK_SIZE
      for (let d = 0; d < 6; d += 1) {
        let to: number
        if (d === 0) { if (x >= x1) continue; to = at + SX }
        else if (d === 1) { if (x <= x0) continue; to = at - SX }
        else if (d === 2) { if (y >= WORLD_HEIGHT - 1) continue; to = at + SY }
        else if (d === 3) { if (y <= 0) continue; to = at - SY }
        else if (d === 4) { if (z >= z1) continue; to = at + 1 }
        else { if (z <= z0) continue; to = at - 1 }
        if (field[to] >= level || OPAQUE[blocks[to]]) continue
        field[to] = level
        if (mark) this.touch((to / SX) | 0, to % CHUNK_SIZE)
        queue[tail & RING] = to
        tail += 1
      }
    }
  }

  /** Marks the outside air: everything under open sky, and wherever that leads. */
  private air(): void {
    const { blocks, open } = this
    for (let x = 0; x < CHUNK_SIZE; x += 1) {
      for (let z = 0; z < CHUNK_SIZE; z += 1) {
        for (let y = WORLD_HEIGHT - 1; y >= 0; y -= 1) {
          const at = blockIndex(x, y, z)
          if (OPAQUE[blocks[at]]) break
          open[at] = 1
        }
      }
    }
    // Start from the sealed side: there are far fewer cells under a roof than under the sky.
    let tail = 0
    for (let x = 0; x < CHUNK_SIZE; x += 1) {
      for (let y = 0; y <= this.roof; y += 1) {
        const row = blockIndex(x, y, 0)
        for (let z = 0; z < CHUNK_SIZE; z += 1) {
          const at = row + z
          if (open[at] === 1 || OPAQUE[blocks[at]] === 1 || !this.besideOpen(x, y, z)) continue
          open[at] = 1
          queue[tail++] = at
        }
      }
    }
    this.flood(open, tail, EVERYWHERE, true)
    this.stale.clear()
  }
}
