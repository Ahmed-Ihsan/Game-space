import { type Camera, Vector3 } from 'three'
import { guideAngle, guideOffset, nearestOrb, nearestPlanet } from '../game/guidance'
import { DOCKING_RANGE } from '../game/planetGameplay'
import { planetName } from '../game/planetNames'
import type { Orb } from '../game/pickups'
import type { Planet } from '../game/planets'
import type { RemotePlayer } from '../game/net'
import { useGameStore, type Guide, type PlanetGuide } from '../game/store'
import { NO_RIVAL } from '../game/storeHelpers'

/** Anything the red arrow can point at. */
export type Rival = Pick<RemotePlayer, 'alive' | 'position' | 'name' | 'color'>

/** Shared scratch vector — avoids per-frame allocation. */
const scratch = new Vector3()

/**
 * Compute and return guidance data for the HUD: nearest orb, nearest enemy
 * player, and nearest planet. Each is converted to camera space so the HUD
 * arrows point where the player is actually looking.
 *
 * Extracted from GameLoop to keep the loop focused on simulation.
 */
export function computeGuidance(
  camera: Camera,
  shipPos: Vector3,
  orbs: readonly Orb[],
  planets: readonly Planet[],
  remotePlayers: readonly Rival[],
): {
  orb: Guide | null
  player: (Guide & { name: string; color: string }) | null
  planet: PlanetGuide | null
} {
  // Orb guidance.
  let orbGuide: Guide | null = null
  const target = nearestOrb(orbs, shipPos)
  if (target) {
    scratch.copy(target.position)
    camera.worldToLocal(scratch)
    const { x, y, z } = scratch
    orbGuide = {
      distance: Math.round(target.position.distanceTo(shipPos)),
      angle: Math.round(guideAngle(x, y)),
      offset: Math.round(guideOffset(x, y, z) * 100) / 100,
      ahead: z < 0,
    }
  }

  // Player guidance: nearest alive remote player.
  let playerGuide: (Guide & { name: string; color: string }) | null = null
  let minDist = Infinity
  let nearestPlayer: { position: [number, number, number]; name: string; color: string } | null = null
  for (const p of remotePlayers) {
    if (!p.alive) continue
    const dx = p.position[0] - shipPos.x
    const dy = p.position[1] - shipPos.y
    const dz = p.position[2] - shipPos.z
    const d = dx * dx + dy * dy + dz * dz
    if (d < minDist) {
      minDist = d
      nearestPlayer = { position: p.position, name: p.name, color: p.color }
    }
  }
  if (nearestPlayer) {
    scratch.set(
      nearestPlayer.position[0],
      nearestPlayer.position[1],
      nearestPlayer.position[2],
    )
    camera.worldToLocal(scratch)
    const { x, y, z } = scratch
    playerGuide = {
      distance: Math.round(Math.sqrt(minDist)),
      angle: Math.round(guideAngle(x, y)),
      offset: Math.round(guideOffset(x, y, z) * 100) / 100,
      ahead: z < 0,
      name: nearestPlayer.name,
      color: nearestPlayer.color,
    }
  }

  // Planet guidance: nearest non-destroyed planet.
  let planetGuide: PlanetGuide | null = null
  const planet = nearestPlanet(planets, shipPos)
  if (planet) {
    scratch.copy(planet.position)
    camera.worldToLocal(scratch)
    const { x, y, z } = scratch
    const height = planet.position.distanceTo(shipPos) - planet.radius
    planetGuide = {
      distance: Math.max(0, Math.round(height)),
      canLand: height <= DOCKING_RANGE,
      angle: Math.round(guideAngle(x, y)),
      offset: Math.round(guideOffset(x, y, z) * 100) / 100,
      ahead: z < 0,
      kind: planet.kind,
      isBoss: planet.isBoss,
      hasShield: planet.shieldHp > 0,
      name: planetName(planet.seed, planet.kind),
    }
  }

  return { orb: orbGuide, player: playerGuide, planet: planetGuide }
}

/** Computes the guidance and shows it in the HUD. */
export function publishGuidance(...args: Parameters<typeof computeGuidance>): void {
  const { orb, player, planet } = computeGuidance(...args)
  const { setGuide, setPlayerGuide, setPlanetGuide } = useGameStore.getState()
  if (orb) setGuide(orb)
  setPlayerGuide(player ?? NO_RIVAL)
  if (planet) setPlanetGuide(planet)
}
