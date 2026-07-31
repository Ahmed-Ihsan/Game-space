import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { Color, Object3D, type InstancedMesh } from 'three'
import { POWERUP_COUNT, POWERUP_COLORS, type PowerUp, type PowerUpType } from '../game/powerups'
import { useGameStore } from '../game/store'

const dummy = new Object3D()
const tmpColor = new Color()

/**
 * All power-ups in a single instanced draw call. Each is a rotating cube tinted
 * by its type colour with an additive emissive so it glows against the void.
 * Positions and types come from the store's stable power-up array, which is
 * mutated in place on collection, so a pickup costs no re-render here. The mesh
 * is always mounted with POWERUP_COUNT slots; unused slots are scaled to zero.
 */
export function PowerUps() {
  const mesh = useRef<InstancedMesh>(null!)
  // `powerups` is added to the store alongside this feature; select it with a
  // cast so this file compiles before the store type is widened.
  const powerups = (useGameStore as unknown as (sel: (s: { powerups?: PowerUp[] }) => PowerUp[]) => PowerUp[])(
    (state) => state.powerups ?? [],
  )

  // Precompute per-type colours so we don't allocate Color objects each frame.
  const colors = useMemo(() => {
    const map = {} as Record<PowerUpType, Color>
    ;(Object.keys(POWERUP_COLORS) as PowerUpType[]).forEach((type) => {
      map[type] = new Color(POWERUP_COLORS[type])
    })
    return map
  }, [])

  useFrame(({ clock }) => {
    const time = clock.elapsedTime
    const meshRef = mesh.current
    if (!meshRef) return

    for (let i = 0; i < POWERUP_COUNT; i += 1) {
      const pu = powerups[i]
      if (!pu || pu.collected) {
        // Hide unused/collected slots by scaling them to zero.
        dummy.position.set(0, 0, 0)
        dummy.scale.setScalar(0)
        dummy.updateMatrix()
        meshRef.setMatrixAt(i, dummy.matrix)
        meshRef.setColorAt(i, tmpColor.set(0, 0, 0))
        continue
      }

      dummy.position.copy(pu.position)
      dummy.rotation.set(time * 0.6, time * 0.8, time * 0.4)
      dummy.scale.setScalar(3)
      dummy.updateMatrix()
      meshRef.setMatrixAt(i, dummy.matrix)
      meshRef.setColorAt(i, colors[pu.type])
    }

    meshRef.instanceMatrix.needsUpdate = true
    if (meshRef.instanceColor) meshRef.instanceColor.needsUpdate = true
  })

  return (
    <instancedMesh ref={mesh} args={[undefined, undefined, POWERUP_COUNT]} frustumCulled={false}>
      <boxGeometry args={[1, 1, 1]} />
      <meshStandardMaterial
        emissiveIntensity={2.2}
        roughness={0.3}
        metalness={0.1}
        toneMapped={false}
        vertexColors
      />
    </instancedMesh>
  )
}
