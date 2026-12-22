import { useMemo } from 'react'
import { useGameStore } from '../game/store'
import { DRILLS, type Medal } from '../game/cabin/drills'
import { useCabin, type DrillRun } from '../game/cabin/store'
import { CREW_ROLE_INFO, ROOM_NAMES, type CrewMember } from '../game/shipInterior'
import { drillKeys } from '../hooks/drillKeys'
import { takeControl, usePointerLocked } from '../hooks/usePointerLock'
import { isTouchDevice } from '../hooks/useTilt'
import { BAND_COLORS } from '../scene/cabin/bands'
import { act, operate } from '../scene/cabin/operate'
import { KeyList } from './MenuPages'
import { TouchWalk } from './TouchWalk'

/** Aboard the ship: what can be used, what was said, the crew and the drills. */
export function ShipInteriorUI() {
  const crew = useGameStore((state) => state.crew)
  const talkingTo = useGameStore((state) => state.interactNPC)
  const exitShipInterior = useGameStore((state) => state.exitShipInterior)
  const drill = useCabin((state) => state.drill)
  const resting = useCabin((state) => state.resting)
  const inControl = usePointerLocked() || isTouchDevice
  const selected = crew.find((member) => member.id === talkingTo)

  return (
    <div className="hud cabin">
      {isTouchDevice && !selected && <TouchWalk stick={!drill || (drill.phase === 'playing' && HOW[drill.id].stick === true)} />}
      {!drill && (
        <>
          <div className="hud-top-left">
            <h2 className="place">Inside the ship</h2>
            <OnDuty crew={crew} />
          </div>
          <div className="hud-top-right hud-actions">
            <button type="button" className="btn-solid" onClick={exitShipInterior}>Back to flying <kbd>H</kbd></button>
          </div>
        </>
      )}

      {inControl && !selected && !resting && (!drill || (drill.phase === 'playing' && drill.id !== 'docking')) && <div className="crosshair" />}
      {selected && <CrewPanel member={selected} />}
      {drill && <DrillScreen drill={drill} inControl={inControl} />}
      {!drill && !selected && (inControl ? <Prompt /> : <WalkPrompt />)}
      {!selected && !drill && <Line />}
    </div>
  )
}

/** What F, or a tap, would do right here. */
function Prompt() {
  const nearby = useCabin((state) => state.nearby)
  const resting = useCabin((state) => state.resting)
  const setResting = useCabin((state) => state.setResting)
  if (resting) return <button type="button" className="talk-prompt" onClick={() => setResting(false)}><kbd>F</kbd> Get up</button>
  if (!nearby) return null
  return <button type="button" className="talk-prompt" onClick={() => operate(nearby.id)}><kbd>F</kbd> {nearby.prompt}</button>
}

function WalkPrompt() {
  return (
    <div className="walk-prompt">
      <button type="button" className="btn-solid" onClick={takeControl}>Walk around</button>
      <p>Anything yellow can be used.</p>
      <KeyList
        keys={[
          [['W A S D'], 'Walk'],
          [['Shift'], 'Run'],
          [['F'], 'Use, or talk'],
        ]}
      />
    </div>
  )
}

/** The latest thing said aboard, like a subtitle. */
function Line() {
  const line = useCabin((state) => state.line)
  return (
    <div className="said" role="status">
      {line && <p key={line.id}>{line.by && <b>{line.by}</b>}<span>{line.text}</span></p>}
    </div>
  )
}

function OnDuty({ crew }: { crew: CrewMember[] }) {
  const working = crew.filter((member) => member.assigned)
  if (working.length === 0) return <p className="place-detail">Nobody is on duty. Talk to the crew.</p>
  return (
    <ul className="roster">
      {working.map((member) => (
        <li key={member.id} data-on>
          <span className="roster-dot" style={{ background: member.color }} />
          {CREW_ROLE_INFO[member.role].label}
          <span>{CREW_ROLE_INFO[member.role].bonus}</span>
        </li>
      ))}
    </ul>
  )
}

function CrewPanel({ member }: { member: CrewMember }) {
  const assignCrew = useGameStore((state) => state.assignCrew)
  const unassignCrew = useGameStore((state) => state.unassignCrew)
  const setInteractNPC = useGameStore((state) => state.setInteractNPC)
  const line = useCabin((state) => state.line)
  const chat = useCabin((state) => state.chat)
  const role = CREW_ROLE_INFO[member.role]
  const close = () => {
    setInteractNPC(null)
    if (!isTouchDevice) takeControl()
  }

  return (
    <section className="crew-panel" aria-label={member.name} style={{ '--role': member.color } as React.CSSProperties}>
      <h2>{member.name}</h2>
      <p>{role.label}, works {member.room === 'bridge' ? 'on' : 'in'} the {ROOM_NAMES[member.room].toLowerCase()}.</p>
      {line?.by === member.name && <blockquote key={line.id} role="status">{line.text}</blockquote>}
      <p>
        {member.assigned ? 'On duty. The ship has ' : 'Off duty. On duty, the ship gets '}
        <b>{role.bonus}</b>.
      </p>
      <div className="crew-actions">
        <button type="button" className="btn-solid" onClick={() => (member.assigned ? unassignCrew : assignCrew)(member.id)}>
          {member.assigned ? 'Take off duty' : 'Put on duty'}
        </button>
        <button type="button" className="btn-quiet" onClick={() => chat(member.id, member.name)}>Chat</button>
        <button type="button" className="btn-quiet" onClick={close}>Close <kbd>F</kbd></button>
      </div>
    </section>
  )
}

// ── Drills ──

const MEDALS = ['No medal', 'Bronze', 'Silver', 'Gold'] as const
const UNITS = { range: 'points', hoops: 'points', reactor: 'rounds', docking: 'points' } as const
const HOW: Record<DrillRun['id'], { keys: [string[], string][]; touch: string; action?: string; stick?: boolean }> = {
  range: { keys: [[['Mouse'], 'Aim'], [['Click'], 'Shoot']], touch: 'Drag to aim.', action: 'Shoot' },
  hoops: { keys: [[['Mouse'], 'Aim'], [['Click'], 'Throw'], [['W A S D'], 'Move']], touch: 'Drag to aim, and move with the stick.', action: 'Throw', stick: true },
  reactor: { keys: [[['1', '4'], 'Top band to bottom band'], [['Click'], 'The band you aim at']], touch: 'Tap the bands below.' },
  docking: { keys: [[['W A S D'], 'Thrusters']], touch: 'Fly with the stick.', stick: true },
}

function DrillScreen({ drill, inControl }: { drill: DrillRun; inControl: boolean }) {
  const best = useCabin((state) => state.bests[drill.id])
  const leaveDrill = useCabin((state) => state.leaveDrill)
  const { name, rules, marks } = DRILLS[drill.id]
  const { keys, touch, action } = HOW[drill.id]
  // Starting from a button takes the mouse too, which a click on the scene has already done.
  const start = () => {
    if (!isTouchDevice && !inControl) takeControl()
    act()
  }

  if (drill.phase === 'playing') {
    return (
      <>
        <div className="drill-score">
          <p><b>{drill.score}</b> {UNITS[drill.id]}</p>
          {drill.timeLeft !== null && <p className="drill-time" data-low={drill.timeLeft <= 5}>{drill.timeLeft} s</p>}
          <p className="drill-note" role="status">{drill.note}</p>
        </div>
        {drill.id === 'docking' && <div className="dock-sight" />}
        {drill.id === 'reactor' && <Bands />}
        {isTouchDevice && action && <button type="button" className="pad-button drill-act" onPointerDown={act}>{action}</button>}
        {inControl
          ? isTouchDevice && <button type="button" className="btn-quiet drill-stop" onClick={leaveDrill}>Stop</button>
          : (
            <div className="walk-prompt">
              <button type="button" className="btn-solid" onClick={takeControl}>Carry on</button>
              <button type="button" className="btn-quiet" onClick={leaveDrill}>Stop training</button>
            </div>
          )}
      </>
    )
  }

  const over = drill.phase === 'over'
  const next = marks.find((mark) => mark > drill.score)
  return (
    <section className="drill-card" aria-label={name}>
      <h2>{name}</h2>
      {over ? (
        <>
          <p className="drill-result"><b>{drill.score}</b> {UNITS[drill.id]}</p>
          <p>
            {drill.medal > 0 ? `${MEDALS[drill.medal]} medal. ` : ''}
            {drill.record ? 'That is your best yet. ' : `Your best is ${best}. `}
            {next !== undefined && `${MEDALS[drill.medal + 1]} is at ${next}.`}
          </p>
        </>
      ) : (
        <>
          <p>{rules}</p>
          {isTouchDevice ? <p>{touch}</p> : <KeyList keys={keys} />}
        </>
      )}
      <Medals marks={marks} earned={over ? drill.medal : 0} best={best} />
      <div className="crew-actions">
        <button type="button" className="btn-solid" onClick={start}>
          {over ? 'Go again' : 'Start'} {!isTouchDevice && <kbd>{inControl ? 'Click' : 'Space'}</kbd>}
        </button>
        <button type="button" className="btn-quiet" onClick={leaveDrill}>Leave <kbd>H</kbd></button>
      </div>
    </section>
  )
}

/** The three marks. A medal is filled in once the best score has reached it. */
function Medals({ marks, earned, best }: { marks: readonly number[]; earned: Medal; best: number }) {
  return (
    <ul className="medals">
      {marks.map((mark, i) => (
        <li key={mark} data-medal={i + 1} data-won={best >= mark} data-new={earned === i + 1}>
          <span className="medal" />
          <span>{MEDALS[i + 1]}</span>
          <b>{mark}</b>
        </li>
      ))}
    </ul>
  )
}

/** The reactor's bands as keys: top to bottom there, left to right here. */
function Bands() {
  const labels = useMemo(() => ['Top band', 'Second band', 'Third band', 'Bottom band'], [])
  return (
    <div className="bands">
      {BAND_COLORS.map((color, i) => (
        <button key={color} type="button" aria-label={labels[i]} style={{ background: color }} onPointerDown={() => { drillKeys.band = i }}>{i + 1}</button>
      ))}
    </div>
  )
}
