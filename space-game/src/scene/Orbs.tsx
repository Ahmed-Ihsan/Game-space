import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { AdditiveBlending, Object3D, type InstancedMesh, type Points } from 'three'
import { ORB_HALO_RADIUS, ORB_RADIUS } from '../game/constants'
import { useGameStore } from '../game/store'
import { dotTexture } from './dotTexture'

const dummy = new Object3D()
const ORB_COLOR = '#22d3ee'

/**
 * All orbs in a single instanced draw call, plus one soft halo per orb so they
 * read as beacons from across the play volume. Positions come straight from the
 * store's stable orb array, which is mutated in place on collection, so a pickup
 * costs no re-render here.
 */
export function Orbs() {
  const mesh = useRef<InstancedMesh>(null!)
  const halos = useRef<Points>(null!)
  const orbs = useGameStore((state) => state.orbs)

  // Halos are points, not meshes: points always face the camera and so cannot
  // be squashed into ellipses by the wide field of view.
  const haloPositions = useMemo(() => new Float32Array(orbs.length * 3), [orbs.length])

  useFrame(({ clock }) => {
    const time = clock.elapsedTime
    for (let i = 0; i < orbs.length; i += 1) {
      const orb = orbs[i]
      const pulse = 1 + Math.sin(time * 2.2 + orb.phase) * 0.14
      dummy.position.copy(orb.position)
      dummy.rotation.set(time * 0.3 + orb.phase, time * 0.42, 0)
      dummy.scale.setScalar(ORB_RADIUS * pulse)
      dummy.updateMatrix()
      mesh.current.setMatrixAt(i, dummy.matrix)

      haloPositions[i * 3] = orb.position.x
      haloPositions[i * 3 + 1] = orb.position.y
      haloPositions[i * 3 + 2] = orb.position.z
    }
    mesh.current.instanceMatrix.needsUpdate = true
    halos.current.geometry.attributes.position.needsUpdate = true
  })

  return (
    <>
      <instancedMesh ref={mesh} args={[undefined, undefined, orbs.length]} frustumCulled={false}>
        <icosahedronGeometry args={[1, 0]} />
        <meshStandardMaterial
          color={ORB_COLOR}
          emissive={ORB_COLOR}
          emissiveIntensity={2.4}
          roughness={0.25}
          metalness={0.1}
          toneMapped={false}
          flatShading
        />
      </instancedMesh>

      <points ref={halos} frustumCulled={false}>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[haloPositions, 3]} />
        </bufferGeometry>
        <pointsMaterial
          size={ORB_HALO_RADIUS * 2}
          sizeAttenuation
          map={dotTexture()}
          color={ORB_COLOR}
          transparent
          opacity={0.5}
          depthWrite={false}
          blending={AdditiveBlending}
          fog={false}
          toneMapped={false}
        />
      </points>
    </>
  )
}
