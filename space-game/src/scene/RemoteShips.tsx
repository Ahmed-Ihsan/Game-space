import { useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { Color, Object3D, type InstancedMesh } from 'three'
import { useGameStore } from '../game/store'

const dummy = new Object3D()
const tmpColor = new Color()

/**
 * Renders other players' ships as instanced cones with engine flares,
 * coloured per player. Always mounts the mesh (even with 0 players) so
 * that when players join later the instanced buffers are ready.
 */
export function RemoteShips() {
  const mesh = useRef<InstancedMesh>(null!)
  const players = useGameStore((state) => state.remotePlayers)

  useFrame(() => {
    const meshRef = mesh.current
    if (!meshRef) return
    const visible = players.filter((p) => p.alive)
    for (let i = 0; i < visible.length; i += 1) {
      const p = visible[i]
      dummy.position.set(p.position[0], p.position[1], p.position[2])
      // Flash when invulnerable (just respawned).
      const scale = p.invuln > 0 ? 1 + Math.sin(Date.now() * 0.01) * 0.15 : 1
      dummy.scale.setScalar(scale * 1.5)
      dummy.updateMatrix()
      meshRef.setMatrixAt(i, dummy.matrix)
      tmpColor.set(p.color)
      meshRef.setColorAt(i, tmpColor)
    }
    meshRef.count = visible.length
    meshRef.instanceMatrix.needsUpdate = true
    if (meshRef.instanceColor) meshRef.instanceColor.needsUpdate = true
  })

  return (
    <instancedMesh ref={mesh} args={[undefined, undefined, 10]} frustumCulled={false}>
      <coneGeometry args={[0.62, 2.8, 7]} />
      <meshStandardMaterial
        roughness={0.4}
        metalness={0.5}
        flatShading
        toneMapped={false}
        emissive="#ffffff"
        emissiveIntensity={0.15}
      />
    </instancedMesh>
  )
}
