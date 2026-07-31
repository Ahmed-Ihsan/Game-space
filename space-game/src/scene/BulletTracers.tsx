import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import {
  AdditiveBlending,
  BufferGeometry,
  Float32BufferAttribute,
  LineBasicMaterial,
  Object3D,
  Vector3,
  type InstancedMesh,
  type LineSegments,
} from 'three'
import { MAX_PROJECTILES } from '../game/weapons'
import { useGameStore } from '../game/store'

const SHOT_COLOR = '#67e8f9'
const TRAIL_LENGTH = 5 // world units behind the projectile tip

const dummy = new Object3D()
const tip = new Vector3()
const tail = new Vector3()
const dir = new Vector3()

/**
 * Renders active projectiles as glowing tracer lines instead of plain spheres.
 * Each projectile is drawn as a short bright line from its current position
 * (the tip) to a point ~5 units behind, opposite the velocity direction. A
 * small instanced sphere is kept at each tip for visibility at distance.
 *
 * Positions come from the store's projectile array, which is mutated in place
 * by the game loop, so firing costs no re-render here. The component always
 * mounts (even with 0 projectiles) so the geometry is ready to fill.
 */
export function BulletTracers() {
  const lines = useRef<LineSegments<BufferGeometry>>(null!)
  const tips = useRef<InstancedMesh>(null!)
  const projectiles = useGameStore((state) => state.projectiles)

  // One line segment (2 vertices) per projectile slot.
  const geometry = useMemo(() => {
    const geo = new BufferGeometry()
    const positions = new Float32Array(MAX_PROJECTILES * 2 * 3)
    geo.setAttribute('position', new Float32BufferAttribute(positions, 3))
    return geo
  }, [])

  const lineMaterial = useMemo(
    () =>
      new LineBasicMaterial({
        color: SHOT_COLOR,
        transparent: true,
        opacity: 0.9,
        blending: AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      }),
    [],
  )

  useFrame(() => {
    const lineRef = lines.current
    const tipRef = tips.current
    if (!lineRef || !tipRef) return

    const positions = geometry.attributes.position.array as Float32Array
    const count = Math.min(projectiles.length, MAX_PROJECTILES)

    for (let i = 0; i < count; i += 1) {
      const p = projectiles[i]
      tip.copy(p.position)

      // Direction of travel (normalised). velocity is already scaled by
      // SHOT_SPEED, so normalise to get a unit vector for the trail.
      dir.copy(p.velocity)
      const lenSq = dir.lengthSq()
      if (lenSq > 1e-6) dir.multiplyScalar(1 / Math.sqrt(lenSq))
      else dir.set(0, 0, -1)

      tail.copy(tip).addScaledVector(dir, -TRAIL_LENGTH)

      const v0 = i * 6
      const v1 = v0 + 3
      positions[v0] = tail.x
      positions[v0 + 1] = tail.y
      positions[v0 + 2] = tail.z
      positions[v1] = tip.x
      positions[v1 + 1] = tip.y
      positions[v1 + 2] = tip.z

      // Tip sphere.
      dummy.position.copy(tip)
      dummy.scale.setScalar(0.6)
      dummy.updateMatrix()
      tipRef.setMatrixAt(i, dummy.matrix)
    }

    // Hide unused segments by collapsing them to the origin.
    for (let i = count; i < MAX_PROJECTILES; i += 1) {
      const v0 = i * 6
      positions[v0] = 0
      positions[v0 + 1] = 0
      positions[v0 + 2] = 0
      positions[v0 + 3] = 0
      positions[v0 + 4] = 0
      positions[v0 + 5] = 0
      dummy.position.set(0, 0, 0)
      dummy.scale.setScalar(0)
      dummy.updateMatrix()
      tipRef.setMatrixAt(i, dummy.matrix)
    }

    lineRef.geometry.setDrawRange(0, count * 2)
    geometry.attributes.position.needsUpdate = true

    tipRef.count = count
    tipRef.instanceMatrix.needsUpdate = true
  })

  return (
    <group>
      <lineSegments ref={lines} geometry={geometry} material={lineMaterial} frustumCulled={false} />
      <instancedMesh ref={tips} args={[undefined, undefined, MAX_PROJECTILES]} frustumCulled={false}>
        <sphereGeometry args={[1, 8, 8]} />
        <meshBasicMaterial color={SHOT_COLOR} toneMapped={false} blending={AdditiveBlending} depthWrite={false} transparent />
      </instancedMesh>
    </group>
  )
}
