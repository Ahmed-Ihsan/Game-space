import { useCallback, useRef, useEffect, useMemo } from 'react'
import type { ElementRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { PointerLockControls } from '@react-three/drei'
import {
  BoxGeometry,
  EdgesGeometry,
  LineSegments,
  LineBasicMaterial,
  Vector3,
  MathUtils,
  Points,
  BufferGeometry,
  Float32BufferAttribute,
  PointsMaterial,
  AmbientLight,
  DirectionalLight,
} from 'three'
import {
  CHUNK_SIZE,
  isSolidAt,
  findSpawnHeight,
  raycastVoxel,
  getBlock,
  setBlock,
  isOre,
  ORE_VALUES,
} from '../game/voxelWorld'
import { HOTBAR_BLOCKS } from '../game/hotbar'
import { useGameStore } from '../game/store'
import { isTextEntry } from '../hooks/isTextEntry'
import { isBaseMenuOpen } from '../hooks/useInput'
import { isTouchDevice } from '../hooks/useTilt'
import { walkInput } from '../hooks/walkInput'
import { lookDirection, turnView, walkDirection } from '../game/walk'
import {
  PLAYER_HEIGHT,
  PLAYER_WIDTH,
  MOVE_SPEED,
  JUMP_SPEED,
  GRAVITY,
  REACH,
  DAY_CYCLE,
  SPRINT_MULTIPLIER,
  CROUCH_MULTIPLIER,
  DOUBLE_TAP_MS,
  RESPAWN_Y,
  HIGHLIGHT_SCALE,
  SUN_RADIUS,
  SUN_Z,
  SUN_INTENSITY,
  MOON_INTENSITY,
  AMBIENT_BASE,
  AMBIENT_DAY_SCALE,
  STAR_OPACITY,
  STAR_COUNT,
  STAR_RADIUS,
  STAR_SIZE,
  collides,
} from './surfaceHelpers'

/** Matches nothing. By default drei locks the mouse on any click, buttons included. */
const LOCK_ONLY_FROM_HERE = '#none'

/**
 * First-person controller for walking on a planet surface.
 * Minecraft-style: WASD to move, mouse to look, Space to jump,
 * click to break blocks, right-click to place blocks.
 *
 * Extras: sprint (Shift), crouch (Ctrl, prevents walking off edges),
 * fly mode (double-tap Space), a block targeting highlight, a 9-slot
 * hotbar (keys 1-9), and a day/night cycle with sun, moon and stars.
 */
export function SurfaceController({ blocks }: { blocks: Uint8Array }) {
  const controls = useRef<ElementRef<typeof PointerLockControls>>(null)
  const velocity = useRef(new Vector3())
  const direction = useRef(new Vector3())
  const onSurface = useRef(false)
  const { camera, gl } = useThree()
  const exitSurface = useGameStore((state) => state.exitSurface)
  const bumpSurfaceVersion = useGameStore((state) => state.bumpSurfaceVersion)
  const addScore = useGameStore((state) => state.addScore)
  const setSurfaceSelectedBlock = useGameStore((state) => state.setSurfaceSelectedBlock)
  const setSurfaceTargeting = useGameStore((state) => state.setSurfaceTargeting)
  const setSurfaceDayTime = useGameStore((state) => state.setSurfaceDayTime)
  const triggerSurfaceBreak = useGameStore((state) => state.triggerSurfaceBreak)
  // Keep the local selected-block ref in sync with the store (the HUD can change it too).
  const storeSelectedBlock = useGameStore((state) => state.surfaceSelectedBlock)

  // Player position in voxel world coordinates.
  const playerPos = useRef(new Vector3(CHUNK_SIZE / 2, findSpawnHeight(blocks) + PLAYER_HEIGHT, CHUNK_SIZE / 2))

  // Mutable state that should not trigger re-renders.
  const selectedBlock = useRef(0) // index into HOTBAR_BLOCKS
  const flyMode = useRef(false)
  const dayTime = useRef(0) // 0..1 fraction of the day/night cycle
  const lastSpaceTime = useRef(0)
  const targeting = useRef(false)
  const lastDayStore = useRef(-1)

  // Refs for lights, stars and the targeting highlight.
  const ambientRef = useRef<AmbientLight>(null)
  const sunRef = useRef<DirectionalLight>(null)
  const moonRef = useRef<DirectionalLight>(null)
  const starsRef = useRef<Points>(null)
  const highlightRef = useRef<LineSegments>(null)

  // Wireframe box drawn around the targeted block (slightly oversized to avoid z-fighting).
  const { highlightGeom, highlightMat } = useMemo(() => {
    const geom = new EdgesGeometry(new BoxGeometry(HIGHLIGHT_SCALE, HIGHLIGHT_SCALE, HIGHLIGHT_SCALE))
    const mat = new LineBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.5 })
    return { highlightGeom: geom, highlightMat: mat }
  }, [])

  // Star field scattered on a large sphere, revealed at night.
  const { starsGeom, starsMat } = useMemo(() => {
    const geom = new BufferGeometry()
    const positions: number[] = []
    for (let i = 0; i < STAR_COUNT; i += 1) {
      const u = Math.random()
      const v = Math.random()
      const theta = u * Math.PI * 2
      const phi = Math.acos(2 * v - 1)
      positions.push(
        STAR_RADIUS * Math.sin(phi) * Math.cos(theta),
        STAR_RADIUS * Math.cos(phi),
        STAR_RADIUS * Math.sin(phi) * Math.sin(theta),
      )
    }
    geom.setAttribute('position', new Float32BufferAttribute(positions, 3))
    const mat = new PointsMaterial({
      color: 0xffffff,
      size: STAR_SIZE,
      sizeAttenuation: true,
      transparent: true,
      opacity: 0,
    })
    return { starsGeom: geom, starsMat: mat }
  }, [])

  // Set initial camera position.
  useEffect(() => {
    camera.position.copy(playerPos.current)
    camera.rotation.set(0, 0, 0)
  }, [camera])

  // Sync the local selected-block ref whenever the store value changes.
  useEffect(() => {
    selectedBlock.current = storeSelectedBlock
  }, [storeSelectedBlock])

  // Keyboard state.
  const keys = useRef<Record<string, boolean>>({})

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (isTextEntry(e.target)) return
      keys.current[e.code] = true
      if (e.code === 'KeyL') {
        // Launch back to space. Ignore auto-repeat from the press that landed.
        if (!e.repeat && !useGameStore.getState().paused && !isBaseMenuOpen()) exitSurface()
      } else if (e.code.startsWith('Digit')) {
        // Keys 1-9 select a hotbar slot.
        const n = parseInt(e.code.slice(5), 10)
        if (n >= 1 && n <= 9) {
          const idx = n - 1
          selectedBlock.current = idx
          setSurfaceSelectedBlock(idx)
        }
      } else if (e.code === 'Space') {
        // Double-tap Space toggles fly mode.
        const now = performance.now()
        if (now - lastSpaceTime.current < DOUBLE_TAP_MS) {
          flyMode.current = !flyMode.current
          velocity.current.y = 0
        }
        lastSpaceTime.current = now
      }
    }
    const onKeyUp = (e: KeyboardEvent) => {
      keys.current[e.code] = false
    }
    const onClick = () => {
      // Lock pointer on click.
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
  }, [gl, exitSurface, setSurfaceSelectedBlock])

  /** Breaks the block in the crosshair, or places the selected one against it. */
  const applyBlock = useCallback((action: 'break' | 'place') => {
    const hit = raycastVoxel(blocks, camera.position, lookDirection(camera.quaternion), REACH)
    if (!hit) return

    if (action === 'break') {
      const type = getBlock(blocks, hit.x, hit.y, hit.z)
      // The bottom layer is unbreakable.
      if (type === 'obsidian' && hit.y === 0) return
      if (isOre(type)) addScore(ORE_VALUES[type] ?? 0)
      setBlock(blocks, hit.x, hit.y, hit.z, 'air')
      bumpSurfaceVersion()
      triggerSurfaceBreak()
      return
    }

    const x = hit.x + hit.nx
    const y = hit.y + hit.ny
    const z = hit.z + hit.nz
    // Don't place a block inside the player's body.
    const half = PLAYER_WIDTH / 2
    const { x: px, y: py, z: pz } = camera.position
    const insidePlayer =
      x >= Math.floor(px - half) && x <= Math.floor(px + half) &&
      y >= Math.floor(py - PLAYER_HEIGHT) && y <= Math.floor(py) &&
      z >= Math.floor(pz - half) && z <= Math.floor(pz + half)
    if (insidePlayer) return
    setBlock(blocks, x, y, z, HOTBAR_BLOCKS[selectedBlock.current])
    bumpSurfaceVersion()
  }, [camera, blocks, bumpSurfaceVersion, triggerSurfaceBreak, addScore])

  useEffect(() => {
    const onMouseDown = (e: MouseEvent) => {
      if (!controls.current?.isLocked) return
      if (e.button === 0) applyBlock('break')
      else if (e.button === 2) applyBlock('place')
    }
    window.addEventListener('mousedown', onMouseDown)
    return () => window.removeEventListener('mousedown', onMouseDown)
  }, [applyBlock])

  useFrame((_, delta) => {
    const active = isTouchDevice
      ? !useGameStore.getState().paused && !isBaseMenuOpen()
      : controls.current?.isLocked
    if (!active) return
    const dt = Math.min(delta, 0.1)

    // --- Touch: the view first, so digging hits what the crosshair shows ---
    turnView(camera.quaternion, walkInput.left, walkInput.up)
    walkInput.left = walkInput.up = 0
    if (walkInput.dig) applyBlock('break')
    if (walkInput.place) applyBlock('place')
    walkInput.dig = walkInput.place = false

    // --- Day/night cycle ---
    dayTime.current = (dayTime.current + dt / DAY_CYCLE) % 1
    const angle = dayTime.current * Math.PI * 2
    const sunX = Math.cos(angle) * SUN_RADIUS
    const sunY = Math.sin(angle) * SUN_RADIUS
    const sunZ = SUN_Z
    const dayFactor = Math.max(0, Math.sin(angle)) // 0 at horizon, 1 at noon
    const nightFactor = Math.max(0, -Math.sin(angle)) // 0 at horizon, 1 at midnight

    if (sunRef.current) {
      sunRef.current.position.set(sunX, sunY, sunZ)
      sunRef.current.intensity = dayFactor * SUN_INTENSITY
    }
    if (moonRef.current) {
      // Moon sits at the opposite position with a lower intensity.
      moonRef.current.position.set(-sunX, -sunY, -sunZ)
      moonRef.current.intensity = nightFactor * MOON_INTENSITY
    }
    if (ambientRef.current) {
      ambientRef.current.intensity = AMBIENT_BASE + dayFactor * AMBIENT_DAY_SCALE
    }
    if (starsRef.current) {
      starsMat.opacity = nightFactor * STAR_OPACITY
      starsRef.current.visible = nightFactor > 0.01
    }

    // Throttle store updates for the HUD clock (~once per second of cycle time).
    const dayRounded = Math.round(dayTime.current * 100) / 100
    if (dayRounded !== lastDayStore.current) {
      lastDayStore.current = dayRounded
      setSurfaceDayTime(dayRounded)
    }

    // --- Block targeting highlight ---
    const aimRay = lookDirection(camera.quaternion)
    const hit = raycastVoxel(blocks, camera.position, aimRay, REACH)
    if (hit) {
      if (highlightRef.current) {
        highlightRef.current.visible = true
        highlightRef.current.position.set(hit.x + 0.5, hit.y + 0.5, hit.z + 0.5)
      }
      if (!targeting.current) {
        targeting.current = true
        setSurfaceTargeting(true)
      }
    } else {
      if (highlightRef.current) highlightRef.current.visible = false
      if (targeting.current) {
        targeting.current = false
        setSurfaceTargeting(false)
      }
    }

    // --- Movement input ---
    const forward = (keys.current['KeyW'] ? 1 : 0) - (keys.current['KeyS'] ? 1 : 0) + walkInput.forward
    const strafe = (keys.current['KeyD'] ? 1 : 0) - (keys.current['KeyA'] ? 1 : 0) + walkInput.strafe
    const sprint = keys.current['ShiftLeft'] || keys.current['ShiftRight']
    const crouch = keys.current['ControlLeft'] || keys.current['ControlRight']

    let speed = MOVE_SPEED
    if (flyMode.current) {
      // In fly mode Shift is "down", not sprint.
      if (crouch) speed *= CROUCH_MULTIPLIER
    } else {
      if (sprint) speed *= SPRINT_MULTIPLIER
      if (crouch) speed *= CROUCH_MULTIPLIER
    }

    walkDirection(camera.quaternion, forward, strafe, direction.current)
    // A stick pushed part of the way walks slower.
    speed *= Math.min(1, Math.hypot(forward, strafe))

    // Apply horizontal movement.
    velocity.current.x = direction.current.x * speed
    velocity.current.z = direction.current.z * speed

    if (flyMode.current) {
      // No gravity while flying: Space = up, Shift = down.
      velocity.current.y = 0
      if (keys.current['Space']) velocity.current.y += speed
      if (sprint) velocity.current.y -= speed
    } else {
      // Gravity and jump.
      velocity.current.y -= GRAVITY * dt
      if ((keys.current['Space'] || walkInput.jump) && onSurface.current) {
        velocity.current.y = JUMP_SPEED
        onSurface.current = false
      }
    }

    // Apply velocity with collision detection.
    const newPos = playerPos.current.clone()
    // X axis.
    newPos.x += velocity.current.x * dt
    if (collides(blocks, newPos)) newPos.x = playerPos.current.x
    // Z axis.
    newPos.z += velocity.current.z * dt
    if (collides(blocks, newPos)) newPos.z = playerPos.current.z

    // Crouching prevents walking off edges: if there is no ground beneath
    // the new horizontal position, cancel the horizontal move.
    if (crouch && !flyMode.current && onSurface.current) {
      const groundY = newPos.y - PLAYER_HEIGHT - 0.5
      if (!isSolidAt(blocks, newPos.x, groundY, newPos.z)) {
        newPos.x = playerPos.current.x
        newPos.z = playerPos.current.z
      }
    }

    // Y axis.
    newPos.y += velocity.current.y * dt
    if (collides(blocks, newPos)) {
      if (velocity.current.y < 0) onSurface.current = true
      newPos.y = playerPos.current.y
      velocity.current.y = 0
    } else if (!flyMode.current) {
      onSurface.current = false
    }

    // Keep player in bounds.
    newPos.x = MathUtils.clamp(newPos.x, 0.5, CHUNK_SIZE - 0.5)
    newPos.z = MathUtils.clamp(newPos.z, 0.5, CHUNK_SIZE - 0.5)
    if (newPos.y < RESPAWN_Y) {
      // Fell off — respawn.
      newPos.set(CHUNK_SIZE / 2, findSpawnHeight(blocks) + PLAYER_HEIGHT, CHUNK_SIZE / 2)
      velocity.current.set(0, 0, 0)
    }

    playerPos.current.copy(newPos)
    camera.position.copy(newPos)
  })

  return (
    <>
      {!isTouchDevice && <PointerLockControls ref={controls} selector={LOCK_ONLY_FROM_HERE} />}
      <ambientLight ref={ambientRef} intensity={0.6} />
      <directionalLight ref={sunRef} position={[100, 80, 50]} intensity={1.0} castShadow />
      <directionalLight ref={moonRef} position={[-100, -80, -50]} intensity={0} />
      <points ref={starsRef} geometry={starsGeom} material={starsMat} frustumCulled={false} />
      <lineSegments
        ref={highlightRef}
        geometry={highlightGeom}
        material={highlightMat}
        frustumCulled={false}
        visible={false}
      />
    </>
  )
}
