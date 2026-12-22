import { useRef } from 'react'
import { setMapOpen } from '../hooks/useInput'
import { useCanvasMap } from './useCanvasMap'

/** The solar system from above, in the corner. Opens the full map. */
export function Minimap() {
  const canvas = useRef<HTMLCanvasElement>(null)
  useCanvasMap(canvas, false)

  return (
    <button type="button" className="minimap" aria-label="Open map" onClick={() => setMapOpen(true)}>
      <canvas ref={canvas} />
      <kbd>M</kbd>
    </button>
  )
}
