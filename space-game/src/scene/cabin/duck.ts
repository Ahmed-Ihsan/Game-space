import { ConeGeometry, MeshStandardMaterial, SphereGeometry } from 'three'

/** Shared with the target range, where the ducks are innocent. */
export const DUCK = {
  body: new SphereGeometry(0.2, 18, 12).scale(1, 0.78, 1.25),
  head: new SphereGeometry(0.13, 16, 12).translate(0, 0.21, 0.13),
  beak: new ConeGeometry(0.055, 0.13, 10).rotateX(Math.PI / 2).scale(1.4, 0.6, 1).translate(0, 0.2, 0.29),
  yellow: new MeshStandardMaterial({ color: '#ffd94a', roughness: 0.4 }),
  orange: new MeshStandardMaterial({ color: '#ff8a2a', roughness: 0.5 }),
}
