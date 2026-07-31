import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import {
  AdditiveBlending,
  DoubleSide,
  Mesh,
  MeshBasicMaterial,
  Quaternion,
  RingGeometry,
  Vector3,
} from 'three'
import { useGameStore } from '../game/store'
import type { Planet } from '../game/planets'

const AURORA_COLOR = '#34d399'
// RingGeometry lies in the XY plane, so its default plane normal is +Z. We
// rotate that onto the planet's spin axis to make the ring ring the pole.
const AXIS_Z = new Vector3(0, 0, 1)

/**
 * Glowing polar auroras for ice planets. Two ring-shaped additive meshes sit
 * at the top and bottom poles, oriented perpendicular to the planet's spin
 * axis (so they ring the poles like real auroral ovals). They pulse and wave
 * with a sin-based animation on opacity and scale for a living, shimmering
 * look. Cyan-green (#34d399), additive, depthWrite false, toneMapped false.
 */
function AuroraPoles({ planet }: { planet: Planet }) {
  const topRef = useRef<Mesh>(null)
  const bottomRef = useRef<Mesh>(null)

  // Ring radius = planet.radius * 1.1, thickness = planet.radius * 0.15.
  const geometry = useMemo(
    () =>
      new RingGeometry(
        planet.radius * 1.1 - planet.radius * 0.075,
        planet.radius * 1.1 + planet.radius * 0.075,
        96,
      ),
    [planet.radius],
  )

  const topMat = useMemo(
    () =>
      new MeshBasicMaterial({
        color: AURORA_COLOR,
        side: DoubleSide,
        transparent: true,
        opacity: 0.5,
        blending: AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      }),
    [],
  )
  const bottomMat = useMemo(
    () =>
      new MeshBasicMaterial({
        color: AURORA_COLOR,
        side: DoubleSide,
        transparent: true,
        opacity: 0.5,
        blending: AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      }),
    [],
  )

  // Orient the rings so their plane normal aligns with the planet's spin axis,
  // and place them at the poles just above the surface along that axis.
  const { topPos, bottomPos, quaternion } = useMemo(() => {
    const axis = planet.axis.clone().normalize()
    const q = new Quaternion().setFromUnitVectors(AXIS_Z, axis)
    const top = axis.clone().multiplyScalar(planet.radius * 0.92)
    const bottom = axis.clone().multiplyScalar(-planet.radius * 0.92)
    return { topPos: top, bottomPos: bottom, quaternion: q }
  }, [planet.axis, planet.radius])

  useFrame((state) => {
    const t = state.clock.elapsedTime
    const top = topRef.current
    const bottom = bottomRef.current
    // Phase offset per planet (via seed) and between poles so the two ovals
    // shimmer out of sync, like real aurora.
    const phase = planet.seed * 0.001
    if (top) {
      const pulse = 0.5 + 0.35 * Math.sin(t * 1.8 + phase)
      const wave = 1 + 0.06 * Math.sin(t * 2.4 + phase * 3)
      topMat.opacity = pulse
      top.scale.setScalar(wave)
      top.visible = !planet.destroyed
    }
    if (bottom) {
      const pulse = 0.5 + 0.35 * Math.sin(t * 1.8 + phase + Math.PI)
      const wave = 1 + 0.06 * Math.sin(t * 2.4 + phase * 3 + Math.PI)
      bottomMat.opacity = pulse
      bottom.scale.setScalar(wave)
      bottom.visible = !planet.destroyed
    }
  })

  return (
    <group position={planet.position}>
      <mesh
        ref={topRef}
        geometry={geometry}
        material={topMat}
        position={topPos}
        quaternion={quaternion}
      />
      <mesh
        ref={bottomRef}
        geometry={geometry}
        material={bottomMat}
        position={bottomPos}
        quaternion={quaternion}
      />
    </group>
  )
}

/**
 * Renders polar auroras on every ice planet. Ice worlds only — the effect
 * represents solar-wind-charged particles funnelling along magnetic field
 * lines to the poles, which reads as aurora on cold frozen worlds.
 */
export function PlanetAurora() {
  const planets = useGameStore((state) => state.planets)
  const icePlanets = useMemo(
    () => planets.filter((p) => p.kind === 'ice'),
    [planets],
  )
  return (
    <>
      {icePlanets.map((planet) => (
        <AuroraPoles key={planet.id} planet={planet} />
      ))}
    </>
  )
}
