import { useRef, useEffect } from 'react'
import { useFrame } from '@react-three/fiber'
import { type Mesh } from 'three'
import { ship } from '../game/shipState'
import { useGameStore } from '../game/store'

/**
 * Shield bubble around the local ship. Flashes blue and ripples when the
 * ship takes damage. Monitors the store's HP for decreases.
 */
export function ShieldEffect() {
  const mesh = useRef<Mesh>(null!)
  const hp = useGameStore((state) => state.hp)
  const prevHp = useRef(hp)
  const flashTime = useRef(0)

  // Trigger flash when HP drops.
  useEffect(() => {
    if (hp < prevHp.current) {
      flashTime.current = 0.5 // 500ms flash
    }
    prevHp.current = hp
  }, [hp])

  useFrame((_, delta) => {
    const m = mesh.current
    if (!m) return
    m.position.copy(ship.position)

    if (flashTime.current > 0) {
      flashTime.current -= delta
      const t = 1 - flashTime.current / 0.5 // 0→1
      // Ripple: scale grows, opacity fades.
      const scale = 1 + t * 0.5
      m.scale.setScalar(scale)
      const mat = m.material as { opacity: number; transparent: boolean }
      mat.opacity = (1 - t) * 0.6
      m.visible = true
    } else {
      m.visible = false
    }
  })

  return (
    <mesh ref={mesh} visible={false} frustumCulled={false}>
      <sphereGeometry args={[4, 24, 16]} />
      <meshBasicMaterial
        color="#38bdf8"
        transparent
        opacity={0}
        wireframe
        toneMapped={false}
        depthWrite={false}
      />
    </mesh>
  )
}
