import { useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { AdditiveBlending, DoubleSide, type Group } from 'three'
import { useGameStore } from '../game/store'
import type { BlackHole } from '../game/blackholes'

/**
 * One black hole rendered as three layered meshes:
 *   1. Event horizon — a pure black, unlit sphere that swallows all light.
 *   2. Accretion disk — a flat orange-red ring, additive and rotating, the
 *      superheated matter spiralling in.
 *   3. Gravitational lensing glow — a dark purple additive sphere slightly
 *      larger than the event horizon, faking the bent-light halo around it.
 *
 * Positions are static (read from the store); only the accretion disks animate,
 * spinning in place each frame.
 */
function BlackHoleMesh({ blackHole }: { blackHole: BlackHole }) {
  // The disk group holds both rings so they spin together. Tilted around X so
  // it reads as a disk seen at an angle rather than a flat pancake.
  const diskRef = useRef<Group>(null)
  const tilt = Math.PI * 0.42

  useFrame((_, delta) => {
    const disk = diskRef.current
    if (!disk) return
    // Spin in the disk's own plane (Z, after the tilt is applied on the parent).
    disk.rotation.z += delta * 0.6
  })

  return (
    <group position={blackHole.position}>
      {/* 1. Event horizon: pure black, unlit, opaque. */}
      <mesh>
        <sphereGeometry args={[blackHole.radius, 32, 16]} />
        <meshBasicMaterial color="#000000" toneMapped={false} />
      </mesh>

      {/* 3. Gravitational lensing glow: dark purple additive sphere just
          larger than the event horizon, faking the bent-light halo. */}
      <mesh scale={1.25}>
        <sphereGeometry args={[blackHole.radius, 32, 16]} />
        <meshBasicMaterial
          color="#2a0040"
          transparent
          opacity={0.55}
          blending={AdditiveBlending}
          depthWrite={false}
          side={DoubleSide}
          toneMapped={false}
        />
      </mesh>

      {/* 2. Accretion disk: a flat orange-red ring, additive, rotating.
          The group is tilted; the inner ref spins around Z each frame. */}
      <group rotation={[tilt, 0, 0]}>
        <group ref={diskRef}>
          <mesh>
            <ringGeometry args={[blackHole.radius * 1.3, blackHole.radius * 3, 96]} />
            <meshBasicMaterial
              color="#ff4a1a"
              side={DoubleSide}
              transparent
              opacity={0.7}
              blending={AdditiveBlending}
              depthWrite={false}
              toneMapped={false}
            />
          </mesh>

          {/* Inner, brighter band of the disk for depth. */}
          <mesh>
            <ringGeometry args={[blackHole.radius * 1.3, blackHole.radius * 1.8, 96]} />
            <meshBasicMaterial
              color="#ffaa33"
              side={DoubleSide}
              transparent
              opacity={0.9}
              blending={AdditiveBlending}
              depthWrite={false}
              toneMapped={false}
            />
          </mesh>
        </group>
      </group>
    </group>
  )
}

/**
 * Renders every black hole in the game store. The list is read once and is
 * expected to be stable for the lifetime of a run, so each hole is keyed by id.
 */
export function BlackHoles() {
  const blackHoles = useGameStore((state) => state.blackHoles)
  return (
    <group>
      {blackHoles.map((bh: BlackHole) => (
        <BlackHoleMesh key={bh.id} blackHole={bh} />
      ))}
    </group>
  )
}
