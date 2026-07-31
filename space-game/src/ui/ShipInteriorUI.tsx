import { useState, useEffect } from 'react'
import { useGameStore } from '../game/store'
import { CREW_ROLE_INFO, ROOMS } from '../game/shipInterior'

/**
 * HUD overlay for ship interior mode.
 * Shows: current room name, interaction prompt, crew panel when talking to an NPC,
 * and a controls hint.
 */
export function ShipInteriorUI() {
  const interactNPC = useGameStore((state) => state.interactNPC)
  const crew = useGameStore((state) => state.crew)
  const assignCrew = useGameStore((state) => state.assignCrew)
  const unassignCrew = useGameStore((state) => state.unassignCrew)
  const setInteractNPC = useGameStore((state) => state.setInteractNPC)

  const selectedCrew = crew.find((c) => c.id === interactNPC) ?? null
  const selectedRoom = selectedCrew ? ROOMS[selectedCrew.room] : null

  // Track whether the player is near an NPC (for the "Press F" prompt).
  // The controller updates `interactNPC` only when F is pressed, but we
  // also want to show a prompt when just standing near. We poll the
  // controller's nearby state via a lightweight interval.
  const [nearbyNPCId, setNearbyNPCId] = useState<string | null>(null)
  useEffect(() => {
    const interval = setInterval(() => {
      // Read from a shared variable set by the controller.
      // Since the controller uses a ref, we expose it via window for the UI.
      const nearby = (window as unknown as Record<string, unknown>).__interiorNearbyNPC as string | null ?? null
      setNearbyNPCId(nearby)
    }, 100)
    return () => clearInterval(interval)
  }, [])

  const nearbyCrew = crew.find((c) => c.id === nearbyNPCId) ?? null

  return (
    <div className="ship-interior-hud">
      {/* Top bar: title + exit hint */}
      <div className="interior-topbar">
        <span className="interior-title">Ship Interior</span>
        <span className="interior-exit-hint">
          Press <kbd>H</kbd> or <kbd>Esc</kbd> to return to space
        </span>
      </div>

      {/* Crew summary — active bonuses */}
      <div className="interior-crew-summary">
        <span className="interior-summary-label">Active Crew</span>
        <div className="interior-bonus-list">
          {crew.filter((c) => c.assigned).length === 0 && (
            <span className="interior-no-bonus">No crew assigned — walk to an NPC and press F</span>
          )}
          {crew.filter((c) => c.assigned).map((c) => (
            <span key={c.id} className="interior-bonus-chip" style={{ borderColor: c.color }}>
              <span className="interior-bonus-dot" style={{ background: c.color }} />
              {CREW_ROLE_INFO[c.role].label}: {CREW_ROLE_INFO[c.role].bonus}
            </span>
          ))}
        </div>
      </div>

      {/* "Press F to talk" prompt when near an NPC but panel not open */}
      {nearbyCrew && !selectedCrew && (
        <div className="interior-interact-prompt">
          <span className="interior-prompt-name" style={{ color: nearbyCrew.color }}>
            {nearbyCrew.name}
          </span>
          <span className="interior-prompt-role">{CREW_ROLE_INFO[nearbyCrew.role].label}</span>
          <span className="interior-prompt-key">Press <kbd>F</kbd> to talk</span>
        </div>
      )}

      {/* Crew interaction panel */}
      {selectedCrew && selectedRoom && (
        <div className="crew-panel">
          <div className="crew-panel-header">
            <div>
              <h3 className="crew-panel-name">{selectedCrew.name}</h3>
              <span className="crew-panel-role" style={{ color: selectedCrew.color }}>
                {CREW_ROLE_INFO[selectedCrew.role].label}
              </span>
            </div>
            <button className="crew-panel-close" onClick={() => setInteractNPC(null)}>✕</button>
          </div>

          <div className="crew-panel-body">
            <div className="crew-panel-info">
              <span className="crew-info-label">Station</span>
              <span className="crew-info-value">{selectedRoom.name}</span>
            </div>
            <div className="crew-panel-info">
              <span className="crew-info-label">Bonus</span>
              <span className="crew-info-value" style={{ color: selectedCrew.color }}>
                {CREW_ROLE_INFO[selectedCrew.role].bonus}
              </span>
            </div>
            <div className="crew-panel-info">
              <span className="crew-info-label">Status</span>
              <span className={`crew-info-value ${selectedCrew.assigned ? 'assigned' : 'unassigned'}`}>
                {selectedCrew.assigned ? 'On Duty' : 'Off Duty'}
              </span>
            </div>
          </div>

          <button
            className={`crew-panel-action ${selectedCrew.assigned ? 'unassign' : 'assign'}`}
            onClick={() => {
              if (selectedCrew.assigned) {
                unassignCrew(selectedCrew.id)
              } else {
                assignCrew(selectedCrew.id)
              }
            }}
          >
            {selectedCrew.assigned ? '▼ Unassign from Duty' : '▲ Assign to Duty'}
          </button>
        </div>
      )}

      {/* Controls hint */}
      <div className="interior-controls-hint">
        <span><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> move</span>
        <span><kbd>Shift</kbd> sprint</span>
        <span><kbd>F</kbd> talk to crew</span>
        <span><kbd>Click</kbd> look around</span>
      </div>
    </div>
  )
}
