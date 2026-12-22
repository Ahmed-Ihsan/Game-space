import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { Color, Object3D, type InstancedMesh } from 'three'
import { useGameStore } from '../game/store'
import { dartGeometry } from './dartGeometry'

const MAX_SHIPS = 32
const dummy = new Object3D()
const tmpColor = new Color()

/**
 * Renders other players' ships as instanced cones with engine flares,
 * coloured per player. Always mounts the mesh (even with 0 players) so
 * that when players join later the instanced buffers are ready.
 */
export function RemoteShips() {
  const mesh = useRef<InstancedMesh>(null!)
  const geometry = useMemo(() => dartGeometry(0.62, 2.8, 7), [])
  const players = useGameStore((state) => state.remotePlayers)

  useFrame(() => {
    const meshRef = mesh.current
    if (!meshRef) return
    const visible = players.filter((p) => p.alive).slice(0, MAX_SHIPS)
    for (let i = 0; i < visible.length; i += 1) {
      const p = visible[i]
      dummy.position.fromArray(p.position)
      dummy.quaternion.fromArray(p.quaternion)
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
    <instancedMesh ref={mesh} args={[geometry, undefined, MAX_SHIPS]} frustumCulled={false}>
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
