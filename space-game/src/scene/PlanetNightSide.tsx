import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import {
  CanvasTexture,
  Group,
  ShaderMaterial,
  Vector3,
  type Texture,
} from 'three'
import { useGameStore } from '../game/store'
import type { Planet } from '../game/planets'
import { SUN_POSITION as SUN_POS } from './sunConstants'

// The sun sits at this fixed world position (see sunConstants.ts). Planets are
// static too, so the planet->sun direction is constant per planet and only
// needs to be computed once.
const SUN_POSITION = new Vector3(SUN_POS[0], SUN_POS[1], SUN_POS[2])

/**
 * City-lights texture: a black background dotted with small yellow-white
 * lights clustered into city patterns, generated per planet seed and cached.
 * Equirectangular so it wraps the night-side sphere cleanly.
 */

// Mulberry32 — deterministic per seed, same family as the sim rng.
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

const cityLightsCache = new Map<number, Texture>()

function cityLightsTexture(seed: number): Texture {
  const existing = cityLightsCache.get(seed)
  if (existing) return existing

  const width = 512
  const height = 256
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#000000'
  ctx.fillRect(0, 0, width, height)
  const rng = seededRng(seed)

  // City clusters: pick a handful of metropolitan centres, then scatter
  // individual lights around each so cities read as glowing constellations
  // rather than a uniform sprinkle.
  const clusterCount = 18 + Math.floor(rng() * 12)
  for (let c = 0; c < clusterCount; c += 1) {
    const cx = rng() * width
    const cy = height * 0.1 + rng() * height * 0.8
    const density = 30 + Math.floor(rng() * 60)
    const spread = 10 + rng() * 30
    for (let i = 0; i < density; i += 1) {
      // Gaussian-ish clustering toward the centre via summed uniforms.
      const dx = (rng() + rng() - 1) * spread
      const dy = (rng() + rng() - 1) * spread
      const x = cx + dx
      const y = cy + dy
      const r = 0.5 + rng() * 1.5
      // Warm yellow-white city light; a few pure-white for variety.
      const white = rng() > 0.8
      const alpha = 0.6 + rng() * 0.4
      ctx.fillStyle = white
        ? `rgba(255,255,235,${alpha})`
        : `rgba(255,224,150,${alpha})`
      ctx.beginPath()
      ctx.arc(x, y, r, 0, Math.PI * 2)
      ctx.fill()
    }
  }

  // A sparse scatter of isolated rural lights across the rest of the surface.
  for (let i = 0; i < 200; i += 1) {
    const x = rng() * width
    const y = rng() * height
    const r = 0.4 + rng() * 1
    ctx.fillStyle = `rgba(255,220,140,${0.4 + rng() * 0.4})`
    ctx.beginPath()
    ctx.arc(x, y, r, 0, Math.PI * 2)
    ctx.fill()
  }

  const texture = new CanvasTexture(canvas)
  texture.colorSpace = 'srgb'
  texture.anisotropy = 4
  cityLightsCache.set(seed, texture)
  return texture
}

/**
 * Night-side vertex shader: passes the local UV (so the city-lights texture
 * stays fixed to the surface as the planet spins) and the world-space normal
 * (so the dark-side mask is computed against the static sun direction).
 */
const nightVertex = /* glsl */ `
  varying vec3 vWorldNormal;
  varying vec2 vUv;
  void main() {
    vUv = uv;
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`

/**
 * Night-side fragment shader: samples the city-lights emissive texture and
 * only shows it where the surface faces away from the sun (dot < 0). The
 * terminator fades smoothly via smoothstep so lights ramp up rather than
 * popping on at the day/night boundary.
 */
const nightFragment = /* glsl */ `
  uniform vec3 uSunDir;
  uniform sampler2D uCityLights;
  varying vec3 vWorldNormal;
  varying vec2 vUv;
  void main() {
    vec3 lights = texture2D(uCityLights, vUv).rgb;
    float dotNL = dot(vWorldNormal, uSunDir);
    // 1 on the dark side, 0 on the lit side, smooth across the terminator.
    float night = smoothstep(0.05, -0.2, dotNL);
    vec3 emissive = lights * night;
    float alpha = night * max(max(lights.r, lights.g), lights.b);
    gl_FragColor = vec4(emissive, alpha);
  }
`

/**
 * One night-side shell per rocky planet: a sphere at 1.01x radius whose
 * custom shader reveals the city-lights texture only on the hemisphere
 * facing away from the sun. The shell spins with the planet so the lights
 * stay fixed to the surface while the dark side tracks the static sun.
 */
function NightSideShell({ planet }: { planet: Planet }) {
  const group = useRef<Group>(null)

  const texture = useMemo(() => cityLightsTexture(planet.seed), [planet.seed])

  // Sun direction in world space is constant (both sun and planet are static),
  // so compute it once and feed it to the shader as a uniform.
  const material = useMemo(() => {
    const sunDir = SUN_POSITION.clone().sub(planet.position).normalize()
    return new ShaderMaterial({
      vertexShader: nightVertex,
      fragmentShader: nightFragment,
      uniforms: {
        uSunDir: { value: sunDir },
        uCityLights: { value: texture },
      },
      transparent: true,
      depthWrite: false,
      toneMapped: false,
    })
  }, [planet.position, texture])

  useFrame((_, delta) => {
    const g = group.current
    if (!g) return
    if (planet.destroyed) {
      // Shrink out with the body during the destruction sequence.
      const current = g.scale.x
      const next = current + (0 - current) * Math.min(1, delta * 2)
      g.scale.setScalar(next)
      return
    }
    const current = g.scale.x
    const next = current + (1 - current) * Math.min(1, delta * 4)
    g.scale.setScalar(next)
    // Spin with the planet body so city lights stay glued to the surface.
    g.rotation.x += planet.axis.x * planet.spin * delta
    g.rotation.y += planet.axis.y * planet.spin * delta
  })

  return (
    <group position={planet.position}>
      <group ref={group}>
        <mesh scale={1.01} material={material}>
          <sphereGeometry args={[planet.radius, 48, 24]} />
        </mesh>
      </group>
    </group>
  )
}

/**
 * Renders city lights on the night side of every rocky planet. Rocky worlds
 * only — gas giants have no surface to host cities, lava is molten, and ice
 * is frozen. The sun is static so its direction uniform is set once.
 */
export function PlanetNightSide() {
  const planets = useGameStore((state) => state.planets)
  const rockyPlanets = useMemo(
    () => planets.filter((p) => p.kind === 'rocky'),
    [planets],
  )
  return (
    <>
      {rockyPlanets.map((planet) => (
        <NightSideShell key={planet.id} planet={planet} />
      ))}
    </>
  )
}
