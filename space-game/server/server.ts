/**
 * Multiplayer server: sockets in, snapshots out. The world itself is
 * `src/game/arena.ts`, which shares its rules with solo play.
 *
 * Start with: npm run server
 */
import { WebSocketServer, WebSocket } from 'ws'
import { arenaSnapshot, createArena, joinArena, leaveArena, receiveInput, stepArena } from '../src/game/arena'
import { TICK_RATE, type ServerMessage } from '../src/game/net'

const PORT = 3001
/** Longest step after a stall, so nothing tunnels. */
const MAX_STEP = 0.1
const MAX_NAME = 16
/** No client message comes close to this many bytes. */
const MAX_MESSAGE = 1024

const arena = createArena(Date.now() >>> 0)
/** Every open connection, with the id its pilot has or will have. */
const connections = new Map<WebSocket, number>()
let nextId = 0

const server = new WebSocketServer({ port: PORT, maxPayload: MAX_MESSAGE })
console.log(`Space game server listening on ws://localhost:${PORT}, ${TICK_RATE} updates a second`)

const send = (socket: WebSocket, message: ServerMessage) => socket.send(JSON.stringify(message))

server.on('connection', (socket) => {
  const id = nextId++
  connections.set(socket, id)
  send(socket, { type: 'welcome', id, seed: arena.seed })

  socket.on('message', (data) => {
    let message: { type?: unknown; name?: unknown; input?: unknown } | null
    try {
      message = JSON.parse(data.toString())
    } catch {
      return
    }
    if (message?.type === 'input') {
      receiveInput(arena, id, message.input)
    } else if (message?.type === 'join' && !arena.pilots.has(id)) {
      const name = String(message.name ?? '').trim().slice(0, MAX_NAME) || `Pilot ${id + 1}`
      joinArena(arena, id, name)
      console.log(`${name} joined, ${arena.pilots.size} flying`)
    }
  })

  // An oversized message is an error, and the socket closes after it.
  socket.on('error', (error) => console.warn(`Connection ${id}: ${error.message}`))

  socket.on('close', () => {
    connections.delete(socket)
    const name = arena.pilots.get(id)?.player.name
    leaveArena(arena, id)
    if (name) console.log(`${name} left, ${arena.pilots.size} flying`)
  })
})

let lastTick = performance.now()
setInterval(() => {
  const now = performance.now()
  stepArena(arena, Math.min(MAX_STEP, (now - lastTick) / 1000))
  lastTick = now
  if (arena.pilots.size === 0) return
  const snapshot = JSON.stringify(arenaSnapshot(arena))
  for (const [socket, id] of connections) {
    if (arena.pilots.has(id) && socket.readyState === WebSocket.OPEN) socket.send(snapshot)
  }
}, 1000 / TICK_RATE)
