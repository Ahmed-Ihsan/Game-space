# Mobile tilt + touch-button controls

## Goal
Let the space game be playable on phones and tablets that have no physical keyboard.

## Controls
- **Steer**: device tilt (pitch, yaw, roll) via `deviceorientation`.
- **Thrust**: right-side on-screen button (tap/hold).
- **Brake**: left-side on-screen button (tap/hold).
- **Fallback**: desktop mouse/keyboard continues to work unchanged.

## Launch flow
1. Show an overlay: "Tap to pilot".
2. On tap, request `DeviceOrientationEvent.requestPermission()` on iOS, hide the overlay, and enter fullscreen.
3. Capture the first stable orientation as a neutral offset so the user can hold the phone at a comfortable angle.

## Implementation notes
- `useInput` will mutate the same `FlightInput` object, adding listeners for `deviceorientation` and touch events.
- `tiltToPointer` normalises `beta`/`gamma` to the existing `pointer: { x, y }` range, with dead-zone and clamps.
- Roll from Z-axis twist is optional; if twist is unavailable, roll stays 0.
- Touch handlers call `preventDefault` to stop zoom/scroll/pull-to-refresh.
- UI is DOM overlay only; no R3F changes.

## Verification
- `npm test` (new tilt normalisation tests + existing tests pass).
- `npm run lint` and `npm run build` clean.
- Manual check on a mobile device or devtools mobile emulation.
