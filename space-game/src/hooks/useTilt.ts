import { useEffect, useSyncExternalStore } from 'react'
import { normalizeTilt } from '../game/pointer'
import { input } from './useInput'

const MAX_TILT = 45
const DEAD_ZONE = 0.12
/** Neutral is averaged over a few samples, so it needs no steady hand. */
const CALIBRATE_SAMPLES = 8

interface TiltPermission {
  requestPermission?: () => Promise<string>
}

/** Touch is the main way to point, so not a laptop that also has a touchscreen. */
export const isTouchDevice = window.matchMedia('(pointer: coarse)').matches

let denied = false
let samples: { beta: number; gamma: number }[] = []
let neutral: { beta: number; gamma: number } | null = null
const listeners = new Set<() => void>()

/**
 * Asks for motion access, goes fullscreen, and takes the way the phone is held
 * now as level flight. Must be called from a tap: iOS refuses otherwise.
 */
export async function enableTilt(): Promise<void> {
  samples = []
  neutral = null
  document.documentElement.requestFullscreen?.().catch(() => {})
  try {
    const { requestPermission } = window.DeviceOrientationEvent as unknown as TiltPermission
    denied = requestPermission ? (await requestPermission()) !== 'granted' : false
  } catch {
    denied = true
  }
  for (const listener of listeners) listener()
}

/** Steers from the device's tilt while mounted. Returns true if access was refused. */
export function useTilt(): boolean {
  useEffect(() => {
    if (!isTouchDevice) return
    const onTilt = ({ beta, gamma }: DeviceOrientationEvent) => {
      const sample = { beta: beta ?? 0, gamma: gamma ?? 0 }
      if (!neutral) {
        samples.push(sample)
        if (samples.length < CALIBRATE_SAMPLES) return
        const mean = (axis: 'beta' | 'gamma') =>
          samples.reduce((sum, s) => sum + s[axis], 0) / samples.length
        neutral = { beta: mean('beta'), gamma: mean('gamma') }
        return
      }
      input.pointer = normalizeTilt(sample.beta - neutral.beta, sample.gamma - neutral.gamma, MAX_TILT, DEAD_ZONE)
    }
    window.addEventListener('deviceorientation', onTilt)
    return () => window.removeEventListener('deviceorientation', onTilt)
  }, [])

  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    () => denied,
  )
}
