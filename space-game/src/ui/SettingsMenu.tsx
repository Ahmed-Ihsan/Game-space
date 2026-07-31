import { useEffect, useState } from 'react'
import { audio } from '../audio/AudioEngine'
import { loadSettings, saveSettings, type GameSettings } from '../game/settings'

/**
 * A fixed gear button that opens a settings overlay. Sits just below the audio
 * toggle in the top-right corner and works in both the lobby and in-game.
 *
 * Every change is persisted to localStorage immediately and pushed into the
 * live settings object so the audio engine and input handlers pick it up
 * without a re-render.
 */
export function SettingsMenu() {
  const [open, setOpen] = useState(false)
  const [settings, setSettings] = useState<GameSettings>(() => loadSettings())

  // Apply the loaded master volume to the audio engine on mount — the engine
  // may not be initialised yet, in which case setMasterVolume just stores the
  // value for when init() runs.
  useEffect(() => {
    audio.setMasterVolume(settings.masterVolume)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const update = (patch: Partial<GameSettings>) => {
    const next = { ...settings, ...patch }
    setSettings(next)
    saveSettings(next)
    if (patch.masterVolume !== undefined) audio.setMasterVolume(next.masterVolume)
  }

  return (
    <>
      <button
        type="button"
        className="settings-toggle"
        onClick={() => setOpen(true)}
        aria-label="Open settings"
        title="Settings"
      >
        ⚙
      </button>

      {open && (
        <div className="settings-overlay" onClick={() => setOpen(false)}>
          <div className="settings-card" onClick={(e) => e.stopPropagation()}>
            <h2>Settings</h2>

            <div className="settings-row">
              <label htmlFor="settings-volume">Master Volume</label>
              <div className="settings-control">
                <input
                  id="settings-volume"
                  type="range"
                  min={0}
                  max={100}
                  step={1}
                  value={Math.round(settings.masterVolume * 100)}
                  onChange={(e) => update({ masterVolume: Number(e.target.value) / 100 })}
                  className="settings-slider"
                />
                <span className="settings-value">{Math.round(settings.masterVolume * 100)}%</span>
              </div>
            </div>

            <div className="settings-row">
              <label htmlFor="settings-sensitivity">Mouse Sensitivity</label>
              <div className="settings-control">
                <input
                  id="settings-sensitivity"
                  type="range"
                  min={0.5}
                  max={2}
                  step={0.1}
                  value={settings.mouseSensitivity}
                  onChange={(e) => update({ mouseSensitivity: Number(e.target.value) })}
                  className="settings-slider"
                />
                <span className="settings-value">{settings.mouseSensitivity.toFixed(1)}x</span>
              </div>
            </div>

            <div className="settings-row">
              <label htmlFor="settings-invert-y">Invert Y</label>
              <div className="settings-control">
                <label className="settings-toggle-switch">
                  <input
                    id="settings-invert-y"
                    type="checkbox"
                    checked={settings.invertY}
                    onChange={(e) => update({ invertY: e.target.checked })}
                  />
                  <span className="settings-toggle-track" />
                </label>
              </div>
            </div>

            <button type="button" className="settings-close" onClick={() => setOpen(false)}>
              Close
            </button>
          </div>
        </div>
      )}
    </>
  )
}
