# Ship Interior Rooms — Design Spec

## Overview

Add a first-person explorable ship interior with 4 rooms connected by a central corridor. The player enters via pressing **H** while flying in space. Inside, they walk around and interact with 5 crew NPCs to assign roles that provide passive flight bonuses.

## Entry/Exit

- **Enter**: Press **H** while in space (not during countdown/gameover, not while on planet surface)
- **Exit**: Press **H** again, or press **Esc**
- Space simulation pauses while inside (same as surface mode)
- Ship position/orientation preserved — resumes exactly where you left off

## Rooms (4)

Layout: central vertical corridor with rooms branching off.

### Bridge (top)
- Entry point when you press H
- Large viewport screen showing simplified starfield
- Navigation console
- **Pilot NPC** — provides +15% turn rate when assigned

### Engine Room (left of corridor)
- Reactor console with animated glow
- Engine hum ambient
- **Engineer NPC** — provides +20% boost duration when assigned

### Crew Quarters (right of corridor)
- Beds, lockers, warm lighting
- **Medic NPC** — provides +25% shield regen when assigned
- **Gunner NPC** — provides +10% weapon damage when assigned

### Cargo Bay (bottom)
- Storage containers, crates
- **Quartermaster NPC** — provides +25% score gain when assigned

## Crew System

### Data Model
```typescript
interface CrewMember {
  id: string
  name: string
  role: 'pilot' | 'engineer' | 'medic' | 'gunner' | 'quartermaster'
  room: 'bridge' | 'engine' | 'quarters' | 'cargo'
  assigned: boolean
  color: string  // uniform color
  stationPosition: [number, number, number]  // where they stand
}
```

### Bonuses (applied during flight in GameLoop)
| Role | Bonus | Effect |
|------|-------|--------|
| Pilot | +15% turn rate | Multiplier on steering response |
| Engineer | +20% boost duration | Extends Shift boost time |
| Medic | +25% shield regen | Faster shield recovery |
| Gunner | +10% weapon damage | Bullet damage multiplier |
| Quartermaster | +25% score gain | Score pickup multiplier |

All bonuses stack. Unassigned crew provide no bonus.

### Interaction
- Walk up to an NPC (within ~2 meters)
- Press **F** to interact
- A panel slides in showing: NPC name, role, current status (assigned/unassigned), bonus description
- Button to assign/unassign
- Press **Esc** or click away to close panel

## Scene Architecture

### New Files
1. `src/game/shipInterior.ts` — Crew data, room definitions, bonus calc helpers
2. `src/scene/ShipInterior.tsx` — 3D scene: rooms, corridors, NPCs, lighting
3. `src/scene/InteriorController.tsx` — First-person WASD controller (simplified from SurfaceController)
4. `src/ui/ShipInteriorUI.tsx` — HUD overlay: room name, interaction prompt, crew panel
5. `src/styles/ship-interior.css` — Styling for interior UI

### Store Additions (`src/game/store.ts`)
```typescript
shipInteriorMode: { active: boolean }
crew: CrewMember[]
enterShipInterior: () => void
exitShipInterior: () => void
assignCrew: (id: string) => void
unassignCrew: (id: string) => void
```

### App.tsx Scene Switching
```tsx
{shipInteriorActive ? <ShipInterior /> 
  : surfaceActive ? <PlanetSurface /> 
  : <Scene />}
```

### InteriorController
- First-person camera at eye height (~1.7 units)
- WASD movement, mouse look (pointer lock)
- Collision with walls (simple AABB or bounding boxes per room)
- F key to interact with nearest NPC
- H or Esc to exit

### ShipInterior Scene
- Dark metallic walls (BoxGeometry with metallic material)
- Cyan accent strips (emissive thin boxes along walls/floor)
- Corridor floor grates
- Room-specific lighting:
  - Bridge: cool blue point lights
  - Engine room: warm orange point lights + reactor glow
  - Crew quarters: soft warm light
  - Cargo bay: dim yellow overhead
- NPCs: capsule geometry with role-colored uniforms, gentle idle animation
- Console screens: planes with emissive materials and animated canvas textures
- Bridge viewport: large plane showing starfield (simplified)

## Visual Style
- Dark metallic walls with cyan accent strips (matches game theme)
- Glowing console screens
- Corridor floor grates with light from below
- NPCs as capsule figures with role-colored uniforms
- Room-specific colored lighting

## Game Loop Integration
In `GameLoop.tsx`, when `gamePhase === 'playing'`:
- Read `crew` array from store
- For each assigned crew member, apply their bonus multiplier
- Pilot: `turnRate *= 1.15`
- Engineer: `boostDuration *= 1.20`
- Medic: `shieldRegen *= 1.25`
- Gunner: `weaponDamage *= 1.10`
- Quartermaster: `scoreMultiplier *= 1.25`

## Constraints
- Ship interior only accessible when `gamePhase === 'playing'`
- Not accessible during countdown or gameover
- Not accessible when surface mode is active
- Space simulation pauses while inside (ship frozen, enemies frozen)
- No combat inside the ship — purely a management hub
