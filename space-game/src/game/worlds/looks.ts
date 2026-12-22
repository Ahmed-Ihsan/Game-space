import type { PlanetKind } from '../planets'
import { BLOCK_COLORS, type BlockType } from '../voxelTypes'

/** The colours of the sky and the light at one time of day. */
export interface Hour {
  zenith: string
  horizon: string
  /** The air around the sun, or around the moon at night. */
  halo: string
  sun: string
  ambient: string
}

/** Everything that colours one planet. The shape of its land is in the world modules. */
export interface Look {
  blocks: Partial<Record<BlockType, string>>
  /** Light from lava, crystals and lanterns. */
  glow: string
  day: Hour
  dusk: Hour
  night: Hour
  /** Time of landing, when this planet looks its best: 0 sunrise, 0.25 noon, 0.5 sunset. */
  landing: number
  /** What drifts in the air. */
  motes: string
  /** What grows out of the ground. */
  tufts: string
  /** Gas giants only: the cloud sea, from its crests down to the storm. */
  sea?: readonly [string, string, string]
}

const LOOKS: Record<PlanetKind, readonly Look[]> = {
  rocky: [
    {
      // Violet rock and saffron grass under a jade sky.
      blocks: {
        grass: '#eaa22a', dirt: '#7d3550', stone: '#7a68ad', redrock: '#a23c6b', palerock: '#d6c6ee',
        sand: '#f5dcb8', water: '#0f9c8d', wood: '#4c2a4d', leaves: '#ea4a2f', glowstone: '#ffe08a',
      },
      glow: '#ffbe5c',
      day: { zenith: '#13808f', horizon: '#d3efc9', halo: '#fff6cf', sun: '#fff0cd', ambient: '#8fb9d4' },
      dusk: { zenith: '#3b2c7c', horizon: '#ff9468', halo: '#ffd68a', sun: '#ffab6b', ambient: '#8a74bd' },
      night: { zenith: '#080b30', horizon: '#2b2c70', halo: '#7f93ff', sun: '#8ea2ff', ambient: '#444a96' },
      landing: 0.1,
      motes: '#fff3c4',
      tufts: '#ffc95a',
    },
    {
      // Rust cliffs, sea-green moss and rose crowns on white trunks.
      blocks: {
        grass: '#239480', dirt: '#6a3230', stone: '#cf6a43', redrock: '#8f3436', palerock: '#f6cf9c',
        sand: '#fae6c6', water: '#2a74d8', wood: '#f3e6df', leaves: '#ff6d9d', glowstone: '#fff0a8',
      },
      glow: '#ffd36e',
      day: { zenith: '#3a68cf', horizon: '#ffdcbf', halo: '#fff3da', sun: '#fff0d8', ambient: '#93abe0' },
      dusk: { zenith: '#4a2f8a', horizon: '#ff8f8a', halo: '#ffc98f', sun: '#ffa27a', ambient: '#9078c4' },
      night: { zenith: '#070d2e', horizon: '#1d3a74', halo: '#8fb4ff', sun: '#93acff', ambient: '#3f5098' },
      landing: 0.4,
      motes: '#ffd9e6',
      tufts: '#4fd0b0',
    },
  ],
  ice: [
    {
      // The blue hour: a rose horizon, and light the ice swallowed long ago.
      blocks: {
        snow: '#e9f1ff', ice: '#5fb4ea', frozen: '#2a5caa', crystal: '#ff86dc', glowice: '#74fff0', bone: '#fbeccd',
        water: '#1f5fae',
      },
      glow: '#4ff0e0',
      day: { zenith: '#3a78dc', horizon: '#e2f2ff', halo: '#ffffff', sun: '#fff6ea', ambient: '#9dbcf0' },
      dusk: { zenith: '#1e2478', horizon: '#ffa9c0', halo: '#ffe0c8', sun: '#ffb9a8', ambient: '#7f8ce0' },
      night: { zenith: '#050a2e', horizon: '#1b4178', halo: '#7fd8ff', sun: '#86b4ff', ambient: '#3d59ac' },
      landing: 0.475,
      motes: '#ffffff',
      tufts: '#c8f4ff',
    },
    {
      // Rose snow over violet ice, with black bones and amber in the cracks.
      blocks: {
        snow: '#ffe2ea', ice: '#b08fe6', frozen: '#5a3c9c', crystal: '#ffb03e', glowice: '#ffd071', bone: '#3b2c52',
        water: '#6a4ab0',
      },
      glow: '#ffa63f',
      day: { zenith: '#2c8d9e', horizon: '#ffeadc', halo: '#fffaf0', sun: '#fff2e0', ambient: '#b6b0ea' },
      dusk: { zenith: '#46267c', horizon: '#ff9880', halo: '#ffd9a0', sun: '#ffa78c', ambient: '#9a80d6' },
      night: { zenith: '#0c0a30', horizon: '#4c2c70', halo: '#d8a0ff', sun: '#a99cff', ambient: '#54469c' },
      landing: 0.045,
      motes: '#fff0f4',
      tufts: '#ffd4e2',
    },
  ],
  lava: [
    {
      // Blue-black columns under a sulphur sky.
      blocks: {
        basalt: '#3d4058', obsidian: '#1c1b29', ash: '#857b90', sulphur: '#ecce3c', lava: '#ff5b14', glowstone: '#ffb63d',
      },
      glow: '#ff7426',
      day: { zenith: '#57507a', horizon: '#dcc56c', halo: '#fff0b0', sun: '#ffeab8', ambient: '#8f8cb8' },
      dusk: { zenith: '#291d47', horizon: '#dd7440', halo: '#ffc060', sun: '#ff9c5c', ambient: '#695d9c' },
      night: { zenith: '#0a0919', horizon: '#48203a', halo: '#c890a0', sun: '#8f8ad8', ambient: '#3c3870' },
      landing: 0.44,
      motes: '#ffae4a',
      tufts: '#1f1e2e',
    },
    {
      // Burning sulphur runs blue, as it does on Kawah Ijen.
      blocks: {
        basalt: '#54464f', obsidian: '#211a2c', ash: '#c3b1a6', sulphur: '#f7da36', lava: '#1f5cff', glowstone: '#9fd2ff',
      },
      glow: '#3f84ff',
      day: { zenith: '#80426a', horizon: '#f6bd9c', halo: '#fff0d2', sun: '#ffe6c8', ambient: '#a99ac8' },
      dusk: { zenith: '#36184c', horizon: '#dc5e6e', halo: '#ffb48a', sun: '#ff937e', ambient: '#7a60a8' },
      night: { zenith: '#0a0720', horizon: '#2b2362', halo: '#90a8ff', sun: '#8f94ff', ambient: '#403c80' },
      landing: 0.46,
      motes: '#8fc4ff',
      tufts: '#2a2034',
    },
  ],
  gas: [
    {
      // Butterscotch clouds, celadon grass, rose balloons.
      blocks: {
        grass: '#86cf9c', gasrock: '#3a7f88', stone: '#56698e', wood: '#7c4637', plank: '#c98a5a', leaves: '#c2456b',
        bladder: '#ff93ab', crystal: '#ffe28c', cloud: '#fff1da',
      },
      glow: '#ff9a7c',
      day: { zenith: '#4c9cc2', horizon: '#ffe6b8', halo: '#fffbe6', sun: '#fff0cf', ambient: '#a9b6d8' },
      dusk: { zenith: '#6a3988', horizon: '#ff9d68', halo: '#ffdc94', sun: '#ffa970', ambient: '#9c7cc0' },
      night: { zenith: '#0f1038', horizon: '#5c3f72', halo: '#e0a8c8', sun: '#a498f0', ambient: '#524a90' },
      landing: 0.07,
      motes: '#fff6e0',
      tufts: '#c4f0b4',
      sea: ['#fff0cf', '#e8a65f', '#b4532f'],
    },
    {
      // A cobalt giant with lemon balloons.
      blocks: {
        grass: '#c9e05e', gasrock: '#2c4396', stone: '#4a60b4', wood: '#ece0f6', plank: '#b9a6dc', leaves: '#ff8a3c',
        bladder: '#ffdf52', crystal: '#9ffcff', cloud: '#e2f2ff',
      },
      glow: '#ffd24a',
      day: { zenith: '#173c9e', horizon: '#c4e6ff', halo: '#ffffff', sun: '#fff8e6', ambient: '#98b6f0' },
      dusk: { zenith: '#2a1f7a', horizon: '#ff9fb0', halo: '#ffe0b8', sun: '#ffb49a', ambient: '#8a86dc' },
      night: { zenith: '#050a2c', horizon: '#1f3f8c', halo: '#90c8ff', sun: '#8cacff', ambient: '#3c54a8' },
      landing: 0.42,
      motes: '#eaf6ff',
      tufts: '#eaf88a',
      sea: ['#d6edff', '#4a86dc', '#1c3a9c'],
    },
  ],
}

/** The colours of a planet. Like its name, they follow from its seed. */
export function planetLook(planet: { seed: number; kind: PlanetKind }): Look {
  const looks = LOOKS[planet.kind]
  return looks[planet.seed % looks.length]
}

/** The colour a block has on this planet. */
export function blockColor(look: Look, type: BlockType): string {
  return look.blocks[type] ?? BLOCK_COLORS[type]
}
