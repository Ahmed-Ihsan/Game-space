import { useEffect, useRef, useState } from 'react'
import { PLANET_COLORS } from '../game/systemMap'
import { isMapOpen, setMapOpen, subscribeMap } from '../hooks/useInput'
import { CloseIcon } from './icons'
import { useCanvasMap } from './useCanvasMap'

/** Full-screen map. The ship keeps flying while it is open. */
export function FullMap() {
  const [open, setOpen] = useState(isMapOpen)
  useEffect(() => subscribeMap(setOpen), [])
  return open ? <MapScreen /> : null
}

function MapScreen() {
  const canvas = useRef<HTMLCanvasElement>(null)
  useCanvasMap(canvas, true)

  return (
    <div className="map-screen" role="dialog" aria-label="Map">
      <canvas ref={canvas} className="map-canvas" />
      <aside className="map-key">
        <h2>Map</h2>
        <ul>
          <li><span className="mark mark-ship" />Your ship</li>
          <li><span className="mark mark-enemy" />Enemy</li>
          <li><span className="mark mark-orb" />Orb</li>
          <li><span className="mark" style={{ background: PLANET_COLORS.ice }} />Ice planet</li>
          <li><span className="mark" style={{ background: PLANET_COLORS.gas }} />Gas planet</li>
          <li><span className="mark" style={{ background: PLANET_COLORS.lava }} />Lava planet</li>
          <li><span className="mark" style={{ background: PLANET_COLORS.rocky }} />Rocky planet</li>
          <li><span className="mark mark-shielded" />Shielded</li>
          <li><span className="mark mark-boss" />Boss</li>
        </ul>
      </aside>
      <button type="button" className="btn-quiet map-close" onClick={() => setMapOpen(false)}>
        <CloseIcon /> Close <kbd>M</kbd>
      </button>
    </div>
  )
}
