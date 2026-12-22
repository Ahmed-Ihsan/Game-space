import { useEffect } from 'react'
import { normalizePointer } from '../game/pointer'
import { input } from '../hooks/useInput'
import { enableTilt, useTilt } from '../hooks/useTilt'

/**
 * Touch buttons. Steering is by tilt, or by dragging where the browser refuses
 * motion access. All of it writes to the shared `input` object.
 */
export function MobileControls() {
  const denied = useTilt()

  // Pausing removes the buttons from under the thumbs, so no release arrives.
  useEffect(() => () => {
    input.thrust = false
    input.brake = false
    level()
  }, [])

  return (
    <>
      {denied && (
        <>
          <div className="drag-steer" onPointerMove={steer} onPointerUp={level} onPointerCancel={level} />
          <div className="tilt-denied" role="status">
            <p>This browser blocks tilt. Drag to steer.</p>
            <button type="button" className="btn-quiet" onClick={() => void enableTilt()}>Ask again</button>
          </div>
        </>
      )}
      <div className="pad pad-left">
        <HoldButton name="brake" label="Brake" />
        <HoldButton name="thrust" label="Thrust" />
      </div>
      <div className="pad pad-right">
        <TapButton name="boost" label="Boost" />
        <TapButton name="fire" label="Fire" />
      </div>
    </>
  )
}

function steer({ clientX, clientY }: React.PointerEvent) {
  input.pointer = normalizePointer(clientX, clientY, window.innerWidth, window.innerHeight)
}

function level() {
  input.pointer = { x: 0, y: 0 }
}

function HoldButton({ name, label }: { name: 'brake' | 'thrust'; label: string }) {
  const set = (held: boolean) => () => { input[name] = held }
  return (
    <button
      type="button"
      className={`pad-button pad-${name}`}
      onPointerDown={set(true)}
      onPointerUp={set(false)}
      onPointerLeave={set(false)}
      onPointerCancel={set(false)}
      onContextMenu={(event) => event.preventDefault()}
    >
      {label}
    </button>
  )
}

function TapButton({ name, label }: { name: 'boost' | 'fire'; label: string }) {
  return (
    <button type="button" className={`pad-button pad-${name}`} onPointerDown={() => { input[name] = true }}>
      {label}
    </button>
  )
}
