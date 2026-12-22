import { Quaternion, Vector3 } from 'three'
import { create } from 'zustand'
import { createOrbs, randomOrbPosition, type Orb } from './pickups'
import { createPlanets, restorePlanets, type Planet } from './planets'
import { createRng } from './rng'
import { loadSelectedSkin, recordRun, saveSelectedSkin } from './progression'
import { resetShip, ship, SHIP_START } from './shipState'
import { ENERGY_MAX } from './constants'
import type { Projectile } from './weapons'
import { ENEMY_STATS, type Enemy, type EnemyKind } from './enemies'
import { PLAYER_LIVES, PLAYER_MAX_HP } from './player'
import type { RemotePlayer, SnapshotMessage } from './net'
import type { PowerUp } from './powerups'
import type { Asteroid } from './asteroids'
import type { BlackHole } from './blackholes'
import { createPowerUps, POWERUP_COUNT } from './powerups'
import { createAsteroids, ASTEROID_COUNT } from './asteroids'
import { createBlackHoles, BLACKHOLE_COUNT } from './blackholes'
import { type PlanetBase, createBase, buildStructure, upgradeStructure, removeStructure, type StructureType, getStructureCost, canBuild, STRUCTURE_DEFS } from './base'
import { type CrewMember, INITIAL_CREW } from './shipInterior'
import { guideEqual, playerGuideEqual, planetGuideEqual, getGameStartState, IN_SPACE, enemyKillEntry, KILL_FEED_LIMIT, NO_RIVAL, ROUND_TIME, type RoundStats } from './storeHelpers'

const rng = createRng(Date.now() >>> 0)
const planets = createPlanets(rng)
const blackHoles = createBlackHoles(rng, BLACKHOLE_COUNT)
const orbs = createOrbs(rng, ship.position, undefined, planets)

/**
 * The solo world, whole again. Planets keep their places, since bases and
 * edited terrain belong to them; everything that drifts or runs out is new.
 */
function freshSoloWorld() {
  restorePlanets(planets)
  const start = new Vector3(...SHIP_START)
  for (const orb of orbs) randomOrbPosition(rng, start, orb.position, planets)
  return {
    // A new array: moons, rings and shields are built from it.
    planets: [...planets],
    blackHoles,
    powerups: createPowerUps(rng, POWERUP_COUNT),
    asteroids: createAsteroids(rng, ASTEROID_COUNT),
  }
}

/** Where the nearest orb is, for the HUD's direction arrow. */
export interface Guide {
  /** Distance in world units. */
  distance: number
  /** CSS rotation in degrees, 0 = straight up on screen. */
  angle: number
  /** How far off the nose, 0 = dead ahead, 1 = directly behind. */
  offset: number
  /** False when the orb is behind the ship, i.e. turn around. */
  ahead: boolean
}

/** The nearest planet; `distance` is to its surface. */
export interface PlanetGuide extends Guide {
  kind: string
  isBoss: boolean
  hasShield: boolean
  name: string
  /** Close enough that L lands. */
  canLand: boolean
}

interface GameState {
  score: number
  /** Rounded speed for the HUD, refreshed on an interval, not every frame. */
  speed: number
  /** Energy for shooting, 0..100. Refreshed on the HUD interval. */
  energy: number
  /** Player HP for PvP. */
  hp: number
  /** Player lives for PvP. */
  lives: number
  guide: Guide
  /**
   * Stable array. Collected orbs are repositioned in place and never replaced,
   * so the instanced renderer keeps its buffers and React does not re-render.
   */
  orbs: Orb[]
  /** Stable array of planets, fixed for the lifetime of a run. */
  planets: Planet[]
  /** Projectiles in flight. Mutated in place by the game loop. */
  projectiles: Projectile[]
  /** Enemy ships. Mutated in place by the game loop. */
  enemies: Enemy[]
  /** The other pilots on the server. */
  remotePlayers: RemotePlayer[]
  /** This player as the server sees them. Null in solo play. */
  self: RemotePlayer | null
  /** Power-up pickups. */
  powerups: PowerUp[]
  /** Asteroids drifting through the world. */
  asteroids: Asteroid[]
  /** Black holes with gravitational pull. */
  blackHoles: BlackHole[]
  /** Kill feed entries for the HUD. */
  killFeed: KillFeedEntry[]
  /** Round timer in seconds (counts down). 0 = round over. */
  roundTime: number
  /** Direction of last damage taken, in degrees for screen-edge flash. */
  damageDirection: number | null
  /** Timestamp of last hit confirmed (for hit marker). */
  hitMarkerTime: number
  /** Timestamp of last damage taken (for camera shake + damage flash). */
  damageTime: number
  /** Combo multiplier — consecutive kills without dying. */
  combo: number
  /** Camera view: 'chase' (third-person) or 'cockpit' (first-person). */
  viewMode: 'chase' | 'cockpit'
  /** Toggle between chase and cockpit camera. */
  toggleViewMode: () => void
  /** Game phase: menu → countdown → playing → gameover → countdown (restart). */
  gamePhase: 'menu' | 'countdown' | 'playing' | 'gameover'
  /** Countdown timer in seconds (3 → 0). */
  countdownTime: number
  /** Start a new game: reset state and enter countdown. */
  startGame: () => void
  /** Restart after game over: same as startGame. */
  restartGame: () => void
  /** The pause menu is open. Solo play stops; online play carries on. */
  paused: boolean
  setPaused: (paused: boolean) => void
  /** Flying on a multiplayer server. */
  online: boolean
  /** This player's id on the server. */
  playerId: number
  /** Move to a server's world, built from its seed. */
  enterOnline: (playerId: number, seed: number) => void
  /** Take over what the server says. Ignored unless online. */
  applySnapshot: (snapshot: SnapshotMessage) => void
  /** Tell everything built from the planets that one was lost or lost its shield. */
  refreshPlanets: () => void
  /** Leave the current game for the main menu. */
  quitToMenu: () => void
  /** Selected ship paint. */
  skinId: string
  setSkin: (id: string) => void
  /** End the game (called when lives reach 0). */
  endGame: () => void
  /** The best saved score from before the run that just ended. */
  previousBest: number
  /** Tick the countdown timer. Returns true when countdown finishes. */
  tickCountdown: (dt: number) => boolean
  /** Current objective text shown in the HUD. */
  objective: { text: string; progress: number; target: number } | null
  /** Set the current objective. */
  setObjective: (obj: { text: string; progress: number; target: number } | null) => void
  /** Update objective progress. */
  updateObjectiveProgress: (progress: number) => void
  /** Surface mode: when the player has landed on a planet for Minecraft-style building. */
  surfaceMode: { active: boolean; planetId: number; planetName: string; planetKind: string }
  /** Enter surface mode (land on a planet). */
  enterSurface: (planetId: number, planetName: string, planetKind: string) => void
  /** Exit surface mode (launch back to space). */
  exitSurface: () => void
  /** Increments when a voxel is broken/placed so VoxelTerrain re-renders. */
  surfaceVersion: number
  bumpSurfaceVersion: () => void
  /** Currently selected hotbar slot (0-8) for block placement. */
  surfaceSelectedBlock: number
  setSurfaceSelectedBlock: (index: number) => void
  /** Whether the player's crosshair is currently over a solid block. */
  surfaceTargeting: boolean
  setSurfaceTargeting: (targeting: boolean) => void
  /** Time of day as a 0..1 fraction of the day/night cycle. */
  surfaceDayTime: number
  setSurfaceDayTime: (t: number) => void
  /** Timestamp of the last block break, for HUD break feedback. */
  surfaceBreakTime: number
  triggerSurfaceBreak: () => void
  /** Military base system — one base per planet, multiple bases allowed. */
  bases: PlanetBase[]
  /** Claim a planet as a base. Fails silently if a base already exists on that planet. */
  claimBase: (planetId: number, name: string) => void
  /** Build a structure on a planet's base. */
  buildBaseStructure: (planetId: number, type: StructureType, x: number, z: number) => void
  /** Upgrade a structure on a planet's base. */
  upgradeBaseStructure: (planetId: number, structureId: string) => void
  /** Remove a structure from a planet's base. */
  removeBaseStructure: (planetId: number, structureId: string) => void
  /** Check if the player can afford a structure on a planet's base. */
  canAffordStructure: (planetId: number, type: StructureType) => boolean
  /** Get the base on a specific planet, if any. */
  getBase: (planetId: number) => PlanetBase | undefined
  /** Ship interior mode: walk around inside the ship to manage crew. */
  shipInteriorMode: { active: boolean }
  /** Enter the ship interior (press H in space). */
  enterShipInterior: () => void
  /** Exit the ship interior back to space. */
  exitShipInterior: () => void
  /** Crew members aboard the ship. */
  crew: CrewMember[]
  /** Assign a crew member to their role (activates their bonus). */
  assignCrew: (id: string) => void
  /** Unassign a crew member (removes their bonus). */
  unassignCrew: (id: string) => void
  /** Currently selected NPC for interaction (or null). */
  interactNPC: string | null
  setInteractNPC: (id: string | null) => void
  collect: (ids: readonly number[]) => void
  setSpeed: (speed: number) => void
  setEnergy: (energy: number) => void
  setHp: (hp: number, lives: number) => void
  setGuide: (guide: Guide) => void
  /** Guidance to the nearest rival online, or radar contact in solo play. */
  playerGuide: Guide & { name: string; color: string }
  setPlayerGuide: (guide: Guide & { name: string; color: string }) => void
  /** Guidance to the nearest planet for the HUD arrow. */
  planetGuide: PlanetGuide
  setPlanetGuide: (guide: PlanetGuide) => void
  setProjectiles: (projectiles: Projectile[]) => void
  setEnemies: (enemies: Enemy[]) => void
  setAsteroids: (asteroids: Asteroid[]) => void
  addScore: (amount: number) => void
  /** Kills, deaths and best combo of the current round. */
  roundStats: RoundStats
  /** Record enemies the player shot down: combo, stats and kill feed. */
  registerKills: (kinds: readonly EnemyKind[]) => void
  /** Record a lost life: resets the combo. */
  registerDeath: () => void
  setRoundTime: (time: number) => void
  setDamageDirection: (dir: number | null) => void
  triggerHitMarker: () => void
  triggerDamage: (direction: number) => void
}

export interface KillFeedEntry {
  id: number
  killer: string
  victim: string
  killerColor: string
  victimColor: string
  weapon: string
  time: number
}

/** No game in progress: a whole ship, no points, and nobody else around. */
const EMPTY_SPACE = {
  ...IN_SPACE,
  paused: false,
  hp: PLAYER_MAX_HP,
  lives: PLAYER_LIVES,
  energy: ENERGY_MAX,
  speed: 0,
  score: 0,
  combo: 0,
  killFeed: [],
  objective: null,
  self: null,
  remotePlayers: [],
  enemies: [],
  projectiles: [],
  damageDirection: null,
  damageTime: 0,
  hitMarkerTime: 0,
  playerGuide: NO_RIVAL,
}

export const useGameStore = create<GameState>((set, get) => ({
  score: 0,
  speed: 0,
  energy: ENERGY_MAX,
  hp: PLAYER_MAX_HP,
  lives: PLAYER_LIVES,
  guide: { distance: 0, angle: 0, offset: 0, ahead: true },
  playerGuide: NO_RIVAL,
  planetGuide: { distance: 0, angle: 0, offset: 0, ahead: true, kind: '', isBoss: false, hasShield: false, name: '', canLand: false },
  killFeed: [],
  roundTime: ROUND_TIME,
  damageDirection: null,
  hitMarkerTime: 0,
  damageTime: 0,
  combo: 0,
  roundStats: { kills: 0, deaths: 0, maxCombo: 0 },
  viewMode: 'chase',
  toggleViewMode: () => set((state) => ({ viewMode: state.viewMode === 'chase' ? 'cockpit' : 'chase' })),
  gamePhase: 'menu',
  countdownTime: 0,
  startGame: () => set({ ...getGameStartState(), ...freshSoloWorld() }),
  restartGame: () => get().startGame(),
  paused: false,
  setPaused: (paused) => set({ paused }),
  online: false,
  playerId: -1,
  enterOnline: (playerId, seed) => {
    resetShip()
    set({
      ...EMPTY_SPACE,
      online: true,
      playerId,
      planets: createPlanets(createRng(seed)),
      // The server has none of these.
      asteroids: [],
      blackHoles: [],
      powerups: [],
    })
  },
  applySnapshot: (snapshot) => {
    const { online, playerId, orbs, planets, hp, damageTime } = get()
    if (!online) return
    for (const { id, position } of snapshot.orbs) orbs[id]?.position.fromArray(position)
    let changed = false
    for (const { id, ...now } of snapshot.planets) {
      const planet = planets[id]
      if (!planet) continue
      changed ||= planet.destroyed !== now.destroyed || planet.shieldHp > 0 !== now.shieldHp > 0
      Object.assign(planet, now)
    }
    const self = snapshot.players.find((player) => player.id === playerId) ?? null
    set({
      self,
      remotePlayers: snapshot.players.filter((player) => player.id !== playerId),
      planets: changed ? [...planets] : planets,
      enemies: snapshot.enemies.map(({ id, kind, hp, position, velocity, quaternion }) => ({
        id,
        kind,
        hp,
        maxHp: ENEMY_STATS[kind].hp,
        position: new Vector3(...position),
        velocity: new Vector3(...velocity),
        quaternion: new Quaternion(...quaternion),
      })),
      projectiles: snapshot.projectiles.map(({ id, ownerId, position, velocity }) => ({
        id,
        ownerId,
        position: new Vector3(...position),
        velocity: new Vector3(...velocity),
        life: 1,
      })),
      ...(self && {
        hp: Math.ceil(self.hp),
        lives: self.lives,
        score: self.score,
        energy: Math.round(self.energy),
        damageTime: self.hp < hp && Math.ceil(self.hp) !== hp ? Date.now() : damageTime,
      }),
    })
  },
  refreshPlanets: () => set((state) => ({ planets: [...state.planets] })),
  quitToMenu: () => {
    resetShip()
    set({ ...EMPTY_SPACE, ...freshSoloWorld(), gamePhase: 'menu', online: false, playerId: -1 })
  },
  skinId: loadSelectedSkin(),
  setSkin: (id) => {
    saveSelectedSkin(id)
    set({ skinId: id })
  },
  previousBest: 0,
  endGame: () => {
    const { gamePhase, score, roundStats } = get()
    if (gamePhase === 'gameover') return
    set({ gamePhase: 'gameover', previousBest: recordRun(score, roundStats) })
  },
  tickCountdown: (dt) => {
    const next = Math.max(0, get().countdownTime - dt)
    if (next <= 0) {
      set({ countdownTime: 0, gamePhase: 'playing' })
      return true
    }
    set({ countdownTime: next })
    return false
  },
  objective: null,
  setObjective: (obj) => set({ objective: obj }),
  updateObjectiveProgress: (progress) => {
    const current = get().objective
    if (!current) return
    set({ objective: { ...current, progress } })
  },
  surfaceMode: { active: false, planetId: -1, planetName: '', planetKind: '' },
  orbs,
  planets,
  projectiles: [],
  enemies: [],
  remotePlayers: [],
  self: null,
  powerups: createPowerUps(rng, POWERUP_COUNT),
  asteroids: createAsteroids(rng, ASTEROID_COUNT),
  blackHoles,
  collect: (ids) => {
    if (ids.length === 0) return
    const { orbs, planets } = get()
    let collected = 0
    for (const id of ids) {
      const orb = orbs.find((candidate) => candidate.id === id)
      if (!orb) continue
      randomOrbPosition(rng, ship.position, orb.position, planets)
      orb.phase = rng() * Math.PI * 2
      collected += 1
    }
    // Only orbs that actually existed count, so a stale id cannot inflate the score.
    if (collected > 0) set((state) => ({ score: state.score + collected }))
  },
  setEnergy: (energy) => {
    const rounded = Math.round(energy)
    if (rounded !== get().energy) set({ energy: rounded })
  },
  setHp: (hp, lives) => {
    if (hp !== get().hp || lives !== get().lives) set({ hp, lives })
  },
  setSpeed: (speed) => {
    const rounded = Math.round(speed)
    if (rounded !== get().speed) set({ speed: rounded })
  },
  setGuide: (guide) => {
    if (guideEqual(guide, get().guide)) return
    set({ guide })
  },
  setPlayerGuide: (guide) => {
    if (playerGuideEqual(guide, get().playerGuide)) return
    set({ playerGuide: guide })
  },
  setPlanetGuide: (guide) => {
    if (planetGuideEqual(guide, get().planetGuide)) return
    set({ planetGuide: guide })
  },
  setProjectiles: (projectiles) => set({ projectiles }),
  setEnemies: (enemies) => set({ enemies }),
  setAsteroids: (asteroids) => set({ asteroids }),
  addScore: (amount) => {
    if (amount === 0) return
    set((state) => ({ score: state.score + amount }))
  },
  registerKills: (kinds) => {
    if (kinds.length === 0) return
    set((state) => {
      const combo = state.combo + kinds.length
      return {
        combo,
        roundStats: {
          ...state.roundStats,
          kills: state.roundStats.kills + kinds.length,
          maxCombo: Math.max(state.roundStats.maxCombo, combo),
        },
        killFeed: [...state.killFeed, ...kinds.map(enemyKillEntry)].slice(-KILL_FEED_LIMIT),
      }
    })
  },
  registerDeath: () =>
    set((state) => ({
      combo: 0,
      roundStats: { ...state.roundStats, deaths: state.roundStats.deaths + 1 },
    })),
  setRoundTime: (time) => {
    const rounded = Math.max(0, Math.round(time))
    if (rounded !== get().roundTime) set({ roundTime: rounded })
  },
  setDamageDirection: (dir) => set({ damageDirection: dir }),
  triggerHitMarker: () => set({ hitMarkerTime: Date.now() }),
  triggerDamage: (direction) => set({ damageDirection: direction, damageTime: Date.now() }),
  enterSurface: (planetId, planetName, planetKind) =>
    set({ surfaceMode: { active: true, planetId, planetName, planetKind } }),
  exitSurface: () =>
    set({ surfaceMode: { active: false, planetId: -1, planetName: '', planetKind: '' } }),
  surfaceVersion: 0,
  bumpSurfaceVersion: () => set((state) => ({ surfaceVersion: state.surfaceVersion + 1 })),
  surfaceSelectedBlock: 0,
  setSurfaceSelectedBlock: (index) => set({ surfaceSelectedBlock: index }),
  surfaceTargeting: false,
  setSurfaceTargeting: (targeting) => {
    if (targeting !== get().surfaceTargeting) set({ surfaceTargeting: targeting })
  },
  surfaceDayTime: 0,
  setSurfaceDayTime: (t) => {
    if (t !== get().surfaceDayTime) set({ surfaceDayTime: t })
  },
  surfaceBreakTime: 0,
  triggerSurfaceBreak: () => set({ surfaceBreakTime: Date.now() }),
  bases: [],
  claimBase: (planetId, name) => {
    // Don't claim if a base already exists on this planet.
    if (get().bases.some((b) => b.planetId === planetId)) return
    // A claim comes with a command center, so it costs what one costs.
    const { cost } = STRUCTURE_DEFS.command
    if (get().score < cost) return
    set((state) => ({
      bases: [...state.bases, createBase(planetId, name)],
      score: state.score - cost,
    }))
  },
  buildBaseStructure: (planetId, type, x, z) => {
    const base = get().bases.find((b) => b.planetId === planetId)
    if (!base) return
    const cost = getStructureCost(base, type)
    if (get().score < cost) return
    if (!canBuild(base, type)) return
    const newBase = buildStructure(base, type, x, z)
    set((state) => ({
      bases: state.bases.map((b) => b.planetId === planetId ? newBase : b),
      score: get().score - cost,
    }))
  },
  upgradeBaseStructure: (planetId, structureId) => {
    const base = get().bases.find((b) => b.planetId === planetId)
    if (!base) return
    const struct = base.structures.find((s) => s.id === structureId)
    if (!struct) return
    const cost = STRUCTURE_DEFS[struct.type].cost * (struct.level + 1)
    if (get().score < cost) return
    const newBase = upgradeStructure(base, structureId)
    set((state) => ({
      bases: state.bases.map((b) => b.planetId === planetId ? newBase : b),
      score: get().score - cost,
    }))
  },
  removeBaseStructure: (planetId, structureId) => {
    const base = get().bases.find((b) => b.planetId === planetId)
    if (!base) return
    const newBase = removeStructure(base, structureId)
    set((state) => ({
      bases: state.bases.map((b) => b.planetId === planetId ? newBase : b),
    }))
  },
  canAffordStructure: (planetId, type) => {
    const base = get().bases.find((b) => b.planetId === planetId)
    if (!base) return false
    return get().score >= getStructureCost(base, type)
  },
  getBase: (planetId) => get().bases.find((b) => b.planetId === planetId),
  shipInteriorMode: { active: false },
  enterShipInterior: () => set({ shipInteriorMode: { active: true } }),
  exitShipInterior: () => set({ shipInteriorMode: { active: false }, interactNPC: null }),
  crew: INITIAL_CREW,
  assignCrew: (id) => set((state) => ({
    crew: state.crew.map((c) => c.id === id ? { ...c, assigned: true } : c),
  })),
  unassignCrew: (id) => set((state) => ({
    crew: state.crew.map((c) => c.id === id ? { ...c, assigned: false } : c),
  })),
  interactNPC: null,
  setInteractNPC: (id) => set({ interactNPC: id }),
}))
