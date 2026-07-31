import { useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import {
  BufferGeometry,
  DoubleSide,
  Float32BufferAttribute,
  MeshLambertMaterial,
  type Texture,
} from 'three'
import {
  ALL_TYPES,
  BLOCK_COLORS,
  CHUNK_SIZE,
  WORLD_HEIGHT,
  getBlock,
  isTransparent,
  type BlockType,
} from '../game/voxelWorld'
import { getBlockTexture, type BlockFace } from './blockTexture'

/**
 * Renders a voxel world as textured cubes — only visible faces are generated.
 * Minecraft-style blocky terrain with procedural per-block-type canvas textures.
 *
 * Faces are grouped by block type so each type gets its own mesh + material,
 * letting transparent blocks (water/ice/leaves/crystal) render with alpha and
 * light-emitting blocks (lava/glowstone/crystal) render with emissive. Water
 * textures scroll and lava emissive pulses in useFrame.
 */

// Face definitions: [normal, corners]. Order matches the face index used below.
const FACES: Array<{
  normal: [number, number, number]
  corners: number[][]
  face: BlockFace
}> = [
  { normal: [1, 0, 0], corners: [[1, 0, 0], [1, 1, 0], [1, 1, 1], [1, 0, 1]], face: 'side' },   // +X
  { normal: [-1, 0, 0], corners: [[0, 0, 1], [0, 1, 1], [0, 1, 0], [0, 0, 0]], face: 'side' },  // -X
  { normal: [0, 1, 0], corners: [[0, 1, 0], [0, 1, 1], [1, 1, 1], [1, 1, 0]], face: 'top' },    // +Y (top)
  { normal: [0, -1, 0], corners: [[0, 0, 1], [0, 0, 0], [1, 0, 0], [1, 0, 1]], face: 'bottom' },// -Y (bottom)
  { normal: [0, 0, 1], corners: [[1, 0, 1], [1, 1, 1], [0, 1, 1], [0, 0, 1]], face: 'side' },   // +Z
  { normal: [0, 0, -1], corners: [[0, 0, 0], [0, 1, 0], [1, 1, 0], [1, 0, 0]], face: 'side' },  // -Z
]

// UVs for a quad: map the full texture [0,0]-[1,1]. Two triangles, 4 verts.
const FACE_UVS = [0, 0, 0, 1, 1, 1, 1, 0]

// Block types that render with transparency.
const TRANSPARENT_TYPES = new Set<BlockType>(['water', 'ice', 'leaves', 'crystal'])
// Block types that emit light — get an emissive material.
const EMISSIVE_TYPES = new Set<BlockType>(['lava', 'glowstone', 'crystal', 'diamond', 'emerald', 'ruby'])

interface TypeMesh {
  key: string
  type: BlockType
  geometry: BufferGeometry
  material: MeshLambertMaterial
  texture: Texture
}

function hexToRgb(hex: string): [number, number, number] {
  return [
    parseInt(hex.slice(1, 3), 16) / 255,
    parseInt(hex.slice(3, 5), 16) / 255,
    parseInt(hex.slice(5, 7), 16) / 255,
  ]
}

interface BufferState {
  positions: number[]
  normals: number[]
  uvs: number[]
  indices: number[]
}

export function VoxelTerrain({ blocks }: { blocks: Uint8Array }) {
  // Refs to animated materials, keyed by block type, for useFrame.
  const waterMatRef = useRef<MeshLambertMaterial | null>(null)
  const lavaMatRef = useRef<MeshLambertMaterial | null>(null)

  const meshes = useMemo<TypeMesh[]>(() => {
    // Faces are grouped into meshes by a "mesh key". Grass is the only block
    // that varies by face (top/side/bottom get distinct textures), so it gets
    // a mesh per face; every other block type shares one mesh across all faces.
    const buffers = new Map<string, BufferState & { type: BlockType; face: BlockFace }>()

    const ensure = (type: BlockType, face: BlockFace) => {
      // Grass: one mesh per face direction. Others: one mesh for the whole type.
      const key = type === 'grass' ? `grass:${face}` : type
      let b = buffers.get(key)
      if (!b) {
        b = { positions: [], normals: [], uvs: [], indices: [], type, face }
        buffers.set(key, b)
      }
      return b
    }

    for (let x = 0; x < CHUNK_SIZE; x += 1) {
      for (let y = 0; y < WORLD_HEIGHT; y += 1) {
        for (let z = 0; z < CHUNK_SIZE; z += 1) {
          const typeIdx = blocks[x * WORLD_HEIGHT * CHUNK_SIZE + y * CHUNK_SIZE + z]
          const type = ALL_TYPES[typeIdx]
          if (type === 'air') continue

          const neighbours: BlockType[] = [
            getBlock(blocks, x + 1, y, z),
            getBlock(blocks, x - 1, y, z),
            getBlock(blocks, x, y + 1, z),
            getBlock(blocks, x, y - 1, z),
            getBlock(blocks, x, y, z + 1),
            getBlock(blocks, x, y, z - 1),
          ]

          for (let f = 0; f < 6; f += 1) {
            const neighbour = neighbours[f]
            // Render face if neighbour is air, or if current block is opaque
            // and neighbour is transparent. This shows water/ice surfaces
            // against air and lets opaque blocks draw faces into transparent
            // neighbours, while skipping internal faces between same-type blocks.
            const shouldRender =
              neighbour === 'air' || (!isTransparent(type) && isTransparent(neighbour))
            if (!shouldRender) continue

            const face = FACES[f]
            const buf = ensure(type, face.face)
            const vertStart = buf.positions.length / 3

            for (const corner of face.corners) {
              buf.positions.push(x + corner[0], y + corner[1], z + corner[2])
              buf.normals.push(face.normal[0], face.normal[1], face.normal[2])
            }
            for (let u = 0; u < FACE_UVS.length; u += 1) buf.uvs.push(FACE_UVS[u])
            // Two triangles: 0,1,2 and 0,2,3.
            buf.indices.push(vertStart, vertStart + 1, vertStart + 2)
            buf.indices.push(vertStart, vertStart + 2, vertStart + 3)
          }
        }
      }
    }

    const out: TypeMesh[] = []
    for (const [key, buf] of buffers) {
      const geometry = new BufferGeometry()
      geometry.setAttribute('position', new Float32BufferAttribute(buf.positions, 3))
      geometry.setAttribute('normal', new Float32BufferAttribute(buf.normals, 3))
      geometry.setAttribute('uv', new Float32BufferAttribute(buf.uvs, 2))
      geometry.setIndex(buf.indices)

      const texture = getBlockTexture(buf.type, buf.face)
      const [r, g, b] = hexToRgb(BLOCK_COLORS[buf.type])

      const material = new MeshLambertMaterial({ map: texture })

      if (TRANSPARENT_TYPES.has(buf.type)) {
        material.transparent = true
        material.opacity = buf.type === 'water' ? 0.8 : 1.0
        material.depthWrite = false
        material.side = DoubleSide
      }

      if (EMISSIVE_TYPES.has(buf.type)) {
        material.emissive.setRGB(r, g, b)
        material.emissiveIntensity = 0.5
      }

      out.push({ key, type: buf.type, geometry, material, texture })
    }
    return out
  }, [blocks])

  // Wire up animated-material refs from the built meshes. Done in a layout
  // effect so the refs are populated before the first useFrame tick and we
  // don't touch refs during render.
  useLayoutEffect(() => {
    waterMatRef.current = meshes.find((m) => m.type === 'water')?.material ?? null
    lavaMatRef.current = meshes.find((m) => m.type === 'lava')?.material ?? null
  }, [meshes])

  useFrame(() => {
    const t = performance.now() * 0.001
    // Flowing water: scroll the texture's v coordinate. Offset is a uniform,
    // so no texture re-upload is needed.
    const waterMat = waterMatRef.current
    if (waterMat?.map) {
      waterMat.map.offset.y = (waterMat.map.offset.y + 0.005) % 1
    }
    // Lava glow pulse.
    const lavaMat = lavaMatRef.current
    if (lavaMat) {
      lavaMat.emissiveIntensity = 0.4 + Math.sin(t * 2) * 0.15
    }
  })

  return (
    <group>
      {meshes.map(({ key, geometry, material }) => (
        <mesh
          key={key}
          geometry={geometry}
          material={material}
          frustumCulled={false}
        />
      ))}
    </group>
  )
}
