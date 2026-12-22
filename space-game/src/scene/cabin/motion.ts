import { Vector3 } from 'three'
import { CAT_WALK } from '../../game/cabin/layout'

/** Frame-by-frame state the things aboard share. `CabinClock` and the controller write it. */
export const cabinMotion = {
  /** 0 with gravity, 1 without; eases between them. */
  float: 0,
  /** 0..1 how hard everyone is dancing. */
  dance: 0,
  /** Size of everyone's head. */
  heads: 1,
  /** The player is in control: walking or playing, not in a panel. */
  active: false,
  player: new Vector3(),
  cat: new Vector3(CAT_WALK[0].x, 0, CAT_WALK[0].z),
}

/** Puts everything back for the next visit: gravity on, heads normal, the cat where its walk begins. */
export function resetMotion(): void {
  Object.assign(cabinMotion, { float: 0, dance: 0, heads: 1, active: false })
  cabinMotion.cat.set(CAT_WALK[0].x, 0, CAT_WALK[0].z)
}

/** Sunlight coming in through the glass. `SpaceView` aims it. */
export const sunlight = {
  /** From the ship toward the light, in the ship's own axes. */
  direction: new Vector3(0.4, 0.7, -0.6).normalize(),
  color: '#fff4dd',
  intensity: 3,
}

export const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches
