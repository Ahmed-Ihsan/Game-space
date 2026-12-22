/** True while the player types into a field, so letters are not game shortcuts. */
export function isTextEntry(target: EventTarget | null): boolean {
  return target instanceof HTMLInputElement && target.type === 'text'
}
