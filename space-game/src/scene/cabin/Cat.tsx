import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { type Group, MeshStandardMaterial } from 'three'
import { CAT_WALK } from '../../game/cabin/layout'
import { CAT_NAME } from '../../game/cabin/lines'
import { useCabin } from '../../game/cabin/store'
import { MAT } from './materials'
import { cabinMotion } from './motion'

const PACE = 0.85
const HEARTS = 5

/** The ship's cat. Walks a loop, sits down when it feels like it, and outranks everyone. */
export function Cat() {
  const root = useRef<Group>(null!)
  const body = useRef<Group>(null!)
  const legs = useRef<Group>(null!)
  const tail = useRef<Group>(null!)
  const head = useRef<Group>(null!)
  const hearts = useRef<Group>(null!)
  const trip = useRef({ leg: 0, rest: 4, sit: 0, loved: 0, line: 0 })
  const [fur, stripe, pale, pink] = useMemo(() => [
    new MeshStandardMaterial({ color: '#f29a3f', roughness: 0.9 }),
    new MeshStandardMaterial({ color: '#b85f1f', roughness: 0.9 }),
    new MeshStandardMaterial({ color: '#fff1dd', roughness: 0.9 }),
    new MeshStandardMaterial({ color: '#ff8fb3', emissive: '#ff5f93', emissiveIntensity: 0.5 }),
  ], [])

  useFrame(({ clock }, delta) => {
    const t = clock.elapsedTime
    const dt = Math.min(delta, 0.1)
    const { cat, player, float, dance, heads } = cabinMotion
    const now = trip.current
    const near = Math.hypot(player.x - cat.x, player.z - cat.z) < 1.7
    let facing = root.current.rotation.y

    if (now.rest > 0) {
      now.rest -= dt
      // It will not walk off while someone is here to admire it.
      if (near) {
        now.rest = Math.max(now.rest, 1)
        facing = Math.atan2(player.x - cat.x, player.z - cat.z)
      }
    } else if (float < 0.2) {
      const to = CAT_WALK[(now.leg + 1) % CAT_WALK.length]
      const dx = to.x - cat.x
      const dz = to.z - cat.z
      const left = Math.hypot(dx, dz)
      if (near) now.rest = 1
      else if (left < 0.04) {
        now.leg = (now.leg + 1) % CAT_WALK.length
        now.rest = to.rest
      } else {
        const step = Math.min(left, PACE * dt)
        cat.x += (dx / left) * step
        cat.z += (dz / left) * step
        facing = Math.atan2(dx, dz)
      }
    }
    const walking = now.rest <= 0 && float < 0.2
    now.sit += ((walking ? 0 : 1) - now.sit) * Math.min(1, dt * 5)

    root.current.position.set(cat.x, float * (0.9 + Math.sin(t * 0.6) * 0.15), cat.z)
    const turn = Math.atan2(Math.sin(facing - root.current.rotation.y), Math.cos(facing - root.current.rotation.y))
    root.current.rotation.y += turn * Math.min(1, dt * 6)
    // Upside down, and entirely calm about it.
    root.current.rotation.z = float * (Math.PI * 0.9 + Math.sin(t * 0.5) * 0.4)
    body.current.rotation.x = -now.sit * 0.55
    body.current.position.y = 0.21 - now.sit * 0.035 + dance * Math.abs(Math.sin(t * 6.2)) * 0.05
    legs.current.children.forEach((leg, i) => {
      leg.rotation.x = walking ? Math.sin(t * 10 + (i % 3 === 0 ? 0 : Math.PI)) * 0.5 : float * Math.sin(t * 2 + i) * 0.5
      // Sitting folds the back legs away.
      leg.scale.y = i > 1 ? 1 - now.sit * 0.6 : 1
    })
    tail.current.rotation.z = Math.sin(t * 1.8) * 0.35
    tail.current.rotation.x = -0.5 + now.sit * 0.9
    head.current.scale.setScalar(heads)
    head.current.rotation.z = Math.sin(t * 0.7) * 0.06

    const { line } = useCabin.getState()
    if (line && line.by === CAT_NAME && line.id !== now.line) { now.line = line.id; now.loved = 1.6 }
    now.loved = Math.max(0, now.loved - dt)
    hearts.current.visible = now.loved > 0
    hearts.current.children.forEach((heart, i) => {
      const rise = 1.6 - now.loved - i * 0.12
      heart.position.set(Math.sin(i * 2.4) * 0.17, 0.5 + rise * 0.4, Math.cos(i * 2.4) * 0.1)
      heart.scale.setScalar(rise > 0 ? Math.min(1, now.loved * 2) * 0.8 : 0)
    })
  })

  return (
    <group ref={root}>
      <group ref={body} position-y={0.21}>
        <mesh rotation-x={Math.PI / 2} material={fur} castShadow><capsuleGeometry args={[0.095, 0.24, 6, 16]} /></mesh>
        {[-0.08, 0, 0.08].map((z) => <mesh key={z} position={[0, 0.004, z - 0.03]} material={stripe} scale={[1, 1, 0.3]}><torusGeometry args={[0.094, 0.006, 6, 20, Math.PI]} /></mesh>)}
        <mesh position={[0, -0.02, 0.13]} material={pale}><sphereGeometry args={[0.08, 14, 10]} /></mesh>
        <group ref={head} position={[0, 0.1, 0.2]}>
          <mesh material={fur} castShadow><sphereGeometry args={[0.1, 20, 14]} /></mesh>
          <mesh position={[0, -0.025, 0.07]} scale={[1.1, 0.75, 0.8]} material={pale}><sphereGeometry args={[0.05, 14, 10]} /></mesh>
          <mesh position={[0, -0.006, 0.112]} material={pink}><sphereGeometry args={[0.011, 8, 6]} /></mesh>
          {[-1, 1].map((side) => (
            <group key={side}>
              <mesh position={[side * 0.06, 0.09, -0.005]} rotation-z={side * -0.3} material={fur}><coneGeometry args={[0.036, 0.075, 4]} /></mesh>
              <mesh position={[side * 0.04, 0.022, 0.088]} material={MAT.dark}><sphereGeometry args={[0.0145, 10, 8]} /></mesh>
            </group>
          ))}
          {/* An admiral wears the hat. */}
          <group position={[0, 0.095, 0]} rotation-x={-0.12}>
            <mesh material={MAT.dark} scale={[1, 1, 0.42]}><cylinderGeometry args={[0.03, 0.085, 0.06, 20]} /></mesh>
            <mesh position={[0, 0.012, 0.034]} material={MAT.useGlow}><sphereGeometry args={[0.01, 8, 6]} /></mesh>
          </group>
        </group>
        <group ref={tail} position={[0, 0.04, -0.2]}>
          <mesh position={[0, 0.12, -0.03]} rotation-x={-0.2} material={fur}><capsuleGeometry args={[0.02, 0.22, 4, 10]} /></mesh>
          <mesh position={[0, 0.25, -0.055]} material={pale}><sphereGeometry args={[0.026, 10, 8]} /></mesh>
        </group>
      </group>
      <group ref={legs}>
        {[[-0.055, 0.12], [0.055, 0.12], [-0.055, -0.12], [0.055, -0.12]].map(([x, z]) => (
          <group key={`${x},${z}`} position={[x, 0.17, z]}>
            <mesh position-y={-0.08} material={fur}><capsuleGeometry args={[0.024, 0.1, 4, 8]} /></mesh>
            <mesh position={[0, -0.145, 0.012]} material={pale}><sphereGeometry args={[0.028, 10, 8]} /></mesh>
          </group>
        ))}
      </group>
      <group ref={hearts}>
        {Array.from({ length: HEARTS }, (_, i) => (
          <group key={i}>
            {[-1, 1].map((side) => <mesh key={side} position={[side * 0.011, 0, 0]} rotation-z={side * -0.7} material={pink}><capsuleGeometry args={[0.017, 0.028, 4, 8]} /></mesh>)}
          </group>
        ))}
      </group>
    </group>
  )
}
