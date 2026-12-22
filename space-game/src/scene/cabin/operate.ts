import { audio } from '../../audio/AudioEngine'
import { MOON_DISCO, SLOW_ORBIT } from '../../audio/tunes'
import { DRILLS, type DrillId } from '../../game/cabin/drills'
import { useCabin } from '../../game/cabin/store'
import { useGameStore } from '../../game/store'
import { walkInput } from '../../hooks/walkInput'

const isDrill = (id: string): id is DrillId => id in DRILLS

/** Uses whatever station has this id, as F or a tap on its prompt does. */
export function operate(id: string): void {
  const cabin = useCabin.getState()
  if (isDrill(id)) {
    cabin.startDrill(id)
    audio.playNote(523, 0.12)
    return
  }
  switch (id) {
    case 'view':
      cabin.nextView()
      audio.playNote(392, 0.5, 'sine')
      audio.playNote(587, 0.7, 'sine', 0.12, 0.12)
      break
    case 'lounger':
      cabin.setResting(true)
      break
    case 'button':
      cabin.pressButton()
      audio.playNote(98, 0.5, 'square', 0.12)
      playTrack()
      break
    case 'jukebox':
      cabin.nextTrack()
      playTrack()
      break
    case 'vending':
      cabin.buySnack()
      audio.playNote(120, 0.12, 'square', 0.1)
      audio.playNote(90, 0.2, 'square', 0.12, 0.35)
      break
    case 'cat':
      cabin.petCat()
      audio.playPurr()
      break
    default: {
      const member = useGameStore.getState().crew.find((candidate) => candidate.id === id)
      if (!member) return
      cabin.chat(member.id, member.name)
      useGameStore.getState().setInteractNPC(member.id)
      // Free the cursor, or the panel's buttons cannot be clicked.
      document.exitPointerLock?.()
    }
  }
}

/** The main button: starts a drill, fires in it, or plays it again. */
export function act(): void {
  const { drill, playDrill } = useCabin.getState()
  if (!drill) return
  if (drill.phase === 'playing') walkInput.act = true
  else playDrill()
}

let playing = 'off'

/** Matches the sound to the jukebox, or to the party the button started. */
export function playTrack(): void {
  const { music, prank } = useCabin.getState()
  const wanted = prank?.kind === 'disco' ? 'disco' : music
  if (wanted === playing) return
  playing = wanted
  if (wanted === 'off') audio.stopMusic()
  else audio.startMusic(wanted === 'disco' ? MOON_DISCO : SLOW_ORBIT)
}

export function silence(): void {
  playing = 'off'
  audio.stopMusic()
}
