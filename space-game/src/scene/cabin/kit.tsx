import { useLayoutEffect, useMemo, useRef } from 'react'
import { CanvasTexture, ExtrudeGeometry, type InstancedMesh, type Material, Object3D, Path, Shape, SRGBColorSpace } from 'three'
import { DOOR } from '../../game/cabin/layout'
import { MAT } from './materials'
import { CHANNEL, type Channel, PADDING_HEIGHT, roundedRect } from './shapes'

type Vec3 = [number, number, number]

/** A box with its corners taken off, which is most of the furniture. */
export function Block({ size, at = [0, 0, 0], turn = 0, material, radius = 0.05, shadow = false }: {
  size: Vec3; at?: Vec3; turn?: number; material: Material; radius?: number; shadow?: boolean
}) {
  const [w, h, d] = size
  const geometry = useMemo(() => {
    const r = Math.min(radius, w / 2 - 0.001, h / 2 - 0.001, d / 2 - 0.001)
    const shape = roundedRect(w - r * 2, h - r * 2, r * 0.6)
    const block = new ExtrudeGeometry(shape, { depth: d - r * 2, bevelEnabled: true, bevelThickness: r, bevelSize: r, bevelSegments: 3, curveSegments: 5 })
    block.translate(0, 0, -(d - r * 2) / 2)
    return block
  }, [w, h, d, radius])
  return <mesh geometry={geometry} material={material} position={at} rotation-y={turn} castShadow={shadow} receiveShadow />
}

/** Follows a doorway, from the floor on the left over the arch to the floor on the right. */
function archTo(path: Path, width: number, height: number): void {
  const r = width / 2
  path.lineTo(-r, 0)
  path.lineTo(-r, height - r)
  path.absarc(0, height - r, r, Math.PI, 0, true)
  path.lineTo(r, 0)
}

const WALL = 0.24

/** A wall with an arched doorway in the middle, facing along z. */
export function DoorWall({ width, height, at, turn = 0 }: { width: number; height: number; at: Vec3; turn?: number }) {
  const [wall, frame] = useMemo(() => {
    const outline = new Shape()
    outline.moveTo(-width / 2, 0)
    archTo(outline, DOOR.width, DOOR.height)
    outline.lineTo(width / 2, 0)
    outline.lineTo(width / 2, height)
    outline.lineTo(-width / 2, height)
    const solid = new ExtrudeGeometry(outline, { depth: WALL, bevelEnabled: false, curveSegments: 20 })
    solid.translate(0, 0, -WALL / 2)

    const rim = 0.16
    const band = new Shape()
    band.moveTo(-DOOR.width / 2 - rim, 0)
    archTo(band, DOOR.width, DOOR.height)
    band.lineTo(DOOR.width / 2 + rim, 0)
    band.lineTo(DOOR.width / 2 + rim, DOOR.height - DOOR.width / 2)
    band.absarc(0, DOOR.height - DOOR.width / 2, DOOR.width / 2 + rim, 0, Math.PI, false)
    const trim = new ExtrudeGeometry(band, { depth: 0.42, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 2, curveSegments: 24 })
    trim.translate(0, 0, -0.21)
    return [solid, trim]
  }, [width, height])
  return (
    <group position={at} rotation-y={turn}>
      <mesh geometry={wall} material={MAT.shell} castShadow receiveShadow />
      <mesh geometry={frame} material={MAT.shade} castShadow receiveShadow />
    </group>
  )
}

/** A wall with one wide, round-cornered window. */
export function WindowWall({ width, height, sill, top, at, turn = 0, margin = 0.6 }: {
  width: number; height: number; sill: number; top: number; at: Vec3; turn?: number; margin?: number
}) {
  const [wall, frame] = useMemo(() => {
    const paneW = width - margin * 2
    const paneH = top - sill
    const middle = (sill + top) / 2 - height / 2
    const outline = new Shape()
    outline.moveTo(-width / 2, -height / 2)
    outline.lineTo(width / 2, -height / 2)
    outline.lineTo(width / 2, height / 2)
    outline.lineTo(-width / 2, height / 2)
    const hole = new Path()
    roundedRect(paneW, paneH, 0.5, hole)
    const lifted = new Path(hole.getPoints(8).map((point) => point.setY(point.y + middle)))
    outline.holes.push(lifted)
    const solid = new ExtrudeGeometry(outline, { depth: WALL, bevelEnabled: false })
    solid.translate(0, height / 2, -WALL / 2)

    const band = roundedRect(paneW + 0.24, paneH + 0.24, 0.6)
    const inner = new Path()
    roundedRect(paneW, paneH, 0.5, inner)
    band.holes.push(inner)
    const trim = new ExtrudeGeometry(band, { depth: 0.36, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 2 })
    trim.translate(0, height / 2 + middle, -0.18)
    return [solid, trim]
  }, [width, height, sill, top, margin])
  return (
    <group position={at} rotation-y={turn}>
      <mesh geometry={wall} material={MAT.shell} castShadow receiveShadow />
      <mesh geometry={frame} material={MAT.shade} receiveShadow />
    </group>
  )
}

/** Every padded channel aboard, in one draw. */
export function Padding({ channels }: { channels: readonly Channel[] }) {
  const mesh = useRef<InstancedMesh>(null!)
  useLayoutEffect(() => {
    const place = new Object3D()
    channels.forEach(({ x, z, turn }, i) => {
      place.position.set(x, 0.08 + PADDING_HEIGHT / 2, z)
      place.rotation.y = turn
      place.scale.set(1, 1, 0.55)
      place.updateMatrix()
      mesh.current.setMatrixAt(i, place.matrix)
    })
    mesh.current.instanceMatrix.needsUpdate = true
  }, [channels])
  return (
    <instancedMesh ref={mesh} args={[undefined, undefined, channels.length]} material={MAT.padding} frustumCulled={false} receiveShadow>
      <capsuleGeometry args={[CHANNEL / 2, PADDING_HEIGHT - CHANNEL, 4, 10]} />
    </instancedMesh>
  )
}

/** Words painted on a wall, `height` metres tall. */
export function Lettering({ text, height, at, turn = 0, color = '#4a3a86', weight = 650 }: {
  text: string; height: number; at: Vec3; turn?: number; color?: string; weight?: number
}) {
  const { texture, aspect } = useMemo(() => {
    const canvas = document.createElement('canvas')
    const ctx = canvas.getContext('2d')!
    const font = `${weight} 96px "Saira Variable", sans-serif`
    ctx.font = font
    canvas.width = Math.ceil(ctx.measureText(text).width) + 16
    canvas.height = 128
    ctx.font = font
    ctx.fillStyle = color
    ctx.textBaseline = 'middle'
    ctx.fillText(text, 8, 66)
    const painted = new CanvasTexture(canvas)
    painted.colorSpace = SRGBColorSpace
    painted.anisotropy = 8
    return { texture: painted, aspect: canvas.width / canvas.height }
  }, [text, color, weight])
  return (
    <mesh position={at} rotation-y={turn}>
      <planeGeometry args={[height * aspect * 1.33, height * 1.33]} />
      <meshStandardMaterial map={texture} transparent roughness={0.6} polygonOffset polygonOffsetFactor={-2} />
    </mesh>
  )
}
