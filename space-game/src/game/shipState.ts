import { createShipState } from './flight'

/** Where the ship starts: between the first and second orbits, clear of the sun. */
export const SHIP_START: readonly [number, number, number] = [420, 0, 0]

/**
 * The one and only ship. It is deliberately a module-level mutable object
 * rather than React state: the simulation writes it 60 times a second, and the
 * renderers (Ship, ChaseCamera, GameLoop) only ever read it, so routing it
 * through React would cost a re-render per frame and buy nothing.
 */
export const ship = createShipState()

/** Puts the ship back at the start, level and at rest. */
export function resetShip(): void {
  ship.position.set(...SHIP_START)
  ship.velocity.set(0, 0, 0)
  ship.quaternion.identity()
  ship.bank = 0
}
