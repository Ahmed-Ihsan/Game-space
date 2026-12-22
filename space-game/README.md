# Space Game

A 3D space combat game built with Three.js and React Three Fiber. Fly a ship
through space, collect orbs, fight enemies, mine planets, land on voxel worlds,
build military bases, and manage your crew.

## Quick Start

```bash
cd space-game
npm install
npm run dev     # vite dev server on http://localhost:5173
```

To play online, start the game server as well, then choose **Play online**:

```bash
npm run server  # WebSocket server on port 3001
```

## Features

### Space Flight
- Physics-based flight with thrust, brake, roll, and boost
- Mouse steering — distance from screen centre sets turn rate
- Lock-on guidance arrow pointing at the nearest orb
- Planet slingshot gravity assists
- Cockpit and chase camera views (press `V` to toggle)

### Combat
- Laser projectiles with energy cost
- Triple-shot power-up
- Enemy fighters, interceptors, and bombers with AI
- Asteroid fields with collision damage
- Black holes with gravitational pull
- One boss planet, the largest in the system, that fires back
- Combo system for consecutive kills
- Shield, speed boost, and triple-shot power-ups

### Planet Surfaces (Voxel Mode)
- Land on any planet (press `L` when near) to enter Minecraft-style surface mode
- Break and place blocks with raycast targeting
- 6 ore types: coal, iron, gold, diamond, emerald, ruby — each with score rewards
- 3D noise cave generation with worm-like tunnels
- Ore veins clustered by biome and depth
- Day/night cycle with sun, moon, and stars
- Sprint, crouch, and fly mode (double-tap Space)
- 9-slot hotbar (keys 1-9)

### World Generation
- 4 planet biomes: rocky, ice, lava, gas
- 128x128x64 voxel world (4x larger than original)
- Every world is built around a landmark you see on landing: a stone arch over a
  lagoon (rocky), the skeleton of a frozen leviathan (ice), a volcano of basalt
  columns with lava falls (lava), hanging islands over a sea of clouds (gas)
- Two looks per biome, chosen by the planet's seed, each with its own day, dusk,
  and night
- The sky shows the planet's own moons and rings, and its nearest neighbour

### Slower Devices
- Light is baked into the terrain, so there are no shadow maps or lamps to draw
- Worlds are built in the background while you fly towards them
- Detail drops by itself when frames are slow; "Planet detail" in the settings
  fixes it at high or low

### Base Building
- Claim a planet as your base
- 8 structure types: command center, turret, shield, barracks, reactor, hangar, radar, storage
- Upgrade structures up to level 3
- Structures cost score (resources)
- Every structure does something near its planet: turrets fire at enemies,
  barracks send defenders, the shield cuts hull damage, the reactor refills
  energy faster, the hangar repairs the ship on landing, the radar points at the
  nearest enemy, and storage adds points to every orb

### Online Play
- The server runs the match: it owns hull, energy, lives, and score
- Everyone flies in the same system, built from the server's seed
- Points for orbs, enemies, planets, and rival pilots
- Landing and bases are solo only

### Ship Interior
- Walk around inside your ship (press `H` in space): a glass-domed hub, the
  bridge, the reactor, a lounge, and a training bay. Solo only, and the round waits for you
- Five views through the windows: the real system around you, a tour of its
  planets, a black hole, a star nursery, and an aurora
- Four training drills with medals and saved best scores: target range,
  low-gravity hoops, reactor sequence, docking simulator
- A button you should not press, a jukebox, a vending machine, and the ship's cat
- Talk to the crew and assign them to roles
- Crew bonuses: turn rate, boost length, hull repair, damage to planets, score gain

### Progression
- Objective system: collect orbs, destroy enemies
- Round timer with game-over state
- Kill feed
- Score and combo tracking

## Controls

### Space Mode

| Input | Action |
|-------|--------|
| Mouse | Steer (distance from centre = turn rate) |
| `W` / `Space` | Thrust |
| `S` | Airbrake |
| `Q` / `E` | Roll |
| `Shift` | Boost (costs energy) |
| Click | Fire laser |
| `V` | Toggle cockpit/chase camera |
| `L` | Land on nearby planet |
| `H` | Enter ship interior |
| `M` / `Tab` | Map |
| `B` | Bases (also on a planet, where you can build) |
| `Esc` | Pause |

### Inside the Ship

| Input | Action |
|-------|--------|
| `W` `A` `S` `D` / Mouse | Walk / look |
| `Shift` | Run |
| `F` | Use, or talk. Anything yellow can be used |
| Click / `Space` | Start a drill, then shoot or throw |
| `1`-`4` | Reactor bands, top to bottom |
| `H` / `Esc` | Leave the drill, then the ship |

### Touch

Tilt to steer, with buttons for thrust, brake, boost, and fire. **Land** and
**Bases** appear near a planet. On foot, use the stick to walk, drag to look, and
the buttons to place, break, and jump. The ship interior opens from the menu.

### Surface Mode

| Input | Action |
|-------|--------|
| `W` `A` `S` `D` | Move |
| Mouse | Look |
| `Space` | Jump (double-tap for fly mode) |
| `Shift` | Sprint |
| `Ctrl` | Crouch (prevents walking off edges) |
| Left click | Break block |
| Right click | Place block |
| `1`-`9` | Select hotbar slot |
| `L` | Launch back to space |

## Project Layout

```
space-game/
├── src/
│   ├── game/           # Simulation core — pure logic, no React/WebGL
│   │   ├── constants.ts        # Tunable gameplay constants
│   │   ├── flight.ts           # Ship physics
│   │   ├── planets.ts          # Planet creation, collision, mining
│   │   ├── voxelGen.ts         # Voxel world generation (biomes, caves, ores)
│   │   ├── voxelWorld.ts       # Voxel block access (solid check, raycast)
│   │   ├── base.ts             # Military base system
│   │   ├── shipInterior.ts     # Crew system
│   │   ├── cabin/              # Ship interior: floor plan, drills, views, lines
│   │   ├── store.ts            # Zustand state container
│   │   ├── storeHelpers.ts     # Shared guide/game-phase helpers
│   │   ├── weapons.ts          # Projectiles
│   │   ├── enemies.ts          # Enemy AI
│   │   ├── baseEffects.ts      # What base structures do in space
│   │   ├── arena.ts            # The online match, run by the server
│   │   └── ...                 # asteroids, blackholes, powerups, etc.
│   ├── systems/
│   │   ├── GameLoop.tsx        # Main useFrame — drives the simulation
│   │   ├── gameLoopHelpers.ts  # Combat/death/respawn helpers
│   │   └── guidanceCompute.ts  # HUD guidance calculation
│   ├── scene/                  # Three.js rendering components
│   │   ├── Ship.tsx            # Ship model
│   │   ├── Planets.tsx         # Planet rendering
│   │   ├── VoxelTerrain.tsx    # Voxel world renderer
│   │   ├── SurfaceController.tsx  # First-person surface controller
│   │   ├── surfaceHelpers.ts   # Surface constants + collision
│   │   ├── cabin/              # Ship interior: hull, furniture, crew, drills, skies
│   │   └── ...                 # stars, nebula, explosions, etc.
│   ├── ui/                     # React DOM UI (HUD, menus, overlays)
│   ├── hooks/                  # useInput, useMultiplayer
│   ├── audio/                  # Audio engine
│   └── styles/                 # CSS
├── server/                     # Multiplayer server (sockets around game/arena.ts)
├── verify-e2e.mjs              # Playwright e2e smoke test
└── docs/                       # Design specs
```

### Architecture Notes

- **`src/game/`** is deliberately free of React and WebGL, so it is unit tested
  in a plain Node environment.
- Per-frame state (the ship transform) lives outside React in
  `src/game/shipState.ts`. The Zustand store only holds what the HUD displays,
  written on pickups and on a 100ms tick — never per frame.
- The simulation core (`src/game/`) → rendering (`src/scene/`) dependency
  direction is one-way. No circular dependencies.
- `GameLoop.tsx` is the single `useFrame` that drives the simulation. Combat,
  death, and respawn logic is extracted into `gameLoopHelpers.ts`.
- `SurfaceController.tsx` handles first-person voxel mode. Physics constants and
  collision detection are extracted into `surfaceHelpers.ts`.

- Inside the ship, the space outside is a separate scene drawn first
  (`cabin/SpaceView.tsx`) with the cabin drawn over it, so windows are real holes
  and sunlight comes in through them.

## Verifying

```bash
npm test        # 465 unit tests over the simulation core
npm run lint    # eslint
npm run build   # tsc -b && vite build
```

### E2E Smoke Test

```bash
npm install --no-save playwright
node verify-e2e.mjs
```

This plays the game through SwiftShader (works without a GPU) and verifies:
- Canvas has a live WebGL context
- Thrust raises speed above zero
- Brake lowers speed again
- Guidance reports a real orb distance
- Lock-on engages while chasing
- Steering by the guide arrow collects orbs
- No unexpected console or page errors

## Tech Stack

- **Three.js** — 3D rendering
- **React Three Fiber** — React renderer for Three.js
- **React** — UI components
- **Zustand** — State management
- **Vite** — Build tool and dev server
- **Vitest** — Unit testing
- **Playwright** — E2E testing
- **TypeScript** — Type safety throughout
