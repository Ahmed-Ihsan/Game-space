import { useGameStore } from '../game/store'

export function Countdown() {
  const seconds = useGameStore((state) => Math.ceil(state.countdownTime))
  const objective = useGameStore((state) => state.objective?.text)
  return (
    <div className="countdown" role="status">
      <strong key={seconds}>{Math.max(1, seconds)}</strong>
      {objective && <p>{objective} before the time runs out</p>}
    </div>
  )
}
