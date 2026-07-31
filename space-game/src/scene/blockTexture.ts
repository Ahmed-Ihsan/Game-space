import { CanvasTexture, NearestFilter, RepeatWrapping, type Texture } from 'three'
import { BLOCK_COLORS, type BlockType } from '../game/voxelWorld'

/**
 * Procedural 16x16 canvas textures for each voxel block type.
 *
 * Each texture starts from the block's base colour (BLOCK_COLORS) and adds
 * per-pixel brightness noise (±15%) for a natural, non-flat look. Certain
 * blocks get extra detail — grass has separate top/side/bottom faces, stone
 * gets cracks, wood gets bark lines, leaves get transparency holes, water gets
 * wave bands, lava gets bright spots, crystal gets highlights, sand gets dots,
 * snow gets a faint blue tint, ice gets crack lines, glowstone gets bright
 * emissive-looking spots.
 *
 * Textures are cached in a Map keyed by `${type}:${face}` and use nearest
 * filtering for a chunky pixelated Minecraft aesthetic.
 */

const TEX_SIZE = 16

/** Face identifier — grass is the only block that varies by face. */
export type BlockFace = 'top' | 'side' | 'bottom'

function hexToRgb(hex: string): [number, number, number] {
  const r = parseInt(hex.slice(1, 3), 16)
  const g = parseInt(hex.slice(3, 5), 16)
  const b = parseInt(hex.slice(5, 7), 16)
  return [r, g, b]
}

/** Clamp a channel to [0, 255]. */
function clamp8(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : v
}

/**
 * Fill a 16x16 ImageData with the base colour plus ±15% brightness noise.
 * Returns the imageData so callers can post-process specific patterns.
 */
function noisyBase(
  ctx: CanvasRenderingContext2D,
  base: [number, number, number],
  variance = 0.15,
): ImageData {
  const img = ctx.createImageData(TEX_SIZE, TEX_SIZE)
  const data = img.data
  for (let i = 0; i < TEX_SIZE * TEX_SIZE; i += 1) {
    // Random multiplier in [1 - variance, 1 + variance].
    const m = 1 + (Math.random() * 2 - 1) * variance
    const idx = i * 4
    data[idx] = clamp8(base[0] * m)
    data[idx + 1] = clamp8(base[1] * m)
    data[idx + 2] = clamp8(base[2] * m)
    data[idx + 3] = 255
  }
  ctx.putImageData(img, 0, 0)
  return img
}

/** Set a single pixel in an ImageData (no bounds checking). */
function setPixel(img: ImageData, x: number, y: number, r: number, g: number, b: number, a = 255) {
  const idx = (y * TEX_SIZE + x) * 4
  img.data[idx] = clamp8(r)
  img.data[idx + 1] = clamp8(g)
  img.data[idx + 2] = clamp8(b)
  img.data[idx + 3] = a
}

/** Blend two rgb colours by factor t (0 = a, 1 = b). */
function mix(a: [number, number, number], b: [number, number, number], t: number): [number, number, number] {
  return [
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
    a[2] + (b[2] - a[2]) * t,
  ]
}

function newCanvas(): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  const canvas = document.createElement('canvas')
  canvas.width = TEX_SIZE
  canvas.height = TEX_SIZE
  const ctx = canvas.getContext('2d')!
  return { canvas, ctx }
}

function finalize(canvas: HTMLCanvasElement): CanvasTexture {
  const tex = new CanvasTexture(canvas)
  tex.magFilter = NearestFilter
  tex.minFilter = NearestFilter
  tex.colorSpace = 'srgb'
  tex.needsUpdate = true
  return tex
}

/** Draw vertical bark lines over a wood base. */
function paintWood(ctx: CanvasRenderingContext2D, base: [number, number, number]) {
  const img = noisyBase(ctx, base, 0.1)
  // A few darker vertical grain lines.
  const lines = [2, 5, 9, 13]
  for (const lx of lines) {
    const shade = 0.6 + Math.random() * 0.15
    for (let y = 0; y < TEX_SIZE; y += 1) {
      setPixel(img, lx, y, base[0] * shade, base[1] * shade, base[2] * shade)
      // Wobble the line a touch.
      if (Math.random() < 0.3 && lx + 1 < TEX_SIZE) {
        setPixel(img, lx + 1, y, base[0] * shade, base[1] * shade, base[2] * shade)
      }
    }
  }
  ctx.putImageData(img, 0, 0)
}

/** Draw random cracks/dots over a stone base. */
function paintStone(ctx: CanvasRenderingContext2D, base: [number, number, number]) {
  const img = noisyBase(ctx, base, 0.12)
  // Dark crack dots.
  for (let i = 0; i < 14; i += 1) {
    const x = Math.floor(Math.random() * TEX_SIZE)
    const y = Math.floor(Math.random() * TEX_SIZE)
    const shade = 0.55 + Math.random() * 0.2
    setPixel(img, x, y, base[0] * shade, base[1] * shade, base[2] * shade)
  }
  // A couple of short crack lines.
  for (let c = 0; c < 2; c += 1) {
    let x = Math.floor(Math.random() * TEX_SIZE)
    let y = Math.floor(Math.random() * TEX_SIZE)
    const len = 3 + Math.floor(Math.random() * 4)
    const dx = Math.random() < 0.5 ? 1 : -1
    const shade = 0.5
    for (let s = 0; s < len; s += 1) {
      if (x >= 0 && x < TEX_SIZE && y >= 0 && y < TEX_SIZE) {
        setPixel(img, x, y, base[0] * shade, base[1] * shade, base[2] * shade)
      }
      x += dx
      if (Math.random() < 0.4) y += 1
    }
  }
  ctx.putImageData(img, 0, 0)
}

/** Green with transparency holes for leaves. */
function paintLeaves(ctx: CanvasRenderingContext2D, base: [number, number, number]) {
  const img = noisyBase(ctx, base, 0.18)
  // Punch a few transparent holes so you can see through the canopy.
  for (let i = 0; i < 10; i += 1) {
    const x = Math.floor(Math.random() * TEX_SIZE)
    const y = Math.floor(Math.random() * TEX_SIZE)
    setPixel(img, x, y, 0, 0, 0, 0)
    if (Math.random() < 0.4 && x + 1 < TEX_SIZE) setPixel(img, x + 1, y, 0, 0, 0, 0)
  }
  // A few brighter highlights for leaf variation.
  for (let i = 0; i < 6; i += 1) {
    const x = Math.floor(Math.random() * TEX_SIZE)
    const y = Math.floor(Math.random() * TEX_SIZE)
    setPixel(img, x, y, base[0] * 1.25, base[1] * 1.25, base[2] * 1.25)
  }
  ctx.putImageData(img, 0, 0)
}

/** Blue with horizontal wave bands, semi-transparent. */
function paintWater(ctx: CanvasRenderingContext2D, base: [number, number, number]) {
  const img = ctx.createImageData(TEX_SIZE, TEX_SIZE)
  for (let y = 0; y < TEX_SIZE; y += 1) {
    for (let x = 0; x < TEX_SIZE; x += 1) {
      // Wave-like brightness modulation along x.
      const wave = Math.sin((x + y * 0.5) * 0.9) * 0.12 + Math.sin(x * 0.4) * 0.06
      const m = 1 + wave + (Math.random() * 2 - 1) * 0.08
      setPixel(img, x, y, base[0] * m, base[1] * m, base[2] * m, 205)
    }
  }
  ctx.putImageData(img, 0, 0)
}

/** Red-orange with bright glowing spots. */
function paintLava(ctx: CanvasRenderingContext2D, base: [number, number, number]) {
  const img = noisyBase(ctx, base, 0.12)
  // Bright yellow-orange spots.
  for (let i = 0; i < 8; i += 1) {
    const x = Math.floor(Math.random() * TEX_SIZE)
    const y = Math.floor(Math.random() * TEX_SIZE)
    setPixel(img, x, y, 255, 200, 80)
    if (Math.random() < 0.5 && x + 1 < TEX_SIZE) setPixel(img, x + 1, y, 255, 170, 60)
  }
  // A few darker crust pixels.
  for (let i = 0; i < 6; i += 1) {
    const x = Math.floor(Math.random() * TEX_SIZE)
    const y = Math.floor(Math.random() * TEX_SIZE)
    setPixel(img, x, y, base[0] * 0.5, base[1] * 0.3, base[2] * 0.3)
  }
  ctx.putImageData(img, 0, 0)
}

/** Purple with bright crystalline highlights. */
function paintCrystal(ctx: CanvasRenderingContext2D, base: [number, number, number]) {
  const img = noisyBase(ctx, base, 0.15)
  // Bright facet highlights along a diagonal.
  for (let i = 0; i < TEX_SIZE; i += 1) {
    if (Math.random() < 0.5) {
      setPixel(img, i, i, Math.min(255, base[0] + 90), Math.min(255, base[1] + 90), Math.min(255, base[2] + 90))
    }
  }
  // A few sharp bright spots.
  for (let i = 0; i < 5; i += 1) {
    const x = Math.floor(Math.random() * TEX_SIZE)
    const y = Math.floor(Math.random() * TEX_SIZE)
    setPixel(img, x, y, 255, 255, 255)
  }
  ctx.putImageData(img, 0, 0)
}

/** Tan with small darker dots. */
function paintSand(ctx: CanvasRenderingContext2D, base: [number, number, number]) {
  const img = noisyBase(ctx, base, 0.08)
  for (let i = 0; i < 18; i += 1) {
    const x = Math.floor(Math.random() * TEX_SIZE)
    const y = Math.floor(Math.random() * TEX_SIZE)
    const shade = 0.8 + Math.random() * 0.1
    setPixel(img, x, y, base[0] * shade, base[1] * shade, base[2] * shade)
  }
  ctx.putImageData(img, 0, 0)
}

/** White with a slight blue tint. */
function paintSnow(ctx: CanvasRenderingContext2D, base: [number, number, number]) {
  // Shift the base towards blue very slightly.
  const tinted: [number, number, number] = [base[0], base[1], Math.min(255, base[2] + 12)]
  noisyBase(ctx, tinted, 0.06)
}

/** Light blue with crack lines. */
function paintIce(ctx: CanvasRenderingContext2D, base: [number, number, number]) {
  const img = noisyBase(ctx, base, 0.1)
  // A few crack lines.
  for (let c = 0; c < 3; c += 1) {
    let x = Math.floor(Math.random() * TEX_SIZE)
    let y = Math.floor(Math.random() * TEX_SIZE)
    const len = 4 + Math.floor(Math.random() * 5)
    const dx = Math.random() < 0.5 ? 1 : -1
    const dy = Math.random() < 0.5 ? 1 : -1
    for (let s = 0; s < len; s += 1) {
      if (x >= 0 && x < TEX_SIZE && y >= 0 && y < TEX_SIZE) {
        setPixel(img, x, y, base[0] * 1.3, base[1] * 1.3, base[2] * 1.3)
      }
      x += dx
      if (Math.random() < 0.5) y += dy
    }
  }
  ctx.putImageData(img, 0, 0)
}

/** Yellow with bright spots (emissive look comes from the material). */
function paintGlowstone(ctx: CanvasRenderingContext2D, base: [number, number, number]) {
  const img = noisyBase(ctx, base, 0.1)
  for (let i = 0; i < 10; i += 1) {
    const x = Math.floor(Math.random() * TEX_SIZE)
    const y = Math.floor(Math.random() * TEX_SIZE)
    setPixel(img, x, y, 255, 240, 160)
    if (Math.random() < 0.5 && x + 1 < TEX_SIZE) setPixel(img, x + 1, y, 255, 230, 140)
  }
  ctx.putImageData(img, 0, 0)
}

/**
 * Grass side: green top band blending into dirt below.
 * Grass top: pure green noise.
 * Grass bottom: dirt noise.
 */
function paintGrass(ctx: CanvasRenderingContext2D, face: BlockFace) {
  const grass = hexToRgb(BLOCK_COLORS.grass)
  const dirt = hexToRgb(BLOCK_COLORS.dirt)
  if (face === 'top') {
    noisyBase(ctx, grass, 0.15)
    return
  }
  if (face === 'bottom') {
    noisyBase(ctx, dirt, 0.15)
    return
  }
  // Side: top ~4 rows green, rest dirt, with a jagged transition.
  const img = ctx.createImageData(TEX_SIZE, TEX_SIZE)
  for (let x = 0; x < TEX_SIZE; x += 1) {
    const grassDepth = 3 + Math.floor(Math.random() * 3) // 3..5 rows of grass
    for (let y = 0; y < TEX_SIZE; y += 1) {
      const m = 1 + (Math.random() * 2 - 1) * 0.15
      let c: [number, number, number]
      if (y < grassDepth) {
        c = grass
      } else if (y === grassDepth) {
        // Blended transition row.
        c = mix(grass, dirt, 0.5)
      } else {
        c = dirt
      }
      setPixel(img, x, y, c[0] * m, c[1] * m, c[2] * m)
    }
  }
  ctx.putImageData(img, 0, 0)
}

/** Generate a single texture for a (type, face) pair. */
function generateTexture(type: BlockType, face: BlockFace): Texture {
  const { canvas, ctx } = newCanvas()
  const base = hexToRgb(BLOCK_COLORS[type])

  switch (type) {
    case 'grass':
      paintGrass(ctx, face)
      break
    case 'stone':
      paintStone(ctx, base)
      break
    case 'wood':
      paintWood(ctx, base)
      break
    case 'leaves':
      paintLeaves(ctx, base)
      break
    case 'water':
      paintWater(ctx, base)
      break
    case 'lava':
      paintLava(ctx, base)
      break
    case 'crystal':
      paintCrystal(ctx, base)
      break
    case 'sand':
      paintSand(ctx, base)
      break
    case 'snow':
      paintSnow(ctx, base)
      break
    case 'ice':
      paintIce(ctx, base)
      break
    case 'glowstone':
      paintGlowstone(ctx, base)
      break
    default:
      // dirt, frozen, cloud, gasrock, basalt, obsidian, plank, brick, etc.
      noisyBase(ctx, base, 0.15)
      break
  }

  const tex = finalize(canvas)

  // Water scrolls its v coordinate in useFrame for a flowing effect, so it
  // needs to wrap instead of clamping to the edge (which would smear).
  if (type === 'water') {
    tex.wrapS = RepeatWrapping
    tex.wrapT = RepeatWrapping
  }

  return tex
}

const cache = new Map<string, Texture>()

/**
 * Returns a cached 16x16 procedural texture for the given block type and face.
 * Grass is the only type that varies by face (top/side/bottom); every other
 * block uses the same texture on all faces.
 */
export function getBlockTexture(type: BlockType, face: BlockFace): Texture {
  const key = type === 'grass' ? `grass:${face}` : type
  const existing = cache.get(key)
  if (existing) return existing
  const tex = generateTexture(type, face)
  cache.set(key, tex)
  return tex
}
