import { useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { Object3D, type InstancedMesh } from 'three'
import { useGameStore } from '../game/store'

const dummy = new Object3D()
const SHOT_COLOR = '#67e8f9'

/**
 * Renders all active projectiles as a single instanced mesh. Positions come
 * from the store's projectile array, which is mutated in place by the game
 * loop, so firing costs no re-render here.
 */
export function Projectiles() {
  const mesh = useRef<InstancedMesh>(null!)
  const projectiles = useGameStore((state) => state.projectiles)

  useFrame(() => {
    const meshRef = mesh.current
    if (!meshRef) return
    for (let i = 0; i < projectiles.length; i += 1) {
      const p = projectiles[i]
      dummy.position.copy(p.position)
      dummy.scale.setScalar(0.8)
      dummy.updateMatrix()
      meshRef.setMatrixAt(i, dummy.matrix)
    }
    meshRef.count = projectiles.length
    meshRef.instanceMatrix.needsUpdate = true
  })

  return (
    <instancedMesh ref={mesh} args={[undefined, undefined, 30]} frustumCulled={false}>
      <sphereGeometry args={[1, 8, 8]} />
      <meshBasicMaterial color={SHOT_COLOR} toneMapped={false} />
    </instancedMesh>
  )
}
