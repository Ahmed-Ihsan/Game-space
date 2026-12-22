import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import {
  AdditiveBlending,
  BufferGeometry,
  Float32BufferAttribute,
  Points,
  ShaderMaterial,
} from 'three'
import { useGameStore } from '../game/store'
import { createRng } from '../game/rng'
import type { PlanetKind } from '../game/planets'
import { planetHasRings, planetRingColor } from './planetTexture'

/** Number of particles per ring system. */
const RING_PARTICLE_COUNT = 2000

/**
 * Vertex shader sizes points in pixels and scales by view distance so distant
 * rings stay visible without swamping the foreground.
 */
const ringVertex = /* glsl */ `
  attribute float aSize;
  uniform float uScale;
  void main() {
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    // Capped, or grains passing close by swell up and white out the view.
    gl_PointSize = aSize * min(uScale / -mvPosition.z, 3.0);
    gl_Position = projectionMatrix * mvPosition;
  }
`

/** Fragment shader draws soft round points with the ring colour. */
const ringFragment = /* glsl */ `
  uniform vec3 uColor;
  void main() {
    vec2 uv = gl_PointCoord - 0.5;
    float d = length(uv);
    if (d > 0.5) discard;
    float alpha = smoothstep(0.5, 0.1, d);
    gl_FragColor = vec4(uColor, alpha * 0.8);
  }
`

/** Parse a #rrggbb hex string into normalized [r, g, b] floats. */
function hexToRgb(hex: string): [number, number, number] {
  return [
    parseInt(hex.slice(1, 3), 16) / 255,
    parseInt(hex.slice(3, 5), 16) / 255,
    parseInt(hex.slice(5, 7), 16) / 255,
  ]
}

interface RingSystem {
  /** Index into the planets array, used as the React key. */
  planetId: number
  /** Whether the owning planet is destroyed (skips rendering). */
  destroyed: boolean
  /** Planet world position. */
  position: [number, number, number]
  kind: PlanetKind
  /** Base angles for each particle, advanced each frame. */
  angles: Float32Array
  /** Orbital radii for each particle. */
  radii: Float32Array
  /** Vertical jitter so the disk has a little thickness. */
  jitter: Float32Array
  /** Per-pixel point sizes (1-3). */
  sizes: Float32Array
  /** Initial positions, written into the buffer attribute. */
  positions: Float32Array
  /** Ring colour as normalized rgb for the shader uniform. */
  color: [number, number, number]
}

/**
 * Particle-based ring systems for gas/ice giants, replacing the flat ring
 * geometry in Planets.tsx. Each ring is ~2000 points distributed in a thin
 * disk, slowly rotating around the planet on a tilted plane. Static particle
 * layout is precomputed in useMemo; only the rotation angle advances in
 * useFrame, which rewrites the position buffer in place.
 */
export function PlanetRings() {
  const planets = useGameStore((state) => state.planets)

  const systems = useMemo<RingSystem[]>(() => {
    const out: RingSystem[] = []
    for (const p of planets) {
      if (!planetHasRings(p.kind)) continue
      const rng = createRng(p.seed ^ 0x72696e67)
      const inner = p.radius * 1.4
      const outer = p.radius * 2.2
      const angles = new Float32Array(RING_PARTICLE_COUNT)
      const radii = new Float32Array(RING_PARTICLE_COUNT)
      const jitter = new Float32Array(RING_PARTICLE_COUNT)
      const sizes = new Float32Array(RING_PARTICLE_COUNT)
      const positions = new Float32Array(RING_PARTICLE_COUNT * 3)
      for (let i = 0; i < RING_PARTICLE_COUNT; i += 1) {
        const angle = rng() * Math.PI * 2
        // Square-root sampling for uniform area density across the disk.
        const radius = inner + (outer - inner) * Math.sqrt(rng())
        const y = (rng() - 0.5) * 1.0 // ±0.5 vertical jitter
        angles[i] = angle
        radii[i] = radius
        jitter[i] = y
        sizes[i] = 1 + rng() * 2 // 1-3 pixels
        positions[i * 3] = Math.cos(angle) * radius
        positions[i * 3 + 1] = y
        positions[i * 3 + 2] = Math.sin(angle) * radius
      }
      out.push({
        planetId: p.id,
        destroyed: p.destroyed,
        position: [p.position.x, p.position.y, p.position.z],
        kind: p.kind,
        angles,
        radii,
        jitter,
        sizes,
        positions,
        color: hexToRgb(planetRingColor(p.kind)),
      })
    }
    return out
  }, [planets])

  return (
    <>
      {systems.map((sys) => (
        <PlanetRing key={sys.planetId} system={sys} />
      ))}
    </>
  )
}

/**
 * A single planet's ring. Kept as its own component so each Points object owns
 * its geometry, material, and useFrame subscription cleanly.
 */
function PlanetRing({ system }: { system: RingSystem }) {
  const points = useRef<Points>(null!)
  const geometry = useMemo(() => {
    const geo = new BufferGeometry()
    geo.setAttribute('position', new Float32BufferAttribute(system.positions, 3))
    geo.setAttribute('aSize', new Float32BufferAttribute(system.sizes, 1))
    return geo
  }, [system])

  const material = useMemo(
    () =>
      new ShaderMaterial({
        vertexShader: ringVertex,
        fragmentShader: ringFragment,
        uniforms: {
          uColor: { value: system.color },
          // Tuned so point sizes read as ~1-3px across the world depth.
          uScale: { value: 600 },
        },
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
      }),
    [system],
  )

  useFrame(({ clock }) => {
    if (system.destroyed) return
    const geo = points.current.geometry as BufferGeometry
    const attr = geo.attributes.position as Float32BufferAttribute
    const arr = attr.array as Float32Array
    const rotation = clock.elapsedTime * 0.05
    const cos = Math.cos(rotation)
    const sin = Math.sin(rotation)
    for (let i = 0; i < RING_PARTICLE_COUNT; i += 1) {
      const a = system.angles[i]
      const r = system.radii[i]
      // Rotate the base angle by the global rotation.
      const x = (Math.cos(a) * cos - Math.sin(a) * sin) * r
      const z = (Math.cos(a) * sin + Math.sin(a) * cos) * r
      arr[i * 3] = x
      arr[i * 3 + 1] = system.jitter[i]
      arr[i * 3 + 2] = z
    }
    attr.needsUpdate = true
  })

  if (system.destroyed) return null

  // ~75 degree tilt around X, with a slight roll around Z for variety.
  return (
    <points
      ref={points}
      geometry={geometry}
      material={material}
      position={system.position}
      rotation={[Math.PI * 0.42, 0, Math.PI * 0.1]}
      frustumCulled={false}
    />
  )
}
