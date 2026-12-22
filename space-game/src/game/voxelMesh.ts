import { OPAQUE, PATCH, PATCHES, type SurfaceWorld } from './surfaceWorld'
import { CHUNK_SIZE, TYPE_INDEX, WORLD_HEIGHT, type BlockType } from './voxelTypes'
import type { Landform } from './worlds/landform'

/**
 * Turns blocks into triangles. Neighbouring faces that look the same are drawn
 * as one, and faces nobody can see are left out, so a whole planet costs less
 * than a small part of it would block by block.
 */

/** Twelve bytes per corner. The shader looks colours up by block type. */
export interface MeshData {
  /** x, y, z, and which way the face points (see `FACE_NORMALS`). */
  position: Int16Array
  /**
   * Block type, corner shade 0-3 plus four times which corner it is (or 16 for
   * none), daylight 0-15, glow 0-15.
   */
  surface: Uint8Array
  index: Uint16Array | Uint32Array
  /** Lowest and highest corner, for culling. */
  low: number
  high: number
}

export const FACE_NORMALS = [
  [1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1],
] as const

const WATER = TYPE_INDEX.water
const DAYLIGHT = 15
/** Under this the edge of the world is always hidden by the land beyond it. */
const EDGE_FLOOR = 11

const STRIDE = [WORLD_HEIGHT * CHUNK_SIZE, CHUNK_SIZE, 1] as const
const SIZE = [CHUNK_SIZE, WORLD_HEIGHT, CHUNK_SIZE] as const

/** Grows as needed and is reused, so rebuilding a patch leaves no garbage behind. */
class Quads {
  private position = new Int16Array(4096)
  private surface = new Uint8Array(4096)
  private index = new Uint32Array(6144)
  private corners = 0
  private indices = 0
  private low = Infinity
  private high = -Infinity

  reset(): void {
    this.corners = this.indices = 0
    this.low = Infinity
    this.high = -Infinity
  }

  corner(x: number, y: number, z: number, face: number, type: number, look: number, which = 4): void {
    const at = this.corners * 4
    if (at + 4 > this.position.length) {
      this.position = grow(this.position, new Int16Array(this.position.length * 2))
      this.surface = grow(this.surface, new Uint8Array(this.surface.length * 2))
    }
    this.position[at] = x
    this.position[at + 1] = y
    this.position[at + 2] = z
    this.position[at + 3] = face
    this.surface[at] = type
    this.surface[at + 1] = (look >> 8) + which * 4
    this.surface[at + 2] = (look >> 4) & 15
    this.surface[at + 3] = look & 15
    this.low = Math.min(this.low, y)
    this.high = Math.max(this.high, y)
    this.corners += 1
  }

  /** Joins the last four corners. `turned` cuts the square along its other diagonal. */
  close(turned: boolean): void {
    if (this.indices + 6 > this.index.length) this.index = grow(this.index, new Uint32Array(this.index.length * 2))
    const first = this.corners - 4
    const order = turned ? [1, 2, 3, 1, 3, 0] : [0, 1, 2, 0, 2, 3]
    for (const i of order) this.index[this.indices++] = first + i
  }

  take(): MeshData | null {
    if (this.corners === 0) return null
    const index = this.index.subarray(0, this.indices)
    return {
      position: this.position.slice(0, this.corners * 4),
      surface: this.surface.slice(0, this.corners * 4),
      index: this.corners > 65535 ? index.slice() : Uint16Array.from(index),
      low: this.low,
      high: this.high,
    }
  }
}

function grow<T extends Int16Array | Uint8Array | Uint32Array>(from: T, to: T): T {
  to.set(from as never)
  return to
}

const solid = new Quads()
const liquid = new Quads()

/** Key of the face at each spot in the slice being merged; 0 is no face. */
const mask = new Float64Array(PATCH * WORLD_HEIGHT)
/** Shade and light at the four corners of the face at each spot. */
const looks = new Uint16Array(PATCH * WORLD_HEIGHT * 4)

export interface PatchMesh {
  solid: MeshData | null
  /** Water is see-through, so it is drawn after everything else. */
  water: MeshData | null
}

/** Builds one patch. Patches are numbered by row: `x * PATCHES + z`. */
export function meshPatch(world: SurfaceWorld, patch: number): PatchMesh {
  solid.reset()
  liquid.reset()
  const from = [Math.floor(patch / PATCHES) * PATCH, 0, (patch % PATCHES) * PATCH]
  const to = [from[0] + PATCH, topOf(world, from), from[2] + PATCH]
  for (let face = 0; face < 6; face += 1) meshFace(world, face, from, to)
  return { solid: solid.take(), water: liquid.take() }
}

function topOf({ blocks }: SurfaceWorld, from: readonly number[]): number {
  for (let y = WORLD_HEIGHT - 1; y > 0; y -= 1) {
    for (let x = from[0]; x < from[0] + PATCH; x += 1) {
      const row = x * STRIDE[0] + y * STRIDE[1] + from[2]
      for (let i = 0; i < PATCH; i += 1) if (blocks[row + i] !== 0) return y + 1
    }
  }
  return 1
}

function meshFace(world: SurfaceWorld, face: number, from: readonly number[], to: readonly number[]): void {
  const { blocks, open } = world
  const axis = face >> 1
  const forward = (face & 1) === 0
  const uAxis = axis === 0 ? 2 : 0
  const vAxis = axis === 1 ? 2 : 1
  const width = to[uAxis] - from[uAxis]
  const height = to[vAxis] - from[vAxis]
  const step = forward ? STRIDE[axis] : -STRIDE[axis]
  const edge = forward ? SIZE[axis] - 1 : 0
  // The corners run anticlockwise seen from outside, whichever way it faces.
  const flip = (axis === 2) !== forward

  for (let s = from[axis]; s < to[axis]; s += 1) {
    let any = false
    for (let v = 0; v < height; v += 1) {
      for (let u = 0; u < width; u += 1) {
        const at = v * width + u
        const cu = from[uAxis] + u
        const cv = from[vAxis] + v
        const cell = s * STRIDE[axis] + cu * STRIDE[uAxis] + cv * STRIDE[vAxis]
        const type = blocks[cell]
        mask[at] = 0
        if (type === 0) continue
        if (s === edge) {
          if (axis === 1 || cv < EDGE_FLOOR) continue
          looks.fill((3 << 8) | (DAYLIGHT << 4), at * 4, at * 4 + 4)
        } else {
          const front = cell + step
          if (open[front] === 0 || OPAQUE[blocks[front]] === 1) continue
          if (type === WATER && blocks[front] === WATER) continue
          lookAround(world, front, uAxis, vAxis, cu, cv, at * 4)
        }
        const o = at * 4
        mask[at] = type + 64 * (looks[o] + 1024 * (looks[o + 1] + 1024 * (looks[o + 2] + 1024 * looks[o + 3])))
        any = true
      }
    }
    if (any) mergeSlice(face, s + (forward ? 1 : 0), from, axis, uAxis, vAxis, width, height, flip)
  }
}

/** Draws every face in the mask, joining runs that match and are evenly lit. */
function mergeSlice(
  face: number, plane: number, from: readonly number[],
  axis: number, uAxis: number, vAxis: number, width: number, height: number, flip: boolean,
): void {
  const at3 = [0, 0, 0]
  for (let v = 0; v < height; v += 1) {
    for (let u = 0; u < width; ) {
      const at = v * width + u
      const key = mask[at]
      if (key === 0) {
        u += 1
        continue
      }
      const o = at * 4
      const [c0, c1, c2, c3] = [looks[o], looks[o + 1], looks[o + 2], looks[o + 3]]
      let w = 1
      if (c0 === c1 && c3 === c2) while (u + w < width && mask[at + w] === key) w += 1
      let h = 1
      if (c0 === c3 && c1 === c2) {
        while (v + h < height && rowMatches(at + h * width, w, key)) h += 1
      }
      for (let j = 0; j < h; j += 1) mask.fill(0, at + j * width, at + j * width + w)

      const type = key % 64
      const target = type === WATER ? liquid : solid
      const u0 = from[uAxis] + u
      const v0 = from[vAxis] + v
      const put = (du: number, dv: number, look: number) => {
        at3[axis] = plane
        at3[uAxis] = u0 + du
        at3[vAxis] = v0 + dv
        target.corner(at3[0], at3[1], at3[2], face, type, look, (du > 0 ? 1 : 0) + (dv > 0 ? 2 : 0))
      }
      put(0, 0, c0)
      if (flip) {
        put(0, h, c3)
        put(w, h, c2)
        put(w, 0, c1)
      } else {
        put(w, 0, c1)
        put(w, h, c2)
        put(0, h, c3)
      }
      // Cut between the brighter pair, or a dark corner smears across the square.
      target.close(brightness(c1) + brightness(c3) > brightness(c0) + brightness(c2))
      u += w
    }
  }
}

function rowMatches(at: number, width: number, key: number): boolean {
  for (let i = 0; i < width; i += 1) if (mask[at + i] !== key) return false
  return true
}

const brightness = (look: number) => (look >> 8) * 5 + ((look >> 4) & 15) + (look & 15)

/** Rounds daylight to every other step. The eye cannot tell, and far more faces match. */
const settle = (day: number) => (day > 13.4 ? DAYLIGHT : Math.round(day / 2) * 2)

/** Shade and light at each corner of a face, taken from the cells in front of it. */
function lookAround(
  { blocks, sky, glow }: SurfaceWorld, front: number,
  uAxis: number, vAxis: number, cu: number, cv: number, out: number,
): void {
  const su = STRIDE[uAxis]
  const sv = STRIDE[vAxis]
  for (let c = 0; c < 4; c += 1) {
    const right = c === 1 || c === 2
    const up = c >= 2
    const du = right ? (cu < SIZE[uAxis] - 1 ? su : 0) : cu > 0 ? -su : 0
    const dv = up ? (cv < SIZE[vAxis] - 1 ? sv : 0) : cv > 0 ? -sv : 0
    const a = OPAQUE[blocks[front + du]]
    const b = OPAQUE[blocks[front + dv]]
    const both = a === 1 && b === 1
    const d = both ? 1 : OPAQUE[blocks[front + du + dv]]
    let day = sky[front]
    let lamp = glow[front]
    let count = 1
    if (a === 0) { day += sky[front + du]; lamp += glow[front + du]; count += 1 }
    if (b === 0) { day += sky[front + dv]; lamp += glow[front + dv]; count += 1 }
    if (d === 0) { day += sky[front + du + dv]; lamp += glow[front + du + dv]; count += 1 }
    const shade = both ? 0 : 3 - a - b - d
    looks[out + c] = (shade << 8) | (settle(day / count) << 4) | Math.round(lamp / count)
  }
}

/**
 * The land outside the walkable square, in coarse blocks, up to `reach` away.
 * It follows the same landform, so mesas and ridges run on to the horizon.
 */
export function meshFarLand(land: Landform, reach: number): MeshData | null {
  solid.reset()
  const near = Math.min(reach, 64)
  ring(land, 4, 0, near)
  if (reach > near) ring(land, 8, near, reach)
  return solid.take()
}

const PLAIN_LOOK = (3 << 8) | (DAYLIGHT << 4)

/** Covers the square band from `inner` to `outer` blocks past the world's edge. */
function ring(land: Landform, size: number, inner: number, outer: number): void {
  const lo = -outer
  const hi = CHUNK_SIZE + outer
  const count = (hi - lo) / size
  const heights = new Float32Array((count + 2) ** 2)
  const at = (i: number, k: number) => (i + 1) * (count + 2) + k + 1
  const mid = (i: number) => lo + i * size + size / 2
  const covered = (i: number, k: number) => {
    const x = mid(i)
    const z = mid(k)
    return x > -inner && x < CHUNK_SIZE + inner && z > -inner && z < CHUNK_SIZE + inner
  }
  for (let i = -1; i <= count; i += 1) {
    for (let k = -1; k <= count; k += 1) {
      const h = Math.max(land.height(mid(i), mid(k)), land.level + 1)
      // Reach down behind the finer land it meets, so no gap shows between them.
      heights[at(i, k)] = covered(i, k) ? h - 5 : h
    }
  }

  for (let i = 0; i < count; i += 1) {
    for (let k = 0; k < count; k += 1) {
      if (covered(i, k)) continue
      const x = lo + i * size
      const z = lo + k * size
      const ground = land.height(mid(i), mid(k))
      const h = heights[at(i, k)]
      const type = (y: number): BlockType => (y >= ground ? land.liquid : land.block(mid(i), y, mid(k), ground))
      quad(2, TYPE_INDEX[type(h - 1)], [x, h, z], [x, h, z + size], [x + size, h, z + size], [x + size, h, z])
      const sides = [
        [0, heights[at(i + 1, k)], x + size, z + size, x + size, z],
        [1, heights[at(i - 1, k)], x, z, x, z + size],
        [4, heights[at(i, k + 1)], x, z + size, x + size, z + size],
        [5, heights[at(i, k - 1)], x + size, z, x, z],
      ]
      for (const [face, floor, ax, az, bx, bz] of sides) {
        // One strip per layer of rock, so the strata show from far away.
        for (let top = h; top > floor; ) {
          const block = type(top - 1)
          let bottom = top - 1
          while (bottom > floor && type(bottom - 1) === block) bottom -= 1
          quad(face, TYPE_INDEX[block], [ax, bottom, az], [bx, bottom, bz], [bx, top, bz], [ax, top, az])
          top = bottom
        }
      }
    }
  }
}

function quad(face: number, type: number, ...corners: number[][]): void {
  for (const [x, y, z] of corners) solid.corner(x, y, z, face, type, PLAIN_LOOK)
  solid.close(false)
}
