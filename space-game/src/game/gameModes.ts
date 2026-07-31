/**
 * Game mode definitions and logic. Each mode has different rules for
 * scoring, winning, and player interaction.
 */

export type GameMode = 'deathmatch' | 'team' | 'ctf' | 'kingOfTheHill' | 'timeAttack'

export interface GameModeConfig {
  id: GameMode
  name: string
  description: string
  /** Round time in seconds. 0 = no timer. */
  roundTime: number
  /** Whether friendly fire is on. */
  friendlyFire: boolean
  /** Number of teams (0 = free-for-all). */
  teamCount: number
  /** Score needed to win, or 0 = last standing. */
  scoreToWin: number
  /** Whether players can respawn after dying. */
  respawn: boolean
  /** Max lives per player (0 = infinite). */
  maxLives: number
}

export const GAME_MODES: Record<GameMode, GameModeConfig> = {
  deathmatch: {
    id: 'deathmatch',
    name: 'Deathmatch',
    description: 'Last ship standing wins. No respawns once lives are gone.',
    roundTime: 180,
    friendlyFire: false,
    teamCount: 0,
    scoreToWin: 0,
    respawn: true,
    maxLives: 3,
  },
  team: {
    id: 'team',
    name: 'Team Battle',
    description: 'Two teams fight. First team to eliminate all enemies wins.',
    roundTime: 300,
    friendlyFire: false,
    teamCount: 2,
    scoreToWin: 0,
    respawn: true,
    maxLives: 5,
  },
  ctf: {
    id: 'ctf',
    name: 'Capture the Flag',
    description: 'Steal the enemy flag and return it to your base. First to 3 captures wins.',
    roundTime: 600,
    friendlyFire: false,
    teamCount: 2,
    scoreToWin: 3,
    respawn: true,
    maxLives: 0,
  },
  kingOfTheHill: {
    id: 'kingOfTheHill',
    name: 'King of the Hill',
    description: 'Hold the central zone to accumulate points. First to 1000 wins.',
    roundTime: 300,
    friendlyFire: false,
    teamCount: 0,
    scoreToWin: 1000,
    respawn: true,
    maxLives: 0,
  },
  timeAttack: {
    id: 'timeAttack',
    name: 'Time Attack',
    description: 'Solo. Collect as many orbs as possible in 60 seconds.',
    roundTime: 60,
    friendlyFire: false,
    teamCount: 0,
    scoreToWin: 0,
    respawn: false,
    maxLives: 0,
  },
}

export interface Team {
  id: number
  name: string
  color: string
  score: number
  /** Flag position for CTF mode. */
  flagPosition: [number, number, number] | null
  /** Base position for CTF mode. */
  basePosition: [number, number, number] | null
  /** Whether the team's flag is captured (being carried). */
  flagCaptured: boolean
}

export const TEAM_COLORS = ['#38bdf8', '#ef4444', '#10b981', '#f59e0b']
export const TEAM_NAMES = ['Blue', 'Red', 'Green', 'Gold']

export function createTeams(count: number): Team[] {
  const teams: Team[] = []
  for (let i = 0; i < count && i < TEAM_COLORS.length; i += 1) {
    const angle = (i / count) * Math.PI * 2
    const dist = 1000
    teams.push({
      id: i,
      name: TEAM_NAMES[i],
      color: TEAM_COLORS[i],
      score: 0,
      flagPosition: [Math.cos(angle) * dist, 0, Math.sin(angle) * dist],
      basePosition: [Math.cos(angle) * (dist - 50), 0, Math.sin(angle) * (dist - 50)],
      flagCaptured: false,
    })
  }
  return teams
}

/** Assign a player to a team (round-robin by player count). */
export function assignTeam(playerIndex: number, teamCount: number): number {
  return playerIndex % teamCount
}

/** Check if two players are on the same team. */
export function isFriendly(player1Team: number, player2Team: number): boolean {
  return player1Team === player2Team
}

/**
 * King of the Hill: check if a position is within the hill zone.
 * The zone is at the world origin with a given radius.
 */
export function isInHillZone(pos: [number, number, number], radius: number): boolean {
  return pos[0] * pos[0] + pos[2] * pos[2] <= radius * radius
}

/** Hill zone radius. */
export const HILL_RADIUS = 80
/** Points per second for being in the hill. */
export const HILL_POINTS_PER_SEC = 10

/**
 * CTF: check if a player is near a flag position.
 */
export function isNearFlag(pos: [number, number, number], flagPos: [number, number, number], radius: number): boolean {
  const dx = pos[0] - flagPos[0]
  const dy = pos[1] - flagPos[1]
  const dz = pos[2] - flagPos[2]
  return dx * dx + dy * dy + dz * dz <= radius * radius
}

export const FLAG_RADIUS = 15
export const BASE_RADIUS = 30
