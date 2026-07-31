import type { PlanetKind } from './planets'

/**
 * Procedural planet name generator, like Minecraft's random world names.
 * Names are deterministic per seed — the same seed always produces the same name.
 * Names are composed from syllables, with a type-specific suffix.
 */

// Syllable pools — combined to create unique-sounding names.
const PREFIXES = [
  'Ke', 'Bal', 'Mor', 'Tar', 'Vel', 'Zan', 'Cry', 'Lun', 'Ory', 'Nyx',
  'Pyx', 'Vor', 'Dra', 'Sol', 'Hel', 'Rho', 'The', 'Eri', 'Aur', 'Cas',
  'Pol', 'Ara', 'Nem', 'Oph', 'Syl', 'Ther', 'Xer', 'Yph', 'Zel', 'Quo',
  'Gal', 'Hyp', 'Iox', 'Jor', 'Kry', 'Lyr', 'Myt', 'Nox', 'Obs', 'Pho',
]

const MIDDLES = [
  'ba', 'do', 'fe', 'gu', 'ha', 'ji', 'ku', 'la', 'mu', 'na',
  'pa', 'ru', 'sa', 'tu', 'va', 'wu', 'xa', 'yo', 'za', 'th',
  'ar', 'el', 'ir', 'ol', 'ul', 'an', 'en', 'in', 'on', 'un',
  'ax', 'ex', 'ix', 'ox', 'ux', 'al', 'il', 'om', 'ub', 'ac',
]

const SUFFIXES_BY_KIND: Record<PlanetKind, string[]> = {
  rocky: ['Prime', 'Rock', 'Stone', 'Terra', 'Crag', 'Boulder', 'Dust', 'Shale', 'Granite', 'Flint'],
  gas: ['Giant', 'Storm', 'Bands', 'Swirl', 'Vortex', 'Gale', 'Tempest', 'Cyclone', 'Maelstrom', 'Zephyr'],
  ice: ['Frost', 'Glaze', 'Rime', 'Crystal', 'Winter', 'Polar', 'Snow', 'Hail', 'Aurora', 'Floe'],
  lava: ['Forge', 'Ember', 'Magma', 'Pyre', 'Cinder', 'Scorch', 'Blaze', 'Crucible', 'Inferno', 'Smolder'],
}

// Roman numerals for numbered variants.
const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII']

/**
 * Mulberry32 PRNG — deterministic per seed.
 * Same family as the rest of the sim, so names are stable across runs.
 */
function seededRng(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/**
 * Generate a unique planet name from its seed and kind.
 * Format: "Prefix+Middle+Suffix" or "Prefix+Middle RomanNumeral"
 * Examples: "Keban Prime", "Vorgu III", "Crylar Frost", "Zanpho Giant"
 */
export function planetName(seed: number, kind: PlanetKind): string {
  const rng = seededRng(seed ^ 0x6e616d65) // XOR with "name"
  const prefix = PREFIXES[Math.floor(rng() * PREFIXES.length)]
  const middle = MIDDLES[Math.floor(rng() * MIDDLES.length)]
  const suffixes = SUFFIXES_BY_KIND[kind]
  const suffix = suffixes[Math.floor(rng() * suffixes.length)]

  // 60% chance: use the type suffix (e.g. "Keban Prime")
  // 30% chance: use a roman numeral (e.g. "Vorgu III")
  // 10% chance: use both (e.g. "Crylar Prime III")
  const roll = rng()
  if (roll < 0.6) {
    return `${prefix}${middle} ${suffix}`
  } else if (roll < 0.9) {
    const numeral = ROMAN[Math.floor(rng() * ROMAN.length)]
    return `${prefix}${middle} ${numeral}`
  } else {
    const numeral = ROMAN[Math.floor(rng() * ROMAN.length)]
    return `${prefix}${middle} ${suffix} ${numeral}`
  }
}

/**
 * Short label for the minimap — just the first 4-5 chars + suffix initial.
 * e.g. "Keba P", "Vorg III", "Cryl F"
 */
export function planetShortName(seed: number, kind: PlanetKind): string {
  const full = planetName(seed, kind)
  const parts = full.split(' ')
  const base = parts[0].slice(0, 5)
  if (parts.length >= 2) {
    const suffixPart = parts[parts.length - 1]
    const suffixInitial = ROMAN.includes(suffixPart) ? suffixPart : suffixPart[0]
    return `${base} ${suffixInitial}`
  }
  return base
}
