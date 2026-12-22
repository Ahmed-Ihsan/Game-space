export interface Tune {
  /** Beats a minute; each entry in `notes` is half a beat. */
  tempo: number
  level: number
  /** Kick and hat. */
  beat: boolean
  /** MIDI note numbers, looped. 0 is a rest. Parts may differ in length. */
  parts: readonly { notes: readonly number[]; type: OscillatorType; seconds: number; level: number }[]
}

/** Four slow chords, one arpeggio each: F major 7, E minor 7, D minor 7, G. */
export const SLOW_ORBIT: Tune = {
  tempo: 76,
  level: 0.55,
  beat: false,
  parts: [
    { type: 'triangle', seconds: 1.4, level: 0.13, notes: [65, 69, 72, 76, 72, 69, 72, 69, 64, 67, 71, 74, 71, 67, 71, 67, 62, 65, 69, 72, 69, 65, 69, 65, 67, 71, 74, 79, 74, 71, 74, 71] },
    { type: 'sine', seconds: 3, level: 0.2, notes: [41, 0, 0, 0, 0, 0, 0, 0, 40, 0, 0, 0, 0, 0, 0, 0, 38, 0, 0, 0, 0, 0, 0, 0, 43, 0, 0, 0, 0, 0, 0, 0] },
    { type: 'sine', seconds: 1.8, level: 0.09, notes: [0, 0, 0, 0, 84, 0, 0, 81, 0, 0, 0, 0, 83, 0, 79, 0, 0, 0, 0, 0, 81, 0, 0, 77, 0, 0, 79, 0, 83, 0, 0, 0] },
  ],
}

export const MOON_DISCO: Tune = {
  tempo: 118,
  level: 0.5,
  beat: true,
  parts: [
    { type: 'sawtooth', seconds: 0.18, level: 0.12, notes: [45, 57, 45, 57, 45, 57, 45, 57, 41, 53, 41, 53, 41, 53, 41, 53, 48, 60, 48, 60, 48, 60, 48, 60, 43, 55, 43, 55, 43, 55, 43, 55] },
    { type: 'square', seconds: 0.14, level: 0.045, notes: [0, 69, 72, 76, 0, 76, 74, 72, 0, 69, 72, 77, 0, 77, 76, 72, 0, 67, 72, 76, 0, 79, 76, 72, 0, 71, 74, 79, 0, 78, 79, 83] },
  ],
}
