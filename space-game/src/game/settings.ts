import type { DetailSetting } from './detail'

export interface GameSettings {
  masterVolume: number // 0..1
  mouseSensitivity: number // 0.5..2.0
  invertY: boolean
  /** How finely planet surfaces are drawn. */
  detail: DetailSetting
}

const SETTINGS_KEY = 'orbrunner-settings'

export const DEFAULT_SETTINGS: GameSettings = {
  masterVolume: 0.7,
  mouseSensitivity: 1.0,
  invertY: false,
  detail: 'auto',
}

/**
 * Live settings mirror — kept in sync with localStorage so non-React code (the
 * input handlers, the audio engine) can read the current values without going
 * through React state and triggering re-renders.
 */
export const liveSettings: GameSettings = { ...DEFAULT_SETTINGS }

export function loadSettings(): GameSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY)
    if (!raw) return { ...DEFAULT_SETTINGS }
    const parsed = JSON.parse(raw)
    const settings = { ...DEFAULT_SETTINGS, ...parsed }
    Object.assign(liveSettings, settings)
    return settings
  } catch {
    return { ...DEFAULT_SETTINGS }
  }
}

export function saveSettings(settings: GameSettings): void {
  Object.assign(liveSettings, settings)
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings))
  } catch {
    // Ignore storage errors.
  }
}
