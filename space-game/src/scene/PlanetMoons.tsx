import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { Group, Mesh } from 'three'
import { useGameStore } from '../game/store'
import { createRng } from '../game/rng'

/**
 * Per-moon precomputed parameters. The orbit is a circle on a tilted plane
 * centred on the planet; only the angle advances each frame.
 */
interface MoonParams {
  /** Moon sphere radius in world units. */
  radius: number
  /** Distance from the planet centre to the moon. */
  orbitDistance: number
  /** Orbital angular speed in rad/s. */
  orbitSpeed: number
  /** Starting angle so moons do not all line up. */
  phaseOffset: number
  /** Tilt of the orbital plane around the X axis. */
  tiltX: number
  /** Tilt of the orbital plane around the Z axis. */
  tiltZ: number
}

interface PlanetMoons {
  /** Index into the planets array, used as the React key. */
  planetId: number
  /** Whether the owning planet is destroyed (skips rendering). */
  destroyed: boolean
  /** Planet world position. */
  position: [number, number, number]
  moons: MoonParams[]
}

/**
 * Small rocky moons orbiting planets that have them. Each planet gets 0-3
 * moons determined deterministically from its seed (gas/ice giants are more
 * likely to carry moons). Moons orbit on individually tilted planes and are
 * animated with useFrame; static parameters are precomputed in useMemo.
 */
export function PlanetMoons() {
  const planets = useGameStore((state) => state.planets)

  // Precompute every moon's static parameters, keyed on the planets array.
  const data = useMemo<PlanetMoons[]>(
    () =>
      planets.map((p) => {
        // Base count from the seed: 0, 1, or 2. Gas/ice giants get a bonus
        // moon so they are more likely to host a system, capping at 3.
        let count = p.seed % 3
        if (p.kind === 'gas' || p.kind === 'ice') count = Math.min(3, count + 1)

        const rng = createRng(p.seed ^ 0x6d6f6f6e)
        const moons: MoonParams[] = []
        for (let i = 0; i < count; i += 1) {
          const radiusFactor = 0.08 + rng() * 0.12 // 0.08-0.2
          const orbitFactor = 2 + rng() * 2 // 2-4
          moons.push({
            radius: p.radius * radiusFactor,
            orbitDistance: p.radius * orbitFactor,
            // Slow, varied orbital speeds. Inner moons orbit faster.
            orbitSpeed: (0.15 + rng() * 0.35) / orbitFactor,
            phaseOffset: rng() * Math.PI * 2,
            tiltX: (rng() - 0.5) * Math.PI * 0.5,
            tiltZ: (rng() - 0.5) * Math.PI * 0.5,
          })
        }
        return {
          planetId: p.id,
          destroyed: p.destroyed,
          position: [p.position.x, p.position.y, p.position.z],
          moons,
        }
      }),
    [planets],
  )

  // One group per planet, holding its moon meshes. Indexed by planet position
  // in the array so refs stay stable across re-renders.
  const groups = useRef<(Group | null)[]>([])
  // Flat list of moon meshes so useFrame can advance them without re-mapping.
  const meshes = useRef<(Mesh | null)[]>([])

  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    let meshIndex = 0
    for (let i = 0; i < data.length; i += 1) {
      const entry = data[i]
      if (entry.destroyed) continue
      for (let m = 0; m < entry.moons.length; m += 1) {
        const moon = entry.moons[m]
        const mesh = meshes.current[meshIndex]
        meshIndex += 1
        if (!mesh) continue
        const angle = t * moon.orbitSpeed + moon.phaseOffset
        // Orbit on the XZ plane, then tilt the parent group handles the plane
        // orientation; here we just set the in-plane position.
        mesh.position.set(
          Math.cos(angle) * moon.orbitDistance,
          0,
          Math.sin(angle) * moon.orbitDistance,
        )
      }
    }
  })

  // Build the JSX, keeping a running mesh index that matches useFrame's walk.
  let meshIndex = 0
  return (
    <>
      {data.map((entry, i) => {
        if (entry.destroyed || entry.moons.length === 0) return null
        const moons = entry.moons
        const captured = moons.map(() => {
          const idx = meshIndex
          meshIndex += 1
          return idx
        })
        return (
          <group
            key={entry.planetId}
            position={entry.position}
            ref={(el) => {
              groups.current[i] = el
            }}
          >
            {moons.map((moon, m) => {
              const idx = captured[m]
              // Each moon orbits on its own tilted plane: nest a group whose
              // rotation encodes the tilt, and animate the mesh inside it.
              return (
                <group key={m} rotation={[moon.tiltX, 0, moon.tiltZ]}>
                  <mesh
                    ref={(el) => {
                      meshes.current[idx] = el
                    }}
                  >
                    <sphereGeometry args={[moon.radius, 12, 8]} />
                    <meshStandardMaterial
                      color="#9a9a9a"
                      roughness={1}
                      metalness={0}
                      flatShading
                    />
                  </mesh>
                </group>
              )
            })}
          </group>
        )
      })}
    </>
  )
}
