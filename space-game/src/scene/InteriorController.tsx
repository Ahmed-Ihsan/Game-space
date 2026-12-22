import { useRef, useEffect } from 'react'
import type { ElementRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { PointerLockControls } from '@react-three/drei'
import { Vector3 } from 'three'
import { useGameStore } from '../game/store'
import { isTextEntry } from '../hooks/isTextEntry'
import { isTouchDevice } from '../hooks/useTilt'
import { walkInput } from '../hooks/walkInput'
import { turnView, walkDirection } from '../game/walk'
import { ROOMS, CORRIDOR, INTERIOR_SPAWN, INTERACT_RANGE, type CrewMember } from '../game/shipInterior'

const PLAYER_HEIGHT = 1.7
const PLAYER_RADIUS = 0.35
const MOVE_SPEED = 4.5
const SPRINT_SPEED = 7

/** Matches nothing. By default drei locks the mouse on any click, buttons included. */
const LOCK_ONLY_FROM_HERE = '#none'

/**
 * First-person controller for walking inside the ship.
 * WASD to move, mouse to look, F to interact with nearby NPCs,
 * H or Escape to exit back to space.
 *
 * Wall collision uses simple AABB checks against room bounds —
 * the player can only be inside rooms or the corridor, not walls.
 */
export function InteriorController({ crew }: { crew: CrewMember[] }) {
  const controls = useRef<ElementRef<typeof PointerLockControls>>(null)
  const { camera, gl } = useThree()
  const exitShipInterior = useGameStore((state) => state.exitShipInterior)
  const setInteractNPC = useGameStore((state) => state.setInteractNPC)
  const interactNPC = useGameStore((state) => state.interactNPC)

  const playerPos = useRef(new Vector3(INTERIOR_SPAWN[0], INTERIOR_SPAWN[1], INTERIOR_SPAWN[2]))
  const velocity = useRef(new Vector3())
  const keys = useRef<Record<string, boolean>>({})
  const nearbyNPC = useRef<string | null>(null)

  // Set initial camera position and look toward the bridge.
  useEffect(() => {
    camera.position.copy(playerPos.current)
    camera.rotation.set(0, 0, 0)
  }, [camera])

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (isTextEntry(e.target)) return
      keys.current[e.code] = true
      if (e.code === 'KeyH' || e.code === 'Escape') {
        e.preventDefault()
        exitShipInterior()
      } else if (e.code === 'KeyF') {
        // Interact with the nearest NPC.
        if (nearbyNPC.current) {
          if (interactNPC === nearbyNPC.current) {
            setInteractNPC(null)
          } else {
            setInteractNPC(nearbyNPC.current)
            // Free the cursor, or the panel's buttons cannot be clicked.
            document.exitPointerLock()
          }
        }
      }
    }
    const onKeyUp = (e: KeyboardEvent) => {
      keys.current[e.code] = false
    }
    const onClick = () => {
      controls.current?.lock()
    }
    const onContextMenu = (e: Event) => e.preventDefault()

    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    gl.domElement.addEventListener('click', onClick)
    gl.domElement.addEventListener('contextmenu', onContextMenu)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
      gl.domElement.removeEventListener('click', onClick)
      gl.domElement.removeEventListener('contextmenu', onContextMenu)
    }
  }, [gl, exitShipInterior, setInteractNPC, interactNPC])

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.1)
    const active = isTouchDevice || controls.current?.isLocked

    // --- Movement input — only when pointer is locked, or by touch ---
    if (active) {
      turnView(camera.quaternion, walkInput.left, walkInput.up)
      walkInput.left = walkInput.up = 0
      const fwd = (keys.current['KeyW'] ? 1 : 0) - (keys.current['KeyS'] ? 1 : 0) + walkInput.forward
      const strafe = (keys.current['KeyD'] ? 1 : 0) - (keys.current['KeyA'] ? 1 : 0) + walkInput.strafe
      const sprint = keys.current['ShiftLeft'] || keys.current['ShiftRight']

      const speed = (sprint ? SPRINT_SPEED : MOVE_SPEED) * Math.min(1, Math.hypot(fwd, strafe))

      const dir = walkDirection(camera.quaternion, fwd, strafe)

      velocity.current.x = dir.x * speed
      velocity.current.z = dir.z * speed

      // Apply movement with wall collision — try each axis independently.
      const newPos = playerPos.current.clone()
      // X axis.
      newPos.x += velocity.current.x * dt
      if (!isInsideWalkable(newPos.x, newPos.z)) newPos.x = playerPos.current.x
      // Z axis.
      newPos.z += velocity.current.z * dt
      if (!isInsideWalkable(newPos.x, newPos.z)) newPos.z = playerPos.current.z

      // Fixed eye height (no jumping/gravity in the ship).
      newPos.y = PLAYER_HEIGHT

      playerPos.current.copy(newPos)
      camera.position.copy(newPos)
    }

    // --- NPC proximity check — always runs, even without pointer lock ---
    let nearest: string | null = null
    let nearestDist = INTERACT_RANGE
    for (const member of crew) {
      const dx = playerPos.current.x - member.stationPosition[0]
      const dz = playerPos.current.z - member.stationPosition[2]
      const dist = Math.sqrt(dx * dx + dz * dz)
      if (dist < nearestDist) {
        nearestDist = dist
        nearest = member.id
      }
    }
    if (nearest !== nearbyNPC.current) {
      nearbyNPC.current = nearest
      // Expose to window so the UI can show the "Press F" prompt.
      ;(window as unknown as Record<string, unknown>).__interiorNearbyNPC = nearest
      // If the player walks away from an open panel, close it.
      if (!nearest && interactNPC) {
        setInteractNPC(null)
      }
    }
  })

  return isTouchDevice ? null : <PointerLockControls ref={controls} selector={LOCK_ONLY_FROM_HERE} />
}

// Door zones — rectangular areas around each doorway that are always walkable,
// bridging the gap between a room (shrunk by PLAYER_RADIUS) and the corridor.
// Each zone is centered on the door position and extends into both the room
// and the corridor by enough to cover the shrink gap.
const DOOR_HALF = 1.25 // half the door width
const DOOR_BRIDGE = 1.0 // how far the zone extends on each side of the door wall

const DOOR_ZONES: { minX: number; maxX: number; minZ: number; maxZ: number }[] = []
for (const room of Object.values(ROOMS)) {
  const [dx, , dz] = room.doorPosition
  // Determine which axis the door is on (the door is on a wall of the room).
  if (Math.abs(dz - room.bounds.minZ) < 0.5 || Math.abs(dz - room.bounds.maxZ) < 0.5) {
    // Door is on a Z wall — zone spans X around the door, Z across the wall.
    DOOR_ZONES.push({ minX: dx - DOOR_HALF, maxX: dx + DOOR_HALF, minZ: dz - DOOR_BRIDGE, maxZ: dz + DOOR_BRIDGE })
  } else {
    // Door is on an X wall — zone spans Z around the door, X across the wall.
    DOOR_ZONES.push({ minX: dx - DOOR_BRIDGE, maxX: dx + DOOR_BRIDGE, minZ: dz - DOOR_HALF, maxZ: dz + DOOR_HALF })
  }
}

/**
 * Check if a position is inside any walkable area (a room, the corridor, or a
 * door zone). Rooms are shrunk by PLAYER_RADIUS on non-door walls so the
 * player doesn't clip into walls. Door zones bridge the gap between rooms
 * and the corridor so the player can freely move between them.
 */
function isInsideWalkable(x: number, z: number): boolean {
  // 1. Corridor (central passage, no shrink).
  if (x >= CORRIDOR.minX && x <= CORRIDOR.maxX && z >= CORRIDOR.minZ && z <= CORRIDOR.maxZ) {
    return true
  }
  // 2. Door zones (always walkable, bridge room ↔ corridor gaps).
  for (const zone of DOOR_ZONES) {
    if (x >= zone.minX && x <= zone.maxX && z >= zone.minZ && z <= zone.maxZ) {
      return true
    }
  }
  // 3. Rooms (shrunk by PLAYER_RADIUS so the player doesn't clip into walls).
  for (const room of Object.values(ROOMS)) {
    if (
      x >= room.bounds.minX + PLAYER_RADIUS && x <= room.bounds.maxX - PLAYER_RADIUS &&
      z >= room.bounds.minZ + PLAYER_RADIUS && z <= room.bounds.maxZ - PLAYER_RADIUS
    ) {
      return true
    }
  }
  return false
}
