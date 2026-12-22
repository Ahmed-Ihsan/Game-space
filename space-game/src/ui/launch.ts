import { useGameStore } from '../game/store'
import { setBaseMenuOpen, setMapOpen } from '../hooks/useInput'
import { enableTilt, isTouchDevice } from '../hooks/useTilt'

/** Starts a solo game from any menu. */
export function launchSolo(): void {
  if (isTouchDevice) void enableTilt()
  setMapOpen(false)
  setBaseMenuOpen(false)
  useGameStore.getState().startGame()
}
