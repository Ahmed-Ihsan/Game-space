import { Canvas } from '@react-three/fiber'
import { BASE_FOV } from './game/constants'
import { useGameStore } from './game/store'
import { useInput } from './hooks/useInput'
import { useAudio } from './audio/useAudio'
import { Scene } from './scene/Scene'
import { PlanetSurface } from './scene/PlanetSurface'
import { ShipInterior } from './scene/ShipInterior'
import { AudioToggle } from './ui/AudioToggle'
import { SettingsMenu } from './ui/SettingsMenu'
import { GameUI } from './ui/GameUI'
import { GameOverOverlay, CountdownOverlay, ObjectiveDisplay, TutorialHints } from './ui/GamePhaseOverlays'
import { HUD } from './ui/HUD'
import { Lobby } from './ui/Lobby'
import { MobileControls } from './ui/MobileControls'
import { SurfaceHUD } from './ui/SurfaceHUD'
import { ShipInteriorUI } from './ui/ShipInteriorUI'
import { WebGLBoundary } from './ui/WebGLBoundary'

export default function App() {
  // Initialise desktop listeners; the shared `input` object is also mutated by
  // `MobileControls` for tilt and on-screen buttons.
  useInput()
  // Initialise procedural audio engine on first user gesture.
  useAudio()
  const surfaceActive = useGameStore((state) => state.surfaceMode.active)
  const shipInteriorActive = useGameStore((state) => state.shipInteriorMode.active)

  // The interior scene takes priority over surface and space.
  const inInterior = shipInteriorActive
  const onSurface = !inInterior && surfaceActive

  return (
    <WebGLBoundary>
      <Lobby>
        <div className="game-canvas">
          <Canvas
            key={inInterior ? 'interior' : onSurface ? 'surface' : 'space'}
            camera={{ fov: BASE_FOV, near: 0.1, far: 12000, position: [0, 2, 10] }}
            dpr={[1, 2]}
            gl={{ antialias: true }}
          >
            {inInterior ? <ShipInterior /> : onSurface ? <PlanetSurface /> : <Scene />}
          </Canvas>
        </div>
        {inInterior ? (
          <ShipInteriorUI />
        ) : onSurface ? (
          <SurfaceHUD />
        ) : (
          <HUD />
        )}
        {!inInterior && !onSurface && <GameUI />}
        {!inInterior && !onSurface && <CountdownOverlay />}
        {!inInterior && !onSurface && <GameOverOverlay />}
        {!inInterior && !onSurface && <ObjectiveDisplay />}
        {!inInterior && !onSurface && <TutorialHints />}
        <AudioToggle />
        <SettingsMenu />
        {!inInterior && !onSurface && <MobileControls />}
      </Lobby>
    </WebGLBoundary>
  )
}
