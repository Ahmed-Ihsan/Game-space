import { CanvasTexture, type Texture } from 'three'

let cached: Texture | null = null

/**
 * A soft round dot. Without it, `pointsMaterial` draws hard squares, which is
 * what stars, dust and orb halos would otherwise look like.
 */
export function dotTexture(size = 64): Texture {
  if (cached) return cached

  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const context = canvas.getContext('2d')!
  const half = size / 2
  const gradient = context.createRadialGradient(half, half, 0, half, half, half)
  gradient.addColorStop(0, 'rgba(255,255,255,1)')
  gradient.addColorStop(0.35, 'rgba(255,255,255,0.55)')
  gradient.addColorStop(1, 'rgba(255,255,255,0)')
  context.fillStyle = gradient
  context.fillRect(0, 0, size, size)

  cached = new CanvasTexture(canvas)
  return cached
}
