import { useMemo } from 'react'
import { AdditiveBlending, CanvasTexture, type Texture } from 'three'

interface Cloud {
  position: [number, number, number]
  scale: number
  color: string
  opacity: number
  texture: Texture
}

const COLORS = ['#7c3aed', '#2563eb', '#14b8a6', '#d946ef']

// Mulberry32, same family as the sim rng, so clouds are deterministic per seed.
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

/**
 * One soft radial-gradient cloud texture per colour. Transparent at the edges,
 * coloured at the centre, with a touch of noise so it reads as gas rather than a
 * flat disc. Cached so each colour is only painted once.
 */
const textureCache = new Map<string, Texture>()

function nebulaTexture(color: string): Texture {
  const existing = textureCache.get(color)
  if (existing) return existing

  const size = 256
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const ctx = canvas.getContext('2d')!
  const half = size / 2
  const rng = seededRng(color.charCodeAt(0) * 7919 + color.length)

  // Soft radial gradient: solid colour core fading to transparent at the rim.
  const gradient = ctx.createRadialGradient(half, half, 0, half, half, half)
  gradient.addColorStop(0, color)
  gradient.addColorStop(0.4, color)
  gradient.addColorStop(1, 'rgba(0,0,0,0)')
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, size, size)

  // Sprinkle noise blobs so the cloud has internal structure, not a smooth disc.
  ctx.globalCompositeOperation = 'lighter'
  for (let i = 0; i < 120; i += 1) {
    const angle = rng() * Math.PI * 2
    const dist = rng() * half * 0.85
    const x = half + Math.cos(angle) * dist
    const y = half + Math.sin(angle) * dist
    const r = 8 + rng() * 28
    const blob = ctx.createRadialGradient(x, y, 0, x, y, r)
    const alpha = 0.04 + rng() * 0.08
    blob.addColorStop(0, color)
    blob.addColorStop(1, 'rgba(0,0,0,0)')
    ctx.globalAlpha = alpha
    ctx.fillStyle = blob
    ctx.beginPath()
    ctx.arc(x, y, r, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.globalAlpha = 1
  ctx.globalCompositeOperation = 'source-over'

  const texture = new CanvasTexture(canvas)
  texture.colorSpace = 'srgb'
  textureCache.set(color, texture)
  return texture
}

/**
 * Large colourful gas clouds in the distance for atmosphere. Each cloud is a
 * camera-facing sprite with an additive radial-gradient texture, so they bloom
 * softly over the starfield without occluding it. Static positions, spread on a
 * shell 800-1200 units from the origin.
 */
export function Nebula() {
  const clouds = useMemo<Cloud[]>(() => {
    const rng = seededRng(0x9e6b1a)
    const count = 7
    const list: Cloud[] = []
    for (let i = 0; i < count; i += 1) {
      // Uniform direction via the inverse-cosine trick, so no clumping at poles.
      const theta = rng() * Math.PI * 2
      const phi = Math.acos(2 * rng() - 1)
      const radius = 800 + rng() * 400
      const position: [number, number, number] = [
        radius * Math.sin(phi) * Math.cos(theta),
        radius * Math.cos(phi),
        radius * Math.sin(phi) * Math.sin(theta),
      ]
      const scale = 200 + rng() * 200
      const color = COLORS[Math.floor(rng() * COLORS.length)]
      list.push({
        position,
        scale,
        color,
        opacity: 0.15 + rng() * 0.15,
        texture: nebulaTexture(color),
      })
    }
    return list
  }, [])

  return (
    <>
      {clouds.map((cloud, i) => (
        <sprite key={i} position={cloud.position} scale={[cloud.scale, cloud.scale, 1]}>
          <spriteMaterial
            map={cloud.texture}
            color={cloud.color}
            transparent
            opacity={cloud.opacity}
            blending={AdditiveBlending}
            depthWrite={false}
            fog={false}
            toneMapped={false}
          />
        </sprite>
      ))}
    </>
  )
}
