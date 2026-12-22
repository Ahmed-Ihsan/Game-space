import { useState, type ReactNode } from 'react'
import { audio } from '../audio/AudioEngine'
import { SHIP_SKINS, loadLeaderboard, loadStats } from '../game/progression'
import type { DetailSetting } from '../game/detail'
import { loadSettings, saveSettings, type GameSettings } from '../game/settings'
import { useGameStore } from '../game/store'
import { isTouchDevice } from '../hooks/useTilt'
import { BackIcon, LockIcon } from './icons'

function Page({ title, onBack, children }: { title: string; onBack: () => void; children: ReactNode }) {
  return (
    <div className="page">
      <button type="button" className="page-back" onClick={onBack}><BackIcon /> Back</button>
      <h2>{title}</h2>
      {children}
    </div>
  )
}

const number = new Intl.NumberFormat('en')

/** Paint picker. The ship behind the menu wears the choice immediately. */
export function HangarPage({ onBack }: { onBack: () => void }) {
  const skinId = useGameStore((state) => state.skinId)
  const setSkin = useGameStore((state) => state.setSkin)
  const [points] = useState(() => loadStats().totalScore)
  const next = SHIP_SKINS.find((skin) => skin.unlockScore > points)

  return (
    <Page title="Hangar" onBack={onBack}>
      <p className="page-lead">
        {next
          ? `${number.format(next.unlockScore - points)} more points unlock ${next.name}. Every finished run adds its score.`
          : 'You have unlocked every paint.'}
      </p>
      <ul className="paints">
        {SHIP_SKINS.map((skin) => {
          const locked = skin.unlockScore > points
          return (
            <li key={skin.id}>
              <button
                type="button"
                className="paint"
                disabled={locked}
                aria-pressed={skin.id === skinId}
                onClick={() => setSkin(skin.id)}
              >
                <span
                  className="paint-swatch"
                  style={{ background: `linear-gradient(115deg, ${skin.hullColor} 58%, ${skin.accentColor} 58%)` }}
                />
                <span className="paint-name">{skin.name}</span>
                <span className="paint-state">
                  {locked ? <><LockIcon /> {number.format(skin.unlockScore)}</> : skin.id === skinId ? 'In use' : ''}
                </span>
              </button>
            </li>
          )
        })}
      </ul>
    </Page>
  )
}

export function RecordsPage({ onBack }: { onBack: () => void }) {
  const [stats] = useState(loadStats)
  const [runs] = useState(loadLeaderboard)

  return (
    <Page title="Records" onBack={onBack}>
      {runs.length === 0 ? (
        <p className="page-lead">No runs yet. Fly solo to set your first score.</p>
      ) : (
        <>
          <dl className="facts">
            <div><dt>Runs</dt><dd>{number.format(stats.gamesPlayed)}</dd></div>
            <div><dt>Total points</dt><dd>{number.format(stats.totalScore)}</dd></div>
            <div><dt>Kills</dt><dd>{number.format(stats.kills)}</dd></div>
            <div><dt>Best streak</dt><dd>{number.format(stats.highestCombo)}</dd></div>
          </dl>
          <table className="runs">
            <thead>
              <tr><th>Best runs</th><th>Points</th><th>Kills</th></tr>
            </thead>
            <tbody>
              {runs.map((run, i) => (
                <tr key={`${run.date}-${i}`}>
                  <td>{new Date(run.date).toLocaleDateString('en', { day: 'numeric', month: 'short', year: 'numeric' })}</td>
                  <td>{number.format(run.score)}</td>
                  <td>{number.format(run.kills)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </Page>
  )
}

export function SettingsPage({ onBack }: { onBack: () => void }) {
  const [settings, setSettings] = useState<GameSettings>(loadSettings)
  const [sound, setSound] = useState(() => audio.isEnabled())

  const update = (patch: Partial<GameSettings>) => {
    const next = { ...settings, ...patch }
    setSettings(next)
    saveSettings(next)
    if (patch.masterVolume !== undefined) audio.setMasterVolume(next.masterVolume)
  }

  return (
    <Page title="Settings" onBack={onBack}>
      <div className="fields">
        <Switch
          label="Sound"
          checked={sound}
          onChange={(on) => {
            audio.setEnabled(on)
            setSound(on)
          }}
        />
        <Slider
          label="Volume"
          min={0} max={100} step={1}
          disabled={!sound}
          value={Math.round(settings.masterVolume * 100)}
          format={(v) => `${v}%`}
          onChange={(v) => update({ masterVolume: v / 100 })}
        />
        {!isTouchDevice && <Slider
          label="Mouse sensitivity"
          min={0.5} max={2} step={0.1}
          value={settings.mouseSensitivity}
          format={(v) => `${v.toFixed(1)}×`}
          onChange={(v) => update({ mouseSensitivity: v })}
        />}
        {!isTouchDevice && <Switch
          label="Invert up and down"
          checked={settings.invertY}
          onChange={(invertY) => update({ invertY })}
        />}
        <label className="field">
          <span>Planet detail</span>
          <select className="select" value={settings.detail} onChange={(event) => update({ detail: event.target.value as DetailSetting })}>
            <option value="auto">Automatic</option>
            <option value="high">High</option>
            <option value="low">Low, for slower devices</option>
          </select>
        </label>
      </div>
    </Page>
  )
}

function Slider({ label, value, format, onChange, ...range }: {
  label: string
  value: number
  min: number
  max: number
  step: number
  disabled?: boolean
  format: (value: number) => string
  onChange: (value: number) => void
}) {
  const fill = ((value - range.min) / (range.max - range.min)) * 100
  return (
    <label className="field field-slider">
      <span>{label}</span>
      <output>{format(value)}</output>
      <input
        type="range"
        {...range}
        value={value}
        style={{ '--fill': `${fill}%` } as React.CSSProperties}
        onChange={(event) => onChange(Number(event.target.value))}
      />
    </label>
  )
}

function Switch({ label, checked, onChange }: {
  label: string
  checked: boolean
  onChange: (checked: boolean) => void
}) {
  return (
    <label className="field">
      <span>{label}</span>
      <input type="checkbox" role="switch" className="switch" checked={checked} onChange={(event) => onChange(event.target.checked)} />
    </label>
  )
}

const TOUCH_CONTROLS: [string, string][] = [
  ['Tilt the phone', 'Steer. The way you hold it at launch is level flight.'],
  ['Hold Thrust', 'Speed up'],
  ['Hold Brake', 'Slow down'],
  ['Tap Boost', 'Jump ahead, for some energy'],
  ['Tap Fire', 'Shoot, for some energy'],
  ['Tap the small map', 'See the whole system'],
  ['Tap Menu', 'Walk around the ship, open your bases, or change the view'],
  ['On foot, use the stick', 'Walk. Drag anywhere else to look around.'],
]

const CONTROLS: { title: string; keys: [string[], string][] }[] = [
  {
    title: 'Flying',
    keys: [
      [['Mouse'], 'Steer'],
      [['W', 'Space'], 'Thrust'],
      [['S'], 'Brake'],
      [['Q', 'E'], 'Roll'],
      [['Click', 'F'], 'Fire'],
      [['Shift'], 'Boost'],
      [['L'], 'Land on a planet'],
      [['V'], 'Cockpit view'],
      [['M', 'Tab'], 'Map'],
      [['B'], 'Bases'],
      [['H'], 'Walk inside the ship'],
      [['Esc'], 'Pause'],
    ],
  },
  {
    title: 'On a planet',
    keys: [
      [['W A S D'], 'Walk'],
      [['Space'], 'Jump, or twice to fly'],
      [['Shift'], 'Sprint'],
      [['Ctrl'], 'Crouch'],
      [['Click'], 'Break a block'],
      [['Right click'], 'Place a block'],
      [['1 to 9'], 'Choose a block'],
      [['L'], 'Launch'],
    ],
  },
]

export function ControlsPage({ onBack }: { onBack: () => void }) {
  return (
    <Page title="Controls" onBack={onBack}>
      {isTouchDevice ? (
        <dl className="touch-controls">
          {TOUCH_CONTROLS.map(([gesture, action]) => (
            <div key={gesture}><dt>{gesture}</dt><dd>{action}</dd></div>
          ))}
        </dl>
      ) : (
      <div className="controls">
        {CONTROLS.map((group) => (
          <section key={group.title}>
            <h3>{group.title}</h3>
            <KeyList keys={group.keys} />
          </section>
        ))}
      </div>
      )}
    </Page>
  )
}

export function KeyList({ keys }: { keys: [string[], string][] }) {
  return (
    <dl className="keys">
      {keys.map(([caps, action]) => (
        <div key={action}>
          <dt>{caps.map((cap) => <kbd key={cap}>{cap}</kbd>)}</dt>
          <dd>{action}</dd>
        </div>
      ))}
    </dl>
  )
}
