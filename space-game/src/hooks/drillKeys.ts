import { walkInput } from './walkInput'

const held = new Set<string>()
const axis = (more: string[], less: string[]) => Number(more.some((key) => held.has(key))) - Number(less.some((key) => held.has(key)))

/** What the training drills read beyond aiming and `walkInput.act`. */
export const drillKeys = {
  /** A reactor band just pressed, or null. The drill clears it. */
  band: null as number | null,
  /** The docking thrusters, -1..1, right and up. */
  steer: () => ({
    x: axis(['KeyD', 'ArrowRight'], ['KeyA', 'ArrowLeft']) + walkInput.strafe,
    y: axis(['KeyW', 'ArrowUp'], ['KeyS', 'ArrowDown']) + walkInput.forward,
  }),
}

/** Listens while the player is aboard. Returns the clean-up. */
export function listenForDrillKeys(): () => void {
  const down = (event: KeyboardEvent) => {
    held.add(event.code)
    const digit = /^(?:Digit|Numpad)([1-4])$/.exec(event.code)
    if (digit && !event.repeat) drillKeys.band = Number(digit[1]) - 1
  }
  const up = (event: KeyboardEvent) => held.delete(event.code)
  const letGo = () => held.clear()
  window.addEventListener('keydown', down)
  window.addEventListener('keyup', up)
  window.addEventListener('blur', letGo)
  return () => {
    window.removeEventListener('keydown', down)
    window.removeEventListener('keyup', up)
    window.removeEventListener('blur', letGo)
    letGo()
    drillKeys.band = null
  }
}
