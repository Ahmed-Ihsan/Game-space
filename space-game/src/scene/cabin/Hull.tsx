import { useLayoutEffect, useMemo, useRef } from 'react'
import { BackSide, type BufferGeometry, DoubleSide, ExtrudeGeometry, type Group, type Material, type Mesh, Path, Shape, ShapeGeometry } from 'three'
import { BAY, BRIDGE, DOOR, HUB, LOUNGE, REACTOR } from '../../game/cabin/layout'
import { Block, DoorWall, Lettering, Padding, WindowWall } from './kit'
import { COLOR, MAT, WALLS } from './materials'
import { arcOfPadding, runOfPadding } from './shapes'

const FLAT = -Math.PI / 2
const QUARTER = Math.PI / 2
/** Half the doorway plus its frame: padding starts beyond it. */
const DOOR_EDGE = DOOR.width / 2 + 0.2
/** Padding stands this far in from the middle of a wall. */
const FACE = 0.15

/** Floors, walls, ceilings and glass. */
export function Hull() {
  const hull = useRef<Group>(null!)
  useLayoutEffect(() => {
    hull.current.traverse((part) => {
      const material = (part as Mesh<BufferGeometry, Material>).material
      if (material && !material.transparent) part.layers.enable(WALLS)
    })
  }, [])
  const channels = useMemo(() => {
    const h = HUB.half - FACE
    const bay = BAY.halfWidth - FACE
    const lounge = LOUNGE.halfDepth - FACE
    const bridge = BRIDGE.halfWidth - FACE
    const gap = Math.asin(DOOR_EDGE / REACTOR.radius)
    return [
      // Hub: both sides of every doorway, stopping where the corners round off.
      ...[-1, 1].flatMap((side) => [
        ...runOfPadding(side * DOOR_EDGE, -h, side * (h - 0.75), -h),
        ...runOfPadding(side * DOOR_EDGE, h, side * (h - 0.75), h),
        ...runOfPadding(-h, side * DOOR_EDGE, -h, side * (h - 0.75)),
        ...runOfPadding(h, side * DOOR_EDGE, h, side * (h - 0.75)),
        ...runOfPadding(side * bridge, BRIDGE.frontZ, side * bridge, BRIDGE.backZ - FACE),
        ...runOfPadding(side * DOOR_EDGE, BRIDGE.backZ - FACE, side * bridge, BRIDGE.backZ - FACE),
        ...runOfPadding(LOUNGE.minX + FACE, side * lounge, LOUNGE.maxX - FACE, side * lounge),
        ...runOfPadding(side * DOOR_EDGE, BAY.minZ + FACE, side * bay, BAY.minZ + FACE),
      ]),
      ...arcOfPadding(REACTOR.x, REACTOR.z, REACTOR.radius - 0.05, gap, Math.PI * 2 - gap),
    ]
  }, [])

  return (
    <group ref={hull}>
      <Padding channels={channels} />
      <Hub />
      <Bridge />
      <Reactor />
      <Lounge />
      <Bay />
    </group>
  )
}

/** A flat floor or ceiling cut to `shape`, drawn in x and -z. */
function Slab({ shape, y, material, cast = false }: { shape: Shape; y: number; material: typeof MAT.shell; cast?: boolean }) {
  const geometry = useMemo(() => new ShapeGeometry(shape, 40), [shape])
  return <mesh geometry={geometry} material={material} position-y={y} rotation-x={FLAT} castShadow={cast} receiveShadow />
}

function rectShape(minX: number, minZ: number, maxX: number, maxZ: number, hole = 0): Shape {
  const shape = new Shape()
  shape.moveTo(minX, -maxZ)
  shape.lineTo(maxX, -maxZ)
  shape.lineTo(maxX, -minZ)
  shape.lineTo(minX, -minZ)
  if (hole > 0) shape.holes.push(new Path().absarc(0, 0, hole, 0, Math.PI * 2, true))
  return shape
}

const DOME_RIBS = 8

/** The middle of the ship, with sky over it and under it. */
function Hub() {
  const { half, height, domeRadius, floorRadius } = HUB
  const [floor, ceiling] = useMemo(() => [
    rectShape(-half, -half, half, half, floorRadius),
    rectShape(-half, -half, half, half, domeRadius),
  ], [half, domeRadius, floorRadius])

  return (
    <group>
      <Slab shape={floor} y={0} material={MAT.floor} />
      <Slab shape={ceiling} y={height} material={MAT.shell} cast />
      <DoorWall width={BRIDGE.halfWidth * 2} height={height} at={[0, 0, -half]} />
      <DoorWall width={BAY.halfWidth * 2} height={height} at={[0, 0, half]} />
      <DoorWall width={half * 2} height={REACTOR.height} at={[-half, 0, 0]} turn={QUARTER} />
      <DoorWall width={half * 2} height={height} at={[half, 0, 0]} turn={QUARTER} />
      {[0, 1, 2, 3].map((i) => (
        <group key={i} rotation-y={i * QUARTER}>
          {/* Rounded corners. */}
          <mesh position={[half - 0.92, height / 2, half - 0.92]} material={MAT.shell} receiveShadow>
            <cylinderGeometry args={[0.8, 0.8, height, 12, 1, true, 0, QUARTER]} />
          </mesh>
        </group>
      ))}
      <Lettering text="Bridge" height={0.34} at={[0, 3.12, -half + 0.14]} />
      <Lettering text="Training bay" height={0.34} at={[0, 3.12, half - 0.14]} turn={Math.PI} />
      <Lettering text="Reactor" height={0.34} at={[-half + 0.14, 3.12, 0]} turn={QUARTER} />
      <Lettering text="Lounge" height={0.34} at={[half - 0.14, 3.12, 0]} turn={-QUARTER} />

      {/* The glass floor, over a shallow well. */}
      <mesh position-y={-0.3} material={MAT.shade}>
        <cylinderGeometry args={[floorRadius, floorRadius + 0.25, 0.6, 48, 1, true]} />
      </mesh>
      <mesh position-y={0.005} rotation-x={FLAT} material={MAT.glass}>
        <circleGeometry args={[floorRadius, 48]} />
      </mesh>
      {[0, 1, 2].map((i) => (
        <mesh key={i} position-y={-0.09} rotation-y={(i * Math.PI) / 3} material={MAT.shade}>
          <boxGeometry args={[floorRadius * 2, 0.12, 0.07]} />
        </mesh>
      ))}
      <Ring radius={floorRadius + 0.05} tube={0.05} y={0.01} material={MAT.shade} />
      <Ring radius={floorRadius - 0.03} tube={0.018} y={0.0} material={MAT.orbGlow} />

      {/* The dome. */}
      <Ring radius={domeRadius} tube={0.1} y={height} material={MAT.shade} />
      <Ring radius={domeRadius + 0.2} tube={0.025} y={height - 0.03} material={MAT.warmGlow} />
      <group position-y={height}>
        {Array.from({ length: DOME_RIBS }, (_, i) => (
          <mesh key={i} rotation-y={(i * Math.PI * 2) / DOME_RIBS} material={MAT.shell} castShadow>
            <torusGeometry args={[domeRadius, 0.05, 6, 20, QUARTER]} />
          </mesh>
        ))}
        <Ring radius={domeRadius * Math.cos(0.85)} tube={0.05} y={domeRadius * Math.sin(0.85)} material={MAT.shell} />
      </group>
    </group>
  )
}

function Ring({ radius, tube, y, material }: { radius: number; tube: number; y: number; material: typeof MAT.shell | typeof MAT.orbGlow }) {
  return (
    <mesh position-y={y} rotation-x={FLAT} material={material}>
      <torusGeometry args={[radius, tube, 8, 64]} />
    </mesh>
  )
}

const WINDSCREEN = { sill: 0.92, top: 3.05, bars: 6 }

function Bridge() {
  const { halfWidth, frontZ, backZ, radius, height } = BRIDGE
  const plan = useMemo(() => {
    const shape = new Shape()
    shape.moveTo(halfWidth, -backZ)
    shape.lineTo(halfWidth, -frontZ)
    shape.absarc(0, -frontZ, radius, 0, Math.PI, false)
    shape.lineTo(-halfWidth, -backZ)
    return shape
  }, [halfWidth, frontZ, backZ, radius])
  const depth = backZ - frontZ
  // A cylinder's angles start at +z and turn toward +x; the front half is QUARTER to 3 * QUARTER.
  const front = (y: number, tall: number, material = MAT.shell) => (
    <mesh position={[0, y, frontZ]} material={material} castShadow receiveShadow>
      <cylinderGeometry args={[radius, radius, tall, 48, 1, true, QUARTER, Math.PI]} />
    </mesh>
  )

  return (
    <group>
      <Slab shape={plan} y={0} material={MAT.floor} />
      <Slab shape={plan} y={height} material={MAT.shell} cast />
      {[-1, 1].map((side) => (
        <Block key={side} size={[0.2, height, depth]} at={[side * (halfWidth + 0.05), height / 2, (frontZ + backZ) / 2]} material={MAT.shell} radius={0.01} shadow />
      ))}
      {front(WINDSCREEN.sill / 2, WINDSCREEN.sill)}
      {front((WINDSCREEN.top + height) / 2, height - WINDSCREEN.top)}
      {[WINDSCREEN.sill, WINDSCREEN.top].map((y) => (
        <mesh key={y} position={[0, y, frontZ]} rotation-x={FLAT} material={MAT.shade}>
          <torusGeometry args={[radius - 0.03, 0.07, 8, 48, Math.PI]} />
        </mesh>
      ))}
      {Array.from({ length: WINDSCREEN.bars }, (_, i) => {
        // An even number of bars leaves the middle clear.
        const angle = (Math.PI * (i + 0.5)) / WINDSCREEN.bars
        const lean = i === 0 || i === WINDSCREEN.bars - 1 ? 0 : (i + 0.5 - WINDSCREEN.bars / 2) * 0.06
        if (Math.abs(Math.cos(angle)) < 0.3) return null
        return (
          <mesh
            key={i}
            position={[Math.cos(angle) * (radius - 0.03), (WINDSCREEN.sill + WINDSCREEN.top) / 2, frontZ - Math.sin(angle) * (radius - 0.03)]}
            rotation-z={lean}
            material={MAT.shade}
            castShadow
          >
            <cylinderGeometry args={[0.05, 0.05, WINDSCREEN.top - WINDSCREEN.sill, 8]} />
          </mesh>
        )
      })}
      <mesh position={[0, height - 0.03, frontZ]} rotation-x={FLAT} material={MAT.warmGlow}>
        <torusGeometry args={[radius - 0.45, 0.025, 6, 48, Math.PI]} />
      </mesh>
    </group>
  )
}

function Reactor() {
  const { x, z, radius, height } = REACTOR
  const gap = Math.asin((DOOR.width / 2 + 0.08) / radius)
  return (
    <group position={[x, 0, z]}>
      <mesh rotation-x={FLAT} position-y={0.004} material={MAT.dark} receiveShadow>
        <circleGeometry args={[radius + 0.05, 48]} />
      </mesh>
      <mesh rotation-x={QUARTER} position-y={height} material={MAT.shade} castShadow>
        <circleGeometry args={[radius + 0.05, 48]} />
      </mesh>
      {/* The wall leaves a gap at the door, which is toward +x: a quarter turn from where the cylinder starts. */}
      <mesh position-y={height / 2} castShadow receiveShadow>
        <cylinderGeometry args={[radius, radius, height, 64, 1, true, QUARTER + gap, Math.PI * 2 - gap * 2]} />
        <meshLambertMaterial color={COLOR.shell} side={BackSide} shadowSide={DoubleSide} />
      </mesh>
      {/* Between the end of the curve and the doorway. */}
      {[-1, 1].map((side) => (
        <Block key={side} size={[0.5, height, 0.12]} at={[radius - 0.16, height / 2, side * (DOOR.width / 2 + 0.12)]} material={MAT.shell} radius={0.02} />
      ))}
      {/* Walkway from the hub. */}
      <Block size={[0.7, 0.02, DOOR.width - 0.1]} at={[radius - 0.05, 0.004, 0]} material={MAT.dark} radius={0.005} />
    </group>
  )
}

function Lounge() {
  const { minX, maxX, halfDepth, height } = LOUNGE
  const plan = useMemo(() => rectShape(minX, -halfDepth, maxX, halfDepth), [minX, maxX, halfDepth])
  const middle = (minX + maxX) / 2
  return (
    <group>
      <Slab shape={plan} y={0} material={MAT.floor} />
      <Slab shape={plan} y={height} material={MAT.shell} cast />
      {[-1, 1].map((side) => (
        <Block key={side} size={[maxX - minX, height, 0.2]} at={[middle, height / 2, side * (halfDepth + 0.05)]} material={MAT.shell} radius={0.01} shadow />
      ))}
      <WindowWall width={halfDepth * 2 + 0.2} height={height} sill={0.42} top={2.65} margin={0.45} at={[maxX, 0, 0]} turn={QUARTER} />
      {[-1, 1].map((side) => (
        <mesh key={side} position={[middle, height - 0.06, side * (halfDepth - 0.2)]} material={MAT.warmGlow}>
          <boxGeometry args={[maxX - minX - 0.8, 0.03, 0.03]} />
        </mesh>
      ))}
    </group>
  )
}

/** An arch that carries the roof of the training bay. */
function useBayRib() {
  return useMemo(() => {
    const { halfWidth: w, height: h } = BAY
    const outer = new Shape()
    outer.moveTo(-w, 0)
    outer.lineTo(-w, h)
    outer.lineTo(w, h)
    outer.lineTo(w, 0)
    outer.lineTo(w - 0.28, 0)
    outer.lineTo(w - 0.28, h - 1.7)
    outer.absarc(w - 1.7, h - 1.7, 1.42, 0, QUARTER, false)
    outer.lineTo(-w + 1.7, h - 0.28)
    outer.absarc(-w + 1.7, h - 1.7, 1.42, QUARTER, Math.PI, false)
    outer.lineTo(-w + 0.28, 0)
    const rib = new ExtrudeGeometry(outer, { depth: 0.4, bevelEnabled: false, curveSegments: 12 })
    rib.translate(0, 0, -0.2)
    return rib
  }, [])
}

/** Where the bay's roof stops climbing. It starts low, to stay out of the dome's view. */
const ROOF_TOP_Z = 7.2

function Bay() {
  const { halfWidth, minZ, maxZ, height } = BAY
  const [plan, roof, side] = useMemo(() => {
    const profile = new Shape()
    profile.moveTo(-minZ, 0)
    profile.lineTo(-minZ, HUB.height)
    profile.lineTo(-ROOF_TOP_Z, height)
    profile.lineTo(-maxZ, height)
    profile.lineTo(-maxZ, 0)
    return [
      rectShape(-halfWidth, minZ, halfWidth, maxZ),
      rectShape(-halfWidth, ROOF_TOP_Z, halfWidth, maxZ),
      new ShapeGeometry(profile),
    ]
  }, [halfWidth, minZ, maxZ, height])
  const rib = useBayRib()
  const rise = height - HUB.height
  const run = ROOF_TOP_Z - minZ
  return (
    <group>
      <Slab shape={plan} y={0} material={MAT.floor} />
      <Slab shape={roof} y={height} material={MAT.shell} cast />
      <mesh position={[0, HUB.height + rise / 2, minZ + run / 2]} rotation-x={QUARTER - Math.atan2(rise, run)} material={MAT.shell} castShadow receiveShadow>
        <planeGeometry args={[halfWidth * 2, Math.hypot(rise, run)]} />
      </mesh>
      {[-1, 1].map((end) => <mesh key={end} geometry={side} material={MAT.shell} position-x={end * halfWidth} rotation-y={QUARTER} castShadow receiveShadow />)}
      {[7.4, 10.8, 14.2, 17.6].map((z) => <mesh key={z} geometry={rib} material={MAT.shade} position-z={z} castShadow receiveShadow />)}
      {/* The far end is open to space. */}
      <WindowWall width={halfWidth * 2 + 0.2} height={height} sill={0.3} top={5.6} margin={0.5} at={[0, 0, maxZ]} />
      {[-1, 1].map((side) => (
        <mesh key={side} position={[side * (halfWidth - 0.75), height - 0.6, (ROOF_TOP_Z + maxZ) / 2]} material={MAT.warmGlow}>
          <boxGeometry args={[0.05, 0.05, maxZ - ROOF_TOP_Z - 0.4]} />
        </mesh>
      ))}
    </group>
  )
}
