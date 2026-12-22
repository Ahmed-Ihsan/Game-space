import { Vector3, type Quaternion } from 'three'
import { WORLD_RADIUS } from './constants'
import type { Planet, PlanetKind } from './planets'
import type { Orb } from './pickups'
import type { Enemy } from './enemies'
import type { RemotePlayer } from '../hooks/useMultiplayer'
import { planetShortName } from './planetNames'

/** Orbit radii. Must match ORBITAL_SHELLS in planets.ts. */
const ORBIT_RADII = [300, 525, 750, 975, 1200]

export const PLANET_COLORS: Record<PlanetKind, string> = {
  ice: '#8fd3ff',
  gas: '#ffb35c',
  lava: '#ff6b4a',
  rocky: '#c3a6ff',
}

const COLORS = {
  line: 'rgba(185, 177, 227, 0.28)',
  edge: 'rgba(185, 177, 227, 0.5)',
  star: '#f3f0ff',
  sun: '#ffc53d',
  orb: '#5cf0e4',
  flare: '#ff5c6c',
}

const forward = new Vector3()

/** Which way the ship flies on the top-down map: x is right, y is down. */
export function mapHeading(quaternion: Quaternion): { x: number; y: number } {
  forward.set(0, 0, -1).applyQuaternion(quaternion)
  const length = Math.hypot(forward.x, forward.z) || 1
  return { x: forward.x / length, y: forward.z / length }
}

export interface MapContents {
  ship: { position: Vector3; quaternion: Quaternion }
  planets: readonly Planet[]
  orbs: readonly Orb[]
  enemies: readonly Enemy[]
  remotePlayers: readonly RemotePlayer[]
}

/**
 * Draws the solar system from above into a square canvas area of `size` CSS
 * pixels. Shared by the minimap and the full map; only the full map has room
 * for planet names.
 */
export function drawSystemMap(
  ctx: CanvasRenderingContext2D,
  size: number,
  contents: MapContents,
  { labels }: { labels: boolean },
): void {
  const half = size / 2
  const scale = (half - 2) / WORLD_RADIUS
  // Marks grow with the map, but slower than the map does.
  const mark = Math.sqrt(size / 170)
  const toMap = (x: number, z: number) => [half + x * scale, half + z * scale] as const
  const dot = (x: number, y: number, r: number, color: string) => {
    ctx.fillStyle = color
    ctx.beginPath()
    ctx.arc(x, y, r, 0, Math.PI * 2)
    ctx.fill()
  }
  const ring = (x: number, y: number, r: number, color: string, width: number) => {
    ctx.strokeStyle = color
    ctx.lineWidth = width
    ctx.beginPath()
    ctx.arc(x, y, r, 0, Math.PI * 2)
    ctx.stroke()
  }

  ctx.clearRect(0, 0, size, size)
  for (const radius of ORBIT_RADII) ring(half, half, radius * scale, COLORS.line, 1)
  ring(half, half, half - 1, COLORS.edge, 1)
  dot(half, half, 4 * mark, COLORS.sun)

  for (const orb of contents.orbs) {
    const [x, y] = toMap(orb.position.x, orb.position.z)
    dot(x, y, 0.9 * mark, COLORS.orb)
  }

  ctx.textAlign = 'center'
  ctx.font = "500 12px 'Saira Variable', sans-serif"
  for (const planet of contents.planets) {
    if (planet.destroyed) continue
    const [x, y] = toMap(planet.position.x, planet.position.z)
    const r = Math.max(2.6 * mark, planet.radius * scale)
    dot(x, y, r, PLANET_COLORS[planet.kind])
    if (planet.isBoss) ring(x, y, r + 2.5 * mark, COLORS.flare, 1.5)
    else if (planet.shieldHp > 0) ring(x, y, r + 1.5 * mark, COLORS.star, 1)
    if (labels) {
      ctx.fillStyle = COLORS.star
      ctx.fillText(planetShortName(planet.seed, planet.kind), x, y + r + 15)
    }
  }

  // Enemies are diamonds, so they do not rely on colour alone.
  for (const enemy of contents.enemies) {
    const [x, y] = toMap(enemy.position.x, enemy.position.z)
    const r = 3 * mark
    ctx.fillStyle = COLORS.flare
    ctx.beginPath()
    ctx.moveTo(x, y - r)
    ctx.lineTo(x + r, y)
    ctx.lineTo(x, y + r)
    ctx.lineTo(x - r, y)
    ctx.fill()
  }

  for (const player of contents.remotePlayers) {
    if (!player.alive) continue
    const [x, y] = toMap(player.position[0], player.position[2])
    dot(x, y, 3.2 * mark, player.color)
  }

  // The ship is an arrowhead pointing where it flies.
  const [sx, sy] = toMap(contents.ship.position.x, contents.ship.position.z)
  const h = mapHeading(contents.ship.quaternion)
  const l = 6.5 * mark
  const w = 4.2 * mark
  ctx.fillStyle = COLORS.star
  ctx.strokeStyle = '#0a0724'
  ctx.lineWidth = 1.5
  ctx.beginPath()
  ctx.moveTo(sx + h.x * l, sy + h.y * l)
  ctx.lineTo(sx - h.x * l * 0.7 - h.y * w, sy - h.y * l * 0.7 + h.x * w)
  ctx.lineTo(sx - h.x * l * 0.3, sy - h.y * l * 0.3)
  ctx.lineTo(sx - h.x * l * 0.7 + h.y * w, sy - h.y * l * 0.7 - h.x * w)
  ctx.closePath()
  ctx.stroke()
  ctx.fill()
}
