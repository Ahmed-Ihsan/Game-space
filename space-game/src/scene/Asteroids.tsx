import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import {
  Matrix4,
  Object3D,
  Quaternion,
  Vector3,
  type InstancedMesh,
} from 'three'
import { ASTEROID_COUNT } from '../game/asteroids'
import { useGameStore } from '../game/store'

const dummy = new Object3D()
const axis = new Vector3()
const quat = new Quaternion()
const ASTEROID_COLOR = '#8a7f6f'

/**
 * Renders the asteroid field as a single instanced mesh of low-poly
 * icosahedrons with flat shading for a rocky look. Positions and per-asteroid
 * spin come from the store's asteroid array, which is mutated in place by the
 * game loop. The mesh is always mounted with a fixed capacity so the instance
 * buffers are stable; unused instances are scaled to zero.
 */
export function Asteroids() {
  const mesh = useRef<InstancedMesh>(null!)
  const asteroids = useGameStore((state) => state.asteroids)

  // One persistent matrix per slot so we don't reallocate per frame.
  const matrices = useMemo(
    () => {
      const arr: Matrix4[] = []
      for (let i = 0; i < ASTEROID_COUNT; i += 1) arr.push(new Matrix4())
      return arr
    },
    [],
  )

  useFrame(({ clock }) => {
    const meshRef = mesh.current
    if (!meshRef) return
    const time = clock.elapsedTime
    for (let i = 0; i < ASTEROID_COUNT; i += 1) {
      const a = asteroids[i]
      if (!a) {
        // Hide unused slots by scaling to zero.
        matrices[i].makeScale(0, 0, 0)
        meshRef.setMatrixAt(i, matrices[i])
        continue
      }
      // Rotate around the asteroid's axis at its spin rate.
      axis.copy(a.rotation)
      quat.setFromAxisAngle(axis, time * a.spin)
      dummy.position.copy(a.position)
      dummy.quaternion.copy(quat)
      dummy.scale.setScalar(a.radius)
      dummy.updateMatrix()
      matrices[i].copy(dummy.matrix)
      meshRef.setMatrixAt(i, matrices[i])
    }
    meshRef.count = ASTEROID_COUNT
    meshRef.instanceMatrix.needsUpdate = true
  })

  return (
    <instancedMesh
      ref={mesh}
      args={[undefined, undefined, ASTEROID_COUNT]}
      frustumCulled={false}
      castShadow
      receiveShadow
    >
      <icosahedronGeometry args={[1, 0]} />
      <meshStandardMaterial
        color={ASTEROID_COLOR}
        roughness={0.95}
        metalness={0.05}
        flatShading
      />
    </instancedMesh>
  )
}
