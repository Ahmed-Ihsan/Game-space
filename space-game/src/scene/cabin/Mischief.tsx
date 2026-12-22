import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import {
  CanvasTexture, type Group, type InstancedMesh, Object3D, type PointLight, RepeatWrapping, SRGBColorSpace, type SpotLight, Vector3,
} from 'three'
import { audio } from '../../audio/AudioEngine'
import { FURNITURE, isWalkable, REACTOR } from '../../game/cabin/layout'
import { useCabin } from '../../game/cabin/store'
import { DUCK } from './duck'
import { Lettering } from './kit'
import { COLOR, MAT } from './materials'
import { cabinMotion, reducedMotion } from './motion'
import { playTrack } from './operate'

/** The red button, and everything it does. */
export function Mischief() {
  return (
    <>
      <CabinClock />
      <Button />
      <DiscoLights />
      <DuckRain />
    </>
  )
}

const BIG_HEAD = 2.3

/** Runs the pranks' clocks and eases their effects in and out. */
function CabinClock() {
  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.1)
    const { tick, music } = useCabin.getState()
    const before = useCabin.getState().prank?.kind
    tick(dt)
    const prank = useCabin.getState().prank?.kind
    if (prank !== before) playTrack()
    const ease = 1 - Math.exp(-2.2 * dt)
    cabinMotion.float += ((prank === 'gravity' ? 1 : 0) - cabinMotion.float) * ease
    cabinMotion.dance += ((prank === 'disco' || music === 'disco' ? 1 : 0) - cabinMotion.dance) * ease
    cabinMotion.heads += ((prank === 'heads' ? BIG_HEAD : 1) - cabinMotion.heads) * (1 - Math.exp(-5 * dt))
  })
  return null
}

function hazardTexture(): CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 64
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = COLOR.use
  ctx.fillRect(0, 0, 64, 64)
  ctx.fillStyle = COLOR.dark
  for (const x of [-64, 0, 64]) {
    ctx.beginPath()
    ctx.moveTo(x, 64); ctx.lineTo(x + 32, 64); ctx.lineTo(x + 96, 0); ctx.lineTo(x + 64, 0)
    ctx.fill()
  }
  const texture = new CanvasTexture(canvas)
  texture.wrapS = texture.wrapT = RepeatWrapping
  texture.repeat.set(8, 1)
  texture.colorSpace = SRGBColorSpace
  return texture
}

function Button() {
  const { x, z } = FURNITURE.button
  const cap = useRef<Group>(null!)
  const pressed = useRef({ count: 0, down: 0 })
  const stripes = useMemo(() => hazardTexture(), [])
  useFrame(({ clock }, delta) => {
    const { presses } = useCabin.getState()
    const state = pressed.current
    if (presses !== state.count) { state.count = presses; state.down = presses > 0 ? 1 : 0 }
    state.down = Math.max(0, state.down - delta * 2.5)
    cap.current.position.y = 1.02 - state.down * 0.05
    const lamp = cap.current.children[1] as PointLight
    lamp.intensity = 0.8 + Math.sin(clock.elapsedTime * 2.4) * 0.35
  })
  return (
    <group position={[x, 0, z]} rotation-y={Math.atan2(REACTOR.x + 1.4 - x, REACTOR.z + 0.4 - z)}>
      <mesh position-y={0.44} material={MAT.shell} castShadow><cylinderGeometry args={[0.2, 0.27, 0.88, 28]} /></mesh>
      <mesh position-y={0.92}><cylinderGeometry args={[0.25, 0.25, 0.1, 32]} /><meshStandardMaterial map={stripes} roughness={0.5} /></mesh>
      <mesh position-y={0.98} material={MAT.dark}><cylinderGeometry args={[0.2, 0.22, 0.03, 32]} /></mesh>
      <group ref={cap} position-y={1.02}>
        <mesh scale={[1, 0.62, 1]}>
          <sphereGeometry args={[0.145, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2]} />
          <meshStandardMaterial color={COLOR.flare} emissive={COLOR.flare} emissiveIntensity={0.75} roughness={0.3} />
        </mesh>
        <pointLight position-y={0.3} color={COLOR.flare} distance={2.2} />
      </group>
      <group position={[0, 1.5, -0.12]}>
        <mesh material={MAT.dark} position-z={-0.012}><planeGeometry args={[0.86, 0.36]} /></mesh>
        <mesh material={MAT.dark} position-z={-0.014} rotation-y={Math.PI}><planeGeometry args={[0.86, 0.36]} /></mesh>
        <mesh material={MAT.dark} position={[0, -0.36, -0.03]}><cylinderGeometry args={[0.015, 0.015, 0.5, 8]} /></mesh>
        <Lettering text="Do not press" height={0.13} at={[0, 0, 0]} color={COLOR.shell} />
      </group>
    </group>
  )
}

const DISCO_COLORS = ['#ff4fa3', '#5cf0e4', '#ffc53d', '#8f7bff']

/** Slow sweeps of colour, never a flash: strobing can hurt people. */
function DiscoLights() {
  const lights = useRef<Group>(null!)
  const still = useMemo(() => reducedMotion(), [])
  useFrame(({ clock }) => {
    const t = still ? 0 : clock.elapsedTime * 0.7
    const { dance, player } = cabinMotion
    lights.current.children.forEach((child, i) => {
      const light = child as SpotLight
      const angle = t + (i * Math.PI * 2) / DISCO_COLORS.length
      light.position.set(player.x, 3.3, player.z)
      light.target.position.set(player.x + Math.cos(angle) * 3.4, 0.4, player.z + Math.sin(angle) * 3.4)
      light.target.updateMatrixWorld()
      light.intensity = dance * 60
    })
  })
  return (
    // Always there, at nothing: a new light would make every material aboard compile again.
    <group ref={lights}>
      {DISCO_COLORS.map((color) => <spotLight key={color} color={color} intensity={0} angle={0.5} penumbra={0.6} distance={12} decay={1.4} />)}
    </group>
  )
}

const DUCKS = 90
const DUCK_SIZE = 0.62
const DUCK_GRAVITY = 7

function DuckRain() {
  const meshes = useRef<(InstancedMesh | null)[]>([])
  const ducks = useMemo(() => Array.from({ length: DUCKS }, () => ({ at: new Vector3(), speed: new Vector3(), turn: 0, spin: 0, wait: 0 })), [])
  const falling = useRef(false)
  const shrink = useRef(0)
  const place = useMemo(() => new Object3D(), [])

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05)
    const raining = useCabin.getState().prank?.kind === 'ducks'
    if (raining && !falling.current) {
      for (const duck of ducks) {
        // Somewhere near the player that is not inside a wall.
        let [x, z] = [cabinMotion.player.x, cabinMotion.player.z]
        for (let tries = 0; tries < 12; tries += 1) {
          const [tryX, tryZ] = [cabinMotion.player.x + (Math.random() - 0.5) * 7, cabinMotion.player.z + (Math.random() - 0.5) * 7]
          if (isWalkable(tryX, tryZ)) { [x, z] = [tryX, tryZ]; break }
        }
        duck.at.set(x, 3.3, z)
        duck.speed.set((Math.random() - 0.5) * 0.7, 0, (Math.random() - 0.5) * 0.7)
        duck.turn = Math.random() * 7
        duck.spin = (Math.random() - 0.5) * 7
        duck.wait = Math.random() * 6
      }
      shrink.current = 1
    }
    falling.current = raining
    if (!raining) shrink.current = Math.max(0, shrink.current - dt * 1.5)
    const visible = shrink.current > 0
    for (const mesh of meshes.current) if (mesh) mesh.visible = visible
    if (!visible) return

    ducks.forEach((duck, i) => {
      duck.wait -= dt
      if (duck.wait <= 0) {
        duck.speed.y -= DUCK_GRAVITY * dt
        const nextX = duck.at.x + duck.speed.x * dt
        const nextZ = duck.at.z + duck.speed.z * dt
        if (isWalkable(nextX, nextZ)) { duck.at.x = nextX; duck.at.z = nextZ }
        duck.at.y += duck.speed.y * dt
        duck.turn += duck.spin * dt
        if (duck.at.y < 0.1 && duck.speed.y < 0) {
          duck.at.y = 0.1
          if (duck.speed.y < -2.4 && i % 5 === 0) audio.playSqueak(0.8 + Math.random() * 0.6)
          duck.speed.y = duck.speed.y < -0.8 ? duck.speed.y * -0.5 : 0
          duck.speed.x *= 0.7
          duck.speed.z *= 0.7
          duck.spin *= 0.4
        }
      }
      place.position.copy(duck.at)
      place.rotation.y = duck.turn
      place.scale.setScalar(duck.wait > 0 ? 0 : DUCK_SIZE * shrink.current)
      place.updateMatrix()
      for (const mesh of meshes.current) mesh?.setMatrixAt(i, place.matrix)
    })
    for (const mesh of meshes.current) if (mesh) mesh.instanceMatrix.needsUpdate = true
  })

  return ([[DUCK.body, DUCK.yellow], [DUCK.head, DUCK.yellow], [DUCK.beak, DUCK.orange]] as const).map(([geometry, material], i) => (
    <instancedMesh key={i} ref={(mesh) => { meshes.current[i] = mesh }} args={[geometry, material, DUCKS]} frustumCulled={false} visible={false} />
  ))
}
