export interface PlayerStats {
  kills: number
  deaths: number
  wins: number
  gamesPlayed: number
  totalScore: number
  highestCombo: number
}

export interface ShipSkin {
  id: string
  name: string
  hullColor: string
  accentColor: string
  engineColor: string
  unlockScore: number // total score needed to unlock
}

export interface LeaderboardEntry {
  name: string
  score: number
  kills: number
  date: number
}

export const SHIP_SKINS: ShipSkin[] = [
  { id: 'default', name: 'Standard', hullColor: '#b6c2d9', accentColor: '#38bdf8', engineColor: '#67e8f9', unlockScore: 0 },
  { id: 'crimson', name: 'Crimson', hullColor: '#dc2626', accentColor: '#fca5a5', engineColor: '#f87171', unlockScore: 100 },
  { id: 'emerald', name: 'Emerald', hullColor: '#10b981', accentColor: '#6ee7b7', engineColor: '#34d399', unlockScore: 500 },
  { id: 'gold', name: 'Gold', hullColor: '#f59e0b', accentColor: '#fcd34d', engineColor: '#fbbf24', unlockScore: 1000 },
  { id: 'violet', name: 'Violet', hullColor: '#8b5cf6', accentColor: '#c4b5fd', engineColor: '#a78bfa', unlockScore: 2500 },
  { id: 'phantom', name: 'Phantom', hullColor: '#1e293b', accentColor: '#64748b', engineColor: '#475569', unlockScore: 5000 },
]

const STATS_KEY = 'spacegame_stats'
const SKIN_KEY = 'spacegame_skin'
const LEADERBOARD_KEY = 'spacegame_leaderboard'
const NAME_KEY = 'spacegame_name'

const DEFAULT_STATS: PlayerStats = {
  kills: 0,
  deaths: 0,
  wins: 0,
  gamesPlayed: 0,
  totalScore: 0,
  highestCombo: 0,
}

const DEFAULT_SKIN_ID = 'default'

/** Safely read a string from localStorage, returning null on any error. */
function safeRead(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

/** Safely write a string to localStorage, swallowing quota / private-browsing errors. */
function safeWrite(key: string, value: string): void {
  try {
    localStorage.setItem(key, value)
  } catch {
    // ignore — private browsing, quota exceeded, disabled storage, etc.
  }
}

export function loadStats(): PlayerStats {
  const raw = safeRead(STATS_KEY)
  if (!raw) return { ...DEFAULT_STATS }
  try {
    const parsed = JSON.parse(raw) as Partial<PlayerStats>
    return {
      kills: typeof parsed.kills === 'number' ? parsed.kills : 0,
      deaths: typeof parsed.deaths === 'number' ? parsed.deaths : 0,
      wins: typeof parsed.wins === 'number' ? parsed.wins : 0,
      gamesPlayed: typeof parsed.gamesPlayed === 'number' ? parsed.gamesPlayed : 0,
      totalScore: typeof parsed.totalScore === 'number' ? parsed.totalScore : 0,
      highestCombo: typeof parsed.highestCombo === 'number' ? parsed.highestCombo : 0,
    }
  } catch {
    return { ...DEFAULT_STATS }
  }
}

export function saveStats(stats: PlayerStats): void {
  safeWrite(STATS_KEY, JSON.stringify(stats))
}

export function recordGame(
  stats: PlayerStats,
  result: { won: boolean; kills: number; deaths: number; score: number; maxCombo: number },
): PlayerStats {
  const updated: PlayerStats = {
    kills: stats.kills + result.kills,
    deaths: stats.deaths + result.deaths,
    wins: stats.wins + (result.won ? 1 : 0),
    gamesPlayed: stats.gamesPlayed + 1,
    totalScore: stats.totalScore + result.score,
    highestCombo: Math.max(stats.highestCombo, result.maxCombo),
  }
  saveStats(updated)
  return updated
}

export function loadSelectedSkin(): string {
  const id = safeRead(SKIN_KEY)
  if (!id) return DEFAULT_SKIN_ID
  // Validate that the stored id is a known skin; otherwise fall back.
  return SHIP_SKINS.some((s) => s.id === id) ? id : DEFAULT_SKIN_ID
}

export function saveSelectedSkin(skinId: string): void {
  safeWrite(SKIN_KEY, skinId)
}

export function getUnlockedSkins(totalScore: number): ShipSkin[] {
  return SHIP_SKINS.filter((s) => s.unlockScore <= totalScore)
}

export function getSkin(skinId: string): ShipSkin {
  return SHIP_SKINS.find((s) => s.id === skinId) ?? SHIP_SKINS[0]
}

export function loadLeaderboard(): LeaderboardEntry[] {
  const raw = safeRead(LEADERBOARD_KEY)
  if (!raw) return []
  try {
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed.filter(
      (e): e is LeaderboardEntry =>
        e &&
        typeof e.name === 'string' &&
        typeof e.score === 'number' &&
        typeof e.kills === 'number' &&
        typeof e.date === 'number',
    )
  } catch {
    return []
  }
}

export function addToLeaderboard(entry: LeaderboardEntry): LeaderboardEntry[] {
  const updated = [...loadLeaderboard(), entry].sort((a, b) => b.score - a.score).slice(0, 10)
  safeWrite(LEADERBOARD_KEY, JSON.stringify(updated))
  return updated
}

export function loadPlayerName(): string {
  return safeRead(NAME_KEY) ?? ''
}

export function savePlayerName(name: string): void {
  safeWrite(NAME_KEY, name)
}

/** Adds a finished run to the stats and best runs. Returns the best score before it. */
export function recordRun(
  score: number,
  { kills, deaths, maxCombo }: { kills: number; deaths: number; maxCombo: number },
): number {
  const previousBest = loadLeaderboard()[0]?.score ?? 0
  recordGame(loadStats(), { won: false, kills, deaths, maxCombo, score })
  addToLeaderboard({ name: 'Pilot', score, kills, date: Date.now() })
  return previousBest
}
