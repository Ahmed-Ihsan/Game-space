import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import type { PerspectiveCamera } from 'three'
import { DETAILS, DetailGovernor } from '../game/detail'
import type { Planet } from '../game/planets'
import { liveSettings } from '../game/settings'
import { useGameStore } from '../game/store'
import { CHUNK_SIZE } from '../game/voxelTypes'
import { getFarLand, getPlanetWorld } from '../game/worldCache'
import { blockColor, planetLook } from '../game/worlds/looks'
import { surfaceDetail } from '../hooks/surfaceDetail'
import { BaseStructures } from './BaseStructures'
import { SurfaceController } from './SurfaceController'
import { Atmosphere, surfaceClock } from './surface/atmosphere'
import { CloudSea, Drifters, Motes, Tufts } from './surface/Life'
import { SurfaceSky } from './surface/SurfaceSky'
import { FarLand, Terrain } from './surface/Terrain'
import { terrainMaterial, waterMaterial } from './surface/terrainMaterial'

/** Seconds for the haze to lift after touching down. */
const ARRIVAL = 2.2

/** On foot on a planet: a world of blocks to walk, dig and build on. */
export function PlanetSurface() {
  const surfaceMode = useGameStore((state) => state.surfaceMode)
  const planets = useGameStore((state) => state.planets)
  const planet = surfaceMode.active ? planets.find((p) => p.id === surfaceMode.planetId) : undefined
  return planet ? <Ground key={planet.id} planet={planet} planets={planets} /> : null
}

function Ground({ planet, planets }: { planet: Planet; planets: readonly Planet[] }) {
  const { kind } = planet
  const world = getPlanetWorld(planet)
  const look = planetLook(planet)
  const atmosphere = useMemo(() => new Atmosphere(look), [look])
  const setSurfaceDayTime = useGameStore((state) => state.setSurfaceDayTime)

  // The controller mounts after this and starts its clock from here.
  useLayoutEffect(() => {
    surfaceClock.day = look.landing
    setSurfaceDayTime(look.landing)
  }, [look, setSurfaceDayTime])

  const detail = DETAILS[useDetailLevel()]
  const far = useMemo(() => getFarLand(planet, detail.far), [planet, detail.far])
  const solid = useMemo(() => terrainMaterial(look, atmosphere.uniforms, detail.grain), [look, atmosphere, detail.grain])
  const water = useMemo(() => waterMaterial(look, atmosphere.uniforms), [look, atmosphere])
  useEffect(() => () => solid.dispose(), [solid])
  useEffect(() => () => water.dispose(), [water])

  const arrived = useRef(matchMedia('(prefers-reduced-motion: reduce)').matches ? ARRIVAL : 0)
  // Islands stand alone in clear air; land has to be gone before it ends.
  const sight = far ? CHUNK_SIZE / 2 + detail.far : 190
  useFrame(({ camera, clock, size }, delta) => {
    arrived.current = Math.min(ARRIVAL, arrived.current + Math.min(delta, 0.05))
    const lift = 1 - (1 - arrived.current / ARRIVAL) ** 3
    atmosphere.update(surfaceClock.day, clock.elapsedTime, sight * (0.12 + 0.88 * lift), camera as PerspectiveCamera, size.height)
  })

  return (
    <>
      <Terrain world={world} solid={solid} water={water} />
      {far && <FarLand data={far} reach={detail.far} material={solid} />}
      <SurfaceSky planet={planet} planets={planets} atmosphere={atmosphere} steps={detail.sky} />
      {kind === 'gas' && <CloudSea look={look} atmosphere={atmosphere} />}
      {kind === 'gas' && <Drifters look={look} atmosphere={atmosphere} />}
      <Tufts world={world} kind={kind} look={look} root={blockColor(look, kind === 'ice' ? 'snow' : 'grass')} atmosphere={atmosphere} count={detail.tufts} />
      <Motes kind={kind} look={look} atmosphere={atmosphere} count={detail.motes} />
      <SurfaceController world={world} />
      <BaseStructures world={world} />
    </>
  )
}

/** Starts from a guess about the machine, then steps down if frames really are slow. */
function useDetailLevel(): number {
  const setDpr = useThree((state) => state.setDpr)
  const [level, setLevel] = useState(surfaceDetail)
  const governor = useRef<DetailGovernor>(null)
  useFrame((_, delta) => {
    governor.current ??= new DetailGovernor(level, liveSettings.detail === 'high')
    if (!governor.current.feed(delta)) return
    surfaceDetail.remember(governor.current.level)
    setLevel(governor.current.level)
  })
  useEffect(() => setDpr(Math.min(window.devicePixelRatio, DETAILS[level].dpr)), [level, setDpr])
  return level
}
