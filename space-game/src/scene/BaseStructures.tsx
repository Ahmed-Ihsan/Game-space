import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { BoxGeometry, CylinderGeometry, Group, Mesh } from 'three'
import { useGameStore } from '../game/store'
import { STRUCTURE_DEFS, type Structure } from '../game/base'
import type { SurfaceWorld } from '../game/surfaceWorld'
import { findPlots, type Plot } from '../game/worlds/plots'

// Low metalness throughout: with no surroundings to reflect, metal turns black.
// Shared geometries — created once, reused for all structures.
const boxGeo = new BoxGeometry(1, 1, 1)
const cylGeo = new CylinderGeometry(0.5, 0.5, 1, 12)
const thinCylGeo = new CylinderGeometry(0.3, 0.4, 1, 8)

/**
 * Renders 3D military structures on the planet surface when the player has
 * a base on the current planet. Each structure type has a distinct visual:
 * - Command: large hexagonal building with antenna
 * - Turret: rotating gun platform
 * - Shield: glowing dome on a pedestal
 * - Barracks: long rectangular building
 * - Reactor: cylindrical reactor core with cooling fins
 * - Hangar: wide arched building
 * - Radar: rotating dish on a tower
 * - Storage: stacked cargo containers
 */
export function BaseStructures({ world }: { world: SurfaceWorld }) {
  const bases = useGameStore((state) => state.bases)
  const surfaceMode = useGameStore((state) => state.surfaceMode)

  // Find the base on the planet the player is currently on.
  const base = surfaceMode.active
    ? bases.find((b) => b.planetId === surfaceMode.planetId)
    : null

  return base && <Settlement structures={base.structures} blocks={world.blocks} />
}

function Settlement({ structures, blocks }: { structures: Structure[]; blocks: Uint8Array }) {
  const plots = useMemo(() => findPlots(blocks, structures), [blocks, structures])
  return (
    <group>
      {/* The land is lit by its own shader; only these need real lamps. */}
      <ambientLight intensity={1.1} />
      <directionalLight position={[60, 90, 45]} intensity={1.6} />
      {structures.map((s, i) => (
        <StructureMesh key={s.id} structure={s} plot={plots[i]} />
      ))}
    </group>
  )
}

function StructureMesh({ structure, plot }: { structure: Structure; plot: Plot }) {
  const def = STRUCTURE_DEFS[structure.type]
  const ref = useRef<Group>(null)
  const turretRef = useRef<Mesh>(null)
  const radarRef = useRef<Mesh>(null)

  // Scale by level — bigger structures at higher levels.
  const scale = 1 + (structure.level - 1) * 0.3

  useFrame((_, delta) => {
    // Turret rotates to scan for enemies.
    if (structure.type === 'turret' && turretRef.current) {
      turretRef.current.rotation.y += delta * 0.8
    }
    // Radar dish rotates continuously.
    if (structure.type === 'radar' && radarRef.current) {
      radarRef.current.rotation.y += delta * 1.2
    }
  })

  const color = def.color

  return (
    <group ref={ref} position={[plot.x + 0.5, plot.y, plot.z + 0.5]} rotation={[0, structure.rotation, 0]}>
      {renderStructure(structure.type, scale, color, turretRef, radarRef)}
    </group>
  )
}

function renderStructure(
  type: Structure['type'],
  scale: number,
  color: string,
  turretRef: React.RefObject<Mesh | null>,
  radarRef: React.RefObject<Mesh | null>,
) {
  switch (type) {
    case 'command':
      return (
        <group scale={scale}>
          {/* Base platform */}
          <mesh geometry={boxGeo} position={[0, 0.25, 0]} castShadow>
            <meshStandardMaterial color="#3a4a5a" metalness={0.1} roughness={0.4} />
          </mesh>
          {/* Main building */}
          <mesh geometry={boxGeo} position={[0, 1.25, 0]} scale={[1.5, 1.5, 1.5]} castShadow>
            <meshStandardMaterial color={color} metalness={0.1} roughness={0.3} emissive={color} emissiveIntensity={0.15} />
          </mesh>
          {/* Antenna tower */}
          <mesh geometry={cylGeo} position={[0.6, 2.5, 0.6]} scale={[0.15, 1.5, 0.15]} castShadow>
            <meshStandardMaterial color="#666" metalness={0.1} roughness={0.2} />
          </mesh>
          {/* Antenna tip — glowing */}
          <mesh geometry={cylGeo} position={[0.6, 3.3, 0.6]} scale={[0.08, 0.15, 0.08]}>
            <meshStandardMaterial color="#fff" emissive={color} emissiveIntensity={1} toneMapped={false} />
          </mesh>
          {/* Holographic ring */}
          <mesh geometry={thinCylGeo} position={[0, 2.1, 0]} scale={[1.2, 0.05, 1.2]} rotation={[Math.PI / 2, 0, 0]}>
            <meshStandardMaterial color={color} transparent opacity={0.3} emissive={color} emissiveIntensity={0.5} toneMapped={false} />
          </mesh>
        </group>
      )

    case 'turret':
      return (
        <group scale={scale}>
          {/* Base */}
          <mesh geometry={cylGeo} position={[0, 0.3, 0]} scale={[1, 0.6, 1]} castShadow>
            <meshStandardMaterial color="#2a2a2a" metalness={0.1} roughness={0.3} />
          </mesh>
          {/* Rotating turret head */}
          <mesh ref={turretRef} geometry={boxGeo} position={[0, 1, 0]} scale={[0.8, 0.5, 0.8]} castShadow>
            <meshStandardMaterial color={color} metalness={0.1} roughness={0.3} emissive={color} emissiveIntensity={0.1} />
          </mesh>
          {/* Gun barrel */}
          <mesh geometry={cylGeo} position={[0, 1, 0.6]} rotation={[Math.PI / 2, 0, 0]} scale={[0.1, 1, 0.1]} castShadow>
            <meshStandardMaterial color="#444" metalness={0.1} roughness={0.2} />
          </mesh>
          {/* Targeting light */}
          <mesh geometry={cylGeo} position={[0, 1.3, 0]} scale={[0.05, 0.1, 0.05]}>
            <meshStandardMaterial color="#ff0000" emissive="#ff0000" emissiveIntensity={1} toneMapped={false} />
          </mesh>
        </group>
      )

    case 'shield':
      return (
        <group scale={scale}>
          {/* Pedestal */}
          <mesh geometry={cylGeo} position={[0, 0.4, 0]} scale={[0.8, 0.8, 0.8]} castShadow>
            <meshStandardMaterial color="#333" metalness={0.1} roughness={0.4} />
          </mesh>
          {/* Generator core */}
          <mesh geometry={cylGeo} position={[0, 1.2, 0]} scale={[0.5, 0.6, 0.5]} castShadow>
            <meshStandardMaterial color={color} metalness={0.1} roughness={0.3} emissive={color} emissiveIntensity={0.4} />
          </mesh>
          {/* Shield dome — see-through, but not real glass: that would draw the whole world twice */}
          <mesh geometry={cylGeo} position={[0, 1.8, 0]} scale={[1.5, 1.2, 1.5]}>
            <meshStandardMaterial color={color} transparent opacity={0.22} depthWrite={false} emissive={color} emissiveIntensity={0.3} />
          </mesh>
          {/* Energy lines */}
          <mesh geometry={thinCylGeo} position={[0, 1.5, 0]} scale={[0.8, 0.02, 0.8]} rotation={[Math.PI / 2, 0, 0]}>
            <meshStandardMaterial color={color} emissive={color} emissiveIntensity={1} toneMapped={false} />
          </mesh>
        </group>
      )

    case 'barracks':
      return (
        <group scale={scale}>
          {/* Foundation */}
          <mesh geometry={boxGeo} position={[0, 0.15, 0]} scale={[2, 0.3, 1.2]} castShadow>
            <meshStandardMaterial color="#3a3a3a" metalness={0.1} roughness={0.6} />
          </mesh>
          {/* Main building — long rectangular */}
          <mesh geometry={boxGeo} position={[0, 0.9, 0]} scale={[1.8, 1.2, 1]} castShadow>
            <meshStandardMaterial color={color} metalness={0.1} roughness={0.5} />
          </mesh>
          {/* Roof */}
          <mesh geometry={boxGeo} position={[0, 1.6, 0]} scale={[1.9, 0.15, 1.1]} castShadow>
            <meshStandardMaterial color="#2a2a2a" metalness={0.1} roughness={0.4} />
          </mesh>
          {/* Door — glowing */}
          <mesh geometry={boxGeo} position={[0, 0.7, 0.51]} scale={[0.4, 0.7, 0.05]}>
            <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.6} toneMapped={false} />
          </mesh>
          {/* Windows */}
          {[-0.6, 0.6].map((x) => (
            <mesh key={x} geometry={boxGeo} position={[x, 0.9, 0.51]} scale={[0.3, 0.3, 0.05]}>
              <meshStandardMaterial color="#a0e0ff" emissive="#a0e0ff" emissiveIntensity={0.4} toneMapped={false} />
            </mesh>
          ))}
        </group>
      )

    case 'reactor':
      return (
        <group scale={scale}>
          {/* Base */}
          <mesh geometry={cylGeo} position={[0, 0.2, 0]} scale={[1.2, 0.4, 1.2]} castShadow>
            <meshStandardMaterial color="#333" metalness={0.1} roughness={0.4} />
          </mesh>
          {/* Reactor core — glowing cylinder */}
          <mesh geometry={cylGeo} position={[0, 1.2, 0]} scale={[0.7, 1.6, 0.7]} castShadow>
            <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.5} metalness={0.1} roughness={0.3} />
          </mesh>
          {/* Cooling fins */}
          {[0, 1, 2, 3].map((i) => {
            const angle = (i / 4) * Math.PI * 2
            return (
              <mesh key={i} geometry={boxGeo} position={[Math.cos(angle) * 0.7, 1.2, Math.sin(angle) * 0.7]} rotation={[0, -angle, 0]} scale={[0.1, 1.4, 0.3]} castShadow>
                <meshStandardMaterial color="#555" metalness={0.1} roughness={0.3} />
              </mesh>
            )
          })}
          {/* Top cap — glowing */}
          <mesh geometry={cylGeo} position={[0, 2.1, 0]} scale={[0.5, 0.2, 0.5]}>
            <meshStandardMaterial color="#fff" emissive={color} emissiveIntensity={1.5} toneMapped={false} />
          </mesh>
        </group>
      )

    case 'hangar':
      return (
        <group scale={scale}>
          {/* Foundation */}
          <mesh geometry={boxGeo} position={[0, 0.15, 0]} scale={[2.5, 0.3, 1.8]} castShadow>
            <meshStandardMaterial color="#3a3a3a" metalness={0.1} roughness={0.6} />
          </mesh>
          {/* Main hangar body */}
          <mesh geometry={boxGeo} position={[0, 1, 0]} scale={[2.3, 1.5, 1.6]} castShadow>
            <meshStandardMaterial color={color} metalness={0.1} roughness={0.5} />
          </mesh>
          {/* Roof curve — half cylinder */}
          <mesh geometry={cylGeo} position={[0, 1.8, 0]} rotation={[0, 0, Math.PI / 2]} scale={[1.6, 2.3, 1]} castShadow>
            <meshStandardMaterial color="#2a2a2a" metalness={0.1} roughness={0.4} />
          </mesh>
          {/* Hangar door — large glowing opening */}
          <mesh geometry={boxGeo} position={[0, 0.9, 0.81]} scale={[1.5, 1.3, 0.05]}>
            <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.3} toneMapped={false} />
          </mesh>
          {/* Side lights */}
          {[-1, 1].map((x) => (
            <mesh key={x} geometry={boxGeo} position={[x * 1.1, 1.5, 0.81]} scale={[0.1, 0.5, 0.05]}>
              <meshStandardMaterial color="#fff" emissive={color} emissiveIntensity={1} toneMapped={false} />
            </mesh>
          ))}
        </group>
      )

    case 'radar':
      return (
        <group scale={scale}>
          {/* Tower base */}
          <mesh geometry={cylGeo} position={[0, 0.8, 0]} scale={[0.4, 1.6, 0.4]} castShadow>
            <meshStandardMaterial color="#444" metalness={0.1} roughness={0.4} />
          </mesh>
          {/* Tower top platform */}
          <mesh geometry={cylGeo} position={[0, 1.7, 0]} scale={[0.6, 0.15, 0.6]} castShadow>
            <meshStandardMaterial color="#555" metalness={0.1} roughness={0.3} />
          </mesh>
          {/* Rotating dish assembly */}
          <mesh ref={radarRef} geometry={boxGeo} position={[0, 2, 0]} scale={[0.1, 0.1, 0.1]}>
            <meshStandardMaterial color={color} />
          </mesh>
          {/* Radar dish — parabolic shape using cylinder */}
          <mesh geometry={cylGeo} position={[0, 2.2, 0]} rotation={[Math.PI / 4, 0, 0]} scale={[0.8, 0.15, 0.8]} castShadow>
            <meshStandardMaterial color={color} metalness={0.1} roughness={0.3} emissive={color} emissiveIntensity={0.2} side={2} />
          </mesh>
          {/* Dish support arm */}
          <mesh geometry={boxGeo} position={[0, 2, 0.3]} scale={[0.08, 0.4, 0.08]} castShadow>
            <meshStandardMaterial color="#666" metalness={0.1} roughness={0.3} />
          </mesh>
          {/* Beacon light */}
          <mesh geometry={cylGeo} position={[0, 2.6, 0]} scale={[0.08, 0.1, 0.08]}>
            <meshStandardMaterial color="#ff0000" emissive="#ff0000" emissiveIntensity={1.5} toneMapped={false} />
          </mesh>
        </group>
      )

    case 'storage':
      return (
        <group scale={scale}>
          {/* Foundation pad */}
          <mesh geometry={boxGeo} position={[0, 0.1, 0]} scale={[1.8, 0.2, 1.4]} castShadow>
            <meshStandardMaterial color="#333" metalness={0.1} roughness={0.6} />
          </mesh>
          {/* Cargo containers — stacked */}
          <mesh geometry={boxGeo} position={[-0.4, 0.6, 0]} scale={[0.9, 0.8, 1.2]} castShadow>
            <meshStandardMaterial color={color} metalness={0.1} roughness={0.5} />
          </mesh>
          <mesh geometry={boxGeo} position={[0.6, 0.6, 0]} scale={[0.7, 0.8, 1.2]} castShadow>
            <meshStandardMaterial color="#6a7a8a" metalness={0.1} roughness={0.5} />
          </mesh>
          {/* Top container */}
          <mesh geometry={boxGeo} position={[-0.4, 1.4, 0]} scale={[0.9, 0.7, 1.2]} castShadow>
            <meshStandardMaterial color="#5a6a7a" metalness={0.1} roughness={0.5} />
          </mesh>
          {/* Container details — glowing strips */}
          <mesh geometry={boxGeo} position={[-0.4, 0.6, 0.61]} scale={[0.85, 0.05, 0.02]}>
            <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.8} toneMapped={false} />
          </mesh>
          <mesh geometry={boxGeo} position={[0.6, 0.6, 0.61]} scale={[0.65, 0.05, 0.02]}>
            <meshStandardMaterial color="#a0e0ff" emissive="#a0e0ff" emissiveIntensity={0.6} toneMapped={false} />
          </mesh>
        </group>
      )

    default:
      return null
  }
}
