import { useEffect, useRef, useState } from 'react'
import { WORLD_RADIUS } from '../game/constants'
import { ship } from '../game/shipState'
import { useGameStore } from '../game/store'
import { planetShortName } from '../game/planetNames'
import { isMapOpen, subscribeMap } from '../hooks/useInput'

// Orbit radii — must match ORBITAL_SHELLS in planets.ts
const ORBIT_RADII = [300, 525, 750, 975, 1200]

/**
 * Full-screen map overlay. Press M or Tab to toggle. Shows the entire solar
 * system with orbit rings, planets, orbs, enemies, and the player. Much
 * larger than the minimap so you can see the whole system at a glance.
 */
export function FullMap() {
  const [open, setOpen] = useState(isMapOpen())
  const canvas = useRef<HTMLCanvasElement>(null)
  const orbs = useGameStore((state) => state.orbs)
  const planets = useGameStore((state) => state.planets)
  const enemies = useGameStore((state) => state.enemies)
  const remotePlayers = useGameStore((state) => state.remotePlayers)

  useEffect(() => subscribeMap(setOpen), [])

  useEffect(() => {
    if (!open) return
    let raf = 0
    const draw = () => {
      const cv = canvas.current
      const ctx = cv?.getContext('2d')
      if (!ctx || !cv) {
        raf = requestAnimationFrame(draw)
        return
      }
      // Use the canvas's actual size (set in the render below).
      const SIZE = cv.width
      const half = SIZE / 2
      const SCALE = SIZE / (WORLD_RADIUS * 2.2)

      ctx.clearRect(0, 0, SIZE, SIZE)
      ctx.fillStyle = 'rgba(4, 5, 12, 0.92)'
      ctx.fillRect(0, 0, SIZE, SIZE)

      const toMap = (x: number, y: number) => [half + x * SCALE, half + y * SCALE] as const

      // ── Orbit rings ──
      ctx.lineWidth = 1.5
      for (const orbitR of ORBIT_RADII) {
        const mapR = orbitR * SCALE
        ctx.strokeStyle = 'rgba(100, 140, 180, 0.2)'
        ctx.setLineDash([6, 8])
        ctx.beginPath()
        ctx.arc(half, half, mapR, 0, Math.PI * 2)
        ctx.stroke()
      }
      ctx.setLineDash([])

      // ── World boundary ──
      ctx.strokeStyle = 'rgba(140, 90, 90, 0.25)'
      ctx.setLineDash([4, 10])
      ctx.beginPath()
      ctx.arc(half, half, WORLD_RADIUS * SCALE, 0, Math.PI * 2)
      ctx.stroke()
      ctx.setLineDash([])

      // ── Sun at center ──
      const sunGrad = ctx.createRadialGradient(half, half, 0, half, half, 20)
      sunGrad.addColorStop(0, 'rgba(255, 244, 204, 1)')
      sunGrad.addColorStop(0.4, 'rgba(255, 200, 100, 0.6)')
      sunGrad.addColorStop(1, 'rgba(255, 150, 50, 0)')
      ctx.fillStyle = sunGrad
      ctx.beginPath()
      ctx.arc(half, half, 20, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = '#fff4cc'
      ctx.beginPath()
      ctx.arc(half, half, 5, 0, Math.PI * 2)
      ctx.fill()
      // Sun label
      ctx.fillStyle = 'rgba(255, 244, 204, 0.8)'
      ctx.font = '11px monospace'
      ctx.textAlign = 'center'
      ctx.fillText('SUN', half, half + 28)

      // ── Planets ──
      for (const p of planets) {
        if (p.destroyed) continue
        const [px, py] = toMap(p.position.x, p.position.z)
        const color = p.kind === 'ice' ? '#7dd3fc'
          : p.kind === 'gas' ? '#fbbf24'
          : p.kind === 'lava' ? '#f87171'
          : '#a78bfa'
        const r = Math.max(4, p.radius * SCALE)
        ctx.fillStyle = color
        ctx.beginPath()
        ctx.arc(px, py, r, 0, Math.PI * 2)
        ctx.fill()

        // Boss planet: red ring
        if (p.isBoss) {
          ctx.strokeStyle = '#ef4444'
          ctx.lineWidth = 2
          ctx.beginPath()
          ctx.arc(px, py, r + 5, 0, Math.PI * 2)
          ctx.stroke()
        }
        // Shielded planet: blue dashed ring
        if (p.shieldHp > 0) {
          ctx.strokeStyle = '#38bdf8'
          ctx.lineWidth = 1.5
          ctx.setLineDash([4, 3])
          ctx.beginPath()
          ctx.arc(px, py, r + 3, 0, Math.PI * 2)
          ctx.stroke()
          ctx.setLineDash([])
        }
        // Planet name label
        const shortName = planetShortName(p.seed, p.kind)
        ctx.fillStyle = 'rgba(210, 220, 240, 0.85)'
        ctx.font = '10px monospace'
        ctx.textAlign = 'center'
        ctx.fillText(shortName, px, py + r + 12)
      }

      // ── Orbs ──
      ctx.fillStyle = 'rgba(34, 211, 238, 0.5)'
      for (const orb of orbs) {
        const [ox, oy] = toMap(orb.position.x, orb.position.z)
        ctx.fillRect(ox - 1, oy - 1, 2.5, 2.5)
      }

      // ── Enemies ──
      ctx.fillStyle = '#ef4444'
      for (const enemy of enemies) {
        const [ex, ey] = toMap(enemy.position.x, enemy.position.z)
        ctx.beginPath()
        ctx.arc(ex, ey, 4, 0, Math.PI * 2)
        ctx.fill()
      }

      // ── Remote players ──
      for (const p of remotePlayers) {
        if (!p.alive) continue
        const [px, py] = toMap(p.position[0], p.position[2])
        ctx.fillStyle = p.color
        ctx.beginPath()
        ctx.arc(px, py, 5, 0, Math.PI * 2)
        ctx.fill()
        ctx.strokeStyle = p.color
        ctx.lineWidth = 1.5
        ctx.stroke()
      }

      // ── Local player with heading ──
      const [sx, sy] = toMap(ship.position.x, ship.position.z)
      const q = ship.quaternion
      const headingX = 2 * (q.x * q.z + q.w * q.y)
      const headingZ = 1 - 2 * (q.y * q.y + q.z * q.z)
      const headingAngle = Math.atan2(headingX, headingZ)

      ctx.fillStyle = '#22d3ee'
      ctx.beginPath()
      ctx.arc(sx, sy, 6, 0, Math.PI * 2)
      ctx.fill()
      ctx.strokeStyle = '#22d3ee'
      ctx.lineWidth = 2
      ctx.stroke()

      // Heading arrow
      ctx.strokeStyle = '#22d3ee'
      ctx.lineWidth = 2.5
      ctx.beginPath()
      ctx.moveTo(sx, sy)
      ctx.lineTo(
        sx + Math.sin(headingAngle) * 16,
        sy - Math.cos(headingAngle) * 16,
      )
      ctx.stroke()

      raf = requestAnimationFrame(draw)
    }
    raf = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(raf)
  }, [open, orbs, planets, enemies, remotePlayers])

  if (!open) return null

  return (
    <div className="full-map-overlay">
      <div className="full-map-header">
        <span className="full-map-title">Solar System Map</span>
        <span className="full-map-hint">Press M or Tab to close</span>
      </div>
      <canvas
        ref={canvas}
        width={600}
        height={600}
        className="full-map-canvas"
      />
      <div className="full-map-legend">
        <span><span className="legend-dot" style={{ background: '#7dd3fc' }} /> Ice</span>
        <span><span className="legend-dot" style={{ background: '#fbbf24' }} /> Gas</span>
        <span><span className="legend-dot" style={{ background: '#f87171' }} /> Lava</span>
        <span><span className="legend-dot" style={{ background: '#a78bfa' }} /> Rocky</span>
        <span><span className="legend-dot" style={{ background: '#ef4444' }} /> Enemy</span>
        <span><span className="legend-dot" style={{ background: '#22d3ee' }} /> You</span>
      </div>
    </div>
  )
}
