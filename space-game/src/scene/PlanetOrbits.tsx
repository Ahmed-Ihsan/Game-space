import { useMemo } from 'react'
import { AdditiveBlending, DoubleSide, TorusGeometry } from 'three'
import { useGameStore } from '../game/store'

/**
 * Draws concentric orbit rings around the sun (at the world origin) for each
 * planet. Since planets are now placed in proper orbital shells, each ring is
 * a clean circle in the XZ plane at the planet's orbital radius. Rings are
 * color-coded by planet type and use additive blending for a subtle glow.
 */
export function PlanetOrbits() {
  const planets = useGameStore((state) => state.planets)

  // Group planets by their orbital radius (rounded to nearest 10) so we draw
  // one ring per orbit shell, not one per planet.
  const orbits = useMemo(() => {
    const shellMap = new Map<number, { radius: number; color: string; destroyed: boolean }>()
    for (const p of planets) {
      // Orbital radius = distance from origin in the XZ plane.
      const orbitRadius = Math.round(Math.sqrt(p.position.x ** 2 + p.position.z ** 2) / 10) * 10
      if (orbitRadius < 10) continue
      const existing = shellMap.get(orbitRadius)
      // Only hide the ring if ALL planets on this orbit are destroyed.
      if (existing) {
        existing.destroyed = existing.destroyed && p.destroyed
      } else {
        shellMap.set(orbitRadius, {
          radius: orbitRadius,
          color: p.kind === 'ice' ? '#7dd3fc'
            : p.kind === 'gas' ? '#fbbf24'
            : p.kind === 'lava' ? '#f87171'
            : '#a78bfa',
          destroyed: p.destroyed,
        })
      }
    }
    return Array.from(shellMap.values()).sort((a, b) => a.radius - b.radius)
  }, [planets])

  // Precompute geometries — one torus per orbit shell.
  const geometries = useMemo(() => {
    return orbits.map((orbit) => {
      const tubeRadius = Math.max(0.5, orbit.radius * 0.0015)
      const geo = new TorusGeometry(orbit.radius, tubeRadius, 8, 128)
      // Torus default lies in the XY plane; rotate to lie flat in XZ.
      geo.rotateX(Math.PI / 2)
      return geo
    })
  }, [orbits])

  return (
    <>
      {orbits.map((orbit, i) =>
        !orbit.destroyed ? (
          <mesh key={i} geometry={geometries[i]}>
            <meshBasicMaterial
              color={orbit.color}
              transparent
              opacity={0.3}
              side={DoubleSide}
              blending={AdditiveBlending}
              depthWrite={false}
              toneMapped={false}
              fog={false}
            />
          </mesh>
        ) : null,
      )}
    </>
  )
}
