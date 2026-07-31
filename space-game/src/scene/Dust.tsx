import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { AdditiveBlending, type Points } from 'three'
import { DUST_BOX, DUST_COUNT } from '../game/constants'
import { createRng } from '../game/rng'
import { wrapAround } from '../game/space'
import { dotTexture } from './dotTexture'

/**
 * Near particles that wrap around the camera. They stream past the ship and are
 * the main cue for speed and direction, since distant stars barely move.
 */
export function Dust() {
  const points = useRef<Points>(null!)

  const positions = useMemo(() => {
    const rng = createRng(0xd05717)
    const array = new Float32Array(DUST_COUNT * 3)
    for (let i = 0; i < array.length; i += 1) array[i] = (rng() - 0.5) * DUST_BOX
    return array
  }, [])

  useFrame(({ camera }) => {
    const { x, y, z } = camera.position
    for (let i = 0; i < positions.length; i += 3) {
      positions[i] = wrapAround(positions[i], x, DUST_BOX)
      positions[i + 1] = wrapAround(positions[i + 1], y, DUST_BOX)
      positions[i + 2] = wrapAround(positions[i + 2], z, DUST_BOX)
    }
    points.current.geometry.attributes.position.needsUpdate = true
  })

  return (
    <points ref={points} frustumCulled={false}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
      <pointsMaterial
        size={0.7}
        sizeAttenuation
        map={dotTexture()}
        color="#9fb6d8"
        transparent
        opacity={0.5}
        depthWrite={false}
        blending={AdditiveBlending}
        fog={false}
        toneMapped={false}
      />
    </points>
  )
}
