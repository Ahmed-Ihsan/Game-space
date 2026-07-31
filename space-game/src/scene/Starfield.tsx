import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { AdditiveBlending, type Points } from 'three'
import { STAR_COUNT, STAR_SHELL_RADIUS } from '../game/constants'
import { createRng } from '../game/rng'
import { dotTexture } from './dotTexture'

/**
 * Distant stars on a shell that is re-centred on the camera every frame, so they
 * never get closer and read as infinitely far away. Parallax comes from Dust.
 */
export function Starfield() {
  const points = useRef<Points>(null!)

  const positions = useMemo(() => {
    const rng = createRng(0x5eed)
    const array = new Float32Array(STAR_COUNT * 3)
    for (let i = 0; i < STAR_COUNT; i += 1) {
      // Uniform directions via the inverse-cosine trick, so no clumping at the poles.
      const theta = rng() * Math.PI * 2
      const phi = Math.acos(2 * rng() - 1)
      const radius = STAR_SHELL_RADIUS * (0.85 + rng() * 0.15)
      array[i * 3] = radius * Math.sin(phi) * Math.cos(theta)
      array[i * 3 + 1] = radius * Math.cos(phi)
      array[i * 3 + 2] = radius * Math.sin(phi) * Math.sin(theta)
    }
    return array
  }, [])

  useFrame(({ camera }) => {
    points.current.position.copy(camera.position)
  })

  return (
    <points ref={points} frustumCulled={false}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
      <pointsMaterial
        size={2.4}
        sizeAttenuation={false}
        map={dotTexture()}
        color="#e2eaff"
        transparent
        depthWrite={false}
        blending={AdditiveBlending}
        fog={false}
        toneMapped={false}
      />
    </points>
  )
}
