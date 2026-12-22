/** Seeded noise for world generation. Plain integer hashing, so it is identical on every device. */

export const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v)
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t

/** 0 at `from`, 1 at `to`, eased between. `from` may be the larger of the two. */
export function ease(from: number, to: number, v: number): number {
  const t = clamp01((v - from) / (to - from))
  return t * t * (3 - 2 * t)
}

/** A number in [0, 1) for a pair of integers. */
export function hash(x: number, z: number, salt: number): number {
  let h = Math.imul(x, 374761393) ^ Math.imul(z, 668265263) ^ Math.imul(salt, 1442695041)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  h = Math.imul(h ^ (h >>> 16), 1911520717)
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296
}

/** Smooth value noise in [0, 1) with features one unit wide. */
export function noise(x: number, z: number, salt: number): number {
  const ix = Math.floor(x)
  const iz = Math.floor(z)
  const fx = x - ix
  const fz = z - iz
  const sx = fx * fx * (3 - 2 * fx)
  const sz = fz * fz * (3 - 2 * fz)
  return lerp(
    lerp(hash(ix, iz, salt), hash(ix + 1, iz, salt), sx),
    lerp(hash(ix, iz + 1, salt), hash(ix + 1, iz + 1, salt), sx),
    sz,
  )
}

/** Several octaves of `noise`, still in [0, 1). */
export function fbm(x: number, z: number, salt: number, octaves: number): number {
  let sum = 0
  let weight = 1
  let total = 0
  for (let o = 0; o < octaves; o += 1) {
    sum += noise(x, z, salt + o) * weight
    total += weight
    weight *= 0.5
    x *= 2.03
    z *= 2.03
  }
  return sum / total
}

export interface Cell {
  /** Distance to the border shared with the neighbouring cell: 0 on the crack. */
  edge: number
  /** The cell's centre. */
  x: number
  z: number
  /** A number in [0, 1) shared by the whole cell. */
  id: number
}

/**
 * The basalt-column cell that contains a point. Cells sit on a staggered grid
 * and are nudged off it, which gives mostly six-sided plates.
 */
export function cellAt(x: number, z: number, size: number, salt: number): Cell {
  const row = Math.floor(z / size)
  let near = Infinity
  let next = Infinity
  let cx = 0
  let cz = 0
  let id = 0
  for (let r = row - 1; r <= row + 1; r += 1) {
    const shift = r & 1 ? 0.5 : 0
    const col = Math.floor(x / size - shift)
    for (let c = col - 1; c <= col + 1; c += 1) {
      const px = (c + shift + 0.3 + hash(c, r, salt) * 0.4) * size
      const pz = (r + 0.3 + hash(c, r, salt + 1) * 0.4) * size
      const d = Math.hypot(x - px, z - pz)
      if (d < near) {
        next = near
        near = d
        cx = px
        cz = pz
        id = hash(c, r, salt + 2)
      } else if (d < next) next = d
    }
  }
  return { edge: (next - near) / 2, x: cx, z: cz, id }
}
