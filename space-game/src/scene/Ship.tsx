import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import {
  AdditiveBlending,
  ConeGeometry,
  ExtrudeGeometry,
  LatheGeometry,
  MathUtils,
  Shape,
  Vector2,
  type Group,
  type Mesh,
  type PointLight,
  type Sprite,
} from 'three'
import { TOP_SPEED } from '../game/constants'
import { ship } from '../game/shipState'
import { getSkin } from '../game/progression'
import { useGameStore } from '../game/store'
import { dotTexture } from './dotTexture'

const DARK_COLOR = '#1e2433'
const METAL_COLOR = '#3a4252'
const GLASS_COLOR = '#0a1525'

export function Ship() {
  const skin = getSkin(useGameStore((state) => state.skinId))
  const group = useRef<Group>(null!)
  const plume = useRef<Mesh>(null!)
  const plumeR = useRef<Mesh>(null!)
  const plumeL = useRef<Mesh>(null!)
  const flare = useRef<Sprite>(null!)
  const engineLight = useRef<PointLight>(null!)

  // ── Fuselage: lathe geometry from a custom silhouette ──
  // 15-point profile, 24 radial segments for smooth curves.
  const fuselageGeometry = useMemo(() => {
    const points: Vector2[] = [
      new Vector2(0.01, -1.8),
      new Vector2(0.08, -1.7),
      new Vector2(0.18, -1.5),
      new Vector2(0.30, -1.2),
      new Vector2(0.40, -0.8),
      new Vector2(0.46, -0.3),
      new Vector2(0.48, 0.0),
      new Vector2(0.46, 0.3),
      new Vector2(0.40, 0.6),
      new Vector2(0.34, 0.85),
      new Vector2(0.30, 1.05),
      new Vector2(0.32, 1.2),
      new Vector2(0.28, 1.35),
      new Vector2(0.20, 1.45),
      new Vector2(0.01, 1.5),
    ]
    const geo = new LatheGeometry(points, 24)
    geo.rotateX(Math.PI / 2)
    return geo
  }, [])

  // ── Wing: extruded swept tapered shape ──
  // Drawn as a top-down outline (X=span, Y=chord), extruded thin along Z,
  // then rotateX(-90°) to lay it flat: span→X, chord→Z, thickness→Y.
  // Then rotateY for sweep back.
  const wingGeometry = useMemo(() => {
    const shape = new Shape()
    shape.moveTo(0, -0.55)
    shape.lineTo(0.1, 0.6)
    shape.lineTo(1.55, 0.3)
    shape.lineTo(1.4, -0.1)
    shape.lineTo(0, -0.55)
    const geo = new ExtrudeGeometry(shape, {
      depth: 0.06,
      bevelEnabled: true,
      bevelThickness: 0.015,
      bevelSize: 0.015,
      bevelSegments: 2,
    })
    geo.translate(0, 0, -0.03)
    geo.rotateX(-Math.PI / 2)
    geo.rotateY(-0.12)
    return geo
  }, [])

  // ── Horizontal stabilizer ──
  const stabilizerGeometry = useMemo(() => {
    const shape = new Shape()
    shape.moveTo(0, -0.2)
    shape.lineTo(0.05, 0.25)
    shape.lineTo(0.7, 0.12)
    shape.lineTo(0.6, -0.05)
    shape.lineTo(0, -0.2)
    const geo = new ExtrudeGeometry(shape, {
      depth: 0.04,
      bevelEnabled: true,
      bevelThickness: 0.01,
      bevelSize: 0.01,
      bevelSegments: 1,
    })
    geo.translate(0, 0, -0.02)
    geo.rotateX(-Math.PI / 2)
    return geo
  }, [])

  // ── Vertical stabilizer (tail fin) ──
  // Drawn in XY (X=chord, Y=height), extruded thin along Z (thickness).
  // rotateY(-90°) swaps: chord→Z, height→Y, thickness→X.
  const tailFinGeometry = useMemo(() => {
    const shape = new Shape()
    shape.moveTo(0, 0)
    shape.lineTo(0, 0.6)
    shape.lineTo(0.5, 0.5)
    shape.lineTo(0.6, 0)
    shape.lineTo(0, 0)
    const geo = new ExtrudeGeometry(shape, {
      depth: 0.05,
      bevelEnabled: true,
      bevelThickness: 0.01,
      bevelSize: 0.01,
      bevelSegments: 1,
    })
    geo.translate(0, 0, -0.025)
    // Stand the fin up: swap chord(X)→Z, thickness(Z)→X, keep height(Y).
    geo.rotateY(-Math.PI / 2)
    return geo
  }, [])

  // ── Engine plume ──
  const plumeGeometry = useMemo(() => {
    const geometry = new ConeGeometry(0.22, 1, 12, 1, true)
    geometry.rotateX(Math.PI / 2)
    geometry.translate(0, 0, 0.5)
    return geometry
  }, [])

  useFrame((_, delta) => {
    group.current.position.copy(ship.position)
    group.current.quaternion.copy(ship.quaternion)
    group.current.rotateZ(ship.bank)
    // Shot down: the explosion takes its place.
    group.current.visible = useGameStore.getState().hp > 0

    const throttle = MathUtils.clamp(ship.velocity.length() / TOP_SPEED, 0, 1)
    const target = 0.3 + throttle * 1.1
    plume.current.scale.z = MathUtils.damp(plume.current.scale.z, target, 8, delta)
    plume.current.scale.x = plume.current.scale.y = 0.85 + throttle * 0.35
    const sideTarget = 0.2 + throttle * 0.8
    plumeR.current.scale.z = MathUtils.damp(plumeR.current.scale.z, sideTarget, 8, delta)
    plumeL.current.scale.z = MathUtils.damp(plumeL.current.scale.z, sideTarget, 8, delta)
    flare.current.scale.setScalar(MathUtils.damp(flare.current.scale.x, 0.55 + throttle * 1.35, 8, delta))
    engineLight.current.intensity = 2 + throttle * 14
  })

  // Dihedral angle: positive Z rotation lifts both wingtips up
  // (mirrored side's rotation is visually flipped by parent scale).
  const DIHEDRAL = 0.08

  return (
    <group ref={group}>
      {/* ═══ FUSELAGE ═══ */}
      <mesh geometry={fuselageGeometry} castShadow={false}>
        <meshStandardMaterial color={skin.hullColor} metalness={0.88} roughness={0.18} />
      </mesh>

      {/* Upper spine panel. */}
      <mesh position={[0, 0.38, 0]} scale={[0.5, 0.025, 1.5]}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color={DARK_COLOR} metalness={0.9} roughness={0.14} />
      </mesh>

      {/* Spine emissive strip. */}
      <mesh position={[0, 0.4, 0.1]}>
        <boxGeometry args={[0.025, 0.012, 2.2]} />
        <meshBasicMaterial color={skin.accentColor} toneMapped={false} />
      </mesh>

      {/* Panel lines. */}
      <mesh position={[0, 0.15, -0.4]}>
        <boxGeometry args={[0.7, 0.006, 0.015]} />
        <meshBasicMaterial color={DARK_COLOR} />
      </mesh>
      <mesh position={[0, 0.15, 0.5]}>
        <boxGeometry args={[0.7, 0.006, 0.015]} />
        <meshBasicMaterial color={DARK_COLOR} />
      </mesh>

      {/* ═══ COCKPIT ═══ */}
      <mesh position={[0, 0.34, -0.5]} scale={[0.3, 0.18, 0.5]}>
        <sphereGeometry args={[1, 24, 16]} />
        <meshStandardMaterial
          color={GLASS_COLOR}
          emissive={skin.engineColor}
          emissiveIntensity={0.2}
          metalness={0.3}
          roughness={0.05}
          transparent
          opacity={0.7}
        />
      </mesh>

      {/* Canopy frame ring. */}
      <mesh position={[0, 0.27, -0.5]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.26, 0.02, 8, 24]} />
        <meshStandardMaterial color={DARK_COLOR} metalness={0.92} roughness={0.1} />
      </mesh>

      {/* Canopy center strut. */}
      <mesh position={[0, 0.37, -0.5]}>
        <boxGeometry args={[0.012, 0.03, 0.45]} />
        <meshStandardMaterial color={DARK_COLOR} metalness={0.9} roughness={0.12} />
      </mesh>

      {/* ═══ WINGS ═══ */}
      {[-1, 1].map((side) => (
        <group key={side} position={[side * 0.4, -0.02, 0.15]} scale={[side, 1, 1]}>
          {/* Main wing. */}
          <mesh geometry={wingGeometry} rotation={[0, 0, DIHEDRAL]}>
            <meshStandardMaterial color={skin.hullColor} metalness={0.85} roughness={0.2} />
          </mesh>

          {/* Wing root fairing. */}
          <mesh position={[0.1, 0, -0.05]} scale={[0.35, 1, 1.2]}>
            <capsuleGeometry args={[0.1, 0.35, 8, 12]} />
            <meshStandardMaterial color={DARK_COLOR} metalness={0.88} roughness={0.16} />
          </mesh>

          {/* Wing accent stripe — aligned with wing dihedral. */}
          <mesh position={[1.15, 0.05 + DIHEDRAL * 1.15, 0.1]} rotation={[0, 0, DIHEDRAL]}>
            <boxGeometry args={[0.45, 0.02, 0.025]} />
            <meshBasicMaterial color={skin.accentColor} toneMapped={false} />
          </mesh>

          {/* Wingtip pod — aligned with wing. */}
          <mesh position={[1.38, 0.1 + DIHEDRAL * 1.38, 0.05]} rotation={[0.25, 0, DIHEDRAL]}>
            <boxGeometry args={[0.16, 0.28, 0.45]} />
            <meshStandardMaterial color={skin.accentColor} metalness={0.75} roughness={0.25} />
          </mesh>

          {/* Nav light. */}
          <mesh position={[1.46, 0.2 + DIHEDRAL * 1.46, 0.05]}>
            <sphereGeometry args={[0.045, 10, 8]} />
            <meshBasicMaterial color={side === -1 ? '#ff0033' : '#00ff44'} toneMapped={false} />
          </mesh>

          {/* Weapon pylon. */}
          <mesh position={[0.75, -0.1, 0.05]} rotation={[0, 0, DIHEDRAL]}>
            <boxGeometry args={[0.1, 0.12, 0.3]} />
            <meshStandardMaterial color={DARK_COLOR} metalness={0.85} roughness={0.2} />
          </mesh>

          {/* Missile body. */}
          <mesh position={[0.75, -0.22, 0.05]} rotation={[Math.PI / 2, 0, DIHEDRAL]}>
            <cylinderGeometry args={[0.035, 0.035, 0.55, 10]} />
            <meshStandardMaterial color={METAL_COLOR} metalness={0.9} roughness={0.14} />
          </mesh>

          {/* Missile nose cone. */}
          <mesh position={[0.75, -0.22, -0.22]} rotation={[Math.PI / 2, 0, DIHEDRAL]}>
            <coneGeometry args={[0.035, 0.12, 10]} />
            <meshStandardMaterial color={skin.accentColor} metalness={0.8} roughness={0.18} />
          </mesh>

          {/* Missile tail fins — 2 simple perpendicular fins. */}
          <mesh position={[0.75, -0.22, 0.3]} rotation={[Math.PI / 2, 0, DIHEDRAL]}>
            <boxGeometry args={[0.08, 0.005, 0.06]} />
            <meshStandardMaterial color={DARK_COLOR} metalness={0.8} roughness={0.2} />
          </mesh>
          <mesh position={[0.75, -0.22, 0.3]} rotation={[Math.PI / 2, Math.PI / 2, DIHEDRAL]}>
            <boxGeometry args={[0.08, 0.005, 0.06]} />
            <meshStandardMaterial color={DARK_COLOR} metalness={0.8} roughness={0.2} />
          </mesh>
        </group>
      ))}

      {/* ═══ TAIL ═══ */}
      {/* Vertical stabilizer — now properly standing up. */}
      <mesh geometry={tailFinGeometry} position={[0, 0.3, 0.85]}>
        <meshStandardMaterial color={skin.hullColor} metalness={0.85} roughness={0.2} />
      </mesh>

      {/* Tail accent stripe. */}
      <mesh position={[0, 0.62, 0.92]}>
        <boxGeometry args={[0.025, 0.1, 0.35]} />
        <meshBasicMaterial color={skin.accentColor} toneMapped={false} />
      </mesh>

      {/* Horizontal stabilizers. */}
      {[-1, 1].map((side) => (
        <mesh
          key={side}
          geometry={stabilizerGeometry}
          position={[side * 0.3, 0.05, 0.9]}
          scale={[side, 1, 1]}
          rotation={[0, 0, side * 0.06]}
        >
          <meshStandardMaterial color={skin.hullColor} metalness={0.85} roughness={0.2} />
        </mesh>
      ))}

      {/* ═══ ENGINES ═══ */}
      {[-1, 1].map((side) => (
        <group key={side}>
          {/* Nacelle housing. */}
          <mesh position={[side * 0.58, -0.06, 0.95]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.19, 0.22, 0.7, 20]} />
            <meshStandardMaterial color={METAL_COLOR} metalness={0.9} roughness={0.13} />
          </mesh>

          {/* Intake ring. */}
          <mesh position={[side * 0.58, -0.06, 0.62]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.19, 0.022, 10, 20]} />
            <meshStandardMaterial color={skin.accentColor} metalness={0.92} roughness={0.08} />
          </mesh>

          {/* Intake interior. */}
          <mesh position={[side * 0.58, -0.06, 0.7]} rotation={[-Math.PI / 2, 0, 0]}>
            <coneGeometry args={[0.16, 0.25, 16]} />
            <meshStandardMaterial color="#080c14" metalness={0.4} roughness={0.5} />
          </mesh>

          {/* Turbine ring. */}
          <mesh position={[side * 0.58, -0.06, 0.82]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.11, 0.012, 8, 14]} />
            <meshStandardMaterial color={DARK_COLOR} metalness={0.9} roughness={0.08} />
          </mesh>

          {/* Engine glow disc. */}
          <mesh position={[side * 0.58, -0.06, 1.28]} rotation={[Math.PI / 2, 0, 0]}>
            <circleGeometry args={[0.15, 20]} />
            <meshBasicMaterial color={skin.engineColor} toneMapped={false} />
          </mesh>

          {/* Engine glow halo. */}
          <mesh position={[side * 0.58, -0.06, 1.29]} rotation={[Math.PI / 2, 0, 0]}>
            <circleGeometry args={[0.21, 20]} />
            <meshBasicMaterial color={skin.engineColor} transparent opacity={0.22} toneMapped={false} />
          </mesh>

          {/* Side engine plume. */}
          <mesh ref={side === 1 ? plumeR : plumeL} position={[side * 0.58, -0.06, 1.33]} geometry={plumeGeometry}>
            <meshBasicMaterial color={skin.engineColor} transparent opacity={0.5} toneMapped={false} depthWrite={false} />
          </mesh>
        </group>
      ))}

      {/* ═══ CENTRAL ENGINE ═══ */}
      <mesh position={[0, 0.08, 1.1]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.24, 0.28, 0.38, 20]} />
        <meshStandardMaterial color={METAL_COLOR} metalness={0.9} roughness={0.13} />
      </mesh>

      <mesh position={[0, 0.08, 1.32]} rotation={[Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.2, 20]} />
        <meshBasicMaterial color={skin.engineColor} toneMapped={false} />
      </mesh>

      <mesh position={[0, 0.08, 1.33]} rotation={[Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.26, 20]} />
        <meshBasicMaterial color={skin.engineColor} transparent opacity={0.18} toneMapped={false} />
      </mesh>

      {/* Central exhaust plume. */}
      <mesh ref={plume} position={[0, 0.08, 1.37]} geometry={plumeGeometry}>
        <meshBasicMaterial color={skin.engineColor} transparent opacity={0.62} toneMapped={false} depthWrite={false} />
      </mesh>

      {/* Camera-facing flare. */}
      <sprite ref={flare} position={[0, 0.08, 1.42]}>
        <spriteMaterial
          map={dotTexture()}
          color={skin.engineColor}
          transparent
          opacity={0.7}
          blending={AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
        />
      </sprite>

      {/* ═══ NOSE ═══ */}
      {/* Sensor pod. */}
      <mesh position={[0, -0.18, -1.15]}>
        <sphereGeometry args={[0.07, 12, 10]} />
        <meshStandardMaterial color={DARK_COLOR} metalness={0.9} roughness={0.08} />
      </mesh>

      {/* Sensor emissive dot. */}
      <mesh position={[0, -0.18, -1.22]}>
        <sphereGeometry args={[0.025, 8, 8]} />
        <meshBasicMaterial color={skin.accentColor} toneMapped={false} />
      </mesh>

      {/* ═══ SURFACE DETAILS ═══ */}
      {/* Heat vents. */}
      {[-1, 1].map((side) => (
        <group key={side}>
          {[0, 1, 2, 3].map((i) => (
            <mesh key={i} position={[side * 0.36, 0.02, 0.45 + i * 0.1]}>
              <boxGeometry args={[0.035, 0.12, 0.06]} />
              <meshStandardMaterial color={DARK_COLOR} metalness={0.7} roughness={0.35} />
            </mesh>
          ))}
        </group>
      ))}

      {/* Hull side accent stripes. */}
      {[-1, 1].map((side) => (
        <mesh key={side} position={[side * 0.35, 0.15, 0.1]} rotation={[0, side * 0.1, 0]}>
          <boxGeometry args={[0.02, 0.015, 1.8]} />
          <meshBasicMaterial color={skin.accentColor} toneMapped={false} />
        </mesh>
      ))}

      {/* Underbelly panel. */}
      <mesh position={[0, -0.25, 0.2]} scale={[0.5, 0.02, 1.2]}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color={DARK_COLOR} metalness={0.85} roughness={0.2} />
      </mesh>

      <pointLight ref={engineLight} position={[0, 0.08, 1.6]} color={skin.engineColor} distance={26} decay={2} />
    </group>
  )
}
