import { useSyncExternalStore } from 'react'

function subscribe(listener: () => void) {
  document.addEventListener('pointerlockchange', listener)
  return () => document.removeEventListener('pointerlockchange', listener)
}

/** True while the mouse looks around in first person. */
export function usePointerLocked(): boolean {
  return useSyncExternalStore(subscribe, () => document.pointerLockElement !== null)
}

/** Hands the mouse to the first-person controller, as clicking the scene does. */
export function takeControl(): void {
  document.querySelector<HTMLCanvasElement>('.game-canvas canvas')?.click()
}
