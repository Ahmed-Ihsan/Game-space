import { SEA_LEVEL, type BlockType } from '../voxelTypes'
import { scatter, type Brush } from './brush'
import { CENTRE, clearing, type Landform } from './landform'
import { ease, fbm, noise } from './noise'

/** Rock is laid down in this order, over and over. */
const BANDS: readonly BlockType[] = [
  'stone', 'stone', 'stone', 'redrock', 'stone', 'stone', 'palerock', 'stone',
  'redrock', 'redrock', 'palerock', 'palerock', 'stone', 'stone', 'redrock',
]

/** Mesas climb in cliffs: past each noise value the ground jumps by so many blocks. */
const CLIFFS = [[0.55, 6], [0.61, 6], [0.67, 6], [0.74, 5]] as const

/** How far ahead of the landing spot the great arch stands. */
const ARCH_AHEAD = 36
const LANDING = 22

/** Striped mesas around still lagoons, with an arch the wind has cut through them. */
export function rockyLand(salt: number): Landform {
  const height = (x: number, z: number) => {
    const side = Math.abs(x - CENTRE)
    const ahead = CENTRE - z
    let h = 17 + fbm(x / 26, z / 26, salt, 3) * 8
    h -= ease(0.38, 0.2, noise(x / 34, z / 34, salt + 10)) * 9

    // Two cliffs hold up the arch, with open ground between them and the pilot.
    const abutment = ease(13, 21, side) * ease(46, 34, side) * ease(18, 29, ahead) * ease(56, 44, ahead)
    const view = ease(17, 11, side) * ease(2, 12, ahead) * ease(96, 74, ahead)
    const mesa = (fbm(x / 40, z / 40, salt + 20, 3) + abutment * 0.24) * (1 - view)
    for (const [from, rise] of CLIFFS) h += rise * ease(from, from + 0.016, mesa)

    // The ground falls away in front, down to a lagoon under the arch.
    if (view > 0) h = Math.min(h, h + (LANDING - 1 - ease(6, 22, ahead) * 4 - h) * view)
    const pool = Math.hypot((x - CENTRE) / 16, (ahead - ARCH_AHEAD + 7) / 17)
    h += (11 - h) * ease(1, 0.62, pool + noise(x / 6, z / 6, salt + 30) * 0.22)
    return Math.floor(clearing(x, z, h, LANDING))
  }

  const strata = (x: number, y: number, z: number) =>
    BANDS[Math.floor(y + noise(x / 22, z / 22, salt + 40) * 6) % BANDS.length]

  return {
    level: SEA_LEVEL,
    liquid: 'water',
    height,
    block(x, y, z, h) {
      if (h <= SEA_LEVEL + 2) return y > h - 4 ? 'sand' : strata(x, y, z)
      if (y === h - 1) return 'grass'
      return y === h - 2 ? 'dirt' : strata(x, y, z)
    },
    build(brush) {
      raiseArch(brush, salt, strata)
      parasol(brush, CENTRE - 10, CENTRE - 11, 9, 5)
      scatter(brush.rng, 10, (x, z) => {
        const ahead = CENTRE - z
        const inView = Math.abs(x - CENTRE) < 9 && ahead > -6 && ahead < 60
        if (inView || Math.hypot(x - CENTRE, ahead) < 13 || brush.rng() > 0.6) return
        parasol(brush, x, z, 5 + Math.floor(brush.rng() * 5), 3 + Math.floor(brush.rng() * 3))
      })
    },
  }
}

function raiseArch(brush: Brush, salt: number, strata: (x: number, y: number, z: number) => BlockType): void {
  const z0 = CENTRE - ARCH_AHEAD
  const foot = 12
  for (let x = CENTRE - 26; x <= CENTRE + 26; x += 1) {
    const dx = x + 0.5 - CENTRE
    for (let y = foot; y < 44; y += 1) {
      const rough = noise(x / 5, y / 5, salt + 50) * 0.16
      const outer = Math.hypot(dx / 25, (y - foot) / 30)
      const inner = Math.hypot(dx / 17, (y - foot) / 22)
      if (outer > 1 - rough * 0.5 || inner < 1 + rough) continue
      // Thick at the feet, slender at the crown.
      const half = 2.2 + (1 - (y - foot) / 30) * 3.4 + noise(x / 7, y / 7, salt + 51) * 1.4
      for (let z = Math.ceil(z0 - half); z <= z0 + half; z += 1) brush.set(x, y, z, strata(x, y, z))
    }
  }
  // Grass on its back, and creepers hanging into the opening.
  for (let x = CENTRE - 22; x <= CENTRE + 22; x += 1) {
    for (let z = z0 - 5; z <= z0 + 5; z += 1) {
      const top = brush.top(x, z)
      if (top < 30) continue
      brush.set(x, top - 1, z, 'grass')
      if (brush.rng() > 0.1) continue
      let under = top - 1
      while (under > foot && !brush.is(x, under, z, 'air')) under -= 1
      if (under > 24) brush.strand(x, under, z, 2 + Math.floor(brush.rng() * 6), 'leaves')
    }
  }
}

/** A tree with a flat crown, some with a lantern fruit underneath. */
function parasol(brush: Brush, x: number, z: number, trunk: number, radius: number): void {
  const ground = brush.top(x, z)
  if (!brush.is(x, ground - 1, z, 'grass')) return
  const lean = [Math.round(brush.rng() * 2 - 1), Math.round(brush.rng() * 2 - 1)]
  const cx = x + lean[0]
  const cz = z + lean[1]
  const crown = ground + trunk
  for (let y = ground; y < crown; y += 1) {
    const bent = y > ground + trunk / 2
    brush.set(bent ? cx : x, y, bent ? cz : z, 'wood')
  }
  for (let dx = -radius; dx <= radius; dx += 1) {
    for (let dz = -radius; dz <= radius; dz += 1) {
      const d = Math.hypot(dx, dz) + brush.rng() * 0.5
      if (d <= radius) brush.add(cx + dx, crown, cz + dz, 'leaves')
      if (d <= radius * 0.62) brush.add(cx + dx, crown + 1, cz + dz, 'leaves')
      if (d <= radius && d > radius - 1.1 && brush.rng() < 0.35) brush.add(cx + dx, crown - 1, cz + dz, 'leaves')
    }
  }
  if (brush.rng() < 0.6) {
    brush.add(cx + 1, crown - 1, cz, 'wood')
    brush.add(cx + 1, crown - 2, cz, 'glowstone')
  }
}
