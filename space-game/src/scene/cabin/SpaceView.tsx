import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal, useFrame, useThree } from '@react-three/fiber'
import {
  BackSide, type Camera, DoubleSide, Matrix4, type Mesh, MeshBasicMaterial, PerspectiveCamera, Quaternion, Scene, ShaderMaterial, Vector3,
  type WebGLRenderer,
} from 'three'
import { useCabin } from '../../game/cabin/store'
import type { ViewId } from '../../game/cabin/views'
import type { Planet } from '../../game/planets'
import { ship } from '../../game/shipState'
import { useGameStore } from '../../game/store'
import { Asteroids } from '../Asteroids'
import { BlackHoles } from '../BlackHoles'
import { PlanetAurora } from '../PlanetAurora'
import { PlanetClouds } from '../PlanetClouds'
import { PlanetMoons } from '../PlanetMoons'
import { PlanetNightSide } from '../PlanetNightSide'
import { PlanetRings } from '../PlanetRings'
import { Planets } from '../Planets'
import { Starfield } from '../Starfield'
import { Sun } from '../Sun'
import { WALLS } from './materials'
import { reducedMotion, sunlight } from './motion'
import { vistaFragment, vistaVertex, type SkyId, type VistaId } from './vistas'

const VOID_COLOR = '#07051a'
/** Seconds to fade to black, and again to fade back up. */
const FADE_TIME = 0.35
/** Seconds the tour spends at each planet. */
const TOUR_STOP = 16
/** Seconds of dark either side of moving to the next planet. */
const TOUR_BLINK = 0.6
const UP = new Vector3(0, 1, 0)
/** The sun lies level with the ship, so its light is raised a little to reach in through the dome. */
const SUN_LIFT = 0.45

const VISTA_LIGHT: Record<VistaId, { direction: [number, number, number]; color: string; intensity: number }> = {
  blackhole: { direction: [-0.15, 0.6, -0.9], color: '#ffb066', intensity: 2.6 },
  nursery: { direction: [0.3, 0.8, -0.5], color: '#ffd9b8', intensity: 2.2 },
  aurora: { direction: [0.1, 0.9, -0.35], color: '#7dffc4', intensity: 1.3 },
}

/**
 * What is outside the glass. It is a scene of its own, drawn first, with the
 * cabin drawn over it: every window is a real hole in the hull. That also keeps
 * the lights outside from shining through the walls.
 */
export function SpaceView() {
  const { gl, scene, camera } = useThree()
  const [outside] = useState(() => new Scene())
  const [eye] = useState(() => new PerspectiveCamera())
  const shade = useRef<Mesh<never, MeshBasicMaterial>>(null!)
  const view = useCabin((state) => state.view)
  const [shown, setShown] = useState<ViewId>(view)
  const dark = useRef(1)
  const heading = useRef({ turn: new Quaternion(), from: new Vector3() })

  useEffect(() => {
    gl.autoClear = false
    return () => { gl.autoClear = true }
  }, [gl])

  useFrame(({ clock }, delta) => {
    const fade = Math.min(delta, 0.05) / FADE_TIME
    dark.current = Math.min(1, Math.max(0, dark.current + (view === shown ? -fade : fade)))
    if (dark.current === 1 && view !== shown) setShown(view)

    const { turn, from } = heading.current
    let blink = 0
    if (shown === 'here') {
      turn.copy(ship.quaternion)
      from.copy(ship.position)
    } else if (shown === 'tour') {
      flyTour(useGameStore.getState().planets, clock.elapsedTime, turn, from)
      const since = clock.elapsedTime % TOUR_STOP
      blink = Math.max(0, 1 - Math.min(since, TOUR_STOP - since) / TOUR_BLINK)
    } else {
      turn.identity()
      from.set(0, 0, 0)
    }
    aimSunlight(shown, turn, from)

    const inside = camera as PerspectiveCamera
    eye.projectionMatrix.copy(inside.projectionMatrix)
    eye.projectionMatrixInverse.copy(inside.projectionMatrixInverse)
    eye.position.copy(inside.position).applyQuaternion(turn).add(from)
    eye.quaternion.copy(turn).multiply(inside.quaternion)
    eye.updateMatrixWorld()
    shade.current.position.copy(eye.position)
    shade.current.material.opacity = Math.max(dark.current, blink)
    shade.current.visible = shade.current.material.opacity > 0

    gl.clear()
    // Skies are costly to draw. With the walls' depth laid down first, only the windows are.
    drawWallDepth(gl, scene, camera)
    gl.render(outside, eye)
    // Whatever drifts close by stays outside.
    gl.clearDepth()
    gl.render(scene, camera)
  }, 1)

  return createPortal(
    <>
      {shown === 'here' || shown === 'tour' ? <System /> : <Vista key={shown} id={shown} />}
      <mesh ref={shade} renderOrder={1000} frustumCulled={false}>
        <sphereGeometry args={[1, 12, 8]} />
        <meshBasicMaterial color="#000" transparent depthTest={false} depthWrite={false} side={BackSide} fog={false} />
      </mesh>
    </>,
    outside,
    { camera: eye },
  )
}

/** Pushed back a hair, so the walls themselves still draw over it. */
const depthOnly = new MeshBasicMaterial({ colorWrite: false, side: DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 2 })

function drawWallDepth(gl: WebGLRenderer, scene: Scene, camera: Camera): void {
  const seen = camera.layers.mask
  camera.layers.set(WALLS)
  scene.overrideMaterial = depthOnly
  gl.shadowMap.autoUpdate = false
  gl.render(scene, camera)
  gl.shadowMap.autoUpdate = true
  scene.overrideMaterial = null
  camera.layers.mask = seen
}

/** The real system, without the ship, the enemies or the navigation lines. */
function System() {
  return (
    <>
      <fog attach="fog" args={[VOID_COLOR, 700, 3600]} />
      <ambientLight intensity={0.35} />
      {/* The sun lights each planet from its own side, whatever the distance. */}
      <pointLight intensity={3.4} decay={0} color="#fff1d6" />
      <Vista id="deep" />
      <Starfield />
      <Sun />
      <BlackHoles />
      <Planets />
      <PlanetRings />
      <PlanetMoons />
      <PlanetClouds />
      <PlanetAurora />
      <PlanetNightSide />
      <Asteroids />
    </>
  )
}

function Vista({ id }: { id: SkyId }) {
  const material = useMemo(() => new ShaderMaterial({
    vertexShader: vistaVertex,
    fragmentShader: vistaFragment(id),
    uniforms: { uTime: { value: 0 } },
    side: BackSide,
    depthWrite: false,
  }), [id])
  useEffect(() => () => material.dispose(), [material])
  const mesh = useRef<Mesh<never, ShaderMaterial>>(null!)
  useFrame(({ clock }) => { mesh.current.material.uniforms.uTime.value = clock.elapsedTime })

  return (
    <mesh ref={mesh} material={material} renderOrder={-10} frustumCulled={false}>
      <boxGeometry args={[100, 100, 100]} />
    </mesh>
  )
}

const toSun = new Vector3()
const unturn = new Quaternion()

function aimSunlight(shown: ViewId, turn: Quaternion, from: Vector3): void {
  if (shown === 'here' || shown === 'tour') {
    toSun.copy(from).negate().normalize().applyQuaternion(unturn.copy(turn).invert())
    toSun.y += SUN_LIFT
    sunlight.direction.copy(toSun).normalize()
    sunlight.color = '#fff0d2'
    sunlight.intensity = 3.2
  } else {
    const { direction, color, intensity } = VISTA_LIGHT[shown]
    sunlight.direction.set(...direction).normalize()
    sunlight.color = color
    sunlight.intensity = intensity
  }
}

const outward = new Vector3()
const look = new Matrix4()

/** Drifts round each planet in turn, from its sunlit side. Nothing in the game moves. */
function flyTour(planets: readonly Planet[], time: number, turn: Quaternion, from: Vector3): void {
  const stops = planets.filter((planet) => !planet.destroyed)
  if (stops.length === 0) return
  // Every seventh planet, so neighbours in the list, which look alike, are far apart.
  const stop = Math.floor(time / TOUR_STOP)
  const planet = stops[(stop * 7) % stops.length]
  const through = reducedMotion() ? 0.5 : (time % TOUR_STOP) / TOUR_STOP
  outward.copy(planet.position).negate().setY(0).normalize()
  outward.applyAxisAngle(UP, 0.5 + through * 0.9)
  outward.y = 0.3
  from.copy(planet.position).addScaledVector(outward, planet.radius * (3.1 - through * 0.5))
  // Aimed just under the planet, so it hangs above the dashboard.
  toSun.copy(planet.position).setY(planet.position.y - planet.radius * 0.35)
  turn.setFromRotationMatrix(look.lookAt(from, toSun, UP))
}
