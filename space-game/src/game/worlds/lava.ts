import { scatter, type Brush } from './brush'
import { CENTRE, clearing, type Landform } from './landform'
import { cellAt, ease, fbm, noise, type Cell } from './noise'

const LEVEL = 17
const LANDING = 22
/** The volcano stands this far ahead of the landing spot. */
const PEAK_AHEAD = 48
const SUMMIT = 54
/** Width of the mountain's foot, and how sharply it steepens towards the top. */
const FOOT = 42
const STEEP = 2.1
const CRATER = 5
/** Lava runs down these sides: straight at the pilot, and off to each flank. */
const FALLS = [0, 2.1, -1.8]

const PEAK_Z = CENTRE - PEAK_AHEAD

/** Basalt that cracked into columns as it cooled, around the mountain it came from. */
export function lavaLand(salt: number): Landform {
  /** Whether a point lies in one of the lava falls, which widen as they go down. */
  const inFall = (x: number, z: number, d: number) => {
    if (d < CRATER - 1 || d > FOOT - 4) return false
    const angle = Math.atan2(x - CENTRE, z - PEAK_Z)
    return FALLS.some((at) => {
      const turn = Math.atan2(Math.sin(angle - at), Math.cos(angle - at))
      return Math.abs(turn * d + Math.sin(d * 0.2 + at) * 2.2) < 1.7 + d * 0.07
    })
  }

  /** How far a column stands from the middle of a river: 0 in it, 1 well clear. */
  const bank = (cell: Cell) => {
    const river = ease(0.035, 0.12, Math.abs(fbm(cell.x / 46, cell.z / 46, salt + 9, 2) - 0.5))
    // The falls gather in a lake between the mountain and the pilot.
    const lake = Math.hypot((cell.x - CENTRE) / 20, (CENTRE - cell.z - 19) / 9)
    return Math.min(river, ease(0.75, 1.25, lake))
  }

  const shape = (x: number, z: number) => {
    const cell = cellAt(x, z, 5.4, salt + 3)
    const d = Math.hypot(x - CENTRE, z - PEAK_Z)
    if (d < CRATER) return { h: SUMMIT - 4, lava: true, cell }

    const dry = bank(cell)
    const side = Math.abs(cell.x - CENTRE)
    const ahead = CENTRE - cell.z
    const view = ease(20, 12, side) * ease(-2, 6, ahead)
    let plate = LEVEL - 3
    if (dry > 0) {
      const rise = fbm(cell.x / 24, cell.z / 24, salt, 3) * 12 + Math.floor(cell.id * 5)
      plate = LEVEL + 1 + dry * (view > 0.4 ? 2 + Math.floor(cell.id * 2) : rise)
    }
    // Measured to the column's centre, so the slope is a staircase of columns.
    const slope = Math.max(0, 1 - Math.hypot(cell.x - CENTRE, cell.z - PEAK_Z) / FOOT)
    const cone = slope > 0 ? LEVEL - 2 + (SUMMIT - LEVEL) * slope ** STEEP + cell.id * 3 : 0
    let h = Math.floor(clearing(x, z, Math.max(plate, cone), LANDING, 3))
    if (inFall(x, z, d)) return { h: Math.max(LEVEL - 2, h - 1), lava: true, cell }
    // Beside a river the columns have pulled apart, and it shows between them.
    const landing = Math.hypot(x - CENTRE, z - CENTRE) < 7
    if (!landing && cell.edge < 0.55 && dry > 0 && dry < 0.95 && h < LEVEL + 7) h = LEVEL - 1
    return { h, lava: false, cell }
  }

  return {
    level: LEVEL,
    liquid: 'lava',
    height: (x, z) => shape(x, z).h,
    block(x, y, z, h) {
      // Only the skin of a column depends on where exactly it stands.
      if (y < h - 12) return 'obsidian'
      const { lava, cell } = shape(x, z)
      if (lava) return y > h - 11 ? 'lava' : 'basalt'
      if (y === h - 1) {
        if (h <= LEVEL + 4 && noise(x / 5, z / 5, salt + 60) > 0.54) return 'sulphur'
        if (cell.id > 0.55) return 'ash'
      }
      // The seams between columns are black, so each one can be told apart.
      return cell.edge < 0.6 ? 'obsidian' : 'basalt'
    },
    build(brush) {
      scatter(brush.rng, 12, (x, z) => {
        const ahead = CENTRE - z
        if (Math.abs(x - CENTRE) < 10 && ahead > -4) return
        if (Math.hypot(x - CENTRE, ahead) < 12 || Math.hypot(x - CENTRE, z - PEAK_Z) < 28) return
        if (brush.rng() < 0.5) shard(brush, x, z)
      })
    },
  }
}

/** A blade of black glass, still hot where it breaks the ground. */
function shard(brush: Brush, x: number, z: number): void {
  const ground = brush.top(x, z)
  if (ground <= LEVEL + 1 || ground > 36) return
  const angle = brush.rng() * Math.PI * 2
  const tall = 5 + brush.rng() * 9
  const lean = tall * 0.45
  brush.rod(
    [x, ground - 2, z],
    [x + Math.cos(angle) * lean, ground + tall, z + Math.sin(angle) * lean],
    1.5, 0.5, 'obsidian', true,
  )
  const side = [Math.round(Math.cos(angle)), Math.round(Math.sin(angle))]
  brush.set(x - side[0] * 2, ground - 1, z - side[1] * 2, 'glowstone')
}
