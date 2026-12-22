import { GameLoop } from '../systems/GameLoop'
import { Asteroids } from './Asteroids'
import { BlackHoles } from './BlackHoles'
import { BulletTracers } from './BulletTracers'
import { ChaseCamera } from './ChaseCamera'
import { CockpitCamera } from './CockpitCamera'
import { CockpitInterior } from './CockpitInterior'
import { Defenders } from './Defenders'
import { Dust } from './Dust'
import { Enemies } from './Enemies'
import { EngineTrail } from './EngineTrail'
import { Explosions } from './Explosions'
import { MenuCamera } from './MenuCamera'
import { Nebula } from './Nebula'
import { Orbs } from './Orbs'
import { Planets } from './Planets'
import { PlanetAurora } from './PlanetAurora'
import { PlanetClouds } from './PlanetClouds'
import { PlanetMoons } from './PlanetMoons'
import { PlanetNightSide } from './PlanetNightSide'
import { PlanetOrbits } from './PlanetOrbits'
import { PlanetRings } from './PlanetRings'
import { PowerUps } from './PowerUps'
import { RemoteShips } from './RemoteShips'
import { ShieldEffect } from './ShieldEffect'
import { Ship } from './Ship'
import { SpectatorCamera } from './SpectatorCamera'
import { Starfield } from './Starfield'
import { Sun } from './Sun'
import { WarpJump } from './WarpJump'
import { useGameStore } from '../game/store'

const VOID_COLOR = '#07051a'

export function Scene() {
  const viewMode = useGameStore((state) => state.viewMode)
  const inMenu = useGameStore((state) => state.gamePhase === 'menu' && !state.online)
  // The main menu always shows the ship from outside.
  const isCockpit = viewMode === 'cockpit' && !inMenu

  return (
    <>
      {/* First child on purpose: it must step the simulation before anything draws it. */}
      <GameLoop />

      <color attach="background" args={[VOID_COLOR]} />
      {/* Fog scaled for the solar system: starts past the inner orbits and
          ends well beyond the world boundary so outer planets stay visible. */}
      <fog attach="fog" args={[VOID_COLOR, 400, 3200]} />

      <ambientLight intensity={0.4} />
      {/* Fill lights positioned to complement the sun at the center. */}
      <directionalLight position={[200, 300, 100]} intensity={0.8} color="#cfe4ff" />
      <directionalLight position={[-150, -100, -200]} intensity={0.4} color="#8b5cf6" />

      <Starfield />
      <Nebula />
      <Sun />
      <PlanetOrbits />
      <BlackHoles />
      <Planets />
      <PlanetRings />
      <PlanetMoons />
      <PlanetClouds />
      <PlanetAurora />
      <PlanetNightSide />
      <Asteroids />
      <Dust />
      <Orbs />
      <PowerUps />
      <BulletTracers />
      <Enemies />
      <Defenders />
      <RemoteShips />
      <EngineTrail />
      <ShieldEffect />
      <Explosions />
      <WarpJump />
      {/* In cockpit mode, hide the exterior ship and show the interior.
          In chase mode, show the exterior ship and follow from behind. */}
      {isCockpit ? <CockpitInterior /> : <Ship />}
      {inMenu ? <MenuCamera /> : isCockpit ? <CockpitCamera /> : <ChaseCamera />}
      <SpectatorCamera />
    </>
  )
}
