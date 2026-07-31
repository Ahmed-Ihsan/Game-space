import { describe, it, expect } from 'vitest'
import {
  GAME_MODES,
  createTeams,
  assignTeam,
  isFriendly,
  isInHillZone,
  isNearFlag,
  HILL_RADIUS,
  TEAM_COLORS,
} from './gameModes'

describe('gameModes', () => {
  describe('GAME_MODES', () => {
    it('defines all 5 modes', () => {
      expect(Object.keys(GAME_MODES)).toHaveLength(5)
      expect(GAME_MODES.deathmatch).toBeDefined()
      expect(GAME_MODES.team).toBeDefined()
      expect(GAME_MODES.ctf).toBeDefined()
      expect(GAME_MODES.kingOfTheHill).toBeDefined()
      expect(GAME_MODES.timeAttack).toBeDefined()
    })

    it('deathmatch has 3 lives and 180s timer', () => {
      expect(GAME_MODES.deathmatch.maxLives).toBe(3)
      expect(GAME_MODES.deathmatch.roundTime).toBe(180)
    })

    it('timeAttack has 60s timer and no respawn', () => {
      expect(GAME_MODES.timeAttack.roundTime).toBe(60)
      expect(GAME_MODES.timeAttack.respawn).toBe(false)
    })

    it('ctf has scoreToWin of 3', () => {
      expect(GAME_MODES.ctf.scoreToWin).toBe(3)
    })

    it('kingOfTheHill has scoreToWin of 1000', () => {
      expect(GAME_MODES.kingOfTheHill.scoreToWin).toBe(1000)
    })
  })

  describe('createTeams', () => {
    it('creates the requested number of teams', () => {
      expect(createTeams(2)).toHaveLength(2)
      expect(createTeams(4)).toHaveLength(4)
    })

    it('assigns unique colors and names', () => {
      const teams = createTeams(2)
      expect(teams[0].color).not.toBe(teams[1].color)
      expect(teams[0].name).not.toBe(teams[1].name)
    })

    it('sets flag and base positions for CTF', () => {
      const teams = createTeams(2)
      expect(teams[0].flagPosition).not.toBeNull()
      expect(teams[0].basePosition).not.toBeNull()
    })

    it('initializes score to 0 and flagCaptured to false', () => {
      const teams = createTeams(3)
      for (const t of teams) {
        expect(t.score).toBe(0)
        expect(t.flagCaptured).toBe(false)
      }
    })

    it('caps at available colors', () => {
      expect(createTeams(10)).toHaveLength(TEAM_COLORS.length)
    })
  })

  describe('assignTeam', () => {
    it('assigns round-robin', () => {
      expect(assignTeam(0, 2)).toBe(0)
      expect(assignTeam(1, 2)).toBe(1)
      expect(assignTeam(2, 2)).toBe(0)
      expect(assignTeam(3, 2)).toBe(1)
    })

    it('works with 4 teams', () => {
      expect(assignTeam(0, 4)).toBe(0)
      expect(assignTeam(5, 4)).toBe(1)
    })
  })

  describe('isFriendly', () => {
    it('returns true for same team', () => {
      expect(isFriendly(0, 0)).toBe(true)
      expect(isFriendly(1, 1)).toBe(true)
    })

    it('returns false for different teams', () => {
      expect(isFriendly(0, 1)).toBe(false)
      expect(isFriendly(1, 0)).toBe(false)
    })
  })

  describe('isInHillZone', () => {
    it('returns true at origin', () => {
      expect(isInHillZone([0, 0, 0], HILL_RADIUS)).toBe(true)
    })

    it('returns true within radius', () => {
      expect(isInHillZone([HILL_RADIUS - 1, 0, 0], HILL_RADIUS)).toBe(true)
    })

    it('returns false outside radius', () => {
      expect(isInHillZone([HILL_RADIUS + 10, 0, 0], HILL_RADIUS)).toBe(false)
    })

    it('uses 2D distance (ignores y)', () => {
      expect(isInHillZone([0, 1000, 0], HILL_RADIUS)).toBe(true)
    })
  })

  describe('isNearFlag', () => {
    it('returns true when within radius', () => {
      expect(isNearFlag([0, 0, 0], [10, 0, 0], 15)).toBe(true)
    })

    it('returns false when outside radius', () => {
      expect(isNearFlag([0, 0, 0], [100, 0, 0], 15)).toBe(false)
    })

    it('uses 3D distance', () => {
      expect(isNearFlag([0, 100, 0], [0, 0, 0], 15)).toBe(false)
      expect(isNearFlag([0, 10, 0], [0, 0, 0], 15)).toBe(true)
    })
  })
})
