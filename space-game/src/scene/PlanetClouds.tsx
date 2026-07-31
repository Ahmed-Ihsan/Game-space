import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { CanvasTexture, Group, type Texture } from 'three'
import { useGameStore } from '../game/store'
import type { Planet } from '../game/planets'

/**
 * Procedural cloud textures: soft white blobs painted onto a transparent
 * canvas, generated per planet seed and cached so the hot loop only reads.
 * The texture is equirectangular so it wraps cleanly around the cloud sphere.
 */

// Mulberry32 — same family as the sim rng, so clouds are deterministic per seed.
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

const cloudTextureCache = new Map<number, Texture>()

function cloudTexture(seed: number): Texture {
  const existing = cloudTextureCache.get(seed)
  if (existing) return existing

  const width = 512
  const height = 256
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')!
  ctx.clearRect(0, 0, width, height)
  const rng = seededRng(seed)

  // Large soft cloud bands: wide low-opacity horizontal streaks for a banding
  // feel that reads as weather systems from a distance.
  const bandCount = 6 + Math.floor(rng() * 4)
  for (let i = 0; i < bandCount; i += 1) {
    const y = rng() * height
    const bandHeight = 20 + rng() * 50
    const grad = ctx.createLinearGradient(0, y - bandHeight / 2, 0, y + bandHeight / 2)
    grad.addColorStop(0, 'rgba(255,255,255,0)')
    grad.addColorStop(0.5, `rgba(255,255,255,${0.05 + rng() * 0.08})`)
    grad.addColorStop(1, 'rgba(255,255,255,0)')
    ctx.fillStyle = grad
    ctx.fillRect(0, y - bandHeight / 2, width, bandHeight)
  }

  // Soft white blobs: radial gradients with a bright core fading to transparent.
  // Clustered so clouds form patches rather than a uniform haze.
  const clusterCount = 14 + Math.floor(rng() * 8)
  for (let c = 0; c < clusterCount; c += 1) {
    const cx = rng() * width
    const cy = height * 0.15 + rng() * height * 0.7
    const blobs = 4 + Math.floor(rng() * 6)
    for (let b = 0; b < blobs; b += 1) {
      const x = cx + (rng() - 0.5) * 80
      const y = cy + (rng() - 0.5) * 40
      const r = 12 + rng() * 36
      const grad = ctx.createRadialGradient(x, y, 0, x, y, r)
      const alpha = 0.25 + rng() * 0.45
      grad.addColorStop(0, `rgba(255,255,255,${alpha})`)
      grad.addColorStop(0.5, `rgba(255,255,255,${alpha * 0.5})`)
      grad.addColorStop(1, 'rgba(255,255,255,0)')
      ctx.fillStyle = grad
      ctx.beginPath()
      ctx.arc(x, y, r, 0, Math.PI * 2)
      ctx.fill()
    }
  }

  // A few small wispy curls for fine detail.
  for (let i = 0; i < 60; i += 1) {
    const x = rng() * width
    const y = rng() * height
    const r = 3 + rng() * 10
    const grad = ctx.createRadialGradient(x, y, 0, x, y, r)
    grad.addColorStop(0, `rgba(255,255,255,${0.15 + rng() * 0.25})`)
    grad.addColorStop(1, 'rgba(255,255,255,0)')
    ctx.fillStyle = grad
    ctx.beginPath()
    ctx.arc(x, y, r, 0, Math.PI * 2)
    ctx.fill()
  }

  const texture = new CanvasTexture(canvas)
  texture.colorSpace = 'srgb'
  texture.anisotropy = 4
  cloudTextureCache.set(seed, texture)
  return texture
}

/**
 * One cloud sphere per rocky/gas planet. Lava is too hot to hold clouds and
 * ice is frozen solid, so neither gets a cloud layer. The cloud sphere sits
 * at 1.02x the planet radius and drifts slightly faster than the body, so the
 * weather reads as an independent atmospheric shell rather than painted-on.
 */
function CloudShell({ planet }: { planet: Planet }) {
  const group = useRef<Group>(null)

  const texture = useMemo(() => cloudTexture(planet.seed), [planet.seed])

  useFrame((_, delta) => {
    const g = group.current
    if (!g) return
    if (planet.destroyed) {
      // Match the body's destruction shrink so clouds fade out with the planet.
      const current = g.scale.x
      const next = current + (0 - current) * Math.min(1, delta * 2)
      g.scale.setScalar(next)
      return
    }
    // Ease scale back to 1 in case the planet was restored (defensive).
    const current = g.scale.x
    const next = current + (1 - current) * Math.min(1, delta * 4)
    g.scale.setScalar(next)
    // Drift ~1.4x faster than the body, around the same spin axis.
    g.rotation.x += planet.axis.x * planet.spin * 1.4 * delta
    g.rotation.y += planet.axis.y * planet.spin * 1.4 * delta
  })

  return (
    <group position={planet.position}>
      <group ref={group}>
        <mesh scale={1.02}>
          <sphereGeometry args={[planet.radius, 48, 24]} />
          <meshStandardMaterial
            map={texture}
            transparent
            opacity={0.3}
            depthWrite={false}
            roughness={1}
            metalness={0}
            toneMapped={false}
          />
        </mesh>
      </group>
    </group>
  )
}

/**
 * Renders drifting cloud shells over every rocky and gas planet. Planet count
 * is small, so individual meshes are fine and keep the per-planet spin simple.
 */
export function PlanetClouds() {
  const planets = useGameStore((state) => state.planets)
  const clouds = useMemo(
    () => planets.filter((p) => p.kind === 'rocky' || p.kind === 'gas'),
    [planets],
  )
  return (
    <>
      {clouds.map((planet) => (
        <CloudShell key={planet.id} planet={planet} />
      ))}
    </>
  )
}
