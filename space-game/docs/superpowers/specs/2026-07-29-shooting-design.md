# Shooting system

## Goal
Let the player fire projectiles to destroy enemy ships and planets.

## Controls
- **Fire**: tap/click (desktop), on-screen fire button (mobile, right side above thrust). Also `KeyF` on desktop.
- **Energy bar**: starts at 100, each shot costs 25, recharges 20/sec. Cannot fire below 25.
- HUD shows a new cyan energy bar.

## Projectiles
- Small bright cyan spheres, travel at 220 u/s along ship forward axis.
- Lifetime 2.5s, then despawn. Capped at ~30 active.
- Deal 25 damage per hit.

## Targets
1. **Enemy ships** — spawn at world edge every ~12s, max 6 alive. Seek AI (turn toward player, thrust). Contact with player bounces player and drains 30 energy. One hit destroys enemy → +5 score + explosion.
2. **Planets** — HP = `radius * 3` (~50–115). At 0 HP planet explodes, gravity well vanishes, clustered orbs respawn elsewhere. +20 score.

## Architecture (testable pure core)
- `weapons.ts`: `createProjectile`, `stepProjectiles`, `projectileHits`.
- `enemies.ts`: `createEnemies`, `stepEnemies` (seek AI), `enemyHitsShip`.
- `planets.ts`: add `hp` to `Planet`, `damagePlanet` pure function.
- Energy + score + arrays in zustand store (stable, mutated in place).
- `GameLoop` steps projectiles + enemies, checks hits, updates store on HUD interval.
- Scene: `Projectiles.tsx`, `Enemies.tsx`, `Explosions.tsx`.
- Input: `fire` boolean in `FlightInput`.

## Build order
1. Energy + fire input + projectiles (fly, no targets)
2. Shoot orbs (validates hit detection)
3. Enemy ships + AI + shooting them
4. Planet HP + destruction + explosions

## Testing
- `weapons.test.ts`, `enemies.test.ts`, `planets.test.ts` additions.
- Existing tests stay green (shooting is additive).
