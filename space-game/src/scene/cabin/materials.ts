import { CanvasTexture, DoubleSide, MeshBasicMaterial, MeshLambertMaterial, MeshStandardMaterial, RepeatWrapping, SRGBColorSpace } from 'three'
import { createRng } from '../../game/rng'

/** Cabin colours. Yellow means "you can use this", and the only red thing is the button. */
export const COLOR = {
  shell: '#e4e0f0',
  shade: '#b7aed2',
  floor: '#5a4c8f',
  padding: '#93487c',
  dark: '#1b1540',
  use: '#ffc53d',
  orb: '#5cf0e4',
  flare: '#ff4d5e',
  warm: '#ffe9c9',
} as const

/** Flecked like carpet. UVs of a flat shape are metres, so this repeats every two. */
function carpetTexture(): CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 256
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, 256, 256)
  const rng = createRng(12)
  for (let i = 0; i < 9000; i += 1) {
    ctx.fillStyle = rng() < 0.5 ? 'rgb(0 0 0 / 0.16)' : 'rgb(255 255 255 / 0.9)'
    ctx.fillRect(rng() * 256, rng() * 256, 1.6, 1.6)
  }
  const texture = new CanvasTexture(canvas)
  texture.wrapS = texture.wrapT = RepeatWrapping
  texture.repeat.set(0.5, 0.5)
  texture.anisotropy = 8
  texture.colorSpace = SRGBColorSpace
  return texture
}

const standard = (color: string, roughness: number, extra = {}) => new MeshStandardMaterial({ color, roughness, shadowSide: DoubleSide, ...extra })
/** For what fills the screen. It has no shine, and every lamp aboard costs it far less. */
const matte = (color: string, extra = {}) => new MeshLambertMaterial({ color, shadowSide: DoubleSide, ...extra })
const glow = (color: string) => new MeshBasicMaterial({ color, toneMapped: false })

/** Shared by everything aboard, so a room is a handful of materials. */
export const MAT = {
  shell: matte(COLOR.shell, { side: DoubleSide }),
  shade: matte(COLOR.shade),
  floor: matte('#ffffff', { side: DoubleSide }),
  padding: matte(COLOR.padding),
  dark: standard(COLOR.dark, 0.45),
  use: standard(COLOR.use, 0.42, { emissive: COLOR.use, emissiveIntensity: 0.18 }),
  useGlow: glow(COLOR.use),
  orbGlow: glow(COLOR.orb),
  warmGlow: glow(COLOR.warm),
  leaf: standard('#3f9c74', 0.7, { side: DoubleSide }),
  glass: new MeshStandardMaterial({ color: '#cfe6ff', roughness: 0.05, transparent: true, opacity: 0.025, depthWrite: false, side: DoubleSide }),
}

let carpetReady = false
/** The carpet is painted on the first visit: module code also runs where there is no canvas. */
export function layCarpet(): void {
  if (carpetReady) return
  carpetReady = true
  MAT.floor.map = carpetTexture()
  MAT.floor.color.set(COLOR.floor)
  MAT.floor.needsUpdate = true
}

/** The render layer that holds everything solid in the hull. */
export const WALLS = 1
