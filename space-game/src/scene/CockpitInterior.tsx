import { useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { type Group } from 'three'
import { ship } from '../game/shipState'
import { getSkin } from '../game/progression'
import { useGameStore } from '../game/store'


/**
 * 3D cockpit interior rendered around the first-person camera.
 * A group of simple meshes — dashboard, canopy frame bars, and a glowing
 * HUD strip — that follow the ship's transform so they stay locked to
 * the pilot's view as the ship rolls and banks.
 *
 * Only mounted when viewMode === 'cockpit' (conditional in Scene.tsx).
 */
export function CockpitInterior() {
  const skin = getSkin(useGameStore((state) => state.skinId))
  const group = useRef<Group>(null!)

  useFrame(() => {
    group.current.position.copy(ship.position)
    group.current.quaternion.copy(ship.quaternion)
    group.current.rotateZ(ship.bank)
  })

  return (
    <group ref={group}>
      {/* Dashboard — a dark angled panel at the bottom of the view. */}
      <mesh position={[0, -0.45, -0.55]} rotation={[-0.35, 0, 0]}>
        <boxGeometry args={[1.4, 0.12, 0.5]} />
        <meshStandardMaterial color="#1a1f2e" metalness={0.6} roughness={0.5} flatShading />
      </mesh>

      {/* Dashboard edge accent strip (glowing). */}
      <mesh position={[0, -0.39, -0.78]} rotation={[-0.35, 0, 0]}>
        <boxGeometry args={[1.3, 0.02, 0.02]} />
        <meshBasicMaterial color={skin.engineColor} toneMapped={false} />
      </mesh>

      {/* HUD screen — a small emissive plane on the dashboard. */}
      <mesh position={[0, -0.38, -0.72]} rotation={[-0.35, 0, 0]}>
        <planeGeometry args={[0.9, 0.08]} />
        <meshBasicMaterial color={skin.accentColor} transparent opacity={0.35} toneMapped={false} />
      </mesh>

      {/* Canopy frame — top bar. */}
      <mesh position={[0, 0.5, -0.5]} rotation={[0.5, 0, 0]}>
        <boxGeometry args={[1.2, 0.06, 0.5]} />
        <meshStandardMaterial color="#2a3040" metalness={0.7} roughness={0.4} flatShading />
      </mesh>

      {/* Canopy frame — left side bar. */}
      <mesh position={[-0.6, 0.05, -0.5]} rotation={[0, 0.3, -0.2]}>
        <boxGeometry args={[0.06, 0.5, 0.5]} />
        <meshStandardMaterial color="#2a3040" metalness={0.7} roughness={0.4} flatShading />
      </mesh>

      {/* Canopy frame — right side bar. */}
      <mesh position={[0.6, 0.05, -0.5]} rotation={[0, -0.3, 0.2]}>
        <boxGeometry args={[0.06, 0.5, 0.5]} />
        <meshStandardMaterial color="#2a3040" metalness={0.7} roughness={0.4} flatShading />
      </mesh>

      {/* Canopy frame — bottom-left support. */}
      <mesh position={[-0.55, -0.35, -0.45]}>
        <boxGeometry args={[0.06, 0.06, 0.4]} />
        <meshStandardMaterial color="#2a3040" metalness={0.7} roughness={0.4} flatShading />
      </mesh>

      {/* Canopy frame — bottom-right support. */}
      <mesh position={[0.55, -0.35, -0.45]}>
        <boxGeometry args={[0.06, 0.06, 0.4]} />
        <meshStandardMaterial color="#2a3040" metalness={0.7} roughness={0.4} flatShading />
      </mesh>

      {/* Subtle interior light. */}
      <pointLight position={[0, 0.1, -0.3]} color={skin.engineColor} intensity={0.5} distance={3} decay={2} />
    </group>
  )
}
