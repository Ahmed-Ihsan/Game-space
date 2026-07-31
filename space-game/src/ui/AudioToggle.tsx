import { useAudio } from '../audio/useAudio'

/**
 * A small fixed-position button that mutes or unmutes the procedural audio.
 * Sits in the top-right corner, above the HUD overlay.
 */
export function AudioToggle() {
  const { enabled, toggle } = useAudio()

  return (
    <button
      type="button"
      className="audio-toggle"
      onClick={toggle}
      aria-label={enabled ? 'Mute audio' : 'Enable audio'}
      aria-pressed={enabled}
      title={enabled ? 'Mute audio' : 'Enable audio'}
    >
      {enabled ? '♪' : '🔇'}
    </button>
  )
}
