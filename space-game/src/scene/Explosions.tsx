import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import {
  AdditiveBlending,
  BufferGeometry,
  Float32BufferAttribute,
  Group,
  Mesh,
  Vector3,
  type Points,
} from 'three'
import { useGameStore } from '../game/store'
import { ship } from '../game/shipState'

const MAX_EXPLOSIONS = 8
const DEBRIS_COUNT = 24
const EXPLOSION_LIFE = 1.5

interface ExplosionData {
  active: boolean
  life: number
  position: Vector3
  debrisVel: Float32Array
  debrisPos: Float32Array
  ringScale: number
}

/**
 * Manages a pool of explosion effects. Each explosion consists of:
 * - A flash sprite that fades quickly
 * - Debris particles that scatter outward
 * - A shockwave ring that expands and fades
 *
 * Explosions are triggered by monitoring HP drops (player death) and
 * enemy count drops (enemy destroyed).
 */
export function Explosions() {
  const flash = useRef<Mesh>(null!)
  const ring = useRef<Mesh>(null!)
  const debris = useRef<Points<BufferGeometry>>(null!)
  const group = useRef<Group>(null!)

  const hp = useGameStore((state) => state.hp)
  const enemyCount = useGameStore((state) => state.enemies.length)
  const prevHp = useRef(hp)
  const prevEnemyCount = useRef(enemyCount)
  // Cache of enemy id → last known position, so we can spawn an explosion
  // at the right spot when an enemy is removed from the store.
  const enemyPositions = useRef<Map<number, Vector3>>(new Map())

  // Pool of explosion data.
  const explosions = useMemo<ExplosionData[]>(() => {
    const arr: ExplosionData[] = []
    for (let i = 0; i < MAX_EXPLOSIONS; i += 1) {
      arr.push({
        active: false,
        life: 0,
        position: new Vector3(),
        debrisVel: new Float32Array(DEBRIS_COUNT * 3),
        debrisPos: new Float32Array(DEBRIS_COUNT * 3),
        ringScale: 0,
      })
    }
    return arr
  }, [])

  const debrisGeometry = useMemo(() => {
    const geo = new BufferGeometry()
    const positions = new Float32Array(MAX_EXPLOSIONS * DEBRIS_COUNT * 3)
    const sizes = new Float32Array(MAX_EXPLOSIONS * DEBRIS_COUNT)
    geo.setAttribute('position', new Float32BufferAttribute(positions, 3))
    geo.setAttribute('aSize', new Float32BufferAttribute(sizes, 1))
    return geo
  }, [])

  // Current explosion being rendered (round-robin through the pool).
  const currentSlot = useRef(0)

  function spawnExplosion(pos: Vector3) {
    const slot = explosions[currentSlot.current]
    currentSlot.current = (currentSlot.current + 1) % MAX_EXPLOSIONS
    slot.active = true
    slot.life = EXPLOSION_LIFE
    slot.position.copy(pos)
    slot.ringScale = 0
    for (let i = 0; i < DEBRIS_COUNT; i += 1) {
      // Random direction on a sphere.
      const theta = Math.random() * Math.PI * 2
      const phi = Math.acos(2 * Math.random() - 1)
      const speed = 8 + Math.random() * 20
      slot.debrisVel[i * 3] = Math.sin(phi) * Math.cos(theta) * speed
      slot.debrisVel[i * 3 + 1] = Math.sin(phi) * Math.sin(theta) * speed
      slot.debrisVel[i * 3 + 2] = Math.cos(phi) * speed
      slot.debrisPos[i * 3] = pos.x
      slot.debrisPos[i * 3 + 1] = pos.y
      slot.debrisPos[i * 3 + 2] = pos.z
    }
  }

  // Monitor for deaths.
  useEffect(() => {
    return useGameStore.subscribe((state) => {
      // Player death: HP went to 0.
      if (state.hp < prevHp.current && state.hp === 0) {
        spawnExplosion(ship.position.clone())
      }
      prevHp.current = state.hp

      // Enemy destroyed: cache current positions, then spawn explosions at
      // the last known position of any enemy that's no longer in the array.
      const cache = enemyPositions.current
      // Starting and leaving a game clear the enemies; that is not a kill.
      if (state.gamePhase !== 'playing' && !state.online) {
        cache.clear()
        return
      }
      const liveIds = new Set<number>()
      for (const enemy of state.enemies) {
        liveIds.add(enemy.id)
        let cached = cache.get(enemy.id)
        if (!cached) {
          cached = new Vector3()
          cache.set(enemy.id, cached)
        }
        cached.copy(enemy.position)
      }
      // Any cached id not in liveIds was removed — explode at its last position.
      for (const [id, pos] of cache) {
        if (!liveIds.has(id)) {
          spawnExplosion(pos.clone())
          cache.delete(id)
        }
      }
      prevEnemyCount.current = state.enemies.length
    })
  }, [])

  useFrame((_, delta) => {
    const positions = debrisGeometry.attributes.position.array as Float32Array
    const sizes = debrisGeometry.attributes.aSize.array as Float32Array

    let hasActive = false

    for (let e = 0; e < MAX_EXPLOSIONS; e += 1) {
      const exp = explosions[e]
      if (!exp.active) {
        for (let i = 0; i < DEBRIS_COUNT; i += 1) {
          sizes[e * DEBRIS_COUNT + i] = 0
        }
        continue
      }

      hasActive = true
      exp.life -= delta
      if (exp.life <= 0) {
        exp.active = false
        for (let i = 0; i < DEBRIS_COUNT; i += 1) {
          sizes[e * DEBRIS_COUNT + i] = 0
        }
        continue
      }

      const t = 1 - exp.life / EXPLOSION_LIFE // 0→1

      // Update debris.
      for (let i = 0; i < DEBRIS_COUNT; i += 1) {
        const idx = (e * DEBRIS_COUNT + i) * 3
        exp.debrisPos[idx] += exp.debrisVel[idx] * delta
        exp.debrisPos[idx + 1] += exp.debrisVel[idx + 1] * delta
        exp.debrisPos[idx + 2] += exp.debrisVel[idx + 2] * delta
        // Drag.
        exp.debrisVel[idx] *= 0.96
        exp.debrisVel[idx + 1] *= 0.96
        exp.debrisVel[idx + 2] *= 0.96
        positions[idx] = exp.debrisPos[idx]
        positions[idx + 1] = exp.debrisPos[idx + 1]
        positions[idx + 2] = exp.debrisPos[idx + 2]
        sizes[e * DEBRIS_COUNT + i] = (1 - t) * (2 + Math.random() * 2)
      }

      // Render flash and ring for the first active explosion only (v1 simplification).
      if (e === 0 || !flash.current.visible) {
        flash.current.position.copy(exp.position)
        flash.current.visible = t < 0.3
        const flashScale = t < 0.3 ? (1 - t / 0.3) * 12 : 0
        flash.current.scale.setScalar(flashScale)
        ;(flash.current.material as { opacity: number }).opacity = t < 0.3 ? (1 - t / 0.3) * 0.9 : 0

        ring.current.position.copy(exp.position)
        ring.current.visible = true
        const ringScale = t * 30
        ring.current.scale.setScalar(ringScale)
        ;(ring.current.material as { opacity: number }).opacity = (1 - t) * 0.5
      }
    }

    if (!hasActive) {
      flash.current.visible = false
      ring.current.visible = false
    }

    debrisGeometry.attributes.position.needsUpdate = true
    debrisGeometry.attributes.aSize.needsUpdate = true
  })

  return (
    <group ref={group}>
      {/* Flash sphere. */}
      <mesh ref={flash} visible={false} frustumCulled={false}>
        <sphereGeometry args={[1, 12, 8]} />
        <meshBasicMaterial
          color="#ffaa44"
          transparent
          opacity={0}
          blending={AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>

      {/* Shockwave ring. */}
      <mesh ref={ring} visible={false} frustumCulled={false} rotation={[Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.8, 1, 32]} />
        <meshBasicMaterial
          color="#ff6a2a"
          transparent
          opacity={0}
          side={2}
          blending={AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>

      {/* Debris particles. */}
      <points ref={debris} geometry={debrisGeometry} frustumCulled={false}>
        <shaderMaterial
          transparent
          depthWrite={false}
          blending={AdditiveBlending}
          toneMapped={false}
          vertexShader={/* glsl */ `
            attribute float aSize;
            void main() {
              vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
              gl_PointSize = aSize * (200.0 / -mvPosition.z);
              gl_Position = projectionMatrix * mvPosition;
            }
          `}
          fragmentShader={/* glsl */ `
            void main() {
              vec2 c = gl_PointCoord - vec2(0.5);
              float d = length(c);
              if (d > 0.5) discard;
              float alpha = 1.0 - d * 2.0;
              vec3 color = mix(vec3(1.0, 0.4, 0.1), vec3(1.0, 0.8, 0.3), 1.0 - d * 2.0);
              gl_FragColor = vec4(color, alpha);
            }
          `}
        />
      </points>
    </group>
  )
}
