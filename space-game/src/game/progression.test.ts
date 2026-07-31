import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  SHIP_SKINS,
  addToLeaderboard,
  getSkin,
  getUnlockedSkins,
  loadLeaderboard,
  loadPlayerName,
  loadSelectedSkin,
  loadStats,
  recordGame,
  savePlayerName,
  saveSelectedSkin,
  saveStats,
  type PlayerStats,
} from './progression'

/** Minimal in-memory localStorage replacement. */
class MemoryStorage {
  private store = new Map<string, string>()
  getItem(key: string): string | null {
    return this.store.has(key) ? this.store.get(key)! : null
  }
  setItem(key: string, value: string): void {
    this.store.set(key, value)
  }
  removeItem(key: string): void {
    this.store.delete(key)
  }
  clear(): void {
    this.store.clear()
  }
}

let storage: MemoryStorage

beforeEach(() => {
  storage = new MemoryStorage()
  vi.stubGlobal('localStorage', storage)
})

describe('loadStats / saveStats', () => {
  it('returns zeroed stats when nothing is stored', () => {
    expect(loadStats()).toEqual({
      kills: 0,
      deaths: 0,
      wins: 0,
      gamesPlayed: 0,
      totalScore: 0,
      highestCombo: 0,
    })
  })

  it('round-trips stats through localStorage', () => {
    const stats: PlayerStats = {
      kills: 12,
      deaths: 3,
      wins: 4,
      gamesPlayed: 7,
      totalScore: 1500,
      highestCombo: 9,
    }
    saveStats(stats)
    expect(loadStats()).toEqual(stats)
  })

  it('returns zeros when localStorage is corrupted', () => {
    storage.setItem('spacegame_stats', '{not json')
    expect(loadStats().kills).toBe(0)
  })

  it('fills missing fields with zeros', () => {
    storage.setItem('spacegame_stats', JSON.stringify({ kills: 5 }))
    const stats = loadStats()
    expect(stats.kills).toBe(5)
    expect(stats.deaths).toBe(0)
    expect(stats.totalScore).toBe(0)
  })

  it('returns zeros when localStorage throws', () => {
    const broken = {
      getItem: () => {
        throw new Error('private browsing')
      },
      setItem: () => {
        throw new Error('quota')
      },
      removeItem: () => {},
      clear: () => {},
    }
    vi.stubGlobal('localStorage', broken)
    expect(loadStats().kills).toBe(0)
    // saveStats should not throw even when writes fail.
    expect(() => saveStats({ kills: 1, deaths: 0, wins: 0, gamesPlayed: 0, totalScore: 0, highestCombo: 0 })).not.toThrow()
  })
})

describe('recordGame', () => {
  it('accumulates game results and persists them', () => {
    const base: PlayerStats = { kills: 2, deaths: 1, wins: 1, gamesPlayed: 2, totalScore: 200, highestCombo: 3 }
    const updated = recordGame(base, { won: true, kills: 5, deaths: 2, score: 300, maxCombo: 6 })
    expect(updated).toEqual({
      kills: 7,
      deaths: 3,
      wins: 2,
      gamesPlayed: 3,
      totalScore: 500,
      highestCombo: 6,
    })
    expect(loadStats()).toEqual(updated)
  })

  it('does not lower highestCombo', () => {
    const base: PlayerStats = { kills: 0, deaths: 0, wins: 0, gamesPlayed: 0, totalScore: 0, highestCombo: 10 }
    const updated = recordGame(base, { won: false, kills: 1, deaths: 1, score: 50, maxCombo: 2 })
    expect(updated.highestCombo).toBe(10)
  })

  it('counts a loss as a game played but not a win', () => {
    const updated = recordGame(loadStats(), { won: false, kills: 0, deaths: 1, score: 0, maxCombo: 0 })
    expect(updated.wins).toBe(0)
    expect(updated.gamesPlayed).toBe(1)
  })
})

describe('loadSelectedSkin / saveSelectedSkin', () => {
  it('defaults to the standard skin', () => {
    expect(loadSelectedSkin()).toBe('default')
  })

  it('persists and reloads a skin id', () => {
    saveSelectedSkin('gold')
    expect(loadSelectedSkin()).toBe('gold')
  })

  it('falls back to default for an unknown stored id', () => {
    storage.setItem('spacegame_skin', 'nonexistent')
    expect(loadSelectedSkin()).toBe('default')
  })
})

describe('getUnlockedSkins', () => {
  it('returns only the default skin at zero score', () => {
    expect(getUnlockedSkins(0).map((s) => s.id)).toEqual(['default'])
  })

  it('unlocks skins as total score rises', () => {
    expect(getUnlockedSkins(100).map((s) => s.id)).toEqual(['default', 'crimson'])
    expect(getUnlockedSkins(500).map((s) => s.id)).toEqual(['default', 'crimson', 'emerald'])
    expect(getUnlockedSkins(5000).map((s) => s.id)).toEqual(SHIP_SKINS.map((s) => s.id))
  })

  it('treats the boundary score as unlocked', () => {
    expect(getUnlockedSkins(1000).map((s) => s.id)).toContain('gold')
  })
})

describe('getSkin', () => {
  it('returns the matching skin', () => {
    expect(getSkin('violet').name).toBe('Violet')
  })

  it('falls back to the default skin for an unknown id', () => {
    expect(getSkin('nope').id).toBe('default')
  })
})

describe('loadLeaderboard / addToLeaderboard', () => {
  it('returns an empty array when nothing is stored', () => {
    expect(loadLeaderboard()).toEqual([])
  })

  it('returns an empty array when corrupted', () => {
    storage.setItem('spacegame_leaderboard', 'not json')
    expect(loadLeaderboard()).toEqual([])
  })

  it('adds entries and sorts by score descending', () => {
    addToLeaderboard({ name: 'A', score: 100, kills: 1, date: 1 })
    addToLeaderboard({ name: 'B', score: 500, kills: 5, date: 2 })
    addToLeaderboard({ name: 'C', score: 250, kills: 2, date: 3 })
    const board = loadLeaderboard()
    expect(board.map((e) => e.name)).toEqual(['B', 'C', 'A'])
  })

  it('keeps only the top 10', () => {
    for (let i = 0; i < 15; i++) {
      addToLeaderboard({ name: `p${i}`, score: i * 10, kills: i, date: i })
    }
    const board = loadLeaderboard()
    expect(board).toHaveLength(10)
    expect(board[0].score).toBe(140)
    expect(board[9].score).toBe(50)
  })

  it('returns the top 10 from addToLeaderboard', () => {
    const result = addToLeaderboard({ name: 'x', score: 999, kills: 9, date: 0 })
    expect(Array.isArray(result)).toBe(true)
    expect(result[0].score).toBe(999)
  })
})

describe('loadPlayerName / savePlayerName', () => {
  it('returns an empty string by default', () => {
    expect(loadPlayerName()).toBe('')
  })

  it('persists the player name', () => {
    savePlayerName('Ace')
    expect(loadPlayerName()).toBe('Ace')
  })
})
