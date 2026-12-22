import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { Box3, BufferAttribute, BufferGeometry, Group, Mesh, Sphere, Vector3, type Material, type RawShaderMaterial } from 'three'
import { PATCH, PATCHES, type SurfaceWorld } from '../../game/surfaceWorld'
import { meshPatch, type MeshData } from '../../game/voxelMesh'
import { CHUNK_SIZE } from '../../game/voxelTypes'
import { CENTRE } from '../../game/worlds/landform'

/** Time spent each frame on building land, so arriving never freezes the view. */
const BUDGET_MS = 7

function toGeometry(data: MeshData, lowX: number, lowZ: number, highX: number, highZ: number): BufferGeometry {
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(data.position, 4))
  geometry.setAttribute('surface', new BufferAttribute(data.surface, 4))
  geometry.setIndex(new BufferAttribute(data.index, 1))
  geometry.boundingBox = new Box3(new Vector3(lowX, data.low, lowZ), new Vector3(highX, data.high, highZ))
  geometry.boundingSphere = geometry.boundingBox.getBoundingSphere(new Sphere())
  return geometry
}

/** Keeps one mesh of land and one of water per patch, rebuilding only what changed. */
class PatchField {
  private readonly group: Group
  private readonly world: SurfaceWorld
  private readonly materials: { solid: Material; water: Material }
  private readonly meshes = new Map<string, Mesh>()
  private waiting: number[]

  constructor(group: Group, world: SurfaceWorld, solid: Material, water: Material) {
    this.group = group
    this.world = world
    this.materials = { solid, water }
    const away = (patch: number) => Math.hypot(
      (Math.floor(patch / PATCHES) + 0.5) * PATCH - CENTRE,
      ((patch % PATCHES) + 0.5) * PATCH - CENTRE,
    )
    this.waiting = Array.from({ length: PATCHES * PATCHES }, (_, i) => i).sort((a, b) => away(b) - away(a))
    world.stale.clear()
  }

  update(): void {
    // A block the player just changed must not wait for its turn.
    for (const patch of this.world.stale) this.build(patch)
    this.world.stale.clear()
    const start = performance.now()
    while (this.waiting.length > 0 && performance.now() - start < BUDGET_MS) this.build(this.waiting.pop()!)
  }

  dispose(): void {
    for (const mesh of this.meshes.values()) mesh.geometry.dispose()
    this.meshes.clear()
    this.group.clear()
  }

  private build(patch: number): void {
    const { solid, water } = meshPatch(this.world, patch)
    const x = Math.floor(patch / PATCHES) * PATCH
    const z = (patch % PATCHES) * PATCH
    this.place(`${patch}`, solid, this.materials.solid, x, z)
    this.place(`${patch}w`, water, this.materials.water, x, z)
  }

  private place(key: string, data: MeshData | null, material: Material, x: number, z: number): void {
    const old = this.meshes.get(key)
    old?.geometry.dispose()
    if (!data) {
      old?.removeFromParent()
      this.meshes.delete(key)
      return
    }
    const geometry = toGeometry(data, x, z, x + PATCH, z + PATCH)
    if (old) {
      old.geometry = geometry
      return
    }
    const mesh = new Mesh(geometry, material)
    mesh.matrixAutoUpdate = false
    this.meshes.set(key, mesh)
    this.group.add(mesh)
  }
}

/** The ground you walk on. */
export function Terrain({ world, solid, water }: { world: SurfaceWorld; solid: RawShaderMaterial; water: RawShaderMaterial }) {
  const group = useRef<Group>(null)
  const field = useRef<PatchField>(null)
  useEffect(() => {
    const built = new PatchField(group.current!, world, solid, water)
    field.current = built
    return () => built.dispose()
  }, [world, solid, water])
  useFrame(() => field.current?.update())
  return <group ref={group} />
}

/** The land beyond the edge of the world. */
export function FarLand({ data, reach, material }: { data: MeshData; reach: number; material: RawShaderMaterial }) {
  const geometry = useMemo(() => toGeometry(data, -reach, -reach, CHUNK_SIZE + reach, CHUNK_SIZE + reach), [data, reach])
  useEffect(() => () => geometry.dispose(), [geometry])
  return <mesh geometry={geometry} material={material} frustumCulled={false} matrixAutoUpdate={false} />
}
