import { CanvasTexture, type Texture } from 'three'
import type { PlanetKind } from '../game/planets'

/**
 * Procedural equirectangular planet textures, drawn to a canvas and cached
 * per (kind, seed). Higher resolution than before with multi-octave noise
 * for more realistic surface detail.
 */

interface Palette {
  base: string
  bands: string[]
  spots: string[]
  glow: string
  /** Whether this planet type has a ring system. */
  hasRings: boolean
  /** Ring colour. */
  ringColor: string
}

const PALETTES: Record<PlanetKind, Palette> = {
  rocky: {
    base: '#6b5b4a',
    bands: ['#7d6a55', '#5a4a3c', '#8a7660', '#4a3d31'],
    spots: ['#3a2f25', '#9a8268', '#2a2218'],
    glow: '#b08968',
    hasRings: false,
    ringColor: '#8a7660',
  },
  gas: {
    base: '#c98a4b',
    bands: ['#e0a55c', '#a86a36', '#d99a52', '#b87a44', '#f0c47a', '#d4a04f'],
    spots: ['#8a5a2c', '#f5d8a8', '#e8b870'],
    glow: '#f0c47a',
    hasRings: true,
    ringColor: '#e0c89a',
  },
  ice: {
    base: '#a8c8d8',
    bands: ['#c0d8e8', '#88a8c0', '#d8e8f0', '#7090a8', '#b8d0e0'],
    spots: ['#ffffff', '#5878a0', '#a0c0d8'],
    glow: '#d8e8f0',
    hasRings: true,
    ringColor: '#c0d8e8',
  },
  lava: {
    base: '#2a1410',
    bands: ['#3a1c14', '#1e0c08', '#4a2018'],
    spots: ['#ff5a2a', '#ff8a3a', '#1a0a06', '#ff6a3a'],
    glow: '#ff5a2a',
    hasRings: false,
    ringColor: '#ff5a2a',
  },
}

// Mulberry32, same family as the sim rng, so textures are deterministic per seed.
function seededRng(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const cache = new Map<string, Texture>()

/** Simple value noise for more organic surface detail. */
function valueNoise(rng: () => number, width: number, height: number): Float32Array {
  const grid = new Float32Array(width * height)
  const cellSize = 8
  const cols = Math.ceil(width / cellSize) + 2
  const rows = Math.ceil(height / cellSize) + 2
  const seeds: number[] = []
  for (let i = 0; i < cols * rows; i += 1) seeds.push(rng())

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const gx = x / cellSize
      const gy = y / cellSize
      const x0 = Math.floor(gx)
      const y0 = Math.floor(gy)
      const fx = gx - x0
      const fy = gy - y0
      // Smoothstep interpolation.
      const sx = fx * fx * (3 - 2 * fx)
      const sy = fy * fy * (3 - 2 * fy)
      const i00 = seeds[y0 * cols + x0]
      const i10 = seeds[y0 * cols + x0 + 1]
      const i01 = seeds[(y0 + 1) * cols + x0]
      const i11 = seeds[(y0 + 1) * cols + x0 + 1]
      const a = i00 + (i10 - i00) * sx
      const b = i01 + (i11 - i01) * sx
      grid[y * width + x] = a + (b - a) * sy
    }
  }
  return grid
}

export function planetTexture(kind: PlanetKind, seed: number): Texture {
  const key = `${kind}:${seed}`
  const existing = cache.get(key)
  if (existing) return existing

  const width = 512
  const height = 256
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')!
  const palette = PALETTES[kind]
  const rng = seededRng(seed)

  // Generate noise field for organic detail.
  const noise = valueNoise(rng, width, height)

  // Base fill.
  ctx.fillStyle = palette.base
  ctx.fillRect(0, 0, width, height)

  if (kind === 'gas') {
    // Horizontal bands with wavy edges and turbulence.
    let y = 0
    while (y < height) {
      const bandHeight = 8 + rng() * 20
      ctx.fillStyle = palette.bands[Math.floor(rng() * palette.bands.length)]
      ctx.beginPath()
      ctx.moveTo(0, y)
      for (let x = 0; x <= width; x += 4) {
        const turbulence = Math.sin(x * 0.03 + rng() * 6) * 5 + (noise[Math.floor(y) * width + x] - 0.5) * 8
        ctx.lineTo(x, y + turbulence)
      }
      ctx.lineTo(width, y + bandHeight)
      ctx.lineTo(0, y + bandHeight)
      ctx.closePath()
      ctx.fill()
      y += bandHeight
    }
    // Great spot (storm) for gas giants.
    if (rng() > 0.5) {
      const sx = width * (0.2 + rng() * 0.6)
      const sy = height * (0.3 + rng() * 0.4)
      const sr = 15 + rng() * 25
      const grad = ctx.createRadialGradient(sx, sy, 0, sx, sy, sr)
      grad.addColorStop(0, palette.spots[1] || '#f5d8a8')
      grad.addColorStop(0.6, palette.spots[0] || '#8a5a2c')
      grad.addColorStop(1, 'rgba(0,0,0,0)')
      ctx.fillStyle = grad
      ctx.beginPath()
      ctx.ellipse(sx, sy, sr * 1.5, sr * 0.8, rng() * Math.PI, 0, Math.PI * 2)
      ctx.fill()
    }
  } else if (kind === 'lava') {
    // Lava cracks: glowing lines over dark rock.
    const crackCount = 30
    for (let i = 0; i < crackCount; i += 1) {
      ctx.strokeStyle = palette.spots[Math.floor(rng() * 2)]
      ctx.lineWidth = 1 + rng() * 3
      ctx.globalAlpha = 0.7 + rng() * 0.3
      ctx.beginPath()
      let cx = rng() * width
      let cy = rng() * height
      ctx.moveTo(cx, cy)
      const segments = 3 + Math.floor(rng() * 5)
      for (let s = 0; s < segments; s += 1) {
        cx += (rng() - 0.5) * 60
        cy += (rng() - 0.5) * 40
        ctx.lineTo(cx, cy)
      }
      ctx.stroke()
    }
    // Glowing lava pools.
    for (let i = 0; i < 40; i += 1) {
      const x = rng() * width
      const y = rng() * height
      const r = 3 + rng() * 12
      const grad = ctx.createRadialGradient(x, y, 0, x, y, r)
      grad.addColorStop(0, '#ff8a3a')
      grad.addColorStop(0.5, '#ff5a2a')
      grad.addColorStop(1, 'rgba(255,90,42,0)')
      ctx.fillStyle = grad
      ctx.globalAlpha = 0.8
      ctx.beginPath()
      ctx.arc(x, y, r, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.globalAlpha = 1
  } else {
    // Rocky/ice: craters and patches with noise-based shading.
    const blotchCount = 200
    for (let i = 0; i < blotchCount; i += 1) {
      const x = rng() * width
      const y = rng() * height
      const r = 2 + rng() * 18
      ctx.fillStyle = palette.spots[Math.floor(rng() * palette.spots.length)]
      ctx.globalAlpha = 0.3 + rng() * 0.4
      ctx.beginPath()
      ctx.arc(x, y, r, 0, Math.PI * 2)
      ctx.fill()
    }
    // Crater rims (lighter ring on rocky, darker on ice).
    for (let i = 0; i < 40; i += 1) {
      const x = rng() * width
      const y = rng() * height
      const r = 4 + rng() * 12
      ctx.strokeStyle = kind === 'ice' ? 'rgba(255,255,255,0.3)' : 'rgba(154,130,104,0.4)'
      ctx.lineWidth = 1.5
      ctx.globalAlpha = 0.6
      ctx.beginPath()
      ctx.arc(x, y, r, 0, Math.PI * 2)
      ctx.stroke()
    }
    ctx.globalAlpha = 1
  }

  // Noise-based shading overlay for surface relief.
  const imageData = ctx.getImageData(0, 0, width, height)
  const data = imageData.data
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const n = noise[y * width + x]
      const shade = (n - 0.5) * 40
      const idx = (y * width + x) * 4
      data[idx] = Math.max(0, Math.min(255, data[idx] + shade))
      data[idx + 1] = Math.max(0, Math.min(255, data[idx + 1] + shade))
      data[idx + 2] = Math.max(0, Math.min(255, data[idx + 2] + shade))
    }
  }
  ctx.putImageData(imageData, 0, 0)

  // Polar darkening for roundness.
  const gradient = ctx.createLinearGradient(0, 0, 0, height)
  gradient.addColorStop(0, 'rgba(0,0,0,0.4)')
  gradient.addColorStop(0.15, 'rgba(0,0,0,0.1)')
  gradient.addColorStop(0.5, 'rgba(0,0,0,0)')
  gradient.addColorStop(0.85, 'rgba(0,0,0,0.1)')
  gradient.addColorStop(1, 'rgba(0,0,0,0.4)')
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, width, height)

  // Specular highlight (subtle, top-left).
  const spec = ctx.createRadialGradient(width * 0.3, height * 0.3, 0, width * 0.3, height * 0.3, width * 0.4)
  spec.addColorStop(0, 'rgba(255,255,255,0.08)')
  spec.addColorStop(1, 'rgba(255,255,255,0)')
  ctx.fillStyle = spec
  ctx.fillRect(0, 0, width, height)

  const texture = new CanvasTexture(canvas)
  texture.colorSpace = 'srgb'
  texture.anisotropy = 4
  cache.set(key, texture)
  return texture
}

/** Atmosphere tint per kind, used by the glow shell. */
export function planetGlowColor(kind: PlanetKind): string {
  return PALETTES[kind].glow
}

/** Whether this planet kind has a ring system. */
export function planetHasRings(kind: PlanetKind): boolean {
  return PALETTES[kind].hasRings
}

/** Ring colour for a planet kind. */
export function planetRingColor(kind: PlanetKind): string {
  return PALETTES[kind].ringColor
}
