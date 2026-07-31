# Space Game — Design

Date: 2026-07-28

## Goal

A standalone 3D space game where the player flies a ship with mouse-look steering
and collects endlessly respawning energy orbs. Built with three.js and React Three
Fiber (R3F).

## Scope

In scope:

- Procedural low-poly ship (no external asset files).
- Arcade "cursor-offset" mouse steering plus keyboard thrust, brake and roll.
- Damped chase camera.
- Instanced starfield anchored to the camera, plus wrapping near dust for parallax.
- Instanced emissive orbs that respawn after collection; running score.
- HUD showing score, speed, a controls hint, and a direction arrow to the nearest orb.
- Unit tests over the pure game logic, plus a browser smoke test.

Out of scope (YAGNI): shooting, enemies, planets, audio, post-processing,
multiplayer, persistence, mobile touch controls.

## Location and stack

The app lives at `space-game/`, a sibling of `portfolio/`. The portfolio app is
untouched — the root `.gitignore` deliberately ignores it.

- Vite 8, React 19, TypeScript
- `three@0.185.x`, `@react-three/fiber@9.x`, `@react-three/drei@10.x`
- `zustand` for UI-facing game state
- `vitest` for logic tests (node environment, no browser required)

## Architecture

The design separates a pure simulation core from a thin rendering shell.

**Rule: nothing that runs every frame writes to React state.** The ship transform
lives in a mutable ref that the render components read. The zustand store holds
only values the UI displays, and is written on discrete events (an orb pickup),
never per frame. This avoids a React re-render at 60 Hz.

```
space-game/src/
  game/
    constants.ts  every tuning value, in one place
    rng.ts        seeded mulberry32 RNG                   [pure]
    flight.ts     stepFlight(state, input, dt)            [pure]
    pointer.ts    normalizePointer, with a dead zone      [pure]
    pickups.ts    collectPickups / randomOrbPosition      [pure]
    guidance.ts   nearestOrb / guideAngle / guideOffset   [pure]
    chase.ts      chaseTarget, with lag compensation      [pure]
    space.ts      wrapAround, for the dust field          [pure]
    shipState.ts  the one mutable ship, outside React
    store.ts      zustand: score, speed, guide, orbs
  systems/
    GameLoop.tsx  the single useFrame driver
  scene/
    Scene.tsx     lights, fog, composition
    Ship.tsx      procedural hull, plume and engine flare
    ChaseCamera.tsx
    Starfield.tsx distant points, camera-anchored
    Dust.tsx      near points, wrapped around the camera
    Orbs.tsx      instanced icosahedra plus halo points
    dotTexture.ts soft round sprite for all point clouds
  hooks/
    useInput.ts   pointer + keyboard into a stable object
  ui/
    HUD.tsx       score, speed, guidance, controls hint
    WebGLBoundary.tsx
  App.tsx         Canvas + HUD + WebGL error boundary
```

### Data flow

```
pointer/keys -> useInput -> GameLoop.useFrame
                              |- stepFlight(ship, input, dt) -> ship
                              |- collectPickups(orbs, pos, r) -> store.collect()
                              '- every 100ms: store.setSpeed / setGuide
ship -> Ship, ChaseCamera (read it directly, write to three.js objects)
store -> HUD (re-renders on pickup, and at most 10x a second)
```

## Flight model

`stepFlight(state, input, dt)` is a pure function over
`{ position, quaternion, velocity, bank }`.

- The pointer offset from screen centre, normalised to `-1..1`, sets **angular
  rates** (not absolute angles): `yawRate = -x * YAW_RATE`,
  `pitchRate = -y * PITCH_RATE`, applied in ship-local space via quaternion
  multiplication. Local-space rates avoid gimbal lock and give dogfighter feel.
- Thrust accelerates along the ship's local `-Z`. Velocity has linear drag, so
  top speed is bounded by `thrust / drag` rather than a hard clamp.
- Brake applies stronger drag. Roll is keyboard-driven (`Q`/`E`).
- Visual bank: the ship rolls into turns proportional to `pointer.x`, damped
  toward the target angle. This is the main thing that sells the movement.
- **Soft boundary**: beyond `WORLD_RADIUS` an inward acceleration proportional to
  the overshoot pulls the ship back. No hard wall, no teleport wrap, and the
  player cannot get lost.
- `dt` is clamped to a maximum of `1/30` s so that a backgrounded tab cannot
  tunnel the ship through orbs on resume.

Tuning is interdependent, and was corrected during implementation: turn radius is
`speed / turn rate`, so with the original 60 u/s² thrust and 1.1 rad/s yaw the
ship's 55-unit turn circle was wider than the distance to a nearby orb, and it
could only spiral around one forever. Thrust and the turn rates are now set so
that flat out the turn radius is roughly 40 units, well inside `WORLD_RADIUS`.
Slowing down still tightens the turn, so throttle control is the real skill.

## Chase camera

A first-order smoothing filter settles `v / k` behind whatever it follows, so a
naive lerp made the chase distance grow with speed — the ship visibly shrank into
the distance at speed and loomed when stopped. `chaseTarget` leads by exactly that
amount, which cancels the lag. Orientation is slerped from the ship's quaternion
rather than using `lookAt`, since the two share a `-Z` forward axis and a fixed up
vector would flip the view when flying upside down.

## Collectibles

Orbs are `{ id, position, phase }` records in the store. Collision is a
squared-distance test against a generous pickup radius, since the ship moves
fast and precision hit-testing would feel unfair.

On pickup: score increments and that orb respawns at a fresh seeded-random
position, rejected if closer than `MIN_SPAWN_DISTANCE` to the ship so orbs never
appear in the player's face. The orb count stays constant, so the game is an
endless sandbox with no failure state.

## Finding the orbs

An early build was unplayable for a reason the unit tests could not see: 24 orbs
scattered through a 500-unit sphere are so sparse that flying blind almost never
finds one. Two things fix it. The play volume is small enough to give real orb
density, and every orb carries a soft additive halo so it reads as a beacon from
across the volume. On top of that the HUD draws an arrow around the reticle
pointing at the nearest orb, with its distance, whether it is ahead or behind,
and a lock-on state once the nose is on target. `guidance.ts` supplies the maths:
`nearestOrb`, the arrow's `guideAngle`, and `guideOffset` for the lock-on.

## Error handling

- An error boundary wraps `<Canvas>`; if WebGL is unavailable or context creation
  fails the user sees an explanatory fallback instead of a blank page.
- `useInput` removes all window listeners on unmount.
- `dt` clamping and the spawn-distance rejection loop are bounded (fixed retry
  count, then accept) so neither can hang a frame.

## Testing

`vitest` runs in the node environment because the simulation core has no DOM or
WebGL dependency.

- `flight.test.ts`: thrust accelerates along the current heading; speed converges
  to the drag-determined cap; brake decays velocity faster than coasting;
  positive `pointer.x` yaws in the expected direction; past `WORLD_RADIUS` the
  net acceleration points back toward the origin; large `dt` is clamped.
- `pickups.test.ts`: an orb inside the pickup radius is collected and one outside
  is not; a respawned orb lies inside the world bounds and beyond the minimum
  spawn distance; the seeded RNG produces a deterministic sequence.
- `pointer.test.ts`: centre reads as no input, edges as full deflection, the DOM
  y axis is flipped, and the dead zone ramps up continuously.
- `chase.test.ts`: the chase distance is the same at 10 u/s as at 95 u/s, and the
  uncompensated version demonstrably is not.
- `guidance.test.ts`: nearest-orb selection, arrow angles, and off-axis offset.
- `store.test.ts`: flying onto an orb scores it and respawns it away from the
  ship, the orb array keeps its identity, and a stale id cannot inflate the score.

`verify-e2e.mjs` is a browser smoke test on top of that: it drives a real
Chromium through SwiftShader, checks the WebGL context comes up clean, then
*plays the game* by reading the HUD guidance arrow and steering toward orbs,
asserting that thrust raises speed, braking lowers it, lock-on engages and the
score goes up. Playwright is deliberately not a project dependency; the file
documents the one-line install. It is what caught the sparse-orb, turn-radius and
chase-distance problems, none of which a unit test could have seen.

Scripts: `npm run dev`, `npm run build`, `npm run test`, `npm run lint`.
