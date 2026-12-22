import { useMemo } from 'react'
import { Sky } from '@react-three/drei'
import { useGameStore } from '../game/store'
import { findSpawnHeight } from '../game/voxelWorld'
import { getPlanetWorld } from '../game/worldCache'
import { planetName } from '../game/planetNames'
import { VoxelTerrain } from './VoxelTerrain'
import { SurfaceController } from './SurfaceController'
import { BaseStructures } from './BaseStructures'
import type { PlanetKind } from '../game/planets'

/**
 * Planet surface mode: a Minecraft-style 3D voxel world.
 * Shown when the player lands on a planet.
 */
export function PlanetSurface() {
  const surfaceMode = useGameStore((state) => state.surfaceMode)
  const planets = useGameStore((state) => state.planets)
  const surfaceVersion = useGameStore((state) => state.surfaceVersion)
  const dayTime = useGameStore((state) => state.surfaceDayTime)

  // Find the planet we landed on and generate its voxel world.
  const { blocks, kind } = useMemo(() => {
    if (!surfaceMode.active) return { blocks: null, kind: 'rocky' as PlanetKind }
    const planet = planets.find((p) => p.id === surfaceMode.planetId)
    if (!planet) return { blocks: null, kind: 'rocky' as PlanetKind }
    const world = getPlanetWorld(planet)
    void planetName(planet.seed, planet.kind) // name used by store
    return {
      blocks: world,
      kind: planet.kind,
    }
  }, [surfaceMode, planets])

  if (!surfaceMode.active || !blocks) return null

  // Biome-specific sky tint and fog. The sun position is driven by the
  // day/night cycle (handled in SurfaceController), so the sky darkens at night.
  const skyConfig = getBiomeSky(kind)
  void findSpawnHeight
  const angle = dayTime * Math.PI * 2
  const sunPosition: [number, number, number] = [
    Math.cos(angle) * 100,
    Math.sin(angle) * 100,
    50,
  ]

  return (
    <>
      <Sky
        sunPosition={sunPosition}
        turbidity={skyConfig.turbidity}
        rayleigh={skyConfig.rayleigh}
        mieCoefficient={skyConfig.mieCoefficient}
        mieDirectionalG={skyConfig.mieDirectionalG}
      />
      <fog attach="fog" args={[skyConfig.fogColor, 20, 60]} />
      {/* key={surfaceVersion} forces a rebuild when blocks are edited. */}
      <VoxelTerrain key={surfaceVersion} blocks={blocks} />
      <SurfaceController blocks={blocks} />
      <BaseStructures />
    </>
  )
}

function getBiomeSky(kind: PlanetKind) {
  switch (kind) {
    case 'ice':
      return {
        sunPosition: [100, 50, 100] as [number, number, number],
        turbidity: 2,
        rayleigh: 0.5,
        mieCoefficient: 0.005,
        mieDirectionalG: 0.8,
        ambient: 0.8,
        sunIntensity: 0.8,
        fogColor: '#b0c8d8',
      }
    case 'gas':
      return {
        sunPosition: [200, 100, 50] as [number, number, number],
        turbidity: 10,
        rayleigh: 3,
        mieCoefficient: 0.01,
        mieDirectionalG: 0.9,
        ambient: 0.6,
        sunIntensity: 1.2,
        fogColor: '#c98a4b',
      }
    case 'lava':
      return {
        sunPosition: [50, 30, 50] as [number, number, number],
        turbidity: 20,
        rayleigh: 5,
        mieCoefficient: 0.02,
        mieDirectionalG: 0.95,
        ambient: 0.5,
        sunIntensity: 0.5,
        fogColor: '#ff3a1a',
      }
    case 'rocky':
    default:
      return {
        sunPosition: [100, 80, 100] as [number, number, number],
        turbidity: 6,
        rayleigh: 1,
        mieCoefficient: 0.008,
        mieDirectionalG: 0.85,
        ambient: 0.6,
        sunIntensity: 1.0,
        fogColor: '#a0b0c0',
      }
  }
}
