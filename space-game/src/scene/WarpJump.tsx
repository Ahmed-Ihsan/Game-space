import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import {
  AdditiveBlending,
  BufferGeometry,
  Float32BufferAttribute,
  Group,
  Vector3,
  type Points,
} from 'three'
import { useGameStore } from '../game/store'
import { ship } from '../game/shipState'

const PARTICLE_COUNT = 200
const WARP_LIFE = 1.0 // seconds
const WARP_SPEED = 60 // units/s peak streak speed

/**
 * Hyperspace-style warp jump effect triggered when the player dies (HP drops
 * to 0). Spawns ~200 particles at the ship's position that streak outward in
 * random directions, stretched by their velocity, then fade over ~1 second.
 *
 * Monitors the store's HP for a drop to 0 (respawn). Reads existing store
 * fields only — no store changes required.
 */
export function WarpJump() {
  const group = useRef<Group>(null!)
  const points = useRef<Points<BufferGeometry>>(null!)

  const hp = useGameStore((state) => state.hp)
  const prevHp = useRef(hp)

  // Per-particle state.
  const positions = useMemo(() => new Float32Array(PARTICLE_COUNT * 3), [])
  const velocities = useMemo(() => new Float32Array(PARTICLE_COUNT * 3), [])
  const sizes = useMemo(() => new Float32Array(PARTICLE_COUNT), [])
  const opacities = useMemo(() => new Float32Array(PARTICLE_COUNT), [])

  const origin = useMemo(() => new Vector3(), [])
  const life = useRef(0)

  const geometry = useMemo(() => {
    const geo = new BufferGeometry()
    geo.setAttribute('position', new Float32BufferAttribute(new Float32Array(PARTICLE_COUNT * 3), 3))
    geo.setAttribute('aSize', new Float32BufferAttribute(new Float32Array(PARTICLE_COUNT), 1))
    geo.setAttribute('aOpacity', new Float32BufferAttribute(new Float32Array(PARTICLE_COUNT), 1))
    return geo
  }, [])

  function trigger(pos: Vector3) {
    origin.copy(pos)
    life.current = WARP_LIFE
    for (let i = 0; i < PARTICLE_COUNT; i += 1) {
      // Random direction on a sphere.
      const theta = Math.random() * Math.PI * 2
      const phi = Math.acos(2 * Math.random() - 1)
      const speed = WARP_SPEED * (0.4 + Math.random() * 0.6)
      velocities[i * 3] = Math.sin(phi) * Math.cos(theta) * speed
      velocities[i * 3 + 1] = Math.sin(phi) * Math.sin(theta) * speed
      velocities[i * 3 + 2] = Math.cos(phi) * speed
      positions[i * 3] = pos.x
      positions[i * 3 + 1] = pos.y
      positions[i * 3 + 2] = pos.z
      sizes[i] = 1
      opacities[i] = 1
    }
  }

  // Monitor HP drops to 0 to trigger the warp.
  useEffect(() => {
    return useGameStore.subscribe((state) => {
      if (state.hp < prevHp.current && state.hp === 0) {
        trigger(ship.position)
      }
      prevHp.current = state.hp
    })
  }, [])

  useFrame((_, delta) => {
    if (life.current <= 0) {
      // Hide all particles when inactive.
      const sz = geometry.attributes.aSize.array as Float32Array
      if (sz[0] !== 0) {
        for (let i = 0; i < PARTICLE_COUNT; i += 1) sz[i] = 0
        geometry.attributes.aSize.needsUpdate = true
      }
      return
    }

    life.current -= delta
    const t = 1 - life.current / WARP_LIFE // 0 → 1
    const fade = life.current > 0 ? Math.min(1, life.current / 0.3) * (1 - t * t) : 0

    const posArr = geometry.attributes.position.array as Float32Array
    const sizeArr = geometry.attributes.aSize.array as Float32Array
    const opArr = geometry.attributes.aOpacity.array as Float32Array

    for (let i = 0; i < PARTICLE_COUNT; i += 1) {
      positions[i * 3] += velocities[i * 3] * delta
      positions[i * 3 + 1] += velocities[i * 3 + 1] * delta
      positions[i * 3 + 2] += velocities[i * 3 + 2] * delta
      // Slight acceleration for a "streak" feel.
      velocities[i * 3] *= 1 + delta * 0.5
      velocities[i * 3 + 1] *= 1 + delta * 0.5
      velocities[i * 3 + 2] *= 1 + delta * 0.5

      posArr[i * 3] = positions[i * 3]
      posArr[i * 3 + 1] = positions[i * 3 + 1]
      posArr[i * 3 + 2] = positions[i * 3 + 2]

      const speed = Math.sqrt(
        velocities[i * 3] ** 2 +
          velocities[i * 3 + 1] ** 2 +
          velocities[i * 3 + 2] ** 2,
      )
      // Point size proportional to velocity for stretched streaks.
      sizeArr[i] = (2 + speed * 0.05) * fade
      opArr[i] = fade
    }

    geometry.attributes.position.needsUpdate = true
    geometry.attributes.aSize.needsUpdate = true
    geometry.attributes.aOpacity.needsUpdate = true
  })

  return (
    <group ref={group}>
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
              vec3 color = mix(vec3(0.4, 0.9, 1.0), vec3(1.0, 1.0, 1.0), 1.0 - d * 2.0);
              gl_FragColor = vec4(color, alpha);
            }
          `}
        />
      </points>
    </group>
  )
}
