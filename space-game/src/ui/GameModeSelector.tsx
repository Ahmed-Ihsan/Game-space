import { useState } from 'react'
import { GAME_MODES, type GameMode } from '../game/gameModes'

/**
 * Game mode selector shown in the lobby. Lets the player pick a mode
 * before joining. Calls onSelect with the chosen mode.
 */
export function GameModeSelector({ onSelect }: { onSelect: (mode: GameMode) => void }) {
  const [selected, setSelected] = useState<GameMode>('deathmatch')
  const modes = Object.values(GAME_MODES)

  return (
    <div className="game-mode-selector">
      <h3>Game Mode</h3>
      <div className="game-mode-list">
        {modes.map((mode) => (
          <button
            key={mode.id}
            type="button"
            className={`game-mode-card ${selected === mode.id ? 'selected' : ''}`}
            onClick={() => {
              setSelected(mode.id)
              onSelect(mode.id)
            }}
          >
            <span className="game-mode-name">{mode.name}</span>
            <span className="game-mode-desc">{mode.description}</span>
            <span className="game-mode-meta">
              {mode.roundTime > 0 ? `${Math.floor(mode.roundTime / 60)}:${(mode.roundTime % 60).toString().padStart(2, '0')}` : '∞'}
              {mode.maxLives > 0 ? ` · ${mode.maxLives} lives` : ' · infinite'}
            </span>
          </button>
        ))}
      </div>
    </div>
  )
}
