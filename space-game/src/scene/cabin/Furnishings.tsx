import { useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import {
  CanvasTexture, Color, DoubleSide, ExtrudeGeometry, type Group, type InstancedMesh, type Mesh, type MeshStandardMaterial,
  Object3D, Shape, ShaderMaterial, SRGBColorSpace,
} from 'three'
import { DRILLS, medalFor, type DrillId } from '../../game/cabin/drills'
import { BRIDGE, FURNITURE, LOUNGE, REACTOR } from '../../game/cabin/layout'
import { useCabin } from '../../game/cabin/store'
import { planetName } from '../../game/planetNames'
import type { PlanetKind } from '../../game/planets'
import { createRng } from '../../game/rng'
import { useGameStore } from '../../game/store'
import { Block, Lettering } from './kit'
import { COLOR, MAT } from './materials'
import { cabinMotion } from './motion'

/** Everything standing in the rooms. Yellow parts are the ones that can be used. */
export function Furnishings() {
  return (
    <>
      <Dashboard />
      <PilotSeat />
      <ViewDial />
      <Lounger />
      <ReactorCore />
      <ReactorDesk />
      <Jukebox />
      <Vending />
      <Seating />
      <Plant {...FURNITURE.plantLeft} />
      <Plant {...FURNITURE.plantRight} />
      <Posters />
      <Counter />
      <Stores />
      <DrillBoard />
    </>
  )
}

function painted(width: number, height: number, paint: (ctx: CanvasRenderingContext2D) => void): CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  paint(canvas.getContext('2d')!)
  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  texture.anisotropy = 8
  return texture
}

// ── Bridge ──

/** Instrument faces: a radar, a trace and a row of levels. */
function instrument(kind: number, seed: number): CanvasTexture {
  return painted(256, 144, (ctx) => {
    const rng = createRng(seed)
    ctx.fillStyle = '#0d1a30'
    ctx.fillRect(0, 0, 256, 144)
    ctx.strokeStyle = ctx.fillStyle = COLOR.orb
    ctx.lineWidth = 2.5
    if (kind === 0) {
      for (const r of [18, 38, 58]) { ctx.globalAlpha = 0.5; ctx.beginPath(); ctx.arc(128, 72, r, 0, 7); ctx.stroke() }
      ctx.globalAlpha = 1
      for (let i = 0; i < 9; i += 1) { ctx.beginPath(); ctx.arc(75 + rng() * 106, 20 + rng() * 104, 3, 0, 7); ctx.fill() }
    } else if (kind === 1) {
      ctx.beginPath()
      for (let x = 12; x < 244; x += 3) ctx.lineTo(x, 72 + Math.sin(x * 0.09 + seed) * 26 * Math.sin(x * 0.021) + (rng() - 0.5) * 6)
      ctx.stroke()
      ctx.globalAlpha = 0.35
      ctx.fillRect(12, 124, 232, 2)
    } else {
      for (let i = 0; i < 12; i += 1) {
        const tall = 16 + rng() * 92
        ctx.globalAlpha = 0.35 + rng() * 0.65
        ctx.fillRect(16 + i * 19, 128 - tall, 12, tall)
      }
    }
  })
}

const CONSOLES = 9

function Dashboard() {
  const { radius, frontZ } = BRIDGE
  const [skirt, screens] = useMemo(() => {
    // A ring sector under the whole windscreen.
    const plan = new Shape()
    plan.absarc(0, 0, radius - 0.02, 0.04, Math.PI - 0.04, false)
    plan.absarc(0, 0, radius - 0.62, Math.PI - 0.04, 0.04, true)
    const body = new ExtrudeGeometry(plan, { depth: 0.8, bevelEnabled: true, bevelSize: 0.04, bevelThickness: 0.04, bevelSegments: 2, curveSegments: 48 })
    return [body, Array.from({ length: CONSOLES }, (_, i) => instrument(i % 3, i + 3))]
  }, [radius])
  return (
    <group position={[0, 0, frontZ]}>
      <mesh geometry={skirt} material={MAT.shell} rotation-x={-Math.PI / 2} position-y={0.02} castShadow receiveShadow />
      {screens.map((map, i) => {
        const angle = Math.PI * ((i + 0.5) / CONSOLES) * 0.86 + Math.PI * 0.07
        const r = radius - 0.62
        return (
          <group key={i} position={[Math.cos(angle) * r, 0.84, -Math.sin(angle) * r]} rotation-y={angle - Math.PI / 2}>
            <group rotation-x={-0.95} position={[0, 0.05, 0.05]}>
              <Block size={[1.12, 0.56, 0.08]} material={MAT.shade} radius={0.03} />
              <mesh position={[-0.14, 0, 0.05]}>
                <planeGeometry args={[0.72, 0.42]} />
                <meshBasicMaterial map={map} toneMapped={false} />
              </mesh>
              {[0, 1, 2].map((k) => (
                <mesh key={k} position={[0.38, 0.14 - k * 0.14, 0.07]} rotation-x={Math.PI / 2} material={k === i % 3 ? MAT.orbGlow : MAT.dark}>
                  <cylinderGeometry args={[0.04, 0.045, 0.05, 12]} />
                </mesh>
              ))}
            </group>
          </group>
        )
      })}
    </group>
  )
}

function PilotSeat() {
  const { x, z } = FURNITURE.pilotSeat
  const occupied = useCabin((state) => state.drill?.id === 'docking')
  return (
    <group position={[x, 0, z]} visible={!occupied}>
      <mesh position-y={0.2} material={MAT.dark} castShadow><cylinderGeometry args={[0.09, 0.3, 0.4, 20]} /></mesh>
      <Block size={[0.78, 0.16, 0.74]} at={[0, 0.46, 0]} material={MAT.shell} radius={0.07} shadow />
      <Block size={[0.62, 0.12, 0.62]} at={[0, 0.58, -0.04]} material={MAT.use} radius={0.055} />
      <group position={[0, 0.56, 0.32]} rotation-x={0.16}>
        <Block size={[0.76, 0.98, 0.16]} at={[0, 0.5, 0.03]} material={MAT.shell} radius={0.075} shadow />
        <Block size={[0.58, 0.72, 0.1]} at={[0, 0.42, -0.09]} material={MAT.use} radius={0.045} />
        <Block size={[0.42, 0.2, 0.12]} at={[0, 0.9, -0.09]} material={MAT.use} radius={0.055} />
      </group>
      {[-1, 1].map((side) => <Block key={side} size={[0.12, 0.1, 0.56]} at={[side * 0.44, 0.78, 0]} material={MAT.dark} radius={0.04} />)}
    </group>
  )
}

// ── Hub ──

function ViewDial() {
  const { x, z } = FURNITURE.viewDial
  const globe = useRef<Group>(null!)
  useFrame(({ clock }) => { globe.current.rotation.y = clock.elapsedTime * 0.4 })
  return (
    <group position={[x, 0, z]} rotation-y={-Math.PI / 4}>
      <mesh position-y={0.46} material={MAT.shell} castShadow receiveShadow><cylinderGeometry args={[0.2, 0.32, 0.92, 28]} /></mesh>
      <mesh position-y={0.95} material={MAT.dark}><cylinderGeometry args={[0.33, 0.28, 0.07, 32]} /></mesh>
      <mesh position-y={1.0} rotation-x={-Math.PI / 2} material={MAT.use}><torusGeometry args={[0.28, 0.035, 10, 40]} /></mesh>
      <mesh position={[0, 1.02, 0.28]} material={MAT.use}><sphereGeometry args={[0.065, 14, 10]} /></mesh>
      <group ref={globe} position-y={1.36}>
        <mesh>
          <icosahedronGeometry args={[0.2, 2]} />
          <meshBasicMaterial color={COLOR.orb} wireframe transparent opacity={0.5} toneMapped={false} />
        </mesh>
        <mesh rotation-x={1.25}>
          <ringGeometry args={[0.27, 0.34, 40]} />
          <meshBasicMaterial color={COLOR.orb} transparent opacity={0.4} side={DoubleSide} toneMapped={false} />
        </mesh>
      </group>
    </group>
  )
}

/** Tilted back under the dome. */
function Lounger() {
  const { x, z } = FURNITURE.lounger
  const occupied = useCabin((state) => state.resting)
  return (
    <group position={[x, 0, z]} visible={!occupied}>
      <Block size={[0.5, 0.16, 1.3]} at={[0, 0.1, 0]} material={MAT.dark} radius={0.05} />
      <group position={[0, 0.34, -0.3]}>
        <Block size={[0.76, 0.12, 1.15]} material={MAT.shell} radius={0.055} shadow />
        <Block size={[0.62, 0.1, 1.05]} at={[0, 0.09, 0]} material={MAT.use} radius={0.045} />
      </group>
      <group position={[0, 0.4, 0.28]} rotation-x={-0.62}>
        <Block size={[0.76, 0.12, 0.95]} at={[0, 0, 0.42]} material={MAT.shell} radius={0.055} shadow />
        <Block size={[0.62, 0.1, 0.86]} at={[0, 0.09, 0.4]} material={MAT.use} radius={0.045} />
        <Block size={[0.44, 0.12, 0.2]} at={[0, 0.17, 0.68]} material={MAT.shell} radius={0.055} />
      </group>
    </group>
  )
}

// ── Reactor ──

const plasmaVertex = /* glsl */ `
  varying vec2 vUv;
  varying float vFacing;
  void main() {
    vUv = uv;
    vec4 at = modelViewMatrix * vec4(position, 1.0);
    vFacing = abs(dot(normalize(normalMatrix * normal), normalize(at.xyz)));
    gl_Position = projectionMatrix * at;
  }
`
const plasmaFragment = /* glsl */ `
  uniform float uTime;
  varying vec2 vUv;
  varying float vFacing;
  void main() {
    float a = vUv.x * 6.2832;
    float y = vUv.y * 9.0;
    float flow = sin(a * 3.0 + y * 1.3 - uTime * 2.2) + sin(a * 5.0 - y * 2.1 - uTime * 3.1) + sin(y * 3.0 - uTime * 4.0 + sin(a * 2.0));
    float thread = pow(1.0 - abs(flow) / 3.0, 5.0);
    vec3 color = mix(vec3(0.015, 0.05, 0.22), vec3(0.03, 0.32, 0.62), 0.5 + flow / 6.0) * (0.4 + vFacing * 0.8);
    gl_FragColor = vec4(color + vec3(0.45, 0.95, 1.0) * thread * 0.9, 1.0);
    #include <colorspace_fragment>
  }
`

function ReactorCore() {
  const { x, z, height, core } = REACTOR
  const plasma = useMemo(() => new ShaderMaterial({
    vertexShader: plasmaVertex, fragmentShader: plasmaFragment, uniforms: { uTime: { value: 0 } },
  }), [])
  const tube = useRef<Mesh<never, ShaderMaterial>>(null!)
  useFrame(({ clock }) => { tube.current.material.uniforms.uTime.value = clock.elapsedTime })
  return (
    <group position={[x, 0, z]}>
      <mesh ref={tube} position-y={height / 2} material={plasma}><cylinderGeometry args={[0.55, 0.55, height, 40, 1, true]} /></mesh>
      <mesh position-y={height / 2} material={MAT.glass}><cylinderGeometry args={[0.78, 0.78, height, 40, 1, true]} /></mesh>
      {[[0.22, 0.44, core + 0.02, core - 0.1], [height - 0.35, 0.7, core - 0.15, core + 0.15]].map(([y, tall, top, bottom]) => (
        <mesh key={y} position-y={y} material={MAT.shell} castShadow receiveShadow><cylinderGeometry args={[top, bottom, tall, 40]} /></mesh>
      ))}
      {/* Cables along the ceiling. */}
      {[0.6, 1.9, 3.3, 4.6].map((angle) => (
        <mesh key={angle} position={[Math.cos(angle) * 2.2, height - 0.12, Math.sin(angle) * 2.2]} rotation={[0, -angle, Math.PI / 2]} material={MAT.dark}>
          <cylinderGeometry args={[0.07, 0.07, 2.6, 10]} />
        </mesh>
      ))}
    </group>
  )
}

function ReactorDesk() {
  const { x, z } = FURNITURE.reactorDesk
  return (
    <group position={[x, 0, z]} rotation-y={Math.atan2(REACTOR.x - x, REACTOR.z - z) + Math.PI}>
      <mesh position-y={0.44} material={MAT.shell} castShadow><cylinderGeometry args={[0.18, 0.28, 0.88, 24]} /></mesh>
      <group position-y={0.94} rotation-x={0.35}>
        <Block size={[0.66, 0.1, 0.44]} material={MAT.dark} radius={0.045} />
        {[-0.21, -0.07, 0.07, 0.21].map((at) => (
          <mesh key={at} position={[at, 0.07, 0.02]} material={MAT.use}><cylinderGeometry args={[0.05, 0.055, 0.06, 16]} /></mesh>
        ))}
      </group>
    </group>
  )
}

// ── Lounge ──

function Jukebox() {
  const { x, z } = FURNITURE.jukebox
  const arcs = useRef<Group>(null!)
  useFrame(({ clock }) => {
    const on = useCabin.getState().music !== 'off' || cabinMotion.dance > 0.5
    arcs.current.children.forEach((child, i) => {
      const { material } = child as Mesh<never, MeshStandardMaterial>
      material.emissiveIntensity = on ? 0.7 + Math.sin(clock.elapsedTime * 3 - i * 1.1) * 0.5 : 0.12
    })
  })
  const face = useMemo(() => {
    const outline = new Shape()
    outline.moveTo(-0.48, 0)
    outline.lineTo(0.48, 0)
    outline.lineTo(0.48, 1.12)
    outline.absarc(0, 1.12, 0.48, 0, Math.PI, false)
    return new ExtrudeGeometry(outline, { depth: 0.5, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 2, curveSegments: 20 })
  }, [])
  return (
    <group position={[x, 0, z - 0.26]}>
      <mesh geometry={face} material={MAT.shell} castShadow />
      <group ref={arcs} position={[0, 1.12, 0.55]}>
        {[0.4, 0.31, 0.22].map((r, i) => (
          <mesh key={r}>
            <torusGeometry args={[r, 0.028, 8, 28, Math.PI]} />
            <meshStandardMaterial color={i === 1 ? COLOR.orb : COLOR.use} emissive={i === 1 ? COLOR.orb : COLOR.use} />
          </mesh>
        ))}
      </group>
      <Block size={[0.78, 0.34, 0.06]} at={[0, 0.9, 0.54]} material={MAT.dark} radius={0.025} />
      {[-0.27, -0.09, 0.09, 0.27].map((at) => <Block key={at} size={[0.13, 0.08, 0.05]} at={[at, 0.9, 0.58]} material={MAT.use} radius={0.02} />)}
      {[0.16, 0.3, 0.44, 0.58].map((y) => <Block key={y} size={[0.78, 0.06, 0.05]} at={[0, y, 0.54]} material={MAT.padding} radius={0.02} />)}
    </group>
  )
}

function Vending() {
  const { x, z } = FURNITURE.vending
  const tins = useRef<InstancedMesh>(null!)
  useLayoutEffect(() => {
    const place = new Object3D()
    const colors = ['#5cf0e4', '#ff8fb3', '#b7aed2', '#8fd3ff', '#ff9d4d', '#a7e88f']
    for (let i = 0; i < 24; i += 1) {
      place.position.set(-0.38 + (i % 6) * 0.13, 0.86 + Math.floor(i / 6) * 0.27, 0.22)
      place.updateMatrix()
      tins.current.setMatrixAt(i, place.matrix)
      tins.current.setColorAt(i, new Color(colors[(i * 5 + Math.floor(i / 6)) % colors.length]))
    }
    tins.current.instanceMatrix.needsUpdate = true
  }, [])
  return (
    <group position={[x, 0, z]}>
      <Block size={[1.1, 2.05, 0.12]} at={[0, 1.03, -0.26]} material={MAT.shell} radius={0.04} />
      <Block size={[1.1, 0.7, 0.62]} at={[0, 0.36, 0]} material={MAT.shell} radius={0.06} shadow />
      <Block size={[1.1, 0.22, 0.62]} at={[0, 1.98, 0]} material={MAT.use} radius={0.06} shadow />
      {[-0.51, 0.35].map((at) => <Block key={at} size={[at > 0 ? 0.4 : 0.08, 1.24, 0.62]} at={[at, 1.27, 0]} material={MAT.shell} radius={0.03} />)}
      {[0.75, 1.02, 1.29, 1.56].map((y) => <Block key={y} size={[0.72, 0.02, 0.44]} at={[-0.1, y, 0.05]} material={MAT.shade} radius={0.008} />)}
      <instancedMesh ref={tins} args={[undefined, undefined, 24]}>
        <cylinderGeometry args={[0.048, 0.048, 0.17, 12]} />
        <meshStandardMaterial roughness={0.35} />
      </instancedMesh>
      <Block size={[0.2, 0.32, 0.04]} at={[0.36, 1.35, 0.32]} material={MAT.dark} radius={0.015} />
      <Block size={[0.12, 0.12, 0.05]} at={[0.36, 1.05, 0.32]} material={MAT.use} radius={0.02} />
      <Block size={[0.62, 0.2, 0.05]} at={[-0.1, 0.4, 0.31]} material={MAT.dark} radius={0.02} />
      <Lettering text="Probably food" height={0.13} at={[0, 1.98, 0.325]} />
    </group>
  )
}

function Seating() {
  const { sofa, table } = FURNITURE
  const mug = useRef<Group>(null!)
  useFrame(({ clock }) => {
    mug.current.position.y = 0.52 + cabinMotion.float * (0.7 + Math.sin(clock.elapsedTime) * 0.1)
    mug.current.rotation.z = cabinMotion.float * clock.elapsedTime * 0.4
  })
  return (
    <>
      <group position={[sofa.x, 0, sofa.z]}>
        <Block size={[0.98, 0.26, 3.2]} at={[0, 0.24, 0]} material={MAT.shell} radius={0.1} shadow />
        {[-1, 0, 1].map((i) => <Block key={i} size={[0.78, 0.2, 0.98]} at={[0.08, 0.45, i * 1.02]} material={MAT.padding} radius={0.09} />)}
        {[-1, 0, 1].map((i) => <Block key={i} size={[0.24, 0.55, 0.98]} at={[-0.36, 0.72, i * 1.02]} material={MAT.padding} radius={0.1} shadow />)}
      </group>
      <group position={[table.x, 0, table.z]}>
        <mesh position-y={0.22} material={MAT.dark}><cylinderGeometry args={[0.06, 0.2, 0.44, 20]} /></mesh>
        <mesh position-y={0.45} material={MAT.shell} castShadow receiveShadow><cylinderGeometry args={[0.42, 0.42, 0.05, 36]} /></mesh>
        <group ref={mug} position={[0.12, 0.52, 0.1]}>
          <mesh material={MAT.shade}><cylinderGeometry args={[0.045, 0.04, 0.1, 16]} /></mesh>
          <mesh position-x={0.05} material={MAT.shade}><torusGeometry args={[0.028, 0.009, 6, 14]} /></mesh>
        </group>
      </group>
    </>
  )
}

function Plant({ x, z }: { x: number; z: number }) {
  const leaf = useMemo(() => {
    const outline = new Shape()
    outline.moveTo(0, 0)
    outline.bezierCurveTo(0.13, 0.22, 0.1, 0.6, 0, 0.85)
    outline.bezierCurveTo(-0.1, 0.6, -0.13, 0.22, 0, 0)
    return outline
  }, [])
  return (
    <group position={[x, 0, z]}>
      <mesh position-y={0.24} material={MAT.shell} castShadow><cylinderGeometry args={[0.28, 0.2, 0.48, 24]} /></mesh>
      {Array.from({ length: 11 }, (_, i) => (
        <group key={i} position-y={0.45} rotation-y={i * 2.4}>
          <mesh rotation-x={0.2 + (i % 4) * 0.2} scale={0.85 + (i % 3) * 0.28} material={MAT.leaf} castShadow><shapeGeometry args={[leaf, 8]} /></mesh>
        </group>
      ))}
    </group>
  )
}

const TRAVEL: Record<Exclude<PlanetKind, 'rocky'>, { slogan: string; sky: string; ground: string; body: string }> = {
  ice: { slogan: 'Bring a coat', sky: '#173a5e', ground: '#d8f1ff', body: '#8fd3ff' },
  lava: { slogan: 'The floor is lava', sky: '#4a1030', ground: '#ff6b4a', body: '#ffb05c' },
  gas: { slogan: 'No floor, no worries', sky: '#4b2f73', ground: '#ffb35c', body: '#ffe0a8' },
}

/** Travel posters for places in this very system. */
function Posters() {
  const planets = useGameStore((state) => state.planets)
  const posters = useMemo(() => (Object.keys(TRAVEL) as (keyof typeof TRAVEL)[]).flatMap((kind) => {
    const planet = planets.find((candidate) => candidate.kind === kind)
    if (!planet) return []
    const { slogan, sky, ground, body } = TRAVEL[kind]
    return painted(420, 600, (ctx) => {
      ctx.fillStyle = sky
      ctx.fillRect(0, 0, 420, 600)
      ctx.fillStyle = body
      ctx.beginPath(); ctx.arc(290, 190, 104, 0, 7); ctx.fill()
      ctx.fillStyle = sky
      ctx.globalAlpha = 0.3
      ctx.beginPath(); ctx.arc(325, 165, 104, 0, 7); ctx.fill()
      ctx.globalAlpha = 1
      ctx.fillStyle = ground
      ctx.beginPath()
      if (kind === 'gas') for (let y = 330; y < 460; y += 34) { ctx.roundRect((y * 7) % 90 - 40, y, 330, 17, 9) }
      else {
        ctx.moveTo(0, 470)
        for (const [px, py] of [[70, 350], [130, 430], [215, 310], [300, 440], [360, 385], [420, 450]]) ctx.lineTo(px, py)
        ctx.lineTo(420, 480); ctx.lineTo(0, 480)
      }
      ctx.fill()
      ctx.fillStyle = COLOR.shell
      ctx.fillRect(0, 476, 420, 124)
      ctx.fillStyle = sky
      ctx.font = '700 42px "Saira Variable", sans-serif'
      ctx.fillText(`Visit ${planetName(planet.seed, planet.kind).split(' ')[0]}`, 26, 530)
      ctx.font = '500 29px "Saira Variable", sans-serif'
      ctx.fillText(slogan, 26, 572)
    })
  }), [planets])
  return posters.map((map, i) => (
    <group key={i} position={[7 + i * 1.25, 1.82, LOUNGE.halfDepth - 0.08]} rotation-y={Math.PI}>
      <Block size={[0.98, 1.36, 0.05]} material={MAT.dark} radius={0.02} />
      <mesh position-z={0.032}>
        <planeGeometry args={[0.89, 1.27]} />
        <meshStandardMaterial map={map} roughness={0.7} />
      </mesh>
    </group>
  ))
}

// ── Training bay ──

function Counter() {
  const { x, z, halfX, halfZ } = FURNITURE.counter
  return (
    <group position={[x, 0, z]}>
      <Block size={[halfX * 2, 0.92, halfZ * 2]} at={[0, 0.46, 0]} material={MAT.shell} radius={0.08} shadow />
      <Block size={[halfX * 2 + 0.12, 0.08, halfZ * 2 + 0.12]} at={[0, 0.95, 0]} material={MAT.padding} radius={0.035} />
      <Lettering text="Aim here, point there" height={0.16} at={[0, 0.6, -halfZ - 0.012]} turn={Math.PI} />
    </group>
  )
}

function Stores() {
  const { ballRack, crates } = FURNITURE
  const loose = useRef<Group>(null!)
  useFrame(({ clock }) => {
    loose.current.children.forEach((crate, i) => {
      crate.position.y = [0.4, 0.33, 1.02][i] + cabinMotion.float * (0.8 + i * 0.35 + Math.sin(clock.elapsedTime * 0.7 + i * 2) * 0.12)
      crate.rotation.x = cabinMotion.float * Math.sin(clock.elapsedTime * 0.3 + i) * 0.6
      crate.rotation.z = cabinMotion.float * Math.cos(clock.elapsedTime * 0.26 + i) * 0.5
    })
  })
  return (
    <>
      <group position={[ballRack.x, 0, ballRack.z]}>
        {[0.3, 0.8].map((y) => <Block key={y} size={[0.42, 0.05, 1.4]} at={[0, y, 0]} material={MAT.shade} radius={0.02} shadow />)}
        {[-0.68, 0.68].map((at) => <Block key={at} size={[0.42, 1, 0.05]} at={[0, 0.5, at]} material={MAT.shell} radius={0.02} />)}
        {Array.from({ length: 8 }, (_, i) => (
          <mesh key={i} position={[0, i < 4 ? 0.49 : 0.99, -0.48 + (i % 4) * 0.32]} material={MAT.use} castShadow><sphereGeometry args={[0.15, 20, 14]} /></mesh>
        ))}
      </group>
      <group position={[crates.x, 0, crates.z]}>
        <group ref={loose}>
          <group position={[-0.32, 0.4, 0.05]} rotation-y={0.12}>
            <Block size={[0.78, 0.78, 0.78]} material={MAT.shade} radius={0.05} shadow />
            <Lettering text="Ducks, 400" height={0.11} at={[0, 0, 0.402]} />
            <Lettering text="Ducks, 400" height={0.11} at={[-0.402, 0, 0]} turn={-Math.PI / 2} />
          </group>
          <group position={[0.42, 0.33, -0.1]} rotation-y={-0.2}><Block size={[0.64, 0.64, 0.64]} material={MAT.shell} radius={0.05} shadow /></group>
          <group position={[-0.2, 1.02, 0]} rotation-y={0.4}><Block size={[0.46, 0.46, 0.46]} material={MAT.padding} radius={0.05} shadow /></group>
        </group>
      </group>
    </>
  )
}

const MEDAL_COLORS = ['#6d6299', '#d98f5c', '#dfe3f5', COLOR.use]

/** The best scores, up on the bay's wall. */
function DrillBoard() {
  const bests = useCabin((state) => state.bests)
  const map = useMemo(() => painted(1024, 520, (ctx) => {
    ctx.fillStyle = COLOR.dark
    ctx.beginPath(); ctx.roundRect(0, 0, 1024, 520, 40); ctx.fill()
    ctx.fillStyle = COLOR.shell
    ctx.font = '650 58px "Saira Variable", sans-serif'
    ctx.fillText('Your best', 50, 92)
    ;(Object.keys(DRILLS) as DrillId[]).forEach((id, row) => {
      const y = 182 + row * 86
      const medal = medalFor(id, bests[id])
      ctx.fillStyle = MEDAL_COLORS[medal]
      ctx.beginPath(); ctx.arc(76, y - 15, 25, 0, 7); ctx.fill()
      ctx.fillStyle = COLOR.shell
      ctx.font = '500 44px "Saira Variable", sans-serif'
      ctx.fillText(DRILLS[id].name, 130, y)
      ctx.textAlign = 'right'
      ctx.font = '650 48px "Saira Variable", sans-serif'
      ctx.fillText(bests[id] > 0 ? String(bests[id]) : 'not tried', 970, y)
      ctx.textAlign = 'left'
    })
  }), [bests])
  return (
    <mesh position={[-3.6, 2.42, 4.14]}>
      <planeGeometry args={[3, 1.52]} />
      <meshBasicMaterial map={map} transparent toneMapped={false} />
    </mesh>
  )
}
