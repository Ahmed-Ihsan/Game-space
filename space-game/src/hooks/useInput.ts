import { useEffect } from 'react'
import { neutralInput, type FlightInput } from '../game/flight'
import { isLandingPress } from '../game/landing'
import { normalizePointer } from '../game/pointer'
import { loadSettings, liveSettings } from '../game/settings'
import { useGameStore } from '../game/store'
import { isTextEntry } from './isTextEntry'

const THRUST_KEYS = new Set(['KeyW', 'Space', 'ArrowUp'])
const BRAKE_KEYS = new Set(['KeyS', 'ArrowDown'])
const ROLL_LEFT_KEYS = new Set(['KeyQ', 'ArrowLeft'])
const ROLL_RIGHT_KEYS = new Set(['KeyE', 'ArrowRight'])
const FIRE_KEYS = new Set(['KeyF'])
const BOOST_KEYS = new Set(['ShiftLeft', 'ShiftRight'])
const LAND_KEYS = new Set(['KeyL'])
const VIEW_KEYS = new Set(['KeyV'])
const MAP_KEYS = new Set(['KeyM', 'Tab'])
const BASE_KEYS = new Set(['KeyB'])
const INTERIOR_KEYS = new Set(['KeyH'])

// One mutable input object for the whole app. Desktop, tilt and touch all
// write into it; the simulation reads from it. It is intentionally not React
// state because it changes every frame and must never trigger a re-render.
export const input = neutralInput()

// Map open state — separate from flight input since it's a UI toggle, not
// a per-frame simulation input. Read by the FullMap component.
let mapOpen = false
const mapListeners = new Set<(open: boolean) => void>()

export function isMapOpen() { return mapOpen }
export function setMapOpen(open: boolean) {
  mapOpen = open
  for (const fn of mapListeners) fn(open)
}
export function subscribeMap(fn: (open: boolean) => void) {
  mapListeners.add(fn)
  return () => { mapListeners.delete(fn) }
}

// Base menu open state — same pattern as map.
let baseMenuOpen = false
const baseListeners = new Set<(open: boolean) => void>()

export function isBaseMenuOpen() { return baseMenuOpen }
export function setBaseMenuOpen(open: boolean) {
  // The base screen needs the cursor that first-person view hides.
  if (open && document.pointerLockElement) document.exitPointerLock()
  baseMenuOpen = open
  for (const fn of baseListeners) fn(open)
}
export function subscribeBaseMenu(fn: (open: boolean) => void) {
  baseListeners.add(fn)
  return () => { baseListeners.delete(fn) }
}

let desktopListenersAdded = false

/**
 * Initialises desktop (pointer + keyboard) listeners once and returns the shared
 * `FlightInput`. Multiple components can call this; the guard prevents duplicate
 * listeners.
 */
export function useInput(): FlightInput {
  useEffect(() => {
    if (desktopListenersAdded) return
    desktopListenersAdded = true

    // Load persisted settings so sensitivity/invertY are correct from the start.
    loadSettings()

    const held = new Set<string>()

    const anyHeld = (codes: Set<string>) => [...codes].some((code) => held.has(code))

    const refreshKeys = () => {
      input.thrust = anyHeld(THRUST_KEYS)
      input.brake = anyHeld(BRAKE_KEYS)
      input.roll = (anyHeld(ROLL_RIGHT_KEYS) ? 1 : 0) - (anyHeld(ROLL_LEFT_KEYS) ? 1 : 0)
    }

    const onPointerMove = (event: PointerEvent) => {
      // Touch devices use the tilt fallback; ignore pointer move unless a mouse
      // is actually moving (pointerType === 'mouse').
      if (event.pointerType === 'touch') return
      const { x, y } = normalizePointer(event.clientX, event.clientY, window.innerWidth, window.innerHeight)
      // Apply mouse sensitivity and invert-Y from the live settings (updated by
      // the settings menu without a re-render). Clamp to -1..1 so a high
      // sensitivity cannot overshoot full deflection.
      const s = liveSettings.mouseSensitivity
      input.pointer = {
        x: Math.max(-1, Math.min(1, x * s)),
        y: Math.max(-1, Math.min(1, (liveSettings.invertY ? -y : y) * s)),
      }
    }

    const onKeyDown = (event: KeyboardEvent) => {
      const { gamePhase, paused, online, surfaceMode, shipInteriorMode } = useGameStore.getState()
      const playing = gamePhase === 'playing' || online
      const flying = playing && !surfaceMode.active && !shipInteriorMode.active

      if (event.code === 'Escape') {
        if (mapOpen) setMapOpen(false)
        else if (baseMenuOpen) setBaseMenuOpen(false)
        else if (playing && !shipInteriorMode.active) useGameStore.getState().setPaused(!paused)
        return
      }
      // Menus keep the browser's own keys (Tab, Space, Enter), and typing a
      // name must not fire the letters as shortcuts.
      if (!playing || paused || isTextEntry(event.target)) return

      // Space would otherwise scroll the page while thrusting, and Tab would
      // move focus away from the canvas. The base screen is a form, so both
      // keep working there.
      if (!baseMenuOpen && (event.code === 'Space' || event.code === 'Tab')) event.preventDefault()
      held.add(event.code)
      // Fire is a one-shot: set true on keydown, the game loop clears it after consuming.
      if (anyHeld(FIRE_KEYS)) input.fire = true
      if (anyHeld(BOOST_KEYS)) input.boost = true
      if (LAND_KEYS.has(event.code)) {
        input.land = isLandingPress({
          repeat: event.repeat,
          onSurface: surfaceMode.active,
          inInterior: shipInteriorMode.active,
        })
      }
      if (anyHeld(VIEW_KEYS)) input.toggleView = true
      // Map toggle: M or Tab. One-shot on keydown.
      if (MAP_KEYS.has(event.code) && flying && !baseMenuOpen) setMapOpen(!mapOpen)
      // Base menu toggle: B. One-shot on keydown.
      if (BASE_KEYS.has(event.code) && !shipInteriorMode.active && !online) setBaseMenuOpen(!baseMenuOpen)
      // Ship interior toggle: H. One-shot on keydown. Only works when playing
      // and not in surface mode (the InteriorController also handles H to exit).
      if (INTERIOR_KEYS.has(event.code) && !baseMenuOpen) {
        const { enterShipInterior, exitShipInterior } = useGameStore.getState()
        if (shipInteriorMode.active) {
          exitShipInterior()
        } else if (gamePhase === 'playing' && !surfaceMode.active) {
          enterShipInterior()
        }
      }
      refreshKeys()
    }

    const onKeyUp = (event: KeyboardEvent) => {
      held.delete(event.code)
      refreshKeys()
    }

    // Losing focus mid-thrust would otherwise leave the engine stuck on.
    const onBlur = () => {
      held.clear()
      Object.assign(input, neutralInput())
    }

    const onPointerDown = (event: PointerEvent) => {
      if (event.pointerType === 'touch') return
      // Only clicks on space fire; clicks on buttons and menus do not.
      if (!(event.target instanceof Element && event.target.closest('.game-canvas'))) return
      input.fire = true
    }

    window.addEventListener('pointermove', onPointerMove)
    window.addEventListener('pointerdown', onPointerDown)
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    window.addEventListener('blur', onBlur)
    return () => {
      // These are intentionally never removed because the input object is global.
    }
  }, [])

  return input
}
