/**
 * Keeps `value` within a box of `size` centred on `center` by teleporting it a
 * whole box width at a time. Dust particles use this to stay around the ship
 * while still streaming past it, which is what conveys speed.
 */
export function wrapAround(value: number, center: number, size: number): number {
  if (size <= 0) return value
  const half = size / 2
  const offset = value - center + half
  // Floored modulo, so negative offsets wrap the same way positive ones do.
  const wrapped = ((offset % size) + size) % size
  return center + wrapped - half
}
