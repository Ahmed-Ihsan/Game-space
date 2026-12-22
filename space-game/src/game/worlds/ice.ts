import { CHUNK_SIZE, SEA_LEVEL } from '../voxelTypes'
import { CEILING, scatter, type Brush } from './brush'
import { CENTRE, clearing, type Landform } from './landform'
import { cellAt, clamp01, ease, fbm, lerp, noise } from './noise'

const PLAIN = 18
/** The skeleton lies along the pilot's line of sight, from here to here. */
const TAIL = 15
const NECK = 50
const RIBS = 8
/** How far a breaking crest reaches past its foot. */
const CURL = 7

/** A sea that froze in mid-storm, and the leviathan that froze with it. */
export function iceLand(salt: number): Landform {
  const heading = noise(salt % 97, 0.5, 1) * Math.PI
  const dirX = Math.cos(heading)
  const dirZ = Math.sin(heading)

  const height = (x: number, z: number) => {
    const along = (x * dirX + z * dirZ) / 27 + fbm(x / 38, z / 38, salt, 2) * 1.6
    const phase = along - Math.floor(along)
    // A long climb and a sheer drop: the shape of a wave about to break.
    const wave = phase < 0.8 ? (phase / 0.8) ** 2.4 : 1 - ease(0.8, 0.93, phase)
    const storm = ease(0.36, 0.7, noise(x / 42, z / 42, salt + 10))
    const side = Math.abs(x - CENTRE)
    const ahead = CENTRE - z
    const nave = 1 - ease(24, 15, side) * ease(-10, 0, ahead) * ease(80, 62, ahead)
    const h = PLAIN + (fbm(x / 14, z / 14, salt + 20, 2) - 0.5) * 3 + wave * storm * 23 * nave
    return Math.floor(clearing(x, z, h, PLAIN))
  }

  return {
    level: SEA_LEVEL,
    liquid: 'water',
    height,
    block(x, y, z, h) {
      if (y < h - 6) return 'frozen'
      if (y === h - 1) {
        if (h <= PLAIN + 2 && noise(x / 24, z / 24, salt + 31) > 0.34 && cellAt(x, z, 17, salt + 30).edge < 0.5) return 'glowice'
        if (h > PLAIN + 7 || noise(x / 10, z / 10, salt + 32) > 0.44) return 'snow'
      }
      return 'ice'
    },
    build(brush) {
      curlCrests(brush, height, dirX, dirZ)
      layBones(brush)
      scatter(brush.rng, 13, (x, z) => {
        const inNave = Math.abs(x - CENTRE) < 19 && CENTRE - z > -8 && CENTRE - z < 62
        if (inNave || Math.hypot(x - CENTRE, z - CENTRE) < 12 || brush.rng() > 0.42) return
        spires(brush, x, z)
      })
    },
  }
}

/** Leans the tall crests forward, so each hangs over its own trough. */
function curlCrests(brush: Brush, height: (x: number, z: number) => number, dirX: number, dirZ: number): void {
  const pad = CURL + 1
  const width = CHUNK_SIZE + pad * 2
  const heights = new Uint8Array(width * width)
  for (let x = 0; x < width; x += 1) {
    for (let z = 0; z < width; z += 1) heights[x * width + z] = height(x - pad, z - pad)
  }
  for (let y = PLAIN + 4; y <= CEILING; y += 1) {
    const lean = Math.min(CURL, ((y - PLAIN - 3) / 13) ** 2 * 3)
    const sx = Math.round(dirX * lean)
    const sz = Math.round(dirZ * lean)
    for (let x = 0; x < CHUNK_SIZE; x += 1) {
      for (let z = 0; z < CHUNK_SIZE; z += 1) {
        const source = heights[(x - sx + pad) * width + (z - sz + pad)]
        if (y < source) brush.add(x, y, z, y === source - 1 ? 'snow' : 'ice')
      }
    }
  }
}

function layBones(brush: Brush): void {
  const x0 = CENTRE + 0.5
  for (let i = 0; i < RIBS; i += 1) {
    const t = i / (RIBS - 1)
    const z = CENTRE - lerp(TAIL, NECK, t)
    // Slight at the tail, broadest two thirds of the way up the body.
    const girth = Math.sin(Math.PI * (0.14 + t * 0.72)) ** 0.8
    const reach = 6 + girth * 8
    const tall = 6 + girth * 14
    const broken = i > 0 && i < RIBS - 1 && brush.rng() < 0.22
    for (const side of [-1, 1]) {
      const end = broken && side === 1 ? 0.45 : 1
      let last: number[] | null = null
      for (let s = 0; s <= 14; s += 1) {
        const u = (s / 14) * end
        const point = [
          x0 + side * reach * Math.sin(Math.PI * (0.22 + 0.63 * u)),
          PLAIN - 1 + tall * u ** 0.85,
          z - u * 3,
        ]
        if (last) brush.rod(last, point, 1.35 - u * 0.65, 1.3 - u * 0.65, 'bone')
        last = point
      }
    }
    // Vertebrae: low enough to walk over.
    brush.blob(x0, PLAIN - 0.4, z, 1.6, 1.3, 1.4, 'bone')
  }

  // The skull at the far end, horns raised and one light left burning inside.
  const z = CENTRE - NECK - 8
  brush.blob(x0, PLAIN + 4, z, 7, 6.5, 6.5, 'bone')
  brush.blob(x0, PLAIN + 2, z - 5, 4.5, 4, 6, 'bone')
  brush.blob(x0, PLAIN + 3.5, z + 3, 3.6, 4, 5, 'air')
  brush.blob(x0, PLAIN + 3.5, z - 1, 2, 2, 1.6, 'crystal')
  for (const side of [-1, 1]) {
    brush.blob(x0 + side * 5.6, PLAIN + 6, z - 1, 2.2, 1.9, 2.2, 'air')
    const horn = [[4, 9, 0], [9, 14, 1], [12.5, 20, 3], [11.5, 26, 6]]
    for (let s = 1; s < horn.length; s += 1) {
      const a = horn[s - 1]
      const b = horn[s]
      brush.rod(
        [x0 + side * a[0], PLAIN + a[1], z + a[2]],
        [x0 + side * b[0], PLAIN + b[1], z + b[2]],
        2.1 - s * 0.45, 1.65 - s * 0.45, 'bone',
      )
    }
  }
}

/** A clutch of crystal needles leaning out from one root. */
function spires(brush: Brush, x: number, z: number): void {
  const ground = brush.top(x, z)
  if (ground > PLAIN + 9) return
  const count = 2 + Math.floor(brush.rng() * 3)
  for (let i = 0; i < count; i += 1) {
    const angle = brush.rng() * Math.PI * 2
    const tall = i === 0 ? 8 + brush.rng() * 7 : 3 + brush.rng() * 5
    const lean = tall * (i === 0 ? 0.15 : 0.55)
    brush.rod(
      [x, ground - 1, z],
      [x + Math.cos(angle) * lean, ground + tall, z + Math.sin(angle) * lean],
      1 + clamp01(tall / 14) * 0.7, 0.55, 'crystal', true,
    )
  }
}
