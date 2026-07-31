import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { normalizeTilt } from '../game/pointer'
import { input } from '../hooks/useInput'

const MAX_TILT = 45
const DEAD_ZONE = 0.12
// Neutral is captured over a few samples so the player does not need a steady hand.
const CALIBRATE_SAMPLES = 8

interface DeviceOrientationEventWithPermission {
  requestPermission?: () => Promise<string>
}

/**
 * Mobile overlay: requests device-orientation permission, captures a neutral
 * resting angle, then shows two on-screen buttons (thrust / brake). Steering is
 * purely from tilt. The simulation reads the same shared `input` object that the
 * desktop hooks use.
 */
export function MobileControls() {
  const isTouch = useMemo(() => typeof window !== 'undefined' && 'ontouchstart' in window, [])
  const [status, setStatus] = useState<'idle' | 'requesting' | 'active'>('idle')
  const neutral = useRef<{ beta: number; gamma: number } | null>(null)
  const samples = useRef<{ beta: number; gamma: number }[]>([])

  const start = useCallback(async () => {
    setStatus('requesting')
    try {
      const request = (window.DeviceOrientationEvent as unknown as DeviceOrientationEventWithPermission | undefined)?.requestPermission
      if (typeof request === 'function') {
        const permission = await request()
        if (permission !== 'granted') {
          setStatus('idle')
          return
        }
      }
    } catch {
      // Non-iOS browsers or already-denied: continue anyway, the event may fire.
    }

    // Enter fullscreen to hide the browser chrome and prevent pull-to-refresh.
    const doc = document.documentElement as unknown as {
      requestFullscreen?: () => Promise<void>
      webkitRequestFullscreen?: () => Promise<void>
    }
    if (doc.requestFullscreen) doc.requestFullscreen().catch(() => {})
    else if (doc.webkitRequestFullscreen) doc.webkitRequestFullscreen().catch(() => {})

    samples.current = []
    neutral.current = null
    setStatus('active')
  }, [])

  useEffect(() => {
    if (!isTouch || status !== 'active') return

    const handle = (event: DeviceOrientationEvent) => {
      const beta = event.beta ?? 0
      const gamma = event.gamma ?? 0

      if (!neutral.current) {
        samples.current.push({ beta, gamma })
        if (samples.current.length >= CALIBRATE_SAMPLES) {
          const avg = samples.current.reduce(
            (acc, s) => ({ beta: acc.beta + s.beta, gamma: acc.gamma + s.gamma }),
            { beta: 0, gamma: 0 },
          )
          neutral.current = {
            beta: avg.beta / samples.current.length,
            gamma: avg.gamma / samples.current.length,
          }
        }
        return
      }

      const relativeBeta = beta - neutral.current.beta
      const relativeGamma = gamma - neutral.current.gamma
      input.pointer = normalizeTilt(relativeBeta, relativeGamma, MAX_TILT, DEAD_ZONE)
    }

    window.addEventListener('deviceorientation', handle)
    return () => window.removeEventListener('deviceorientation', handle)
  }, [isTouch, status])

  if (!isTouch) return null

  if (status !== 'active') {
    return (
      <div className="mobile-overlay-solid">
        <button className="mobile-start" type="button" onClick={start} disabled={status === 'requesting'}>
          {status === 'requesting' ? 'Starting…' : 'Tap to pilot'}
        </button>
      </div>
    )
  }

  return (
    <>
      <button
        type="button"
        className="mobile-button mobile-brake"
        onPointerDown={() => {
          input.brake = true
        }}
        onPointerUp={() => {
          input.brake = false
        }}
        onPointerLeave={() => {
          input.brake = false
        }}
        onPointerCancel={() => {
          input.brake = false
        }}
        aria-label="Brake"
      >
        <span>–</span>
      </button>
      <button
        type="button"
        className="mobile-button mobile-thrust"
        onPointerDown={() => {
          input.thrust = true
        }}
        onPointerUp={() => {
          input.thrust = false
        }}
        onPointerLeave={() => {
          input.thrust = false
        }}
        onPointerCancel={() => {
          input.thrust = false
        }}
        aria-label="Thrust"
      >
        <span>+</span>
      </button>
      <button
        type="button"
        className="mobile-button mobile-fire"
        onPointerDown={() => {
          input.fire = true
        }}
        aria-label="Fire"
      >
        <span>◎</span>
      </button>
      <button
        type="button"
        className="mobile-button mobile-boost"
        onPointerDown={() => {
          input.boost = true
        }}
        aria-label="Boost"
      >
        <span>»</span>
      </button>
      <div className="mobile-hint">Tilt to steer · ◎ to fire</div>
    </>
  )
}
