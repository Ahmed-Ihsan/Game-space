import { useGameStore } from '../game/store'
import { PauseIcon } from './icons'

export function PauseButton() {
  const setPaused = useGameStore((state) => state.setPaused)
  return (
    <button type="button" className="btn-quiet" onClick={() => setPaused(true)}>
      <PauseIcon /> Menu <kbd>Esc</kbd>
    </button>
  )
}
