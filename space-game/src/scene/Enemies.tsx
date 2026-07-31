import { useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { Object3D, type InstancedMesh } from 'three'
import { useGameStore } from '../game/store'
import type { EnemyKind } from '../game/enemies'

const dummy = new Object3D()

interface KindStyle {
  color: string
  glow: string
  scale: number
  // coneGeometry args: [radius, height, radialSegments]
  geometry: [number, number, number]
}

const KIND_STYLES: Record<EnemyKind, KindStyle> = {
  // fighter: existing red cone look.
  fighter: {
    color: '#ef4444',
    glow: '#f87171',
    scale: 1.5,
    geometry: [0.62, 2.8, 7],
  },
  // interceptor: smaller, yellow/orange, more elongated.
  interceptor: {
    color: '#f59e0b',
    glow: '#fbbf24',
    scale: 1.2,
    geometry: [0.45, 3.6, 6],
  },
  // bomber: larger, purple, wider body.
  bomber: {
    color: '#a855f7',
    glow: '#c084fc',
    scale: 2.0,
    geometry: [1.0, 2.4, 8],
  },
}

const KIND_ORDER: EnemyKind[] = ['fighter', 'interceptor', 'bomber']

/**
 * Renders all active enemies as instanced meshes. Each kind gets its own
 * instanced mesh with a distinct color and geometry. Positions and
 * orientations come from the store's enemy array, which is mutated in place
 * by the game loop.
 */
export function Enemies() {
  const fighterMesh = useRef<InstancedMesh>(null!)
  const interceptorMesh = useRef<InstancedMesh>(null!)
  const bomberMesh = useRef<InstancedMesh>(null!)
  const enemies = useGameStore((state) => state.enemies)

  useFrame(() => {
    const meshes: Record<EnemyKind, InstancedMesh | null> = {
      fighter: fighterMesh.current,
      interceptor: interceptorMesh.current,
      bomber: bomberMesh.current,
    }
    const counts: Record<EnemyKind, number> = { fighter: 0, interceptor: 0, bomber: 0 }

    for (let i = 0; i < enemies.length; i += 1) {
      const enemy = enemies[i]
      const style = KIND_STYLES[enemy.kind]
      const meshRef = meshes[enemy.kind]
      if (!meshRef) continue
      const idx = counts[enemy.kind]
      dummy.position.copy(enemy.position)
      dummy.quaternion.copy(enemy.quaternion)
      dummy.scale.setScalar(style.scale)
      dummy.updateMatrix()
      meshRef.setMatrixAt(idx, dummy.matrix)
      counts[enemy.kind] = idx + 1
    }

    for (const kind of KIND_ORDER) {
      const meshRef = meshes[kind]
      if (!meshRef) continue
      meshRef.count = counts[kind]
      meshRef.instanceMatrix.needsUpdate = true
    }
  })

  return (
    <>
      {KIND_ORDER.map((kind) => {
        const style = KIND_STYLES[kind]
        return (
          <instancedMesh
            key={kind}
            ref={kind === 'fighter' ? fighterMesh : kind === 'interceptor' ? interceptorMesh : bomberMesh}
            args={[undefined, undefined, 15]}
            frustumCulled={false}
          >
            <coneGeometry args={style.geometry} />
            <meshStandardMaterial
              color={style.color}
              emissive={style.glow}
              emissiveIntensity={0.8}
              roughness={0.4}
              metalness={0.5}
              flatShading
            />
          </instancedMesh>
        )
      })}
    </>
  )
}
