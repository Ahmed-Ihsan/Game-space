import { type Path, Shape } from 'three'

export function roundedRect(w: number, h: number, r: number, target: Shape | Path = new Shape()): Shape {
  const x = w / 2
  const y = h / 2
  target.moveTo(-x + r, -y)
  target.lineTo(x - r, -y)
  target.absarc(x - r, -y + r, r, -Math.PI / 2, 0, false)
  target.lineTo(x, y - r)
  target.absarc(x - r, y - r, r, 0, Math.PI / 2, false)
  target.lineTo(-x + r, y)
  target.absarc(-x + r, y - r, r, Math.PI / 2, Math.PI, false)
  target.lineTo(-x, -y + r)
  target.absarc(-x + r, -y + r, r, Math.PI, Math.PI * 1.5, false)
  return target as Shape
}

/** One upholstered channel: where it stands, and which way its face looks. */
export interface Channel { x: number; z: number; turn: number }
export const CHANNEL = 0.24
export const PADDING_HEIGHT = 0.92

/** Channels side by side along a straight run of wall. */
export function runOfPadding(x1: number, z1: number, x2: number, z2: number): Channel[] {
  const length = Math.hypot(x2 - x1, z2 - z1)
  const count = Math.max(1, Math.round(length / CHANNEL))
  const turn = Math.atan2(-(z2 - z1), x2 - x1)
  return Array.from({ length: count }, (_, i) => {
    const t = (i + 0.5) / count
    return { x: x1 + (x2 - x1) * t, z: z1 + (z2 - z1) * t, turn }
  })
}

export function arcOfPadding(cx: number, cz: number, radius: number, from: number, to: number): Channel[] {
  const count = Math.round(Math.abs(to - from) * radius / CHANNEL)
  return Array.from({ length: count }, (_, i) => {
    const angle = from + (to - from) * (i + 0.5) / count
    return { x: cx + Math.cos(angle) * radius, z: cz + Math.sin(angle) * radius, turn: Math.PI / 2 - angle }
  })
}
