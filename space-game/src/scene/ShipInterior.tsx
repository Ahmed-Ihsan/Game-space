import { useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { Group } from 'three'
import { useGameStore } from '../game/store'
import { ROOMS, type CrewMember, CREW_ROLE_INFO } from '../game/shipInterior'
import { InteriorController } from './InteriorController'

const WALL_HEIGHT = 3.5
const WALL_THICKNESS = 0.15
const DOOR_WIDTH = 2.5

/**
 * The ship interior scene: 4 rooms connected by a central corridor,
 * with crew NPCs standing at stations, room-specific lighting, and
 * decorative console screens.
 */
export function ShipInterior() {
  const crew = useGameStore((state) => state.crew)

  return (
    <>
      {/* Background + fog for depth */}
      <color attach="background" args={['#080c14']} />
      <fog attach="fog" args={['#080c14', 8, 30]} />

      {/* Surfaces here stay mostly non-metallic: there is nothing for metal to
          reflect, and it would render black. */}
      <ambientLight intensity={2} />

      {/* Room-specific lights — higher intensity for visibility */}
      {Object.values(ROOMS).map((room) => (
        <pointLight
          key={room.id}
          position={[
            (room.bounds.minX + room.bounds.maxX) / 2,
            WALL_HEIGHT - 0.3,
            (room.bounds.minZ + room.bounds.maxZ) / 2,
          ]}
          color={room.lightColor}
          intensity={room.lightIntensity * 40}
          distance={18}
          decay={1.5}
        />
      ))}

      {/* Corridor lights */}
      <pointLight position={[0, WALL_HEIGHT - 0.3, -2]} color="#22d3ee" intensity={3} distance={10} decay={1.5} />
      <pointLight position={[0, WALL_HEIGHT - 0.3, 2]} color="#22d3ee" intensity={3} distance={10} decay={1.5} />

      {/* Floor and ceiling */}
      <Floor />
      <Ceiling />

      {/* Room walls with door gaps */}
      {Object.values(ROOMS).map((room) => (
        <RoomWalls key={room.id} room={room} />
      ))}

      {/* Corridor walls */}
      <CorridorWalls />

      {/* Room decorations */}
      {Object.values(ROOMS).map((room) => (
        <RoomDecor key={`decor-${room.id}`} room={room} />
      ))}

      {/* Crew NPCs */}
      {crew.map((member) => (
        <NPC key={member.id} member={member} />
      ))}

      {/* Player controller */}
      <InteriorController crew={crew} />
    </>
  )
}

// ── Floor ──
function Floor() {
  const minX = -11, maxX = 11, minZ = -13, maxZ = 13
  return (
    <mesh position={[(minX + maxX) / 2, 0, (minZ + maxZ) / 2]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
      <planeGeometry args={[maxX - minX, maxZ - minZ]} />
      <meshStandardMaterial color="#4a5478" metalness={0.2} roughness={0.6} />
    </mesh>
  )
}

function Ceiling() {
  const minX = -11, maxX = 11, minZ = -13, maxZ = 13
  return (
    <mesh position={[(minX + maxX) / 2, WALL_HEIGHT, (minZ + maxZ) / 2]} rotation={[Math.PI / 2, 0, 0]}>
      <planeGeometry args={[maxX - minX, maxZ - minZ]} />
      <meshStandardMaterial color="#39415f" metalness={0.1} roughness={0.8} />
    </mesh>
  )
}

// ── Room walls ──
function RoomWalls({ room }: { room: typeof ROOMS[keyof typeof ROOMS] }) {
  const { bounds } = room
  const width = bounds.maxX - bounds.minX
  const depth = bounds.maxZ - bounds.minZ
  const cx = (bounds.minX + bounds.maxX) / 2
  const cz = (bounds.minZ + bounds.maxZ) / 2
  const doorPos = room.doorPosition

  const walls: { pos: [number, number, number]; size: [number, number, number] }[] = []

  // Determine which wall the door is on based on door position relative to bounds.
  const doorOnMinZ = Math.abs(doorPos[2] - bounds.minZ) < 0.5
  const doorOnMaxZ = Math.abs(doorPos[2] - bounds.maxZ) < 0.5
  const doorOnMinX = Math.abs(doorPos[0] - bounds.minX) < 0.5
  const doorOnMaxX = Math.abs(doorPos[0] - bounds.maxX) < 0.5

  if (doorOnMinZ || doorOnMaxZ) {
    // Door is on a Z wall (north or south).
    const wallZ = doorOnMinZ ? bounds.minZ : bounds.maxZ
    const backZ = doorOnMinZ ? bounds.maxZ : bounds.minZ

    // Front wall with door gap.
    const doorMin = doorPos[0] - DOOR_WIDTH / 2
    const doorMax = doorPos[0] + DOOR_WIDTH / 2
    const leftWidth = doorMin - bounds.minX
    const rightWidth = bounds.maxX - doorMax
    if (leftWidth > 0.05) {
      walls.push({ pos: [bounds.minX + leftWidth / 2, WALL_HEIGHT / 2, wallZ], size: [leftWidth, WALL_HEIGHT, WALL_THICKNESS] })
    }
    if (rightWidth > 0.05) {
      walls.push({ pos: [doorMax + rightWidth / 2, WALL_HEIGHT / 2, wallZ], size: [rightWidth, WALL_HEIGHT, WALL_THICKNESS] })
    }
    // Back wall — solid.
    walls.push({ pos: [cx, WALL_HEIGHT / 2, backZ], size: [width, WALL_HEIGHT, WALL_THICKNESS] })
    // Side walls.
    walls.push({ pos: [bounds.minX, WALL_HEIGHT / 2, cz], size: [WALL_THICKNESS, WALL_HEIGHT, depth] })
    walls.push({ pos: [bounds.maxX, WALL_HEIGHT / 2, cz], size: [WALL_THICKNESS, WALL_HEIGHT, depth] })
  } else if (doorOnMinX || doorOnMaxX) {
    // Door is on an X wall (east or west).
    const wallX = doorOnMinX ? bounds.minX : bounds.maxX
    const backX = doorOnMinX ? bounds.maxX : bounds.minX

    // Front wall with door gap.
    const doorMin = doorPos[2] - DOOR_WIDTH / 2
    const doorMax = doorPos[2] + DOOR_WIDTH / 2
    const leftDepth = doorMin - bounds.minZ
    const rightDepth = bounds.maxZ - doorMax
    if (leftDepth > 0.05) {
      walls.push({ pos: [wallX, WALL_HEIGHT / 2, bounds.minZ + leftDepth / 2], size: [WALL_THICKNESS, WALL_HEIGHT, leftDepth] })
    }
    if (rightDepth > 0.05) {
      walls.push({ pos: [wallX, WALL_HEIGHT / 2, doorMax + rightDepth / 2], size: [WALL_THICKNESS, WALL_HEIGHT, rightDepth] })
    }
    // Back wall — solid.
    walls.push({ pos: [backX, WALL_HEIGHT / 2, cz], size: [WALL_THICKNESS, WALL_HEIGHT, depth] })
    // Side walls.
    walls.push({ pos: [cx, WALL_HEIGHT / 2, bounds.minZ], size: [width, WALL_HEIGHT, WALL_THICKNESS] })
    walls.push({ pos: [cx, WALL_HEIGHT / 2, bounds.maxZ], size: [width, WALL_HEIGHT, WALL_THICKNESS] })
  }

  return (
    <>
      {walls.map((w, i) => (
        <Wall key={i} position={w.pos} size={w.size} />
      ))}
      {/* Door frame accent strips */}
      <DoorFrame room={room} />
    </>
  )
}

function DoorFrame({ room }: { room: typeof ROOMS[keyof typeof ROOMS] }) {
  const doorPos = room.doorPosition
  return (
    <mesh position={[doorPos[0], 0.02, doorPos[2]]} rotation={[-Math.PI / 2, 0, 0]}>
      <planeGeometry args={[DOOR_WIDTH, 0.15]} />
      <meshStandardMaterial color="#22d3ee" emissive="#22d3ee" emissiveIntensity={0.6} transparent opacity={0.5} />
    </mesh>
  )
}

function CorridorWalls() {
  // The corridor is the central passage (x: -4..4, z: -4..4).
  // Walls on east (x=4) and west (x=-4) sides, with gaps for doors.
  // Engine room door at z=0 on west side, quarters door at z=0 on east side.
  const doorHalf = DOOR_WIDTH / 2
  const walls: { pos: [number, number, number]; size: [number, number, number] }[] = []

  // West wall (x = -4): segments above and below the engine room door.
  walls.push({ pos: [-4, WALL_HEIGHT / 2, -4 + (4 - doorHalf) / 2], size: [WALL_THICKNESS, WALL_HEIGHT, 4 - doorHalf] })
  walls.push({ pos: [-4, WALL_HEIGHT / 2, doorHalf + (4 - doorHalf) / 2], size: [WALL_THICKNESS, WALL_HEIGHT, 4 - doorHalf] })

  // East wall (x = 4): segments above and below the quarters door.
  walls.push({ pos: [4, WALL_HEIGHT / 2, -4 + (4 - doorHalf) / 2], size: [WALL_THICKNESS, WALL_HEIGHT, 4 - doorHalf] })
  walls.push({ pos: [4, WALL_HEIGHT / 2, doorHalf + (4 - doorHalf) / 2], size: [WALL_THICKNESS, WALL_HEIGHT, 4 - doorHalf] })

  return (
    <>
      {walls.map((w, i) => (
        <Wall key={`cw-${i}`} position={w.pos} size={w.size} />
      ))}
    </>
  )
}

function Wall({ position, size }: { position: [number, number, number]; size: [number, number, number] }) {
  return (
    <mesh position={position} castShadow receiveShadow>
      <boxGeometry args={size} />
      <meshStandardMaterial color="#5f6b94" metalness={0.15} roughness={0.7} />
    </mesh>
  )
}

// ── Room decorations ──
function RoomDecor({ room }: { room: typeof ROOMS[keyof typeof ROOMS] }) {
  const cx = (room.bounds.minX + room.bounds.maxX) / 2
  const cz = (room.bounds.minZ + room.bounds.maxZ) / 2

  return (
    <group>
      {/* Floor accent strip (cyan glow along the room center) */}
      <mesh position={[cx, 0.02, cz]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[0.2, Math.abs(room.bounds.maxZ - room.bounds.minZ) - 0.5]} />
        <meshStandardMaterial color="#22d3ee" emissive="#22d3ee" emissiveIntensity={0.4} transparent opacity={0.4} />
      </mesh>

      {/* Console screen on the back wall */}
      <ConsoleScreen room={room} />

      {/* Room-specific decorations */}
      {room.id === 'bridge' && <BridgeViewport />}
      {room.id === 'engine' && <ReactorCore />}
      {room.id === 'quarters' && <Bunks />}
      {room.id === 'cargo' && <CargoCrates />}
    </group>
  )
}

function ConsoleScreen({ room }: { room: typeof ROOMS[keyof typeof ROOMS] }) {
  const cx = (room.bounds.minX + room.bounds.maxX) / 2
  // Place screen on the wall opposite the door.
  const doorPos = room.doorPosition
  const screenZ = Math.abs(doorPos[2] - room.bounds.minZ) < 0.5 ? room.bounds.maxZ - 0.1
    : Math.abs(doorPos[2] - room.bounds.maxZ) < 0.5 ? room.bounds.minZ + 0.1
    : cz(room)
  const screenX = Math.abs(doorPos[0] - room.bounds.minX) < 0.5 ? room.bounds.maxX - 0.1
    : Math.abs(doorPos[0] - room.bounds.maxX) < 0.5 ? room.bounds.minX + 0.1
    : cx

  function cz(r: typeof room) { return (r.bounds.minZ + r.bounds.maxZ) / 2 }

  return (
    <group>
      {/* Screen */}
      <mesh position={[screenX, 2.2, screenZ]}>
        <boxGeometry args={[2, 1, 0.04]} />
        <meshStandardMaterial
          color={room.lightColor}
          emissive={room.lightColor}
          emissiveIntensity={0.5}
          transparent
          opacity={0.85}
        />
      </mesh>
      {/* Console desk */}
      <mesh position={[screenX, 1, screenZ + (Math.abs(doorPos[2] - room.bounds.minZ) < 0.5 ? -0.4 : 0.4)]}>
        <boxGeometry args={[2, 0.08, 0.6]} />
        <meshStandardMaterial color="#2a3245" metalness={0.2} roughness={0.2} />
      </mesh>
    </group>
  )
}

function BridgeViewport() {
  // Large screen on the front wall showing a starfield-like pattern.
  return (
    <group position={[0, 0, -11.5]}>
      {/* Viewport frame */}
      <mesh position={[0, 2, 0]}>
        <boxGeometry args={[8.5, 3.2, 0.1]} />
        <meshStandardMaterial color="#2a3245" metalness={0.2} roughness={0.2} />
      </mesh>
      {/* Viewport glass — dark with subtle blue glow */}
      <mesh position={[0, 2, 0.06]}>
        <planeGeometry args={[8, 2.8]} />
        <meshStandardMaterial color="#0a0e1a" emissive="#1a2a4a" emissiveIntensity={0.4} transparent opacity={0.9} />
      </mesh>
      {/* Fake stars on the viewport */}
      {Array.from({ length: 20 }).map((_, i) => {
        const x = (Math.random() - 0.5) * 7
        const y = 2 + (Math.random() - 0.5) * 2.5
        return (
          <mesh key={i} position={[x, y, 0.08]}>
            <sphereGeometry args={[0.02, 4, 4]} />
            <meshStandardMaterial color="#ffffff" emissive="#ffffff" emissiveIntensity={2} />
          </mesh>
        )
      })}
    </group>
  )
}

function ReactorCore() {
  const ref = useRef<Group>(null)
  useFrame(({ clock }) => {
    if (ref.current) {
      ref.current.rotation.y = clock.elapsedTime * 0.8
      ref.current.rotation.x = clock.elapsedTime * 0.3
      const pulse = 0.9 + Math.sin(clock.elapsedTime * 3) * 0.15
      ref.current.scale.setScalar(pulse)
    }
  })
  return (
    <group position={[-7, 1.5, 1]}>
      {/* Reactor core — glowing octahedron */}
      <group ref={ref}>
        <mesh>
          <octahedronGeometry args={[0.5, 0]} />
          <meshStandardMaterial color="#f97316" emissive="#f97316" emissiveIntensity={2} transparent opacity={0.8} />
        </mesh>
      </group>
      {/* Containment rings */}
      <mesh rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.8, 0.03, 8, 24]} />
        <meshStandardMaterial color="#f97316" emissive="#f97316" emissiveIntensity={0.5} transparent opacity={0.6} />
      </mesh>
      <mesh>
        <torusGeometry args={[0.8, 0.03, 8, 24]} />
        <meshStandardMaterial color="#f97316" emissive="#f97316" emissiveIntensity={0.5} transparent opacity={0.6} />
      </mesh>
    </group>
  )
}

function Bunks() {
  return (
    <group position={[8.5, 0, 1]}>
      {/* Bed frames */}
      {[0, 1.5].map((y) => (
        <mesh key={y} position={[0, 0.3 + y, 0]}>
          <boxGeometry args={[1.5, 0.12, 2]} />
          <meshStandardMaterial color="#3a3a4a" metalness={0.2} roughness={0.4} />
        </mesh>
      ))}
      {/* Mattresses */}
      {[0, 1.5].map((y) => (
        <mesh key={`mattress-${y}`} position={[0, 0.42 + y, 0]}>
          <boxGeometry args={[1.3, 0.08, 1.8]} />
          <meshStandardMaterial color="#4a5568" roughness={0.8} />
        </mesh>
      ))}
      {/* Support poles */}
      {[0.7, -0.7].map((x) => (
        <mesh key={`pole-${x}`} position={[x, 1, 0.9]}>
          <cylinderGeometry args={[0.04, 0.04, 2]} />
          <meshStandardMaterial color="#555" metalness={0.2} roughness={0.2} />
        </mesh>
      ))}
    </group>
  )
}

function CargoCrates() {
  const crates = [
    { pos: [-2, 0.5, 8], size: [1, 1, 1], color: '#4a4030' },
    { pos: [-1, 0.5, 9], size: [0.8, 0.8, 0.8], color: '#3a3525' },
    { pos: [2, 0.5, 8], size: [1.2, 0.8, 1], color: '#4a4030' },
    { pos: [1, 1.4, 9], size: [0.8, 0.8, 0.8], color: '#3a3525' },
    { pos: [3, 0.75, 9.5], size: [0.6, 1.5, 0.6], color: '#4a4030' },
  ]
  return (
    <group>
      {crates.map((c, i) => (
        <mesh key={i} position={c.pos as [number, number, number]}>
          <boxGeometry args={c.size as [number, number, number]} />
          <meshStandardMaterial color={c.color} metalness={0.2} roughness={0.6} />
        </mesh>
      ))}
    </group>
  )
}

// ── NPC ──
function NPC({ member }: { member: CrewMember }) {
  const groupRef = useRef<Group>(null)
  const interactNPC = useGameStore((state) => state.interactNPC)
  const isNear = interactNPC === member.id
  const roleInfo = CREW_ROLE_INFO[member.role]

  useFrame(({ clock }) => {
    if (groupRef.current) {
      // Gentle idle bob.
      groupRef.current.position.y = member.stationPosition[1] + Math.sin(clock.elapsedTime * 1.5 + member.id.length) * 0.02
      // Rotate to face the player when near.
      if (isNear && groupRef.current) {
        groupRef.current.rotation.y = Math.sin(clock.elapsedTime * 2) * 0.1
      }
    }
  })

  return (
    <group ref={groupRef} position={member.stationPosition}>
      {/* Body — torso */}
      <mesh position={[0, 1.1, 0]} castShadow>
        <capsuleGeometry args={[0.22, 0.6, 4, 8]} />
        <meshStandardMaterial
          color={member.assigned ? member.color : '#4a5568'}
          metalness={0.2}
          roughness={0.6}
          emissive={member.assigned ? member.color : '#000000'}
          emissiveIntensity={member.assigned ? 0.15 : 0}
        />
      </mesh>
      {/* Head */}
      <mesh position={[0, 1.65, 0]} castShadow>
        <sphereGeometry args={[0.16, 16, 16]} />
        <meshStandardMaterial color="#d4b896" roughness={0.5} />
      </mesh>
      {/* Hair / cap */}
      <mesh position={[0, 1.75, 0]}>
        <sphereGeometry args={[0.17, 16, 16, 0, Math.PI * 2, 0, Math.PI / 2]} />
        <meshStandardMaterial color={member.color} roughness={0.7} />
      </mesh>
      {/* Arms */}
      <mesh position={[-0.28, 1.1, 0]} rotation={[0, 0, 0.2]} castShadow>
        <capsuleGeometry args={[0.07, 0.5, 4, 8]} />
        <meshStandardMaterial color={member.assigned ? member.color : '#4a5568'} roughness={0.6} />
      </mesh>
      <mesh position={[0.28, 1.1, 0]} rotation={[0, 0, -0.2]} castShadow>
        <capsuleGeometry args={[0.07, 0.5, 4, 8]} />
        <meshStandardMaterial color={member.assigned ? member.color : '#4a5568'} roughness={0.6} />
      </mesh>
      {/* Legs */}
      <mesh position={[-0.12, 0.35, 0]} castShadow>
        <capsuleGeometry args={[0.09, 0.4, 4, 8]} />
        <meshStandardMaterial color="#2a2a3a" roughness={0.7} />
      </mesh>
      <mesh position={[0.12, 0.35, 0]} castShadow>
        <capsuleGeometry args={[0.09, 0.4, 4, 8]} />
        <meshStandardMaterial color="#2a2a3a" roughness={0.7} />
      </mesh>

      {/* Role indicator ring on the floor */}
      <mesh position={[0, 0.03, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.55, 0.7, 32]} />
        <meshStandardMaterial
          color={member.color}
          emissive={member.color}
          emissiveIntensity={member.assigned ? 1.0 : 0.3}
          transparent
          opacity={isNear ? 1 : 0.5}
          side={2}
        />
      </mesh>

      {/* Interaction prompt — floating marker when near */}
      {isNear && (
        <group position={[0, 2.3, 0]}>
          <mesh>
            <sphereGeometry args={[0.06, 8, 8]} />
            <meshStandardMaterial color="#22d3ee" emissive="#22d3ee" emissiveIntensity={3} />
          </mesh>
          {/* Pulsing outer ring */}
          <mesh rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[0.1, 0.12, 16]} />
            <meshStandardMaterial color="#22d3ee" emissive="#22d3ee" emissiveIntensity={2} transparent opacity={0.6} side={2} />
          </mesh>
        </group>
      )}

      {/* Name label when assigned */}
      {member.assigned && (
        <mesh position={[0, 2.0, 0]}>
          <sphereGeometry args={[0.04, 6, 6]} />
          <meshStandardMaterial color={roleInfo.color} emissive={roleInfo.color} emissiveIntensity={2} />
        </mesh>
      )}
    </group>
  )
}
