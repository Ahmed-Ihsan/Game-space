import type { Camera } from 'three'
import { audio } from '../audio/AudioEngine'
import { coast, followServer } from '../game/follow'
import { ship } from '../game/shipState'
import { useGameStore } from '../game/store'
import { publishGuidance } from './guidanceCompute'

let lastHp = 0
let lastScore = 0

/**
 * One frame of online play. The server runs the game; this only keeps
 * everything moving smoothly between its snapshots.
 */
export function stepOnline(dt: number): void {
  const { self, remotePlayers, enemies, projectiles, hp, score } = useGameStore.getState()
  if (self?.alive) followServer(ship, self, dt)
  else ship.velocity.set(0, 0, 0)
  for (const rival of remotePlayers) coast(rival, dt)
  for (const mover of [...enemies, ...projectiles]) mover.position.addScaledVector(mover.velocity, dt)

  if (hp < lastHp) audio.playDamage()
  if (score > lastScore) audio.playPickup()
  lastHp = hp
  lastScore = score
}

export function publishOnlineHud(camera: Camera): void {
  const { orbs, planets, remotePlayers, setSpeed } = useGameStore.getState()
  setSpeed(ship.velocity.length())
  publishGuidance(camera, ship.position, orbs, planets, remotePlayers)
}
