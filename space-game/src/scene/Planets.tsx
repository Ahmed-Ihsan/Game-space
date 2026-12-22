import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import {
  AdditiveBlending, BackSide, Group, ShaderMaterial, type Mesh, type MeshStandardMaterial, type SphereGeometry,
} from 'three'
import type { Planet } from '../game/planets'
import { useGameStore } from '../game/store'
import { planetGlowColor, planetTexture } from './planetTexture'

/**
 * Fresnel atmosphere shader: glow is strongest at the rim (edge) and
 * transparent at the centre, producing a realistic atmospheric halo.
 */
const atmosphereVertex = /* glsl */ `
  varying vec3 vNormal;
  varying vec3 vViewDir;
  void main() {
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    vNormal = normalize(normalMatrix * normal);
    vViewDir = normalize(-mvPosition.xyz);
    gl_Position = projectionMatrix * mvPosition;
  }
`

const atmosphereFragment = /* glsl */ `
  uniform vec3 glowColor;
  uniform float intensity;
  varying vec3 vNormal;
  varying vec3 vViewDir;
  void main() {
    float fresnel = pow(1.0 - abs(dot(vNormal, vViewDir)), 2.5);
    gl_FragColor = vec4(glowColor, fresnel * intensity);
  }
`

/** Lava always glows. Damage reddens any planet, and destruction flashes. */
function glowIntensity(planet: Planet): number {
  const damage = 1 - planet.hp / planet.maxHp
  return planet.kind === 'lava' ? 0.6 + damage * 0.8 : damage * 1.5 + (planet.destroyed ? 3 : 0)
}

/**
 * One mesh per planet with a procedural texture, a fresnel atmosphere
 * shader for the rim glow, and optional ring systems for gas/ice giants.
 * Planets are static in the world; only their spin updates per frame.
 */
export function Planets() {
  const planets = useGameStore((state) => state.planets)
  const groups = useRef<(Group | null)[]>([])

  // Precompute per-planet textures so the hot loop only reads them.
  const textures = useMemo(
    () =>
      planets.map((p) => ({
        map: planetTexture(p.kind, p.seed),
        glow: planetGlowColor(p.kind),
      })),
    [planets],
  )

  // Precompute atmosphere materials (shared per kind for cache efficiency).
  const atmosphereMaterials = useMemo(() => {
    const kinds = ['rocky', 'gas', 'ice', 'lava'] as const
    const map = new Map<string, ShaderMaterial>()
    for (const kind of kinds) {
      const glow = planetGlowColor(kind)
      map.set(kind, new ShaderMaterial({
        vertexShader: atmosphereVertex,
        fragmentShader: atmosphereFragment,
        uniforms: {
          glowColor: { value: [parseInt(glow.slice(1, 3), 16) / 255, parseInt(glow.slice(3, 5), 16) / 255, parseInt(glow.slice(5, 7), 16) / 255] },
          intensity: { value: 1.2 },
        },
        transparent: true,
        side: BackSide,
        blending: AdditiveBlending,
        depthWrite: false,
      }))
    }
    return map
  }, [])

  useFrame((_, delta) => {
    for (let i = 0; i < planets.length; i += 1) {
      const group = groups.current[i]
      if (!group) continue
      const p = planets[i]
      // Damage builds up between renders, so it glows from here.
      const { material } = group.children[0] as Mesh<SphereGeometry, MeshStandardMaterial>
      material.emissiveIntensity = glowIntensity(p)
      if (p.destroyed) {
        // Destruction sequence: spin wildly and shrink faster.
        group.rotation.x += delta * 3
        group.rotation.y += delta * 4
        group.rotation.z += delta * 2
        const currentScale = group.scale.x
        const newScale = currentScale + (0 - currentScale) * Math.min(1, delta * 2)
        group.scale.setScalar(newScale)
      } else {
        const currentScale = group.scale.x
        const newScale = currentScale + (1 - currentScale) * Math.min(1, delta * 4)
        group.scale.setScalar(newScale)
        group.rotation.x += p.axis.x * p.spin * delta
        group.rotation.y += p.axis.y * p.spin * delta
      }
    }
  })

  return (
    <>
      {planets.map((planet, i) => {
        const { map, glow } = textures[i]
        const isLava = planet.kind === 'lava'
        const atmMat = atmosphereMaterials.get(planet.kind)
        return (
          <group key={planet.id} position={planet.position}>
            <group ref={(el) => {
              groups.current[i] = el
            }}>
              {/* Body. 48x24 segments for smoother silhouettes at distance. */}
              <mesh>
                <sphereGeometry args={[planet.radius, 48, 24]} />
                <meshStandardMaterial
                  map={map}
                  roughness={isLava ? 0.85 : 0.95}
                  metalness={0.0}
                  emissive={isLava ? glow : '#ff3a1a'}
                  emissiveIntensity={glowIntensity(planet)}
                  flatShading={false}
                />
              </mesh>

              {/* Fresnel atmosphere: realistic rim glow via shader. */}
              <mesh scale={1.15} material={atmMat}>
                <sphereGeometry args={[planet.radius, 32, 16]} />
              </mesh>

              {/* Outer haze layer for depth. */}
              <mesh scale={1.3}>
                <sphereGeometry args={[planet.radius, 16, 8]} />
                <meshBasicMaterial
                  color={glow}
                  side={BackSide}
                  transparent
                  opacity={0.06}
                  blending={AdditiveBlending}
                  depthWrite={false}
                  toneMapped={false}
                />
              </mesh>

              {/* Rings are now rendered by PlanetRings.tsx with particle systems. */}

              {/* Planet shield: visible bubble when shieldHp > 0. */}
              {planet.shieldHp > 0 && (
                <mesh scale={1.12}>
                  <sphereGeometry args={[planet.radius, 16, 8]} />
                  <meshBasicMaterial
                    color="#38bdf8"
                    transparent
                    opacity={0.15}
                    wireframe
                    toneMapped={false}
                    depthWrite={false}
                  />
                </mesh>
              )}
            </group>
          </group>
        )
      })}
    </>
  )
}
