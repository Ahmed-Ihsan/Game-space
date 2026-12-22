import { useEffect, useState } from 'react'
import { useGameStore } from '../game/store'
import { CREW_ROLE_INFO, ROOMS, type CrewMember } from '../game/shipInterior'
import { takeControl, usePointerLocked } from '../hooks/usePointerLock'
import { isTouchDevice } from '../hooks/useTilt'
import { KeyList } from './MenuPages'
import { TouchWalk } from './TouchWalk'

/** Walking inside the ship: who is on duty, who is near, and the crew panel. */
export function ShipInteriorUI() {
  const crew = useGameStore((state) => state.crew)
  const talkingTo = useGameStore((state) => state.interactNPC)
  const exitShipInterior = useGameStore((state) => state.exitShipInterior)
  const setInteractNPC = useGameStore((state) => state.setInteractNPC)
  const walking = usePointerLocked() || isTouchDevice
  const nearbyId = useNearbyCrew()
  const nearby = crew.find((member) => member.id === nearbyId)
  const selected = crew.find((member) => member.id === talkingTo)

  return (
    <div className="hud">
      {isTouchDevice && !selected && <TouchWalk />}
      <div className="hud-top-left">
        <h2 className="place">Inside the ship</h2>
        <Roster crew={crew} />
      </div>
      <div className="hud-top-right hud-actions">
        <button type="button" className="btn-solid" onClick={exitShipInterior}>Back to flying <kbd>H</kbd></button>
      </div>

      {walking && !selected && <div className="crosshair" />}
      {selected && <CrewPanel member={selected} />}
      {!selected && nearby && (
        <button type="button" className="talk-prompt" onClick={() => setInteractNPC(nearby.id)}>
          <kbd>F</kbd> Talk to {nearby.name}, {CREW_ROLE_INFO[nearby.role].label.toLowerCase()}
        </button>
      )}
      {!selected && !walking && (
        <div className="walk-prompt">
          <button type="button" className="btn-solid" onClick={takeControl}>Walk around</button>
          <KeyList
            keys={[
              [['W A S D'], 'Walk'],
              [['Shift'], 'Run'],
              [['F'], 'Talk to crew'],
            ]}
          />
        </div>
      )}
    </div>
  )
}

function Roster({ crew }: { crew: CrewMember[] }) {
  return (
    <ul className="roster">
      {crew.map((member) => (
        <li key={member.id} data-on={member.assigned}>
          <span className="roster-dot" style={{ background: member.color }} />
          {CREW_ROLE_INFO[member.role].label}
          <span>{member.assigned ? CREW_ROLE_INFO[member.role].bonus : 'off duty'}</span>
        </li>
      ))}
    </ul>
  )
}

function CrewPanel({ member }: { member: CrewMember }) {
  const assignCrew = useGameStore((state) => state.assignCrew)
  const unassignCrew = useGameStore((state) => state.unassignCrew)
  const setInteractNPC = useGameStore((state) => state.setInteractNPC)
  const role = CREW_ROLE_INFO[member.role]
  const close = () => {
    setInteractNPC(null)
    if (!isTouchDevice) takeControl()
  }

  return (
    <section className="crew-panel" aria-label={member.name} style={{ '--role': member.color } as React.CSSProperties}>
      <h2>{member.name}</h2>
      <p>{role.label}, works {member.room === 'bridge' ? 'on' : 'in'} the {ROOMS[member.room].name.toLowerCase()}.</p>
      <p>
        {member.assigned ? 'On duty. The ship has ' : 'Off duty. On duty, the ship gets '}
        <b>{role.bonus}</b>.
      </p>
      <div className="crew-actions">
        <button type="button" className="btn-solid" onClick={() => (member.assigned ? unassignCrew : assignCrew)(member.id)}>
          {member.assigned ? 'Take off duty' : 'Put on duty'}
        </button>
        <button type="button" className="btn-quiet" onClick={close}>Close <kbd>F</kbd></button>
      </div>
    </section>
  )
}

/** The controller publishes who is in reach on `window`; poll it. */
function useNearbyCrew(): string | null {
  const [nearby, setNearby] = useState<string | null>(null)
  useEffect(() => {
    const interval = setInterval(() => {
      const id = (window as unknown as { __interiorNearbyNPC?: string | null }).__interiorNearbyNPC
      setNearby(id ?? null)
    }, 100)
    return () => clearInterval(interval)
  }, [])
  return nearby
}
