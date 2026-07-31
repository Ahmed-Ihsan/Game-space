# Repository notes

Two independent apps live here:

- `portfolio/` — the Next.js portfolio site. **The root `.gitignore` ignores this
  directory**, so agent tooling cannot read or edit anything inside it. That is
  deliberate; do not remove the ignore rule without being asked.
- `space-game/` — standalone three.js / React Three Fiber space game (Vite).

Nothing under `portfolio/` is tracked by git, and the repo's only commit still
contains the original root-level Next.js app that was later moved into
`portfolio/`, so `git status` shows those files as deleted. Leave that alone
unless asked to sort it out.

## space-game

```bash
cd space-game
npm install
npm run dev     # vite dev server on :5173
npm test        # vitest, node environment
npm run lint    # eslint
npm run build   # tsc -b && vite build
```

Verification notes:

- The simulation core in `src/game/` is deliberately free of React and WebGL, so
  it is unit tested in a plain node environment. Put game logic there, not in
  components.
- `verify-e2e.mjs` is a Playwright smoke test that actually plays the game
  through SwiftShader (works without a GPU). Playwright is not a dependency;
  install it on demand with `npm install --no-save playwright`. Chromium binaries
  are already cached in `%LOCALAPPDATA%\ms-playwright`.
- `@react-three/fiber` constructs a `THREE.Clock` internally, so a
  `THREE.Clock: This module has been deprecated` console warning is expected and
  is not caused by this code.
- `eslint-plugin-react-hooks` v7's purity rules conflict with R3F, whose whole
  model is mutating three.js objects inside `useFrame`. `react-hooks/immutability`
  is therefore disabled for `src/scene/` and `src/systems/` only.
- `npm create vite@latest -- --template react-ts` silently drops the `--template`
  flag and scaffolds a vanilla app. Call `npx create-vite@<version> <dir> -t
  react-ts` directly instead.
