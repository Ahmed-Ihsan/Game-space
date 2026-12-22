import type { Tune } from './tunes'

/**
 * Procedural audio engine using Web Audio API.
 * All sounds are generated with oscillators and noise — no external files.
 * Must be initialized after a user gesture (browser autoplay policy).
 */
class AudioEngine {
  private ctx: AudioContext | null = null
  private masterGain: GainNode | null = null
  private engineOsc: OscillatorNode | null = null
  private engineGain: GainNode | null = null
  private ambientGain: GainNode | null = null
  private enabled = true
  private masterVolume = 0.7

  /** Call on first user gesture. Creates the AudioContext and persistent nodes. */
  init(): void {
    if (this.ctx) return
    const Ctor: typeof AudioContext =
      window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
    if (!Ctor) return
    const ctx = new Ctor()
    this.ctx = ctx

    // Master gain — everything routes through here so muting is one knob.
    const master = ctx.createGain()
    master.gain.value = this.masterVolume
    master.connect(ctx.destination)
    this.masterGain = master

    // Engine: a continuous sawtooth that the throttle drives. Started once and
    // left running; its gain is zero at rest so it is silent until needed.
    const engineOsc = ctx.createOscillator()
    engineOsc.type = 'sawtooth'
    engineOsc.frequency.value = 60
    const engineGain = ctx.createGain()
    engineGain.gain.value = 0
    engineOsc.connect(engineGain).connect(master)
    engineOsc.start()
    this.engineOsc = engineOsc
    this.engineGain = engineGain

    // Ambient drone: two low sine oscillators, very quiet, for a sense of space.
    const ambientGain = ctx.createGain()
    ambientGain.gain.value = 0
    ambientGain.connect(master)
    this.ambientGain = ambientGain

    const droneA = ctx.createOscillator()
    droneA.type = 'sine'
    droneA.frequency.value = 40
    droneA.connect(ambientGain)
    droneA.start()

    const droneB = ctx.createOscillator()
    droneB.type = 'sine'
    droneB.frequency.value = 55
    droneB.connect(ambientGain)
    droneB.start()
  }

  setEnabled(on: boolean): void {
    this.enabled = on
    if (!this.ctx || !this.masterGain) return
    const now = this.ctx.currentTime
    this.masterGain.gain.cancelScheduledValues(now)
    this.masterGain.gain.setValueAtTime(this.masterGain.gain.value, now)
    this.masterGain.gain.linearRampToValueAtTime(on ? this.masterVolume : 0, now + 0.1)
    if (!on) {
      // Silence the engine immediately when disabled.
      if (this.engineGain) {
        this.engineGain.gain.cancelScheduledValues(now)
        this.engineGain.gain.setValueAtTime(0, now)
      }
    }
  }

  isEnabled(): boolean {
    return this.enabled
  }

  /** Set the master volume (0..1). Stored even before init so it applies on start. */
  setMasterVolume(vol: number): void {
    this.masterVolume = Math.max(0, Math.min(1, vol))
    if (!this.ctx || !this.masterGain) return
    if (!this.enabled) return // muted — apply when re-enabled
    const now = this.ctx.currentTime
    this.masterGain.gain.cancelScheduledValues(now)
    this.masterGain.gain.setValueAtTime(this.masterGain.gain.value, now)
    this.masterGain.gain.linearRampToValueAtTime(this.masterVolume, now + 0.05)
  }

  // --- Sound effects -------------------------------------------------------

  /** Short high-pitched pew (~200ms, sawtooth sweep down). */
  playLaser(): void {
    if (!this.enabled || !this.ctx || !this.masterGain) return
    const ctx = this.ctx
    const now = ctx.currentTime

    const osc = ctx.createOscillator()
    osc.type = 'sawtooth'
    osc.frequency.setValueAtTime(1200, now)
    osc.frequency.exponentialRampToValueAtTime(200, now + 0.15)

    const gain = ctx.createGain()
    gain.gain.setValueAtTime(0.3, now)
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.2)

    osc.connect(gain).connect(this.masterGain)
    osc.start(now)
    osc.stop(now + 0.2)
  }

  /** Noise burst with low-pass filter, ~500ms. */
  playExplosion(): void {
    if (!this.enabled || !this.ctx || !this.masterGain) return
    const ctx = this.ctx
    const now = ctx.currentTime

    const noise = this.createNoiseSource(1)
    const filter = ctx.createBiquadFilter()
    filter.type = 'lowpass'
    filter.frequency.setValueAtTime(2000, now)
    filter.frequency.exponentialRampToValueAtTime(100, now + 0.5)

    const gain = ctx.createGain()
    gain.gain.setValueAtTime(0.5, now)
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.5)

    noise.connect(filter).connect(gain).connect(this.masterGain)
    noise.start(now)
    noise.stop(now + 0.5)
  }

  /** Short metallic ping (~300ms, sine with frequency drop). */
  playShieldHit(): void {
    if (!this.enabled || !this.ctx || !this.masterGain) return
    const ctx = this.ctx
    const now = ctx.currentTime

    const osc = ctx.createOscillator()
    osc.type = 'sine'
    osc.frequency.setValueAtTime(800, now)
    osc.frequency.exponentialRampToValueAtTime(200, now + 0.3)

    const gain = ctx.createGain()
    gain.gain.setValueAtTime(0.2, now)
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.3)

    // Metallic ring: a second oscillator at 1.5x the base frequency.
    const ring = ctx.createOscillator()
    ring.type = 'sine'
    ring.frequency.setValueAtTime(1200, now)
    ring.frequency.exponentialRampToValueAtTime(300, now + 0.3)

    const ringGain = ctx.createGain()
    ringGain.gain.setValueAtTime(0.1, now)
    ringGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.3)

    osc.connect(gain).connect(this.masterGain)
    ring.connect(ringGain).connect(this.masterGain)
    osc.start(now)
    ring.start(now)
    osc.stop(now + 0.3)
    ring.stop(now + 0.3)
  }

  /** Bright chime (~300ms, two-note ascending sine). */
  playPickup(): void {
    if (!this.enabled || !this.ctx || !this.masterGain) return
    const ctx = this.ctx
    const now = ctx.currentTime

    // First note: 660Hz.
    const a = ctx.createOscillator()
    a.type = 'sine'
    a.frequency.value = 660
    const aGain = ctx.createGain()
    aGain.gain.setValueAtTime(0.15, now)
    aGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.15)
    a.connect(aGain).connect(this.masterGain)
    a.start(now)
    a.stop(now + 0.15)

    // Second note: 990Hz, delayed by 150ms.
    const b = ctx.createOscillator()
    b.type = 'sine'
    b.frequency.value = 990
    const bGain = ctx.createGain()
    bGain.gain.setValueAtTime(0, now + 0.15)
    bGain.gain.linearRampToValueAtTime(0.15, now + 0.16)
    bGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.3)
    b.connect(bGain).connect(this.masterGain)
    b.start(now + 0.15)
    b.stop(now + 0.3)
  }

  /** Whoosh (~400ms, noise with band-pass sweep up). */
  playBoost(): void {
    if (!this.enabled || !this.ctx || !this.masterGain) return
    const ctx = this.ctx
    const now = ctx.currentTime

    const noise = this.createNoiseSource(0.5)
    const filter = ctx.createBiquadFilter()
    filter.type = 'bandpass'
    filter.Q.value = 1
    filter.frequency.setValueAtTime(200, now)
    filter.frequency.exponentialRampToValueAtTime(2000, now + 0.4)

    const gain = ctx.createGain()
    gain.gain.setValueAtTime(0.2, now)
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.4)

    noise.connect(filter).connect(gain).connect(this.masterGain)
    noise.start(now)
    noise.stop(now + 0.4)
  }

  /** Deep impact + ascending tone (~600ms). */
  playKill(): void {
    if (!this.enabled || !this.ctx || !this.masterGain) return
    const ctx = this.ctx
    const now = ctx.currentTime

    // Low sine impact.
    const osc = ctx.createOscillator()
    osc.type = 'sine'
    osc.frequency.setValueAtTime(80, now)
    osc.frequency.exponentialRampToValueAtTime(40, now + 0.6)

    const oscGain = ctx.createGain()
    oscGain.gain.setValueAtTime(0.4, now)
    oscGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.6)

    // Noise burst for the impact body.
    const noise = this.createNoiseSource(0.6)
    const noiseGain = ctx.createGain()
    noiseGain.gain.setValueAtTime(0.3, now)
    noiseGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.4)

    // Ascending tone that rises out of the impact.
    const rise = ctx.createOscillator()
    rise.type = 'sine'
    rise.frequency.setValueAtTime(200, now + 0.1)
    rise.frequency.exponentialRampToValueAtTime(800, now + 0.6)
    const riseGain = ctx.createGain()
    riseGain.gain.setValueAtTime(0, now + 0.1)
    riseGain.gain.linearRampToValueAtTime(0.15, now + 0.2)
    riseGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.6)

    osc.connect(oscGain).connect(this.masterGain)
    noise.connect(noiseGain).connect(this.masterGain)
    rise.connect(riseGain).connect(this.masterGain)
    osc.start(now)
    noise.start(now)
    rise.start(now + 0.1)
    osc.stop(now + 0.6)
    noise.stop(now + 0.6)
    rise.stop(now + 0.6)
  }

  /** Short harsh noise burst (~150ms) through a distortion curve. */
  playDamage(): void {
    if (!this.enabled || !this.ctx || !this.masterGain) return
    const ctx = this.ctx
    const now = ctx.currentTime

    const noise = this.createNoiseSource(0.2)
    const distortion = ctx.createWaveShaper()
    distortion.curve = this.makeDistortionCurve(50)

    const gain = ctx.createGain()
    gain.gain.setValueAtTime(0.3, now)
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.15)

    noise.connect(distortion).connect(gain).connect(this.masterGain)
    noise.start(now)
    noise.stop(now + 0.15)
  }

  /** One plain note, `delay` seconds from now. */
  playNote(frequency: number, seconds = 0.25, type: OscillatorType = 'triangle', level = 0.16, delay = 0): void {
    if (!this.enabled || !this.ctx || !this.masterGain) return
    this.note(frequency, this.ctx.currentTime + delay, seconds, type, level, this.masterGain)
  }

  /** A low rumble that comes and goes with each breath. */
  playPurr(): void {
    if (!this.enabled || !this.ctx || !this.masterGain) return
    const now = this.ctx.currentTime
    for (let i = 0; i < 26; i += 1) {
      const breath = Math.sin((i / 26) * Math.PI * 2) ** 2
      this.note(52 + breath * 8, now + i * 0.055, 0.05, 'sawtooth', 0.05 + breath * 0.09, this.masterGain)
    }
  }

  /** A rubber duck: up, then down. */
  playSqueak(pitch = 1): void {
    if (!this.enabled || !this.ctx || !this.masterGain) return
    const now = this.ctx.currentTime
    const osc = this.ctx.createOscillator()
    osc.type = 'square'
    osc.frequency.setValueAtTime(620 * pitch, now)
    osc.frequency.exponentialRampToValueAtTime(1250 * pitch, now + 0.07)
    osc.frequency.exponentialRampToValueAtTime(700 * pitch, now + 0.17)
    const gain = this.ctx.createGain()
    gain.gain.setValueAtTime(0.07, now)
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.2)
    osc.connect(gain).connect(this.masterGain)
    osc.start(now)
    osc.stop(now + 0.2)
  }

  // --- Music ---------------------------------------------------------------

  private musicTimer: ReturnType<typeof setInterval> | null = null
  private musicGain: GainNode | null = null

  /** Loops a tune until `stopMusic`. Notes are queued slightly ahead, so a slow frame cannot trip it. */
  startMusic(tune: Tune): void {
    this.stopMusic()
    if (!this.ctx || !this.masterGain) return
    const ctx = this.ctx
    const out = ctx.createGain()
    out.gain.value = tune.level
    out.connect(this.masterGain)
    this.musicGain = out
    const step = 60 / tune.tempo / 2
    let next = ctx.currentTime + 0.05
    let index = 0
    const queue = () => {
      while (next < ctx.currentTime + 0.4) {
        for (const { notes, type, seconds, level } of tune.parts) {
          const pitch = notes[index % notes.length]
          if (pitch > 0) this.note(440 * 2 ** ((pitch - 69) / 12), next, seconds, type, level, out)
        }
        if (tune.beat) this.drum(next, index, out)
        next += step
        index += 1
      }
    }
    queue()
    this.musicTimer = setInterval(queue, 120)
  }

  stopMusic(): void {
    if (this.musicTimer) clearInterval(this.musicTimer)
    this.musicTimer = null
    // Notes already queued go with it.
    this.musicGain?.disconnect()
    this.musicGain = null
  }

  private note(frequency: number, at: number, seconds: number, type: OscillatorType, level: number, out: AudioNode): void {
    const osc = this.ctx!.createOscillator()
    osc.type = type
    osc.frequency.value = frequency
    const gain = this.ctx!.createGain()
    gain.gain.setValueAtTime(0.0001, at)
    gain.gain.exponentialRampToValueAtTime(level, at + 0.012)
    gain.gain.exponentialRampToValueAtTime(0.0001, at + seconds)
    osc.connect(gain).connect(out)
    osc.start(at)
    osc.stop(at + seconds)
  }

  /** Kick on the beat, hat off it. */
  private drum(at: number, index: number, out: AudioNode): void {
    if (index % 2 === 0) {
      const osc = this.ctx!.createOscillator()
      osc.frequency.setValueAtTime(130, at)
      osc.frequency.exponentialRampToValueAtTime(42, at + 0.12)
      const gain = this.ctx!.createGain()
      gain.gain.setValueAtTime(0.5, at)
      gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.16)
      osc.connect(gain).connect(out)
      osc.start(at)
      osc.stop(at + 0.16)
      return
    }
    const hat = this.createNoiseSource(0.05)
    const filter = this.ctx!.createBiquadFilter()
    filter.type = 'highpass'
    filter.frequency.value = 7000
    const gain = this.ctx!.createGain()
    gain.gain.setValueAtTime(0.12, at)
    gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.05)
    hat.connect(filter).connect(gain).connect(out)
    hat.start(at)
  }

  // --- Continuous sounds ---------------------------------------------------

  /** Set engine pitch and gain from a 0..1 throttle value. */
  setEngineThrottle(throttle: number): void {
    if (!this.enabled || !this.ctx || !this.engineOsc || !this.engineGain) return
    const t = Math.max(0, Math.min(1, throttle))
    const now = this.ctx.currentTime
    this.engineOsc.frequency.cancelScheduledValues(now)
    this.engineOsc.frequency.setValueAtTime(this.engineOsc.frequency.value, now)
    this.engineOsc.frequency.linearRampToValueAtTime(60 + t * 120, now + 0.05)
    this.engineGain.gain.cancelScheduledValues(now)
    this.engineGain.gain.setValueAtTime(this.engineGain.gain.value, now)
    this.engineGain.gain.linearRampToValueAtTime(0.02 + t * 0.08, now + 0.05)
  }

  /** Fade the ambient drone in over 1s. */
  startAmbient(): void {
    if (!this.ctx || !this.ambientGain) return
    const now = this.ctx.currentTime
    this.ambientGain.gain.cancelScheduledValues(now)
    this.ambientGain.gain.setValueAtTime(this.ambientGain.gain.value, now)
    this.ambientGain.gain.linearRampToValueAtTime(0.03, now + 1)
  }

  /** Fade the ambient drone out over 1s. */
  stopAmbient(): void {
    if (!this.ctx || !this.ambientGain) return
    const now = this.ctx.currentTime
    this.ambientGain.gain.cancelScheduledValues(now)
    this.ambientGain.gain.setValueAtTime(this.ambientGain.gain.value, now)
    this.ambientGain.gain.linearRampToValueAtTime(0, now + 1)
  }

  // --- Helpers -------------------------------------------------------------

  /**
   * Builds a short white-noise AudioBuffer and returns a buffer source ready to
   * be connected and started. Each call allocates fresh so overlapping bursts
   * do not share playback state.
   */
  private createNoiseSource(seconds: number): AudioBufferSourceNode {
    const ctx = this.ctx!
    const length = Math.floor(ctx.sampleRate * seconds)
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate)
    const data = buffer.getChannelData(0)
    for (let i = 0; i < length; i += 1) {
      data[i] = Math.random() * 2 - 1
    }
    const source = ctx.createBufferSource()
    source.buffer = buffer
    return source
  }

  /** A soft-clipping distortion curve for the damage sound. */
  private makeDistortionCurve(amount: number): Float32Array<ArrayBuffer> {
    const n = 44100
    const curve = new Float32Array(new ArrayBuffer(n * 4))
    const deg = Math.PI / 180
    for (let i = 0; i < n; i += 1) {
      const x = (i * 2) / n - 1
      curve[i] = ((3 + amount) * x * 20 * deg) / (Math.PI + amount * Math.abs(x))
    }
    return curve
  }
}

export const audio = new AudioEngine()
