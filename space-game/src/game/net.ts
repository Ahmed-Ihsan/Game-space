/** What the multiplayer server and its clients say to each other, as JSON. */

import type { EnemyKind } from './enemies'

export const TICK_RATE = 20 // Hz, for the simulation, its snapshots and client input

export type Vec3 = [number, number, number]
export type Quat = [number, number, number, number]

/** A ship as the server last saw it. */
export interface RemotePlayer {
  id: number
  name: string
  color: string
  position: Vec3
  velocity: Vec3
  quaternion: Quat
  bank: number
  hp: number
  lives: number
  score: number
  energy: number
  alive: boolean
  invuln: number
}

/** Sent once on connection. The seed rebuilds the server's planets. */
export interface WelcomeMessage {
  type: 'welcome'
  id: number
  seed: number
}

export interface SnapshotMessage {
  type: 'state'
  players: RemotePlayer[]
  orbs: { id: number; position: Vec3 }[]
  planets: { id: number; hp: number; shieldHp: number; destroyed: boolean }[]
  enemies: { id: number; kind: EnemyKind; hp: number; position: Vec3; velocity: Vec3; quaternion: Quat }[]
  projectiles: { id: number; ownerId: number; position: Vec3; velocity: Vec3 }[]
}

export type ServerMessage = WelcomeMessage | SnapshotMessage
