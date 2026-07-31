import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import {
  AdditiveBlending,
  BufferGeometry,
  Float32BufferAttribute,
  Vector3,
  type Points,
} from 'three'
import { TOP_SPEED } from '../game/constants'
import { ship } from '../game/shipState'

const TRAIL_COUNT = 80
const TRAIL_LIFE = 1.2 // seconds
const exhaustOffset = new Vector3()

/**
 * Particle trail behind the ship. Each frame, a particle is spawned at the
 * exhaust position (if throttle is high enough). Particles fade and shrink
 * over their lifetime. Uses a single Points object with a custom additive
 * glow shader.
 */
export function EngineTrail() {
  const points = useRef<Points<BufferGeometry>>(null!)
  const writeIndex = useRef(0)

  const lives = useMemo(() => new Float32Array(TRAIL_COUNT), [])
  const seeds = useMemo(() => new Float32Array(TRAIL_COUNT).map(() => Math.random()), [])

  const geometry = useMemo(() => {
    const geo = new BufferGeometry()
    const positions = new Float32Array(TRAIL_COUNT * 3)
    const sizes = new Float32Array(TRAIL_COUNT)
    const opacities = new Float32Array(TRAIL_COUNT)
    geo.setAttribute('position', new Float32BufferAttribute(positions, 3))
    geo.setAttribute('aSize', new Float32BufferAttribute(sizes, 1))
    geo.setAttribute('aOpacity', new Float32BufferAttribute(opacities, 1))
    return geo
  }, [])

  useFrame((_, delta) => {
    const pts = points.current
    if (!pts) return

    const positions = geometry.attributes.position.array as Float32Array
    const sizes = geometry.attributes.aSize.array as Float32Array
    const opacities = geometry.attributes.aOpacity.array as Float32Array

    const throttle = Math.min(1, ship.velocity.length() / TOP_SPEED)
    const spawnChance = 0.3 + throttle * 0.7

    // Spawn a new particle at the exhaust.
    if (Math.random() < spawnChance) {
      const i = writeIndex.current
      // Exhaust is behind the ship (+Z in local space).
      exhaustOffset.set(0, 0, 1.5).applyQuaternion(ship.quaternion)
      positions[i * 3] = ship.position.x + exhaustOffset.x + (Math.random() - 0.5) * 0.3
      positions[i * 3 + 1] = ship.position.y + exhaustOffset.y + (Math.random() - 0.5) * 0.3
      positions[i * 3 + 2] = ship.position.z + exhaustOffset.z + (Math.random() - 0.5) * 0.3
      lives[i] = TRAIL_LIFE
      writeIndex.current = (writeIndex.current + 1) % TRAIL_COUNT
    }

    // Update all particles.
    for (let i = 0; i < TRAIL_COUNT; i += 1) {
      if (lives[i] > 0) {
        lives[i] -= delta
        const t = 1 - lives[i] / TRAIL_LIFE // 0 = born, 1 = dead
        sizes[i] = (1 - t) * (3 + seeds[i] * 2) * (0.5 + throttle * 0.5)
        opacities[i] = (1 - t) * 0.8
      } else {
        sizes[i] = 0
        opacities[i] = 0
      }
    }

    geometry.attributes.position.needsUpdate = true
    geometry.attributes.aSize.needsUpdate = true
    geometry.attributes.aOpacity.needsUpdate = true
  })

  return (
    <points ref={points} geometry={geometry} frustumCulled={false}>
      <shaderMaterial
        transparent
        depthWrite={false}
        blending={AdditiveBlending}
        toneMapped={false}
        vertexShader={/* glsl */ `
          attribute float aSize;
          attribute float aOpacity;
          varying float vOpacity;
          void main() {
            vOpacity = aOpacity;
            vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
            gl_PointSize = aSize * (300.0 / -mvPosition.z);
            gl_Position = projectionMatrix * mvPosition;
          }
        `}
        fragmentShader={/* glsl */ `
          varying float vOpacity;
          void main() {
            vec2 c = gl_PointCoord - vec2(0.5);
            float d = length(c);
            if (d > 0.5) discard;
            float alpha = (1.0 - d * 2.0) * vOpacity;
            vec3 color = mix(vec3(0.1, 0.6, 1.0), vec3(0.4, 0.9, 1.0), 1.0 - d * 2.0);
            gl_FragColor = vec4(color, alpha);
          }
        `}
      />
    </points>
  )
}
