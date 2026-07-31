import { useEffect, useRef } from 'react'
import { WORLD_RADIUS } from '../game/constants'
import { ship } from '../game/shipState'
import { useGameStore } from '../game/store'
import { planetShortName } from '../game/planetNames'

const SIZE = 200
const SCALE = SIZE / (WORLD_RADIUS * 2)

// Orbit radii — must match ORBITAL_SHELLS in planets.ts
const ORBIT_RADII = [300, 525, 750, 975, 1200]

/**
 * Top-down minimap in the HUD corner. Shows the solar system from above:
 * sun at center, orbit rings, planets coloured by type, orbs, enemies, and
 * the player with a heading indicator. Updated via requestAnimationFrame.
 */
export function Minimap() {
  const canvas = useRef<HTMLCanvasElement>(null)
  const orbs = useGameStore((state) => state.orbs)
  const planets = useGameStore((state) => state.planets)
  const enemies = useGameStore((state) => state.enemies)
  const remotePlayers = useGameStore((state) => state.remotePlayers)

  useEffect(() => {
    let raf = 0
    const draw = () => {
      const ctx = canvas.current?.getContext('2d')
      if (!ctx) {
        raf = requestAnimationFrame(draw)
        return
      }
      const half = SIZE / 2
      ctx.clearRect(0, 0, SIZE, SIZE)

      // Background
      ctx.fillStyle = 'rgba(4, 5, 12, 0.8)'
      ctx.fillRect(0, 0, SIZE, SIZE)

      // Border
      ctx.strokeStyle = 'rgba(80, 130, 180, 0.4)'
      ctx.lineWidth = 1.5
      ctx.strokeRect(0, 0, SIZE, SIZE)

      const toMap = (x: number, y: number) => [half + x * SCALE, half + y * SCALE] as const

      // ── Orbit rings ──
      ctx.lineWidth = 1
      for (const orbitR of ORBIT_RADII) {
        const mapR = orbitR * SCALE
        ctx.strokeStyle = 'rgba(100, 140, 180, 0.15)'
        ctx.setLineDash([3, 4])
        ctx.beginPath()
        ctx.arc(half, half, mapR, 0, Math.PI * 2)
        ctx.stroke()
      }
      ctx.setLineDash([])

      // ── World boundary ──
      ctx.strokeStyle = 'rgba(120, 80, 80, 0.2)'
      ctx.setLineDash([2, 6])
      ctx.beginPath()
      ctx.arc(half, half, WORLD_RADIUS * SCALE, 0, Math.PI * 2)
      ctx.stroke()
      ctx.setLineDash([])

      // ── Sun at center ──
      const sunGrad = ctx.createRadialGradient(half, half, 0, half, half, 8)
      sunGrad.addColorStop(0, 'rgba(255, 244, 204, 0.9)')
      sunGrad.addColorStop(0.5, 'rgba(255, 200, 100, 0.5)')
      sunGrad.addColorStop(1, 'rgba(255, 150, 50, 0)')
      ctx.fillStyle = sunGrad
      ctx.beginPath()
      ctx.arc(half, half, 8, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = '#fff4cc'
      ctx.beginPath()
      ctx.arc(half, half, 2.5, 0, Math.PI * 2)
      ctx.fill()

      // ── Planets ──
      for (const p of planets) {
        if (p.destroyed) continue
        const [px, py] = toMap(p.position.x, p.position.z)
        const color = p.kind === 'ice' ? '#7dd3fc'
          : p.kind === 'gas' ? '#fbbf24'
          : p.kind === 'lava' ? '#f87171'
          : '#a78bfa'
        const r = Math.max(2.5, p.radius * SCALE)
        ctx.fillStyle = color
        ctx.beginPath()
        ctx.arc(px, py, r, 0, Math.PI * 2)
        ctx.fill()

        // Boss planet: red ring
        if (p.isBoss) {
          ctx.strokeStyle = '#ef4444'
          ctx.lineWidth = 1.5
          ctx.beginPath()
          ctx.arc(px, py, r + 3, 0, Math.PI * 2)
          ctx.stroke()
        }
        // Shielded planet: blue dashed ring
        if (p.shieldHp > 0) {
          ctx.strokeStyle = '#38bdf8'
          ctx.lineWidth = 1
          ctx.setLineDash([2, 2])
          ctx.beginPath()
          ctx.arc(px, py, r + 2, 0, Math.PI * 2)
          ctx.stroke()
          ctx.setLineDash([])
        }
        // Planet name label (short form)
        const shortName = planetShortName(p.seed, p.kind)
        ctx.fillStyle = 'rgba(200, 210, 230, 0.65)'
        ctx.font = '7px monospace'
        ctx.textAlign = 'center'
        ctx.fillText(shortName, px, py + r + 8)
      }

      // ── Orbs ──
      ctx.fillStyle = 'rgba(34, 211, 238, 0.5)'
      for (const orb of orbs) {
        const [ox, oy] = toMap(orb.position.x, orb.position.z)
        ctx.fillRect(ox - 0.5, oy - 0.5, 1.5, 1.5)
      }

      // ── Enemies ──
      ctx.fillStyle = '#ef4444'
      for (const enemy of enemies) {
        const [ex, ey] = toMap(enemy.position.x, enemy.position.z)
        ctx.beginPath()
        ctx.arc(ex, ey, 2.5, 0, Math.PI * 2)
        ctx.fill()
      }

      // ── Remote players ──
      for (const p of remotePlayers) {
        if (!p.alive) continue
        const [px, py] = toMap(p.position[0], p.position[2])
        ctx.fillStyle = p.color
        ctx.beginPath()
        ctx.arc(px, py, 3, 0, Math.PI * 2)
        ctx.fill()
        ctx.strokeStyle = p.color
        ctx.lineWidth = 1
        ctx.stroke()
      }

      // ── Local player with heading indicator ──
      const [sx, sy] = toMap(ship.position.x, ship.position.z)
      // Heading: get forward direction from quaternion
      const forward = ship.quaternion
      // Extract yaw from quaternion to get 2D heading
      const headingX = 2 * (forward.x * forward.z + forward.w * forward.y)
      const headingZ = 1 - 2 * (forward.y * forward.y + forward.z * forward.z)
      const headingAngle = Math.atan2(headingX, headingZ)

      // Player dot
      ctx.fillStyle = '#22d3ee'
      ctx.beginPath()
      ctx.arc(sx, sy, 4, 0, Math.PI * 2)
      ctx.fill()
      ctx.strokeStyle = '#22d3ee'
      ctx.lineWidth = 1.5
      ctx.stroke()

      // Heading arrow
      ctx.strokeStyle = '#22d3ee'
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.moveTo(sx, sy)
      ctx.lineTo(
        sx + Math.sin(headingAngle) * 10,
        sy - Math.cos(headingAngle) * 10,
      )
      ctx.stroke()

      raf = requestAnimationFrame(draw)
    }
    raf = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(raf)
  }, [orbs, planets, enemies, remotePlayers])

  return (
    <div className="hud-panel hud-minimap">
      <span className="hud-label">Solar System</span>
      <canvas ref={canvas} width={SIZE} height={SIZE} className="minimap-canvas" />
    </div>
  )
}
