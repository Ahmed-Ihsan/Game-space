import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import {
  AdditiveBlending, type Camera, type Group, type Mesh, type MeshBasicMaterial, type MeshStandardMaterial, type PerspectiveCamera, Vector3,
} from 'three'
import { audio } from '../../audio/AudioEngine'
import { APPROACHES, createDocking, DOCK_RADIUS, START_DISTANCE, stepDocking, type DockingState } from '../../game/cabin/docking'
import type { DrillId } from '../../game/cabin/drills'
import { basketPoints, BALL_RADIUS, createHoops, HOOP, stepHoops, throwBall, type HoopsState } from '../../game/cabin/hoops'
import { REACTOR } from '../../game/cabin/layout'
import { BAND_COUNT, createSequence, pressBand, stepSequence, type SequenceState } from '../../game/cabin/reactorSequence'
import { useCabin } from '../../game/cabin/store'
import { createRange, rayToSphere, shootRange, stepRange, type RangeState } from '../../game/cabin/targetRange'
import { lookDirection } from '../../game/walk'
import { drillKeys } from '../../hooks/drillKeys'
import { walkInput } from '../../hooks/walkInput'
import { DUCK } from './duck'
import { Block } from './kit'
import { COLOR, MAT } from './materials'
import { cabinMotion } from './motion'
import { BAND_COLORS } from './bands'

/** The playing pieces of the four drills. The rules are in `game/cabin`. */
export function Drills() {
  return (
    <>
      <TargetRange />
      <Hoops />
      <ReactorSequence />
      <Docking />
    </>
  )
}

/**
 * Holds one drill's state: made when play starts, stepped while the player is in
 * control, and dropped when they leave. Losing the mouse pauses it.
 */
function useDrill<T>(id: DrillId, create: () => T, step: (game: T, dt: number, camera: { position: Vector3; look: Vector3 }) => void) {
  const game = useRef<T | null>(null)
  const phase = useRef('')
  useFrame(({ camera }, delta) => {
    const { drill } = useCabin.getState()
    const now = drill?.id === id ? drill.phase : ''
    if (now !== phase.current) {
      if (now === 'playing') {
        game.current = create()
        walkInput.act = false
        drillKeys.band = null
      } else if (now !== 'over') game.current = null
      phase.current = now
    }
    if (now === 'playing' && game.current && cabinMotion.active) {
      step(game.current, Math.min(delta, 0.05), { position: camera.position, look: lookDirection(camera.quaternion) })
    }
  })
  return game
}

/** Tells the HUD, but only when something it shows has changed. */
function report(score: number, timeLeft: number | null, note?: string): void {
  const { drill, updateDrill } = useCabin.getState()
  const seconds = timeLeft === null ? null : Math.ceil(timeLeft)
  if (!drill || (drill.score === score && drill.timeLeft === seconds && (note === undefined || note === drill.note))) return
  updateDrill({ score, timeLeft: seconds, note: note ?? drill.note })
}

function takeShot(): boolean {
  const { act } = walkInput
  walkInput.act = false
  return act
}

/** Rising for good news, falling for bad. */
const chime = (good: boolean) => {
  audio.playNote(good ? 660 : 220, 0.12, 'triangle', 0.18)
  audio.playNote(good ? 990 : 150, 0.22, 'triangle', 0.16, 0.08)
}

/** How far to the right to hold something. A tall screen is narrower. */
const sideways = (camera: Camera, x: number) => x * Math.min(1, (camera as PerspectiveCamera).aspect * 0.9)

// ── Target range ──

const MAX_TARGETS = 14
const BURSTS = 6

function TargetRange() {
  const pool = useRef<Group>(null!)
  const beam = useRef<Mesh<never, MeshBasicMaterial>>(null!)
  const bursts = useRef<Group>(null!)
  const blaster = useRef<Group>(null!)
  const flash = useRef({ beam: 0, burst: 0, kick: 0 })

  const game = useDrill<RangeState>('range', createRange, (range, dt, { position, look }) => {
    stepRange(range, dt, Math.random)
    let note: string | undefined
    if (takeShot() && range.timeLeft > 0) {
      const hit = shootRange(range, position, look)
      audio.playLaser()
      flash.current.beam = flash.current.kick = 1
      const end = hit ? hit.position : position.clone().addScaledVector(look, 14)
      // The beam leaves the blaster, low and to the right, and ends where the player aimed.
      const muzzle = blaster.current.localToWorld(new Vector3(0, 0.03, -0.42))
      beam.current.position.copy(muzzle).lerp(end, 0.5)
      beam.current.scale.set(1, 1, muzzle.distanceTo(end))
      beam.current.lookAt(end)
      if (hit) {
        const burst = bursts.current.children[flash.current.burst++ % BURSTS]
        burst.position.copy(hit.position)
        burst.userData.age = 0
        ;((burst as Mesh).material as MeshBasicMaterial).color.set(hit.kind === 'duck' ? COLOR.flare : hit.kind === 'gold' ? COLOR.use : COLOR.orb)
        if (hit.kind === 'duck') audio.playSqueak(0.8)
        else chime(true)
        note = hit.kind === 'duck' ? 'That was a duck. 20 points off.' : range.streak > 1 ? `${range.streak} in a row` : ''
      } else note = 'Missed'
    }
    report(range.score, range.timeLeft, note)
    if (range.timeLeft === 0) useCabin.getState().finishDrill()
  })

  useFrame(({ clock, camera }, delta) => {
    const targets = game.current?.targets ?? []
    pool.current.children.forEach((child, i) => {
      const target = targets[i]
      child.visible = Boolean(target)
      if (!target) return
      child.position.copy(target.position)
      // Grow in on arrival and shrink out before leaving.
      child.scale.setScalar(target.radius * Math.min(1, target.life * 3))
      const [drone, duck] = child.children
      drone.visible = target.kind !== 'duck'
      duck.visible = !drone.visible
      if (drone.visible) {
        drone.lookAt(camera.position)
        ;((drone.children[0] as Mesh).material as MeshStandardMaterial).color.set(target.kind === 'gold' ? COLOR.use : COLOR.shell)
      } else duck.rotation.y = clock.elapsedTime * 1.5 + i
    })

    const drill = useCabin.getState().drill
    blaster.current.visible = drill?.id === 'range'
    flash.current.kick = Math.max(0, flash.current.kick - delta * 7)
    blaster.current.quaternion.copy(camera.quaternion)
    blaster.current.position.set(sideways(camera, 0.2), -0.23, -0.62 + flash.current.kick * 0.07).applyQuaternion(camera.quaternion).add(camera.position)
    flash.current.beam = Math.max(0, flash.current.beam - delta * 9)
    beam.current.visible = flash.current.beam > 0
    beam.current.material.opacity = flash.current.beam
    for (const burst of bursts.current.children) {
      const age = (burst.userData.age = (burst.userData.age ?? 1) + delta * 2.6)
      burst.visible = age < 1
      burst.scale.setScalar(0.3 + age * 1.1)
      ;((burst as Mesh).material as MeshBasicMaterial).opacity = 1 - age
      burst.lookAt(camera.position)
    }
  })

  return (
    <>
      <group ref={pool}>
        {Array.from({ length: MAX_TARGETS }, (_, i) => (
          <group key={i} visible={false}>
            <group>
              <mesh rotation-x={Math.PI / 2}><cylinderGeometry args={[1, 1, 0.24, 32]} /><meshStandardMaterial roughness={0.4} emissive="#ffffff" emissiveIntensity={0.08} /></mesh>
              <mesh position-z={0.125} material={MAT.padding}><ringGeometry args={[0.52, 0.78, 32]} /></mesh>
              <mesh position-z={0.13} material={MAT.orbGlow}><circleGeometry args={[0.27, 24]} /></mesh>
              {[-1, 1].map((side) => <mesh key={side} position-x={side * 1.2} material={MAT.dark} rotation-z={Math.PI / 2}><capsuleGeometry args={[0.13, 0.34, 4, 10]} /></mesh>)}
            </group>
            <group scale={3.6}>
              <mesh geometry={DUCK.body} material={DUCK.yellow} />
              <mesh geometry={DUCK.head} material={DUCK.yellow} />
              <mesh geometry={DUCK.beak} material={DUCK.orange} />
            </group>
          </group>
        ))}
      </group>
      <mesh ref={beam} visible={false}>
        <boxGeometry args={[0.018, 0.018, 1]} />
        <meshBasicMaterial color={COLOR.orb} transparent toneMapped={false} blending={AdditiveBlending} />
      </mesh>
      <group ref={bursts}>
        {Array.from({ length: BURSTS }, (_, i) => (
          <mesh key={i} visible={false}>
            <ringGeometry args={[0.42, 0.5, 28]} />
            <meshBasicMaterial transparent toneMapped={false} depthWrite={false} />
          </mesh>
        ))}
      </group>
      <group ref={blaster} visible={false} scale={0.8}>
        <Block size={[0.075, 0.1, 0.42]} at={[0, 0.02, -0.12]} material={MAT.shell} radius={0.03} />
        <mesh position={[0, 0.03, -0.36]} rotation-x={Math.PI / 2} material={MAT.dark}><cylinderGeometry args={[0.022, 0.03, 0.12, 16]} /></mesh>
        <Block size={[0.05, 0.16, 0.07]} at={[0, -0.07, 0.02]} material={MAT.use} radius={0.02} />
        {[-0.2, -0.13, -0.06].map((z) => <Block key={z} size={[0.082, 0.05, 0.02]} at={[0, 0.03, z]} material={MAT.orbGlow} radius={0.006} />)}
      </group>
    </>
  )
}

// ── Hoops ──

const MAX_BALLS = 24
const THROW_GAP = 0.35

function Hoops() {
  const balls = useRef<Group>(null!)
  const hoop = useRef<Group>(null!)
  const held = useRef<Mesh>(null!)
  const rest = useRef({ wait: 0, glow: 0 })

  const game = useDrill<HoopsState>('hoops', createHoops, (hoops, dt, { position, look }) => {
    rest.current.wait -= dt
    if (takeShot() && rest.current.wait <= 0 && hoops.timeLeft > 0) {
      throwBall(hoops, position, look)
      rest.current.wait = THROW_GAP
      audio.playNote(170, 0.1, 'sine', 0.2)
    }
    const points = basketPoints(position.z)
    const made = stepHoops(hoops, dt, points)
    if (made > 0) {
      chime(true)
      rest.current.glow = 1
    }
    const where = points === 3 ? 'Three points from here' : 'Two points from here'
    report(hoops.score, hoops.timeLeft, where)
    if (hoops.timeLeft === 0) useCabin.getState().finishDrill()
  })

  useFrame(({ camera }, delta) => {
    const hoops = game.current
    hoop.current.position.x = hoops?.hoopX ?? HOOP.x
    balls.current.children.forEach((child, i) => {
      const ball = hoops?.balls[i]
      child.visible = Boolean(ball)
      if (!ball) return
      child.position.copy(ball.position)
      child.rotation.x = ball.age * 4
    })
    rest.current.glow = Math.max(0, rest.current.glow - delta * 1.6)
    const rim = hoop.current.children[0] as Mesh<never, MeshStandardMaterial>
    rim.material.emissiveIntensity = 0.25 + rest.current.glow * 2.5
    // The next ball, ready in the hand.
    held.current.visible = useCabin.getState().drill?.id === 'hoops' && rest.current.wait <= 0
    held.current.position.set(sideways(camera, 0.22), -0.42, -0.95).applyQuaternion(camera.quaternion).add(camera.position)
  })

  return (
    <>
      <group ref={hoop} position={[HOOP.x, HOOP.y, 0]}>
        <mesh position-z={HOOP.z} rotation-x={Math.PI / 2} castShadow>
          <torusGeometry args={[HOOP.radius, 0.028, 10, 40]} />
          <meshStandardMaterial color="#ff8a2a" emissive="#ff8a2a" roughness={0.4} />
        </mesh>
        {/* The net. */}
        <mesh position={[0, -0.26, HOOP.z]}>
          <cylinderGeometry args={[HOOP.radius, HOOP.radius * 0.62, 0.5, 14, 4, true]} />
          <meshBasicMaterial color={COLOR.shell} wireframe transparent opacity={0.5} />
        </mesh>
        <mesh position={[0, 0.45, 16.5]}>
          <boxGeometry args={[1.9, 1.3, 0.04]} />
          <meshStandardMaterial color={COLOR.shell} transparent opacity={0.22} roughness={0.1} depthWrite={false} />
        </mesh>
        {[[0, 1.1, 1.96, 0.06], [0, -0.2, 1.96, 0.06], [0, 0.55, 0.62, 0.035], [0, 0.13, 0.62, 0.035]].map(([x, y, w, h]) => (
          <mesh key={y} position={[x, y, 16.5]} material={MAT.shell}><boxGeometry args={[w, h, 0.06]} /></mesh>
        ))}
        {[-0.97, 0.97].map((x) => <mesh key={x} position={[x, 0.45, 16.5]} material={MAT.shell}><boxGeometry args={[0.06, 1.36, 0.06]} /></mesh>)}
        <mesh position={[0, 0, 16.38]} material={MAT.shade}><boxGeometry args={[0.16, 0.08, 0.3]} /></mesh>
        <mesh position={[0, 0.2, 17.02]} material={MAT.shade} castShadow><boxGeometry args={[0.14, 0.14, 1.05]} /></mesh>
        <mesh position={[0, 1.55, 17.5]} material={MAT.shade}><boxGeometry args={[0.14, 2.8, 0.14]} /></mesh>
      </group>
      <group ref={balls}>
        {Array.from({ length: MAX_BALLS }, (_, i) => (
          <mesh key={i} material={MAT.use} visible={false} castShadow><sphereGeometry args={[BALL_RADIUS, 22, 16]} /></mesh>
        ))}
      </group>
      <mesh ref={held} material={MAT.use} visible={false}><sphereGeometry args={[BALL_RADIUS * 0.85, 24, 18]} /></mesh>
    </>
  )
}

// ── Reactor sequence ──

/** Top to bottom, as they are numbered. */
const BAND_HEIGHTS = [2.55, 2.0, 1.45, 0.9]
const BAND_NOTES = [784, 622, 466, 370]

function ReactorSequence() {
  const bands = useRef<Group>(null!)
  const spheres = useMemo(() => BAND_HEIGHTS.map((y) => new Vector3(REACTOR.x + REACTOR.core * 0.8, y, REACTOR.z)), [])

  const press = (sequence: SequenceState, band: number) => {
    const result = pressBand(sequence, band)
    if (result === 'ignored') return
    audio.playNote(result === 'wrong' ? 110 : BAND_NOTES[band], 0.35, result === 'wrong' ? 'sawtooth' : 'triangle', 0.18)
    if (result === 'round') chime(true)
    report(sequence.score, null, result === 'round' ? 'Right. One more is added' : `${sequence.repeated} of ${sequence.steps.length}`)
    if (result === 'wrong') useCabin.getState().finishDrill()
  }

  const game = useDrill<SequenceState>('reactor', () => createSequence(Math.random), (sequence, dt, { position, look }) => {
    const before = sequence.phase
    const lit = stepSequence(sequence, dt)
    if (lit !== null && sequence.phase === 'show') audio.playNote(BAND_NOTES[lit], 0.35)
    if (sequence.phase === 'show') report(sequence.score, null, sequence.clock > 0.6 || sequence.score === 0 ? 'Watch' : undefined)
    else if (before === 'show') report(sequence.score, null, 'Your turn')

    if (drillKeys.band !== null) {
      press(sequence, drillKeys.band)
      drillKeys.band = null
    } else if (takeShot()) {
      // Aiming at a band and clicking works too.
      const distances = spheres.map((center) => rayToSphere(position, look, center, 0.32))
      const nearest = distances.indexOf(Math.min(...distances))
      if (distances[nearest] < Infinity) press(sequence, nearest)
    }
  })

  useFrame(({ clock }) => {
    const sequence = game.current
    bands.current.children.forEach((child, i) => {
      const { material } = child as Mesh<never, MeshStandardMaterial>
      const lit = sequence?.lit === i
      const glow = lit ? 1 : sequence ? 0.02 : 0.35 + Math.sin(clock.elapsedTime * 1.2 + i * 0.9) * 0.2
      material.emissiveIntensity += (glow - material.emissiveIntensity) * 0.4
      // The others go dark in play, so the lit one keeps its colour and still stands out.
      material.color.set(BAND_COLORS[i]).multiplyScalar(sequence && !lit ? 0.32 : 0.8)
      const size = child.scale.x + ((lit ? 1.07 : 1) - child.scale.x) * 0.3
      child.scale.setScalar(size)
    })
  })

  return (
    <group ref={bands} position={[REACTOR.x, 0, REACTOR.z]}>
      {Array.from({ length: BAND_COUNT }, (_, i) => (
        <mesh key={i} position-y={BAND_HEIGHTS[i]} rotation-x={Math.PI / 2}>
          <torusGeometry args={[REACTOR.core - 0.06, 0.115, 14, 56]} />
          <meshStandardMaterial color={BAND_COLORS[i]} emissive={BAND_COLORS[i]} emissiveIntensity={0.2} roughness={0.35} />
        </mesh>
      ))}
    </group>
  )
}

// ── Docking ──

/** The port reaches the glass here. */
const GLASS_Z = -12.6
const EYE_Y = 1.5
const TUNNEL = 7

function Docking() {
  const port = useRef<Group>(null!)
  const lamp = useRef<Mesh<never, MeshBasicMaterial>>(null!)
  const shake = useRef(0)

  const game = useDrill<DockingState>('docking', () => createDocking(Math.random), (docking, dt) => {
    // Flying toward the port moves it the other way across the window.
    const { x, y } = drillKeys.steer()
    const result = stepDocking(docking, dt, { x: -x, y: -y }, Math.random)
    let note: string | undefined
    if (result) {
      const points = docking.last!.points
      note = result === 'missed' ? 'Missed the port' : points > 85 ? `Perfect, ${points} points` : `Docked, ${points} points`
      chime(result === 'docked')
      if (result === 'missed') shake.current = 1
    } else if (docking.distance < START_DISTANCE * 0.62) note = `Port ${docking.approach} of ${APPROACHES}`
    report(docking.score, null, note ?? useCabin.getState().drill?.note)
    if (docking.over) useCabin.getState().finishDrill()
  })

  useFrame(({ clock }, delta) => {
    const docking = game.current
    port.current.visible = Boolean(docking && !docking.over)
    shake.current = Math.max(0, shake.current - delta * 2)
    if (!docking) return
    const jolt = Math.sin(clock.elapsedTime * 60) * shake.current * 0.06
    port.current.position.set(docking.x + jolt, EYE_Y + docking.y, GLASS_Z - docking.distance)
    const good = Math.hypot(docking.x, docking.y) < DOCK_RADIUS
    lamp.current.material.color.set(good ? COLOR.orb : BAND_COLORS[2])
  })

  return (
    <group ref={port} visible={false}>
      <mesh ref={lamp}><torusGeometry args={[1.75, 0.07, 10, 56]} /><meshBasicMaterial toneMapped={false} /></mesh>
      <mesh position-z={-0.12} material={MAT.shell}><torusGeometry args={[2.05, 0.26, 14, 56]} /></mesh>
      <mesh position-z={-TUNNEL / 2} rotation-x={Math.PI / 2}>
        <cylinderGeometry args={[1.8, 1.1, TUNNEL, 40, 1, true]} />
        <meshStandardMaterial color={COLOR.shade} side={1} emissive={COLOR.padding} emissiveIntensity={0.25} />
      </mesh>
      {[1.8, 3.6, 5.4].map((z) => <mesh key={z} position-z={-z} material={MAT.warmGlow}><torusGeometry args={[1.79 - z * 0.1, 0.02, 6, 48]} /></mesh>)}
      <mesh position-z={-TUNNEL} material={MAT.useGlow}><circleGeometry args={[0.22, 28]} /></mesh>
      <mesh position-z={-TUNNEL - 0.05} material={MAT.dark}><circleGeometry args={[1.2, 40]} /></mesh>
      {/* Station arms, so it reads as a place rather than a hoop. */}
      {[0, 1, 2, 3].map((i) => (
        <group key={i} rotation-z={Math.PI / 4 + (i * Math.PI) / 2}>
          <mesh position={[3.4, 0, -0.5]} rotation-z={Math.PI / 2} material={MAT.shell}><capsuleGeometry args={[0.22, 2.2, 6, 16]} /></mesh>
          <mesh position={[5, 0, -0.5]} material={MAT.warmGlow}><sphereGeometry args={[0.12, 12, 8]} /></mesh>
        </group>
      ))}
    </group>
  )
}
