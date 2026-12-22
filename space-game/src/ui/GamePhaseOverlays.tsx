import { useEffect, useRef } from 'react'
import { useGameStore } from '../game/store'
import { recordGame, addToLeaderboard, loadStats } from '../game/progression'

/**
 * Countdown overlay: shows "3", "2", "1", "GO!" before the game starts.
 * Reads countdownTime from the store (3 → 0).
 */
export function CountdownOverlay() {
  const countdownTime = useGameStore((state) => state.countdownTime)
  const gamePhase = useGameStore((state) => state.gamePhase)
  if (gamePhase !== 'countdown') return null

  const display = Math.ceil(countdownTime)
  const text = display > 0 ? String(display) : 'GO!'

  return (
    <div className="countdown-overlay">
      <div className="countdown-number" key={display}>{text}</div>
    </div>
  )
}

/**
 * Game over overlay: shows final score, stats, and restart button.
 * Records the game result to progression and leaderboard on mount.
 */
export function GameOverOverlay() {
  const gamePhase = useGameStore((state) => state.gamePhase)
  const score = useGameStore((state) => state.score)
  const restartGame = useGameStore((state) => state.restartGame)
  const roundStats = useGameStore((state) => state.roundStats)
  const recorded = useRef(false)

  useEffect(() => {
    if (gamePhase !== 'gameover') {
      recorded.current = false
      return
    }
    if (recorded.current) return
    recorded.current = true

    // Record stats and add to leaderboard.
    const stats = loadStats()
    recordGame(stats, { won: false, ...roundStats, score })
    addToLeaderboard({ name: 'Pilot', score, kills: roundStats.kills, date: Date.now() })
  }, [gamePhase, score, roundStats])

  if (gamePhase !== 'gameover') return null

  return (
    <div className="mobile-overlay">
      <div className="lobby-card game-over-card">
        <h2>Game Over</h2>
        <div className="game-over-score">{score}</div>
        <button
          type="button"
          className="mobile-start"
          onClick={() => restartGame()}
        >
          Play Again
        </button>
        <button
          type="button"
          className="lobby-solo"
          onClick={() => {
            useGameStore.setState({ gamePhase: 'menu' })
          }}
        >
          Main Menu
        </button>
      </div>
    </div>
  )
}

/**
 * Objective display: shows the current objective and progress bar in the HUD.
 */
export function ObjectiveDisplay() {
  const objective = useGameStore((state) => state.objective)
  const gamePhase = useGameStore((state) => state.gamePhase)
  if (!objective || gamePhase !== 'playing') return null

  const pct = Math.min(100, (objective.progress / objective.target) * 100)

  return (
    <div className="objective-display">
      <div className="objective-text">{objective.text}</div>
      <div className="objective-bar">
        <div className="objective-fill" style={{ width: `${pct}%` }} />
      </div>
      <div className="objective-count">{objective.progress} / {objective.target}</div>
    </div>
  )
}

/**
 * Tutorial hints: shows control hints for the first few seconds of play.
 * Fades out after 8 seconds or when the player collects their first orb.
 */
export function TutorialHints() {
  const gamePhase = useGameStore((state) => state.gamePhase)
  const score = useGameStore((state) => state.score)
  const visible = gamePhase === 'playing' && score === 0

  if (!visible) return null

  return (
    <div className="tutorial-hints">
      <div className="tutorial-hint"><kbd>Mouse</kbd> steer your ship</div>
      <div className="tutorial-hint"><kbd>W</kbd> / <kbd>Space</kbd> thrust forward</div>
      <div className="tutorial-hint"><kbd>Click</kbd> / <kbd>F</kbd> fire weapons</div>
      <div className="tutorial-hint"><kbd>Shift</kbd> boost · <kbd>V</kbd> cockpit view</div>
      <div className="tutorial-hint">Collect glowing orbs and destroy enemies!</div>
    </div>
  )
}
