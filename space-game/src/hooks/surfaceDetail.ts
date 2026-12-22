import { firstDetail, type DetailSetting } from '../game/detail'
import { loadSettings } from '../game/settings'
import { isTouchDevice } from './useTilt'

/** What was found to run smoothly, so the next landing starts there. */
let found: { setting: DetailSetting; level: number } | null = null

/** The detail level to land with: what worked last time, or a guess. */
export function surfaceDetail(): number {
  const { detail } = loadSettings()
  if (found?.setting === detail) return found.level
  const { hardwareConcurrency: cores, deviceMemory: memory } = navigator as Navigator & { deviceMemory?: number }
  return firstDetail(detail, { cores, memory, touch: isTouchDevice })
}

surfaceDetail.remember = (level: number) => {
  found = { setting: loadSettings().detail, level }
}
