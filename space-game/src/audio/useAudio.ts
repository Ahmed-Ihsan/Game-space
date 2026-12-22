import { useCallback, useEffect, useRef, useState } from 'react'
import { audio } from './AudioEngine'
import { ship } from '../game/shipState'
import { useGameStore } from '../game/store'

/**
 * React binding for the procedural audio engine.
 *
 * On first user interaction the AudioContext is created (browsers block audio
 * until a gesture), the ambient drone is started, and a requestAnimationFrame
 * loop begins feeding the ship's speed into the engine throttle so the engine
 * sound rises and falls with flight.
 */
export function useAudio() {
  const [enabled, setEnabled] = useState(audio.isEnabled())
  const rafRef = useRef<number | null>(null)

  // One-time init on the first user gesture. The listeners remove themselves
  // once audio is live so we never create a second AudioContext.
  useEffect(() => {
    const initOnce = () => {
      audio.init()
      audio.startAmbient()
      setEnabled(audio.isEnabled())
      window.removeEventListener('pointerdown', initOnce)
      window.removeEventListener('keydown', initOnce)
      window.removeEventListener('click', initOnce)
    }
    window.addEventListener('pointerdown', initOnce)
    window.addEventListener('keydown', initOnce)
    window.addEventListener('click', initOnce)
    return () => {
      window.removeEventListener('pointerdown', initOnce)
      window.removeEventListener('keydown', initOnce)
      window.removeEventListener('click', initOnce)
    }
  }, [])

  // Drive the engine sound from the ship's velocity. A requestAnimationFrame
  // loop is lighter than a per-frame React state update and avoids re-rendering
  // the whole tree 60 times a second.
  useEffect(() => {
    const TOP_SPEED = 120 // normalising constant; clamped to 0..1 below
    const tick = () => {
      const speed = useGameStore.getState().paused ? 0 : ship.velocity.length()
      audio.setEngineThrottle(Math.min(1, speed / TOP_SPEED))
      rafRef.current = requestAnimationFrame(tick)
    }
    rafRef.current = requestAnimationFrame(tick)
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current)
    }
  }, [])

  const toggle = useCallback(() => {
    const next = !audio.isEnabled()
    audio.setEnabled(next)
    setEnabled(next)
  }, [])

  return {
    enabled,
    toggle,
    playLaser: audio.playLaser.bind(audio),
    playExplosion: audio.playExplosion.bind(audio),
    playShieldHit: audio.playShieldHit.bind(audio),
    playPickup: audio.playPickup.bind(audio),
    playBoost: audio.playBoost.bind(audio),
    playKill: audio.playKill.bind(audio),
    playDamage: audio.playDamage.bind(audio),
    setEngineThrottle: audio.setEngineThrottle.bind(audio),
  }
}
