# Game-space

A repository workspace containing a standalone 3D space-combat game in `space-game/` and a separate portfolio-related directory that is ignored by the root Git configuration.

## Main application: Space Game

The `space-game/` directory contains a browser-based 3D game built with React, Three.js, and React Three Fiber.

The game README documents:

- Physics-based spacecraft flight and camera modes.
- Combat with projectiles, enemy AI, asteroids, and power-ups.
- Procedurally generated planets and voxel surface exploration.
- Mining, resource collection, and base building.
- Ship interiors and crew management.
- Objectives, score, combos, and progression.

## Run the game

```bash
cd space-game
npm install
npm run dev
```

Vite serves the development application locally (default port 5173).

## Quality checks

From `space-game/`:

```bash
npm test
npm run lint
npm run build
```

An optional multiplayer server can be started with:

```bash
npm run server
```

## Technology

- React
- TypeScript
- Three.js
- React Three Fiber
- Zustand
- Vite
- Vitest

## Repository note

The root `.gitignore` intentionally ignores the `portfolio/` directory. The tracked application documented here is `space-game/`; do not assume the ignored portfolio files are part of this repository's current tracked contents.

For detailed gameplay controls, architecture, and feature descriptions, see [space-game/README.md](space-game/README.md).

## Status

Active development workspace. Refer to the application-level documentation and scripts for current implementation details.
