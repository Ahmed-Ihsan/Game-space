import { useEffect, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { useCabin } from '../game/cabin/store'
import type { DirectionalLight } from 'three'
import { listenForDrillKeys } from '../hooks/drillKeys'
import { Cat } from './cabin/Cat'
import { Crew } from './cabin/Crew'
import { Drills } from './cabin/Drills'
import { Furnishings } from './cabin/Furnishings'
import { Hull } from './cabin/Hull'
import { layCarpet } from './cabin/materials'
import { Mischief } from './cabin/Mischief'
import { resetMotion, sunlight } from './cabin/motion'
import { silence } from './cabin/operate'
import { SpaceView } from './cabin/SpaceView'
import { InteriorController } from './InteriorController'

/** How far the shadow camera stands off, which is more than the length of the ship. */
const SUN_DISTANCE = 30

/** Inside the ship: the hull, everything in it, and the space outside its windows. */
export function ShipInterior() {
  layCarpet()
  useEffect(() => {
    const stopListening = listenForDrillKeys()
    return () => {
      stopListening()
      silence()
      useCabin.getState().reset()
      resetMotion()
    }
  }, [])
  return (
    <>
      <SpaceView />
      <Lights />
      <Hull />
      <Furnishings />
      <Crew />
      <Cat />
      <Mischief />
      <Drills />
      <InteriorController />
    </>
  )
}

/** Sunlight falls in through the glass and casts shadows; the rest is the ship's own lamps. */
function Lights() {
  const sun = useRef<DirectionalLight>(null!)
  useFrame(() => {
    sun.current.position.copy(sunlight.direction).multiplyScalar(SUN_DISTANCE)
    sun.current.position.z += 3
    sun.current.color.set(sunlight.color)
    sun.current.intensity = sunlight.intensity
  })
  return (
    <>
      <hemisphereLight args={['#fbf8ff', '#a79cc6', 2.05]} />
      <directionalLight ref={sun} castShadow shadow-mapSize={[2048, 2048]} shadow-bias={-0.0004} shadow-normalBias={0.07} target-position={[0, 0, 3]}>
        <orthographicCamera attach="shadow-camera" args={[-19, 19, 19, -19, 1, 62]} />
      </directionalLight>
      <pointLight position={[0, 3, -7]} intensity={5} distance={9} color="#dfe6ff" />
      <pointLight position={[7.5, 1.9, 0]} intensity={4.5} distance={9} color="#ffdcae" />
      <pointLight position={[0, 3.6, 10]} intensity={14} distance={15} color="#fff3e2" />
      <pointLight position={[-6.4, 2.4, 0]} intensity={2.4} distance={6} decay={1.6} color="#8fd8ff" />
    </>
  )
}
