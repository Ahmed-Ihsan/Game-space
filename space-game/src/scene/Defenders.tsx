import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { Object3D, type InstancedMesh } from 'three'
import { defenderPositions, patrolClock } from '../game/baseEffects'
import { useGameStore } from '../game/store'
import { dartGeometry } from './dartGeometry'

const MAX_DEFENDERS = 64
const COLOR = '#5cf0e4'
const dummy = new Object3D()

/** The ships that barracks send out, circling their planets. */
export function Defenders() {
  const mesh = useRef<InstancedMesh>(null!)
  const geometry = useMemo(() => dartGeometry(0.62, 2.8, 7), [])

  useFrame(() => {
    const { bases, planets, online } = useGameStore.getState()
    const now = online ? [] : defenderPositions(bases, planets, patrolClock.time)
    const before = online ? [] : defenderPositions(bases, planets, patrolClock.time - 0.1)
    const count = Math.min(now.length, MAX_DEFENDERS)
    for (let i = 0; i < count; i += 1) {
      dummy.position.copy(now[i])
      // lookAt aims +Z, and the tip is at -Z, so look back along the path.
      dummy.lookAt(before[i])
      dummy.scale.setScalar(1.6)
      dummy.updateMatrix()
      mesh.current.setMatrixAt(i, dummy.matrix)
    }
    mesh.current.count = count
    mesh.current.instanceMatrix.needsUpdate = true
  })

  return (
    <instancedMesh ref={mesh} args={[geometry, undefined, MAX_DEFENDERS]} frustumCulled={false}>
      <meshStandardMaterial color={COLOR} emissive={COLOR} emissiveIntensity={0.5} roughness={0.4} metalness={0.5} flatShading />
    </instancedMesh>
  )
}
