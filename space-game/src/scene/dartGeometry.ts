import { ConeGeometry } from 'three'

/** A cone whose tip points along -Z, the way every ship in the game flies. */
export function dartGeometry(radius: number, length: number, segments: number): ConeGeometry {
  const geometry = new ConeGeometry(radius, length, segments)
  geometry.rotateX(-Math.PI / 2)
  return geometry
}
