import type { Brush } from './brush'
import { CENTRE } from './landform'
import { ease, fbm, hash, noise } from './noise'

interface Island {
  x: number
  z: number
  /** The first open block above the grass. */
  top: number
  radius: number
  /** Level ground, with nothing to hide the drop. */
  flat?: boolean
}

/** The cloud sea lies here. Fall through and you come back to the landing island. */
export const CLOUD_SEA = 5

/** Islands hang in the upper air, tied to each other by roots and to nothing below. */
export function buildGasWorld(brush: Brush, salt: number): void {
  // The pilot lands near its front edge, with the drop and the clouds in view.
  const home: Island = { x: CENTRE, z: CENTRE + 8, top: 28, radius: 14, flat: true }
  const grove: Island = { x: CENTRE + (hash(1, 1, salt) - 0.5) * 6, z: CENTRE - 40, top: 27, radius: 13 }
  const islands = [home, grove]

  for (let tries = 0; tries < 260 && islands.length < 15; tries += 1) {
    const radius = 4 + brush.rng() * 7
    const spot: Island = {
      x: radius + 2 + brush.rng() * (CENTRE * 2 - radius * 2 - 4),
      z: radius + 2 + brush.rng() * (CENTRE * 2 - radius * 2 - 4),
      top: 17 + Math.floor(brush.rng() * 24),
      radius,
    }
    const blocksView = Math.abs(spot.x - CENTRE) < 9 + radius && spot.z < CENTRE && spot.z > CENTRE - 60
    const clear = islands.every((other) => Math.hypot(other.x - spot.x, other.z - spot.z) > other.radius + radius + 3)
    if (clear && !blocksView) islands.push(spot)
  }

  for (const island of islands) raiseIsland(brush, island, salt)
  bridge(brush, home, grove)
  // Everything else is tied to its nearest neighbour already in reach.
  for (let i = 2; i < islands.length; i += 1) {
    const to = islands[i]
    let from = home
    let best = Infinity
    for (const other of islands.slice(0, i)) {
      const gap = Math.hypot(other.x - to.x, other.z - to.z) - other.radius - to.radius
      const climb = Math.abs(other.top - to.top)
      if (climb <= gap + 4 && gap + climb < best) {
        best = gap + climb
        from = other
      }
    }
    if (best < 46) bridge(brush, from, to)
  }

  balloon(brush, Math.round(grove.x), Math.round(grove.z), 9, 7)
  for (const island of islands) {
    const count = island === home ? 3 : Math.round(island.radius / 2.6)
    for (let i = 0; i < count; i += 1) {
      const angle = brush.rng() * Math.PI * 2
      const out = island.radius * (island === grove ? 0.75 : 0.35 + brush.rng() * 0.35)
      const x = Math.round(island.x + Math.cos(angle) * out)
      const z = Math.round(island.z + Math.sin(angle) * out)
      const inView = Math.abs(x - CENTRE) < 6 && z < CENTRE
      if (island === home && (inView || Math.hypot(x - CENTRE, z - CENTRE) < 6)) continue
      balloon(brush, x, z, 3 + Math.floor(brush.rng() * 4), 1.6 + brush.rng() * 1.5)
    }
  }

  // Heads of cloud push up out of the sea.
  for (let i = 0; i < 16; i += 1) {
    const x = brush.rng() * CENTRE * 2
    const z = brush.rng() * CENTRE * 2
    const r = 4 + brush.rng() * 6
    for (let lobe = 0; lobe < 3; lobe += 1) {
      brush.blob(
        x + (brush.rng() - 0.5) * r * 1.8, CLOUD_SEA + 0.5, z + (brush.rng() - 0.5) * r * 1.8,
        r, 2 + brush.rng() * 3, r * 0.8, 'cloud', true,
      )
    }
  }
}

/** Grass above, and below it a root of rock that narrows to a point. */
function raiseIsland(brush: Brush, { x: cx, z: cz, top, radius, flat }: Island, salt: number): void {
  const depth = Math.min(top - CLOUD_SEA - 3, radius * 1.35)
  const reach = Math.ceil(radius * 1.2)
  for (let x = Math.floor(cx) - reach; x <= cx + reach; x += 1) {
    for (let z = Math.floor(cz) - reach; z <= cz + reach; z += 1) {
      const d = Math.hypot(x + 0.5 - cx, z + 0.5 - cz) / (radius * (0.86 + noise(x / 6, z / 6, salt + 70) * 0.3))
      if (d >= 1) continue
      const spikes = 0.62 + noise(x / 3.2, z / 3.2, salt + 71) * 0.62
      const under = Math.max(1, Math.round((1 - d ** 1.6) * depth * spikes))
      const lip = flat ? 0 : Math.round(fbm(x / 7, z / 7, salt + 72, 2) * 1.6 * ease(0.2, 0.7, d) * ease(1, 0.8, d))
      for (let y = top - under; y < top + lip; y += 1) {
        const skin = y < top - under + 2 || d > 0.8
        brush.set(x, y, z, y === top + lip - 1 ? 'grass' : skin ? 'gasrock' : 'stone')
      }
      if (hash(x, z, salt + 73) < 0.05) {
        brush.strand(x, top - under - 1, z, 2 + Math.floor(brush.rng() * 6), 'wood', brush.rng() < 0.4 ? 'crystal' : 'wood')
      }
    }
  }
}

/** A sagging root, three blocks wide, from one island's edge to another's. */
function bridge(brush: Brush, a: Island, b: Island): void {
  const length = Math.hypot(b.x - a.x, b.z - a.z)
  const ux = (b.x - a.x) / length
  const uz = (b.z - a.z) / length
  const start = a.radius * 0.7
  const span = length - start - b.radius * 0.7
  if (span <= 0) return
  const sag = Math.min(4, span * 0.09)
  for (let s = 0; s <= span; s += 0.4) {
    const t = s / span
    const y = Math.round(a.top - 1 + (b.top - a.top) * t - Math.sin(Math.PI * t) * sag)
    for (let w = -1; w <= 1; w += 0.5) {
      const x = Math.floor(a.x + ux * (start + s) - uz * w)
      const z = Math.floor(a.z + uz * (start + s) + ux * w)
      brush.add(x, y, z, Math.abs(w) < 0.6 ? 'plank' : 'wood')
      if (w === 0 && brush.rng() < 0.12) brush.strand(x, y - 1, z, 1 + Math.floor(brush.rng() * 5), 'wood')
    }
  }
}

/** A tree that holds itself up with a bladder of warm gas. */
function balloon(brush: Brush, x: number, z: number, trunk: number, radius: number): void {
  const ground = brush.top(x, z)
  if (!brush.is(x, ground - 1, z, 'grass')) return
  const cy = ground + trunk + radius * 0.9
  brush.rod([x + 0.5, ground, z + 0.5], [x + 0.5, cy - radius * 0.7, z + 0.5], radius > 5 ? 1.5 : 0.6, 0.6, 'wood', true)
  // Ribs of wood hold the skin, like the seams of a hot-air balloon.
  brush.blob(x + 0.5, cy, z + 0.5, radius, radius * 0.92, radius, (i, j, k) => {
    if (radius < 4) return 'bladder'
    const turn = Math.atan2(k - z, i - x) / (Math.PI / 4)
    const seam = Math.abs(turn - Math.round(turn)) * Math.hypot(i - x, k - z) < 0.75
    return seam || j < cy - radius * 0.72 ? 'leaves' : 'bladder'
  }, true)
}
