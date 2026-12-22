import { Color, Vector3, type PerspectiveCamera } from 'three'
import type { Hour, Look } from '../../game/worlds/looks'
import { clamp01, ease } from '../../game/worlds/noise'

/**
 * The time of day and the light that comes with it, shared by everything drawn
 * on a planet. The land fades into exactly the colour the sky has behind it, so
 * there is never an edge where the world stops.
 */

/** 0 is sunrise, 0.25 noon, 0.5 sunset. The controller moves it while you walk. */
export const surfaceClock = { day: 0 }

const HOURS = ['zenith', 'horizon', 'halo', 'sun', 'ambient'] as const
type Swatch = Record<(typeof HOURS)[number], Color>

const swatch = (hour: Hour) => Object.fromEntries(HOURS.map((key) => [key, new Color(hour[key])])) as Swatch

/** How strong direct light is by day, at dusk and by night. */
const SUN_POWER = [0.95, 0.84, 0.34]
const AMBIENT_POWER = [0.64, 0.72, 0.66]

export class Atmosphere {
  readonly uniforms = {
    uTime: { value: 0 },
    /** Towards whatever is lighting the ground: the sun, or the moon at night. */
    uLight: { value: new Vector3(0, 1, 0) },
    uSun: { value: new Vector3(0, 1, 0) },
    uLightColor: { value: new Color() },
    uAmbient: { value: new Color() },
    uZenith: { value: new Color() },
    uHorizon: { value: new Color() },
    uHalo: { value: new Color() },
    uGlow: { value: new Color() },
    /** 1 in full night. */
    uNight: { value: 0 },
    /** One over the distance where the land is lost in the haze. */
    uFog: { value: 0.01 },
    /** Screen pixels covered by one block, one block away. */
    uPixels: { value: 500 },
  }

  private readonly day: Swatch
  private readonly dusk: Swatch
  private readonly night: Swatch

  constructor(look: Look) {
    this.day = swatch(look.day)
    this.dusk = swatch(look.dusk)
    this.night = swatch(look.night)
    this.uniforms.uGlow.value.set(look.glow)
  }

  /** `sight` is how far the land reaches. */
  update(day: number, time: number, sight: number, camera: PerspectiveCamera, pixelHeight: number): void {
    const u = this.uniforms
    const angle = day * Math.PI * 2
    const height = Math.sin(angle)
    const dayness = ease(0.06, 0.42, height)
    const nightness = ease(0.02, -0.26, height)
    const parts = [dayness, clamp01(1 - dayness - nightness), nightness]

    u.uTime.value = time
    u.uNight.value = nightness
    u.uFog.value = 1.3 / sight
    u.uPixels.value = pixelHeight / (2 * Math.tan((camera.fov * Math.PI) / 360))

    u.uSun.value.set(Math.cos(angle), height, 0.45).normalize()
    // The moon takes over once the sun is gone; both are faint at the change.
    const moonlit = height < -0.05
    u.uLight.value.copy(u.uSun.value)
    if (moonlit) u.uLight.value.set(-Math.cos(angle) * 0.8, Math.max(0.35, -height), 0.5).normalize()
    else u.uLight.value.y = Math.max(0.16, u.uLight.value.y)
    const change = clamp01(Math.abs(height + 0.05) / 0.09)

    this.mix(u.uZenith.value, 'zenith', parts, 1)
    this.mix(u.uHorizon.value, 'horizon', parts, 1)
    this.mix(u.uHalo.value, 'halo', parts, 1)
    this.mix(u.uLightColor.value, 'sun', parts, weigh(SUN_POWER, parts) * change)
    this.mix(u.uAmbient.value, 'ambient', parts, weigh(AMBIENT_POWER, parts))
  }

  private mix(out: Color, key: keyof Swatch, [day, dusk, night]: number[], power: number): void {
    const a = this.day[key]
    const b = this.dusk[key]
    const c = this.night[key]
    out.setRGB(
      (a.r * day + b.r * dusk + c.r * night) * power,
      (a.g * day + b.g * dusk + c.g * night) * power,
      (a.b * day + b.b * dusk + c.b * night) * power,
    )
  }
}

const weigh = (values: readonly number[], parts: readonly number[]) =>
  values[0] * parts[0] + values[1] * parts[1] + values[2] * parts[2]
