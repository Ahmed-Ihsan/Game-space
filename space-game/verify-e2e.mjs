/**
 * Browser smoke test: flies the ship for real and checks the game responds.
 * Playwright is intentionally not a dependency of this project, so install it
 * on demand:
 *
 *   npm run dev
 *   npm install --no-save playwright
 *   node verify-e2e.mjs
 *
 * Renders through SwiftShader, so it works on machines with no GPU.
 */
import { chromium } from 'playwright'

const URL = process.env.GAME_URL ?? 'http://localhost:5173'
const problems = []

const browser = await chromium.launch({
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
})
const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 })
const page = await context.newPage()
page.on('console', (m) => {
  if (m.type() === 'error' || m.type() === 'warning') problems.push(`console.${m.type()}: ${m.text()}`)
})
page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`))

await page.goto(URL, { waitUntil: 'networkidle' })
await page.waitForTimeout(2500)

// Start the game — click "Play Solo" on the lobby overlay.
const playBtn = await page.$('.lobby-play-solo')
if (playBtn) {
  await playBtn.click()
  await page.waitForTimeout(3000)
}

const canvas = await page.evaluate(() => {
  const el = document.querySelector('canvas')
  if (!el) return { present: false }
  const gl = el.getContext('webgl2') ?? el.getContext('webgl')
  return { present: true, width: el.width, height: el.height, hasContext: Boolean(gl) }
})
console.log('canvas:', JSON.stringify(canvas))

// Upstream: @react-three/fiber constructs a THREE.Clock internally.
const KNOWN_UPSTREAM = [/THREE\.Clock: This module has been deprecated/]

const speed = () => page.textContent('.hud-speed .hud-readout')
const score = () => page.textContent('.hud-value')
const guide = async () => {
  const el = await page.$('.hud-guide')
  return {
    angle: Number(await el.getAttribute('data-angle')),
    offset: Number(await el.getAttribute('data-offset')),
    ahead: (await el.getAttribute('data-ahead')) === 'true',
    locked: (await el.getAttribute('data-locked')) === 'true',
    distance: Number(await page.textContent('.hud-distance')),
  }
}

console.log('idle speed:', await speed(), '| score:', await score())
await page.screenshot({ path: 'verify-1-idle.png' })

// Thrust straight ahead, cursor held at the neutral centre.
await page.mouse.move(640, 400)
await page.keyboard.down('w')
await page.waitForTimeout(2500)
const thrustSpeed = await speed()
console.log('after 2.5s thrust:', thrustSpeed)
await page.screenshot({ path: 'verify-2-thrust.png' })

// Steer: hold the cursor well right of centre and keep thrusting.
await page.mouse.move(1150, 300)
await page.waitForTimeout(2500)
console.log('while turning:', await speed())
await page.screenshot({ path: 'verify-3-turn.png' })

// Brake and confirm the ship slows.
await page.keyboard.up('w')
await page.mouse.move(640, 400)
await page.keyboard.down('s')
await page.waitForTimeout(1500)
const brakeSpeed = await speed()
await page.keyboard.up('s')
console.log('after braking:', brakeSpeed)

// Autopilot: steer by the HUD guidance arrow, exactly as a player reads it.
// Placing the cursor along the arrow's direction is the whole control scheme.
const startGuide = await guide()
console.log('guide before chasing:', JSON.stringify(startGuide))
let everLocked = false
let thrusting = false
let braking = false
const setKey = async (key, want, is) => {
  if (want === is) return want
  await (want ? page.keyboard.down(key) : page.keyboard.up(key))
  return want
}

for (let i = 0; i < 90; i += 1) {
  const { angle, offset, locked, distance } = await guide()
  everLocked ||= locked

  // Proportional control: ease off the stick as the nose comes onto the target.
  // Full deflection while already aligned just flies a circle around the orb.
  const deflection = Math.min(1, offset * 6) * 330
  const radians = (angle * Math.PI) / 180
  // angle 0 is up and grows clockwise; DOM y grows downward.
  await page.mouse.move(640 + Math.sin(radians) * deflection, 400 - Math.cos(radians) * deflection)

  // Throttle management, the way a player learns to fly: turn radius is
  // speed / turn rate, so you must slow down to swing onto a close target.
  const wantThrust = offset < 0.12 || distance > 160
  const wantBrake = !wantThrust && offset > 0.3 && distance < 120
  thrusting = await setKey('w', wantThrust, thrusting)
  braking = await setKey('s', wantBrake, braking)

  await page.waitForTimeout(220)
  if (Number(await score()) >= 3) break
}
if (thrusting) await page.keyboard.up('w')
if (braking) await page.keyboard.up('s')
const finalScore = await score()
const endGuide = await guide()
console.log('score after chasing orbs:', finalScore, '| guide now:', JSON.stringify(endGuide))
await page.screenshot({ path: 'verify-4-chase.png' })

const parse = (text) => Number.parseFloat(String(text).replace(/[^\d.-]/g, ''))
const unexpected = problems.filter((p) => !KNOWN_UPSTREAM.some((re) => re.test(p)))
const results = [
  ['canvas has a live WebGL context', canvas.present && canvas.hasContext],
  ['thrust raises speed above zero', parse(thrustSpeed) > 5],
  ['brake lowers speed again', parse(brakeSpeed) < parse(thrustSpeed)],
  ['guidance reports a real orb distance', startGuide.distance > 0],
  ['lock-on engages while chasing', everLocked],
  ['steering by the guide arrow collects orbs', parse(finalScore) > 0],
  ['no unexpected console or page errors', unexpected.length === 0],
]

console.log('\n--- checks ---')
for (const [name, ok] of results) console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}`)
if (problems.length > 0) console.log('\nconsole output seen:\n' + problems.join('\n'))

await context.close()
await browser.close()
process.exit(results.every(([, ok]) => ok) ? 0 : 1)
