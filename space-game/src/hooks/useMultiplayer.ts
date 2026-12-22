import { useCallback, useEffect, useRef, useState } from 'react'
import { audio } from '../audio/AudioEngine'
import { SHOT_MIN_ENERGY } from '../game/constants'
import { neutralInput } from '../game/flight'
import { TICK_RATE, type ServerMessage, type WelcomeMessage } from '../game/net'
import { useGameStore } from '../game/store'
import { input } from './useInput'

export type ConnectionStatus = 'disconnected' | 'connecting' | 'connected' | 'error'

/**
 * Connects to the multiplayer server, sends local input, and hands what the
 * server says to the store. `join` puts the player into the server's world.
 */
export function useMultiplayer(url: string) {
  const [status, setStatus] = useState<ConnectionStatus>('connecting')
  const socket = useRef<WebSocket | null>(null)
  const welcome = useRef<WelcomeMessage | null>(null)

  const join = useCallback((name: string) => {
    if (!welcome.current || socket.current?.readyState !== WebSocket.OPEN) return
    socket.current.send(JSON.stringify({ type: 'join', name }))
    useGameStore.getState().enterOnline(welcome.current.id, welcome.current.seed)
  }, [])

  useEffect(() => {
    const ws = new WebSocket(url)
    socket.current = ws
    ws.onmessage = (event) => {
      const message = JSON.parse(event.data) as ServerMessage
      if (message.type === 'welcome') {
        welcome.current = message
        setStatus('connected')
      } else {
        useGameStore.getState().applySnapshot(message)
      }
    }
    ws.onerror = () => setStatus('error')
    ws.onclose = () => setStatus('disconnected')
    return () => {
      // A socket nobody waits for any more must not report over the one that replaced it.
      ws.onmessage = ws.onerror = ws.onclose = null
      ws.close()
      socket.current = null
    }
  }, [url])

  useEffect(() => {
    if (status !== 'connected') return
    const interval = setInterval(() => {
      const { online, paused, energy } = useGameStore.getState()
      if (!online || socket.current?.readyState !== WebSocket.OPEN) return
      // The world carries on behind the menu, but nobody is at the controls.
      const { pointer, thrust, brake, roll, fire, boost } = paused ? neutralInput() : input
      socket.current.send(JSON.stringify({ type: 'input', input: { pointer, thrust, brake, roll, fire, boost } }))
      if (fire && energy >= SHOT_MIN_ENERGY) audio.playLaser()
      input.fire = false
      input.boost = false
    }, 1000 / TICK_RATE)
    return () => clearInterval(interval)
  }, [status])

  return { status, join }
}
