import { useMemo, useState } from 'react'
import {
  SHIP_SKINS,
  getUnlockedSkins,
  loadLeaderboard,
  loadSelectedSkin,
  loadStats,
  saveSelectedSkin,
  type LeaderboardEntry,
  type PlayerStats,
  type ShipSkin,
} from '../game/progression'

/**
 * Ship skin picker. Shows every skin as a coloured swatch; locked skins are
 * greyed out and display the total score needed to unlock them. Clicking an
 * unlocked swatch selects it and persists the choice.
 *
 * Pass `totalScore` to drive unlock thresholds from the parent's live score;
 * otherwise the persisted career total score is used.
 */
export function ShipSkinSelector({ totalScore }: { totalScore?: number }) {
  const [selected, setSelected] = useState<string>(() => loadSelectedSkin())
  const score = typeof totalScore === 'number' ? totalScore : loadStats().totalScore
  const unlocked = useMemo(() => getUnlockedSkins(score), [score])
  const unlockedIds = useMemo(() => new Set(unlocked.map((s) => s.id)), [unlocked])

  const handlePick = (skin: ShipSkin) => {
    if (!unlockedIds.has(skin.id)) return
    setSelected(skin.id)
    saveSelectedSkin(skin.id)
  }

  return (
    <div className="hud-panel skin-selector">
      <span className="hud-label">Ship Skin</span>
      <div className="skin-swatches">
        {SHIP_SKINS.map((skin) => {
          const isUnlocked = unlockedIds.has(skin.id)
          const isSelected = selected === skin.id
          return (
            <button
              key={skin.id}
              type="button"
              className={`skin-swatch${isSelected ? ' selected' : ''}${isUnlocked ? '' : ' locked'}`}
              onClick={() => handlePick(skin)}
              disabled={!isUnlocked}
              title={isUnlocked ? skin.name : `${skin.name} — unlock at ${skin.unlockScore} pts`}
              style={{
                background: `linear-gradient(135deg, ${skin.hullColor} 0%, ${skin.hullColor} 55%, ${skin.accentColor} 55%, ${skin.accentColor} 100%)`,
                boxShadow: isSelected ? `0 0 0 2px ${skin.engineColor}` : undefined,
              }}
            >
              <span className="skin-swatch-name">{skin.name}</span>
              {!isUnlocked && <span className="skin-swatch-lock">🔒 {skin.unlockScore}</span>}
            </button>
          )
        })}
      </div>
    </div>
  )
}

/**
 * Top-10 leaderboard table. Loads from localStorage, re-reading whenever
 * `refreshKey` changes (e.g. bump it after a game ends to refresh the view).
 */
export function Leaderboard({ refreshKey = 0 }: { refreshKey?: number }) {
  const entries = useMemo<LeaderboardEntry[]>(() => loadLeaderboard(), [refreshKey])

  return (
    <div className="hud-panel leaderboard">
      <span className="hud-label">Leaderboard</span>
      {entries.length === 0 ? (
        <p className="leaderboard-empty">No scores yet — be the first!</p>
      ) : (
        <table className="leaderboard-table">
          <thead>
            <tr>
              <th>#</th>
              <th>Name</th>
              <th>Score</th>
              <th>Kills</th>
            </tr>
          </thead>
          <tbody>
            {entries.map((entry, i) => (
              <tr key={`${entry.name}-${entry.date}-${i}`}>
                <td className="leaderboard-rank">{i + 1}</td>
                <td className="leaderboard-name">{entry.name}</td>
                <td className="leaderboard-score">{entry.score}</td>
                <td className="leaderboard-kills">{entry.kills}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  )
}

/**
 * Career stats summary. Shows kills, deaths, K/D ratio, wins, games played,
 * total score and highest combo. Re-reads from localStorage whenever
 * `refreshKey` changes.
 */
export function StatsDisplay({ refreshKey = 0 }: { refreshKey?: number }) {
  const stats = useMemo<PlayerStats>(() => loadStats(), [refreshKey])
  const kd = stats.deaths === 0 ? stats.kills : stats.kills / stats.deaths

  return (
    <div className="hud-panel stats-display">
      <span className="hud-label">Career Stats</span>
      <div className="stats-grid">
        <Stat label="Kills" value={stats.kills} />
        <Stat label="Deaths" value={stats.deaths} />
        <Stat label="K/D" value={kd.toFixed(2)} />
        <Stat label="Wins" value={stats.wins} />
        <Stat label="Games" value={stats.gamesPlayed} />
        <Stat label="Total Score" value={stats.totalScore} />
        <Stat label="Best Combo" value={stats.highestCombo} />
      </div>
    </div>
  )
}

function Stat({ label, value }: { label: string; value: number | string }) {
  return (
    <div className="stat-cell">
      <span className="stat-value">{value}</span>
      <span className="stat-label">{label}</span>
    </div>
  )
}
