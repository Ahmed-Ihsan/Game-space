import { useFrame, useThree } from '@react-three/fiber'
import { PerspectiveCamera, Vector3 } from 'three'
import { BASE_FOV } from '../game/constants'
import { ship, SHIP_START } from '../game/shipState'

const offset = new Vector3()
const still = window.matchMedia('(prefers-reduced-motion: reduce)')

/** Drifts around the nose of the parked ship while the main menu is open, and lights it. */
export function MenuCamera() {
  const camera = useThree((state) => state.camera)
  const portrait = useThree((state) => state.size.width < state.size.height)

  useFrame(({ clock }) => {
    const sway = still.matches ? 0 : Math.sin(clock.elapsedTime * 0.12) * 0.45
    const angle = 0.75 + sway
    const distance = portrait ? 9 : 6.4
    offset.set(Math.sin(angle) * distance, 1.7, -Math.cos(angle) * distance)
    camera.position.copy(ship.position).add(offset)
    camera.lookAt(ship.position)
    // Stand aside, so the ship sits in the space the menu leaves open.
    if (portrait) camera.translateY(-3.4)
    else camera.translateX(-2.9)
    if (camera instanceof PerspectiveCamera && camera.fov !== BASE_FOV) {
      camera.fov = BASE_FOV
      camera.updateProjectionMatrix()
    }
  })

  // Studio lights: out here the hull is nearly black, and the paint has to show.
  const [x, y, z] = SHIP_START
  return (
    <>
      <pointLight position={[x + 5, y + 5, z - 5]} intensity={260} />
      <pointLight position={[x - 3, y + 4, z - 5]} intensity={120} />
      <pointLight position={[x + 6, y - 2, z + 2]} intensity={80} color="#b9b1e3" />
    </>
  )
}
