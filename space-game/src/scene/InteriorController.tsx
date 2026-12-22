import { useEffect, useRef, useState, type ElementRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { PointerLockControls } from '@react-three/drei'
import { Euler, Quaternion, Vector3 } from 'three'
import { FURNITURE, moveInside, nearestStation, stationsWithCrew, type Station } from '../game/cabin/layout'
import { CAT_NAME } from '../game/cabin/lines'
import { useCabin } from '../game/cabin/store'
import { INTERIOR_SPAWN } from '../game/shipInterior'
import { useGameStore } from '../game/store'
import { turnView, walkDirection } from '../game/walk'
import { isTextEntry } from '../hooks/isTextEntry'
import { input } from '../hooks/useInput'
import { isTouchDevice } from '../hooks/useTilt'
import { walkInput } from '../hooks/walkInput'
import { cabinMotion, reducedMotion } from './cabin/motion'
import { act, operate } from './cabin/operate'

const EYE_HEIGHT = INTERIOR_SPAWN[1]
const MOVE_SPEED = 3.6
const SPRINT_SPEED = 6.2
/** How far the player rises with the gravity off. */
const FLOAT_HEIGHT = 0.95

/** Matches nothing. By default drei locks the mouse on any click, buttons included. */
const LOCK_ONLY_FROM_HERE = '#none'

/** Where the player is put for a drill, and which way they face. */
interface Spot { at: Vector3; yaw: number; pitch: number }
const spot = (x: number, y: number, z: number, yaw: number, pitch = 0): Spot => ({ at: new Vector3(x, y, z), yaw, pitch })
const SPOTS = {
  docking: spot(FURNITURE.pilotSeat.x, 1.5, FURNITURE.pilotSeat.z - 0.15, 0),
  range: spot(-3.1, EYE_HEIGHT, 7.2, Math.PI),
  hoops: spot(2.4, EYE_HEIGHT, 9, Math.PI, 0.12),
  reactor: spot(-5.2, EYE_HEIGHT, 0.8, 1.29),
  lounger: spot(FURNITURE.lounger.x, 0.95, FURNITURE.lounger.z + 0.35, -0.785, 0.98),
}
const HOLD_FAST = new Set(['docking', 'range', 'reactor'])
/** Ball players stay in the bay, and behind the line. */
const THROW_FROM = { min: 5, max: 13 }

const facing = new Euler(0, 0, 0, 'YXZ')
const wanted = new Quaternion()
const heading = new Vector3()

/** Walks the player round the ship, and turns keys into using things. */
export function InteriorController() {
  const controls = useRef<ElementRef<typeof PointerLockControls>>(null)
  const { camera, gl } = useThree()
  const at = useRef(new Vector3(...INTERIOR_SPAWN))
  const keys = useRef(new Set<string>())
  /** The spot the player is being moved to, until they arrive. */
  const going = useRef<Spot | null>(null)
  const last = useRef('')
  const [still] = useState(reducedMotion)

  useEffect(() => {
    camera.position.set(...INTERIOR_SPAWN)
    camera.rotation.set(0, 0, 0)
  }, [camera])

  useEffect(() => {
    const held = keys.current
    const inControl = () => isTouchDevice || Boolean(controls.current?.isLocked)
    /** Keys that start or resume something take the mouse too, as their buttons do. */
    const takeMouse = () => { if (!inControl()) controls.current?.lock() }
    const onKeyDown = (event: KeyboardEvent) => {
      if (isTextEntry(event.target)) return
      held.add(event.code)
      if (event.repeat) return
      const { drill, leaveDrill, resting, setResting, nearby } = useCabin.getState()
      const { exitShipInterior, interactNPC, setInteractNPC } = useGameStore.getState()
      switch (event.code) {
        case 'Escape':
        case 'KeyH':
          event.preventDefault()
          // One step back at a time.
          if (drill) leaveDrill()
          else if (interactNPC) setInteractNPC(null)
          else if (resting) setResting(false)
          else exitShipInterior()
          break
        case 'KeyF':
          if (drill?.phase === 'ready') { takeMouse(); act() }
          else if (drill?.phase === 'over') leaveDrill()
          else if (interactNPC) { setInteractNPC(null); takeMouse() }
          else if (resting) setResting(false)
          else if (nearby && !drill) operate(nearby.id)
          break
        case 'Space':
          if (!drill) break
          event.preventDefault()
          // A drill paused by losing the mouse carries on first, without a stray shot.
          if (drill.phase === 'playing' && !inControl()) takeMouse()
          else { takeMouse(); act() }
          break
      }
    }
    const onKeyUp = (event: KeyboardEvent) => held.delete(event.code)
    const letGo = () => held.clear()
    const onMouseDown = (event: MouseEvent) => { if (controls.current?.isLocked && event.button === 0) act() }
    const onClick = () => { controls.current?.lock() }
    const onContextMenu = (event: Event) => event.preventDefault()

    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    window.addEventListener('blur', letGo)
    window.addEventListener('mousedown', onMouseDown)
    gl.domElement.addEventListener('click', onClick)
    gl.domElement.addEventListener('contextmenu', onContextMenu)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
      window.removeEventListener('blur', letGo)
      window.removeEventListener('mousedown', onMouseDown)
      gl.domElement.removeEventListener('click', onClick)
      gl.domElement.removeEventListener('contextmenu', onContextMenu)
      // Clicks and keys in here must not fire or boost the ship on the way out.
      input.fire = input.boost = input.land = input.toggleView = false
    }
  }, [gl])

  useFrame(({ clock }, delta) => {
    const dt = Math.min(delta, 0.1)
    const { drill, resting, setResting, nearby, setNearby } = useCabin.getState()
    const { crew, interactNPC } = useGameStore.getState()
    const active = (isTouchDevice || Boolean(controls.current?.isLocked)) && !interactNPC
    cabinMotion.active = active

    // A drill or the lounger takes the player to its spot.
    const place = drill ? drill.id : resting ? 'lounger' : ''
    if (place !== last.current) {
      going.current = place ? SPOTS[place as keyof typeof SPOTS] : null
      // Getting up puts them back on the floor beside it.
      if (last.current === 'lounger' && !place) at.current.set(FURNITURE.lounger.x + 0.95, EYE_HEIGHT, FURNITURE.lounger.z - 0.2)
      if (last.current === 'docking' && !place) at.current.set(0, EYE_HEIGHT, FURNITURE.pilotSeat.z + 1)
      last.current = place
    }
    if (going.current) {
      const { at: target, yaw, pitch } = going.current
      const ease = 1 - Math.exp(-7 * dt)
      at.current.lerp(target, ease)
      camera.quaternion.slerp(wanted.setFromEuler(facing.set(pitch, yaw, 0)), ease)
      walkInput.left = walkInput.up = 0
      if (at.current.distanceTo(target) < 0.03 && camera.quaternion.angleTo(wanted) < 0.03) {
        at.current.copy(target)
        going.current = null
      }
    } else if (place === 'docking') {
      // The pilot looks straight ahead; the stick and keys fly.
      camera.quaternion.setFromEuler(facing.set(0, 0, 0))
      walkInput.left = walkInput.up = 0
    } else if (active) {
      turnView(camera.quaternion, walkInput.left, walkInput.up)
      walkInput.left = walkInput.up = 0
    }

    const held = keys.current
    const forward = Number(held.has('KeyW') || held.has('ArrowUp')) - Number(held.has('KeyS') || held.has('ArrowDown')) + walkInput.forward
    const strafe = Number(held.has('KeyD') || held.has('ArrowRight')) - Number(held.has('KeyA') || held.has('ArrowLeft')) + walkInput.strafe
    if (active && resting && !going.current && Math.hypot(forward, strafe) > 0.3) setResting(false)
    if (active && !going.current && !resting && !HOLD_FAST.has(place)) {
      const run = held.has('ShiftLeft') || held.has('ShiftRight')
      const speed = (run ? SPRINT_SPEED : MOVE_SPEED) * Math.min(1, Math.hypot(forward, strafe))
      walkDirection(camera.quaternion, forward, strafe, heading).multiplyScalar(speed * dt)
      const [x, z] = moveInside(at.current.x, at.current.z, heading.x, heading.z)
      at.current.x = x
      at.current.z = place === 'hoops' ? Math.min(THROW_FROM.max, Math.max(THROW_FROM.min, z)) : z
      at.current.y += (EYE_HEIGHT - at.current.y) * (1 - Math.exp(-8 * dt))
    }

    camera.position.copy(at.current)
    if (!place) camera.position.y += cabinMotion.float * (FLOAT_HEIGHT + (still ? 0 : Math.sin(clock.elapsedTime * 0.8) * 0.12))
    cabinMotion.player.copy(at.current)

    let found: Station | null = null
    if (!place && !interactNPC) {
      camera.getWorldDirection(heading)
      const { x: catX, z: catZ } = cabinMotion.cat
      const stations = [...stationsWithCrew(crew), { id: 'cat', x: catX, z: catZ, range: 1.5, prompt: `Pet ${CAT_NAME}` }]
      found = nearestStation(stations, at.current.x, at.current.z, heading.x, heading.z)
    }
    if (found?.id !== nearby?.id) setNearby(found)
  })

  return isTouchDevice ? null : <PointerLockControls ref={controls} selector={LOCK_ONLY_FROM_HERE} />
}
