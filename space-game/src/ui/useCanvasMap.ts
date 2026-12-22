import { useEffect, type RefObject } from 'react'
import { ship } from '../game/shipState'
import { useGameStore } from '../game/store'
import { drawSystemMap } from '../game/systemMap'

/** Below this many pixels, planet names run into each other. */
const MIN_LABELLED_SIZE = 420

/** Redraws the system map into a square canvas every frame, at screen sharpness. */
export function useCanvasMap(ref: RefObject<HTMLCanvasElement | null>, labels: boolean): void {
  useEffect(() => {
    let raf = 0
    const draw = () => {
      raf = requestAnimationFrame(draw)
      const canvas = ref.current
      const ctx = canvas?.getContext('2d')
      if (!canvas || !ctx) return
      const size = canvas.clientWidth
      const pixels = Math.round(size * window.devicePixelRatio)
      if (canvas.width !== pixels) canvas.width = canvas.height = pixels
      ctx.setTransform(pixels / size, 0, 0, pixels / size, 0, 0)
      drawSystemMap(ctx, size, { ship, ...useGameStore.getState() }, { labels: labels && size >= MIN_LABELLED_SIZE })
    }
    raf = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(raf)
  }, [ref, labels])
}
