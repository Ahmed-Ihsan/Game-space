import { useEffect, useRef, useState, useCallback } from 'react'
import { Vector3, Quaternion } from 'three'
import { useGameStore } from '../game/store'
import { input } from './useInput'
import type { Enemy, EnemyKind } from '../game/enemies'
import type { Projectile } from '../game/weapons'

export type ConnectionStatus = 'disconnected' | 'connecting' | 'connected' | 'error'

export interface RemotePlayer {
  id: number
  name: string
  color: string
  position: [number, number, number]
  velocity: [number, number, number]
  hp: number
  lives: number
  score: number
  alive: boolean
  invuln: number
}

interface ServerState {
  players: RemotePlayer[]
  orbs: { id: number; position: [number, number, number] }[]
  planets: { id: number; position: [number, number, number]; radius: number; destroyed: boolean; hp: number; maxHp: number }[]
  enemies: { id: number; position: [number, number, number]; kind?: string; hp?: number; maxHp?: number }[]
  projectiles: { id: number; position: [number, number, number] }[]
}

/**
 * Connects to the multiplayer server, sends local input at 20Hz, and applies
 * received state to the store. Returns connection status, remote players, and
 * a join function.
 */
export function useMultiplayer(url: string | null) {
  const [status, setStatus] = useState<ConnectionStatus>(url ? 'connecting' : 'disconnected')
  const wsRef = useRef<WebSocket | null>(null)

  const join = useCallback((name: string) => {
    if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return
    wsRef.current.send(JSON.stringify({ type: 'join', name }))
  }, [])

  useEffect(() => {
    if (!url) return
    const ws = new WebSocket(url)
    wsRef.current = ws

    ws.onopen = () => setStatus('connected')

    ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data) as ServerState & { type: string }
        if (msg.type !== 'state') return

        const store = useGameStore.getState()

        // Store remote players for rendering and HUD guidance.
        store.setRemotePlayers(msg.players)

        // Update orb positions from server.
        for (const remoteOrb of msg.orbs) {
          const orb = store.orbs.find((o) => o.id === remoteOrb.id)
          if (orb) orb.position.set(remoteOrb.position[0], remoteOrb.position[1], remoteOrb.position[2])
        }

        // Update planet HP/destroyed state.
        for (const remotePlanet of msg.planets) {
          const planet = store.planets.find((p) => p.id === remotePlanet.id)
          if (planet) {
            planet.hp = remotePlanet.hp
            planet.destroyed = remotePlanet.destroyed
          }
        }

        // Replace enemies and projectiles with server state.
        const newEnemies: Enemy[] = msg.enemies.map((e) => ({
          id: e.id,
          kind: (e.kind as EnemyKind) ?? 'fighter',
          position: new Vector3(e.position[0], e.position[1], e.position[2]),
          quaternion: new Quaternion(),
          velocity: new Vector3(),
          hp: e.hp ?? 1,
          maxHp: e.maxHp ?? 1,
        }))
        store.setEnemies(newEnemies)

        const newProjectiles: Projectile[] = msg.projectiles.map((p) => ({
          id: p.id,
          position: new Vector3(p.position[0], p.position[1], p.position[2]),
          velocity: new Vector3(),
          life: 1,
          ownerId: -1,
        }))
        store.setProjectiles(newProjectiles)
      } catch {
        // Ignore parse errors.
      }
    }

    ws.onerror = () => setStatus('error')
    ws.onclose = () => setStatus('disconnected')

    return () => {
      ws.close()
      wsRef.current = null
    }
  }, [url])

  // Send local input to the server at 20Hz.
  useEffect(() => {
    if (status !== 'connected') return
    const interval = setInterval(() => {
      if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return
      wsRef.current.send(
        JSON.stringify({
          type: 'input',
          input: {
            pointer: input.pointer,
            thrust: input.thrust,
            brake: input.brake,
            roll: input.roll,
            fire: input.fire,
          },
        }),
      )
      input.fire = false
    }, 50)
    return () => clearInterval(interval)
  }, [status])

  return { status, join }
}
