import { useEffect, useRef } from 'react'
import { stickAxes } from '../game/pointer'
import { stopWalking, walkInput } from '../hooks/walkInput'

const STICK_RADIUS = 52
/** Radians per pixel: a swipe across a phone turns about half way round. */
const LOOK_SPEED = 0.008

/** On foot by touch: a stick under the left thumb, and drag anywhere to look. */
export function TouchWalk({ blocks = false, stick = true }: { blocks?: boolean; stick?: boolean }) {
  const last = useRef<{ id: number; x: number; y: number } | null>(null)
  // Leaving the screen takes the controls from under the thumbs.
  useEffect(() => stopWalking, [])

  const endLook = (event: React.PointerEvent) => {
    if (last.current?.id === event.pointerId) last.current = null
  }

  return (
    <>
      <div
        className="touch-look"
        onPointerDown={(event) => { last.current ??= { id: event.pointerId, x: event.clientX, y: event.clientY } }}
        onPointerMove={({ pointerId, clientX, clientY }) => {
          const from = last.current
          if (from?.id !== pointerId) return
          walkInput.left -= (clientX - from.x) * LOOK_SPEED
          walkInput.up -= (clientY - from.y) * LOOK_SPEED
          last.current = { id: pointerId, x: clientX, y: clientY }
        }}
        onPointerUp={endLook}
        onPointerCancel={endLook}
      />
      {stick && <Stick />}
      {blocks && (
        <div className="walk-pad">
          <button type="button" className="pad-button" onPointerDown={() => { walkInput.place = true }}>Place</button>
          <button type="button" className="pad-button pad-dig" onPointerDown={() => { walkInput.dig = true }}>Break</button>
          <button
            type="button"
            className="pad-button"
            onPointerDown={() => { walkInput.jump = true }}
            onPointerUp={() => { walkInput.jump = false }}
            onPointerLeave={() => { walkInput.jump = false }}
            onPointerCancel={() => { walkInput.jump = false }}
          >
            Jump
          </button>
        </div>
      )}
    </>
  )
}

function Stick() {
  const knob = useRef<HTMLSpanElement>(null)

  const move = (event: React.PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect()
    const dx = event.clientX - (box.left + box.width / 2)
    const dy = event.clientY - (box.top + box.height / 2)
    const { x, y } = stickAxes(dx, dy, STICK_RADIUS)
    walkInput.strafe = x
    walkInput.forward = y
    const pull = Math.min(1, STICK_RADIUS / (Math.hypot(dx, dy) || 1))
    knob.current!.style.translate = `${dx * pull}px ${dy * pull}px`
  }
  const release = () => {
    walkInput.strafe = 0
    walkInput.forward = 0
    knob.current!.style.translate = '0 0'
  }

  return (
    <div
      className="stick"
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture(event.pointerId)
        move(event)
      }}
      onPointerMove={(event) => { if (event.currentTarget.hasPointerCapture(event.pointerId)) move(event) }}
      onPointerUp={release}
      onPointerCancel={release}
    >
      <span ref={knob} />
    </div>
  )
}
