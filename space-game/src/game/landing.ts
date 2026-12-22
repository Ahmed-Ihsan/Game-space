/**
 * Whether an L key press should ask to land. L also launches off a surface, so
 * the press that launches (or its auto-repeat) must not land the ship again.
 */
export function isLandingPress(press: {
  repeat: boolean
  onSurface: boolean
  inInterior: boolean
}): boolean {
  return !press.repeat && !press.onSurface && !press.inInterior
}
