import { createShipState } from './flight'

/**
 * The one and only ship. It is deliberately a module-level mutable object
 * rather than React state: the simulation writes it 60 times a second, and the
 * renderers (Ship, ChaseCamera, GameLoop) only ever read it, so routing it
 * through React would cost a re-render per frame and buy nothing.
 */
export const ship = createShipState()
