import { useMemo, useRef, type ReactNode } from 'react'
import { useFrame } from '@react-three/fiber'
import { type Group, MeshStandardMaterial, type Mesh } from 'three'
import type { CrewMember } from '../../game/shipInterior'
import { useGameStore } from '../../game/store'
import { COLOR, MAT } from './materials'
import { cabinMotion } from './motion'

interface Look { skin: string; hair: string; build: number; tall: number }
const LOOKS: Record<string, Look> = {
  'pilot-1': { skin: '#c98d66', hair: '#2b2233', build: 1, tall: 1 },
  'engineer-1': { skin: '#e8b999', hair: '#b5502c', build: 1.22, tall: 0.93 },
  'medic-1': { skin: '#7a4d38', hair: '#d9d4e6', build: 0.94, tall: 0.97 },
  'gunner-1': { skin: '#d9a27e', hair: '#ff5fa2', build: 1.08, tall: 1.03 },
  'quartermaster-1': { skin: '#a86f4d', hair: '#33261f', build: 0.92, tall: 1.17 },
}

/** Close enough that they turn to look, and wave. */
const NOTICE = 4.2
const plain = (color: string, roughness = 0.7) => new MeshStandardMaterial({ color, roughness })

export function Crew() {
  return useGameStore((state) => state.crew).map((member, i) => <Person key={member.id} member={member} index={i} />)
}

function Person({ member, index }: { member: CrewMember; index: number }) {
  const look = LOOKS[member.id]
  const [skin, hair, suit, trousers] = useMemo(() => [plain(look.skin, 0.55), plain(look.hair, 0.9), plain('#ffffff'), plain('#4c4080')], [look])
  const body = useRef<Group>(null!)
  const head = useRef<Group>(null!)
  const eyes = useRef<Group>(null!)
  const left = useRef<Group>(null!)
  const right = useRef<Group>(null!)
  const mood = useRef({ wave: 0, near: false })
  const suitMesh = useRef<Mesh<never, MeshStandardMaterial>>(null!)
  const [x, , z] = member.stationPosition

  useFrame(({ clock }, delta) => {
    const t = clock.elapsedTime + index * 1.7
    const { float, dance, heads, player } = cabinMotion
    // In full colour on duty, and in ship's white off it.
    suitMesh.current.material.color.set(member.assigned ? member.color : '#cfc8e4')

    const dx = player.x - x
    const dz = player.z - z
    const near = Math.hypot(dx, dz) < NOTICE
    if (near && !mood.current.near) mood.current.wave = 1.8
    mood.current.near = near
    mood.current.wave = Math.max(0, mood.current.wave - delta)
    const wave = Math.min(1, mood.current.wave * 3)

    const facing = near ? Math.atan2(dx, dz) : Math.sin(t * 0.2) * 0.8 + (z < 0 ? 0 : Math.PI)
    const turn = Math.atan2(Math.sin(facing - body.current.rotation.y), Math.cos(facing - body.current.rotation.y))
    body.current.rotation.y += turn * Math.min(1, delta * 4)

    // Weightless, each tumbles their own slow way.
    const step = Math.abs(Math.sin(t * 6.2))
    body.current.position.y = float * (0.75 + Math.sin(t * 0.7) * 0.18) + dance * step * 0.09
    body.current.rotation.x = float * Math.sin(t * 0.45) * 0.9
    body.current.rotation.z = float * Math.cos(t * 0.38) * 1.1 + dance * Math.sin(t * 3.1) * 0.13

    head.current.scale.setScalar(heads)
    head.current.rotation.z = Math.sin(t * 0.9) * 0.04 + dance * Math.sin(t * 6.2) * 0.16
    head.current.rotation.x = Math.sin(t * 0.6) * 0.03
    eyes.current.scale.y = Math.sin(t * 1.3) > 0.985 ? 0.1 : 1

    const swing = Math.sin(t * 1.4) * 0.05
    left.current.rotation.z = -0.12 - swing - dance * (1.3 + Math.sin(t * 6.2) * 0.9) - float * 1.1
    left.current.rotation.x = swing
    right.current.rotation.z = 0.12 + swing + dance * (1.3 - Math.sin(t * 6.2) * 0.9) + float * 1.1 + wave * (2.3 + Math.sin(t * 13) * 0.35)
    right.current.rotation.x = -swing
  })

  return (
    <group position={[x, 0, z]} scale={[look.build, look.tall, look.build]}>
      <group ref={body}>
        {[-1, 1].map((side) => (
          <group key={side} position-x={side * 0.1}>
            <mesh position-y={0.48} material={trousers}><capsuleGeometry args={[0.082, 0.62, 4, 12]} /></mesh>
            <mesh position={[0, 0.06, 0.04]} scale={[1, 0.7, 1.55]} material={MAT.dark}><sphereGeometry args={[0.095, 14, 10]} /></mesh>
          </group>
        ))}
        <mesh ref={suitMesh} position-y={1.1} scale={[1, 1, 0.76]} material={suit} castShadow><capsuleGeometry args={[0.2, 0.34, 6, 20]} /></mesh>
        <mesh position-y={0.88} rotation-x={Math.PI / 2} scale={[1, 0.78, 1]} material={MAT.dark}><torusGeometry args={[0.192, 0.024, 8, 28]} /></mesh>
        {/* A badge in the colour of their job. */}
        <mesh position={[0.09, 1.24, 0.148]}><sphereGeometry args={[0.028, 12, 8]} /><meshStandardMaterial color={member.color} emissive={member.color} emissiveIntensity={0.7} /></mesh>
        {([[left, -1], [right, 1]] as const).map(([arm, side]) => (
          <group key={side} ref={arm} position={[side * 0.225, 1.33, 0]}>
            <mesh position-y={-0.22} material={suit}><capsuleGeometry args={[0.058, 0.38, 4, 12]} /></mesh>
            <mesh position-y={-0.48} material={skin}><sphereGeometry args={[0.062, 14, 10]} /></mesh>
          </group>
        ))}
        <mesh position-y={1.46} material={skin}><cylinderGeometry args={[0.06, 0.07, 0.12, 12]} /></mesh>
        <group ref={head} position-y={1.5}>
          <mesh position-y={0.16} scale={[1, 1.12, 1]} material={skin} castShadow><sphereGeometry args={[0.155, 28, 20]} /></mesh>
          <mesh position={[0, 0.14, 0.158]} material={skin}><sphereGeometry args={[0.026, 10, 8]} /></mesh>
          <group ref={eyes} position={[0, 0.185, 0.137]}>
            {[-0.055, 0.055].map((at) => <mesh key={at} position-x={at} material={MAT.dark}><sphereGeometry args={[0.02, 12, 8]} /></mesh>)}
          </group>
          <mesh position={[0, 0.088, 0.136]} rotation={[0.2, 0, Math.PI]} material={MAT.dark}><torusGeometry args={[0.038, 0.007, 6, 14, Math.PI]} /></mesh>
          <Features id={member.id} hair={hair} />
        </group>
      </group>
      <mesh position-y={0.012} rotation-x={-Math.PI / 2}>
        <ringGeometry args={[0.4, 0.45, 40]} />
        <meshBasicMaterial color={COLOR.use} transparent opacity={member.assigned ? 0.95 : 0.45} toneMapped={false} />
      </mesh>
    </group>
  )
}

/** What tells them apart. Measured from the neck, looking along +z. */
function Features({ id, hair }: { id: string; hair: MeshStandardMaterial }): ReactNode {
  switch (id) {
    case 'pilot-1': return (
      <>
        <mesh position={[0, 0.17, -0.025]} material={hair}><sphereGeometry args={[0.165, 20, 14, 0, Math.PI * 2, 0, 1.75]} /></mesh>
        <mesh position={[0, 0.3, 0]} rotation-x={-0.08} material={MAT.shell}><cylinderGeometry args={[0.2, 0.158, 0.09, 28]} /></mesh>
        <mesh position={[0, 0.262, 0.12]} rotation-x={0.25} scale={[1, 1, 0.75]} material={MAT.dark}><cylinderGeometry args={[0.135, 0.135, 0.014, 24, 1, false, -Math.PI / 2, Math.PI]} /></mesh>
      </>
    )
    case 'engineer-1': return (
      <>
        <mesh position={[0, 0.045, 0.075]} scale={[1, 1.25, 0.85]} material={hair}><sphereGeometry args={[0.13, 20, 14]} /></mesh>
        {[-0.066, 0.066].map((x) => (
          <mesh key={x} position={[x, 0.28, 0.1]} rotation-x={1.0} material={MAT.shade}><cylinderGeometry args={[0.05, 0.05, 0.05, 16]} /></mesh>
        ))}
        <mesh position-y={0.265} rotation-x={Math.PI / 2 - 0.15} material={MAT.dark}><torusGeometry args={[0.152, 0.015, 6, 28]} /></mesh>
      </>
    )
    case 'medic-1': return (
      <>
        <mesh position={[0, 0.18, -0.03]} material={hair}><sphereGeometry args={[0.166, 20, 14, 0, Math.PI * 2, 0, 1.65]} /></mesh>
        <mesh position={[0, 0.34, -0.09]} material={hair}><sphereGeometry args={[0.085, 16, 12]} /></mesh>
        {[-0.057, 0.057].map((x) => <mesh key={x} position={[x, 0.185, 0.158]} material={MAT.shell}><torusGeometry args={[0.043, 0.007, 8, 22]} /></mesh>)}
      </>
    )
    case 'gunner-1': return (
      <>
        {[-0.1, -0.05, 0, 0.05, 0.1].map((z, i) => (
          <mesh key={z} position={[0, 0.355 - Math.abs(i - 2) * 0.014, z]} rotation-x={z * 4} material={hair}><coneGeometry args={[0.035, 0.17, 8]} /></mesh>
        ))}
        <mesh position-y={0.17} material={MAT.dark}><torusGeometry args={[0.168, 0.014, 6, 28, Math.PI]} /></mesh>
        {[-0.165, 0.165].map((x) => <mesh key={x} position={[x, 0.16, 0]} rotation-z={Math.PI / 2} material={MAT.dark}><cylinderGeometry args={[0.055, 0.055, 0.04, 18]} /></mesh>)}
      </>
    )
    default: return (
      <>
        <mesh position={[0, 0.18, -0.03]} material={hair}><sphereGeometry args={[0.164, 20, 14, 0, Math.PI * 2, 0, 1.4]} /></mesh>
        {[-1, 1].map((side) => <mesh key={side} position={[side * 0.037, 0.115, 0.158]} rotation-z={side * -1.25} material={hair}><capsuleGeometry args={[0.018, 0.05, 4, 8]} /></mesh>)}
        <mesh position-y={0.245} rotation-x={Math.PI / 2} material={MAT.padding}><torusGeometry args={[0.15, 0.022, 8, 28]} /></mesh>
      </>
    )
  }
}
