import { useMemo } from 'react'
import { Canvas } from '@react-three/fiber'
import { useAudio } from './audio/useAudio'
import { BASE_FOV } from './game/constants'
import { DETAILS } from './game/detail'
import { useGameStore } from './game/store'
import { surfaceDetail } from './hooks/surfaceDetail'
import { useInput } from './hooks/useInput'
import { PlanetSurface } from './scene/PlanetSurface'
import { Scene } from './scene/Scene'
import { ShipInterior } from './scene/ShipInterior'
import { BaseManager } from './ui/BaseManager'
import { Countdown } from './ui/Countdown'
import { FullMap } from './ui/FullMap'
import { GameOver } from './ui/GameOver'
import { HUD } from './ui/HUD'
import { MainMenu } from './ui/MainMenu'
import { PauseMenu } from './ui/PauseMenu'
import { ShipInteriorUI } from './ui/ShipInteriorUI'
import { SurfaceHUD } from './ui/SurfaceHUD'
import { WebGLBoundary } from './ui/WebGLBoundary'

export default function App() {
  // Desktop listeners; touch controls write to the same shared `input` object.
  useInput()
  useAudio()
  const place = useGameStore((state) =>
    state.shipInteriorMode.active ? 'interior' : state.surfaceMode.active ? 'surface' : 'space',
  )
  // Read once per landing: the surface lowers its own detail from there.
  const surface = useMemo(() => (place === 'surface' ? DETAILS[surfaceDetail()] : null), [place])

  return (
    <WebGLBoundary>
      <div className="game-canvas">
        <Canvas
          key={place}
          camera={{ fov: BASE_FOV, near: 0.1, far: 12000, position: [0, 2, 10] }}
          dpr={surface ? Math.min(window.devicePixelRatio, surface.dpr) : [1, 2]}
          shadows={place === 'interior' ? 'percentage' : false}
          gl={{ antialias: surface?.antialias ?? true }}
        >
          {place === 'interior' ? <ShipInterior /> : place === 'surface' ? <PlanetSurface /> : <Scene />}
        </Canvas>
      </div>
      <Screens place={place} />
    </WebGLBoundary>
  )
}

/** Exactly one of these faces the player at a time, plus what opens over it. */
function Screens({ place }: { place: 'interior' | 'surface' | 'space' }) {
  const phase = useGameStore((state) => state.gamePhase)
  const online = useGameStore((state) => state.online)
  const paused = useGameStore((state) => state.paused)
  const playing = phase === 'playing' || online

  return (
    <>
      {/* Online play runs in the menu phase: the menu holds its connection. */}
      {phase === 'menu' && <MainMenu />}
      {phase === 'countdown' && <Countdown />}
      {phase === 'gameover' && <GameOver />}
      {playing && paused && <PauseMenu />}
      {playing && !paused && (
        <>
          {place === 'interior' ? <ShipInteriorUI /> : place === 'surface' ? <SurfaceHUD /> : <HUD />}
          {place === 'space' && <FullMap />}
          {place !== 'interior' && <BaseManager />}
        </>
      )}
    </>
  )
}
