/**
 * Barrel export for all game logic modules.
 * Import from '../game' or './game' instead of individual files.
 *
 * Note: store.ts is excluded from the barrel to avoid pulling Zustand
 * into pure-logic imports. Import the store directly: `import { useGameStore } from './game/store'`.
 */

// Core simulation
export * from './constants'
export * from './rng'
export * from './flight'
export * from './shipState'
export * from './space'
export * from './pointer'
export * from './chase'

// Planets
export * from './planets'
export * from './planetNames'

// Voxel world (surface mode)
export * from './voxelWorld'

// Combat
export * from './weapons'
export * from './enemies'
export * from './player'

// Features
export * from './asteroids'
export * from './blackholes'
export * from './powerups'
export * from './pickups'

// Game modes
export * from './gameModes'

// Progression
export * from './progression'

// Guidance
export * from './guidance'
