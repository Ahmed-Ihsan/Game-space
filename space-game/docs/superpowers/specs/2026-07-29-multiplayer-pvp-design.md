# Multiplayer PvP (5 players, 5x map)

## Goal
5 players on separate devices, networked, PvP combat in a 5x bigger world. Last ship with lives alive wins.

## Map expansion (Phase 1)
- WORLD_RADIUS: 280 → 1400
- ORB_COUNT: 28 → 80
- PLANET_COUNT: 9 → 25
- MAX_ENEMIES: 6 → 15
- Fog/draw distances scaled
- Minimap in HUD corner

## PvP mechanics (Phase 2)
- Player HP: 100
- Player projectiles damage other players (25/hit)
- 3 lives, respawn at random edge after death
- Score: +1 orb, +5 enemy, +10 player kill
- Last alive wins the round

## Networking (Phase 3-5)
- Authoritative Node.js WebSocket server on port 3001
- Server runs simulation using existing pure logic
- Clients send inputs, receive 20Hz state snapshots
- Protocol: join, input, state, event, lobby
- Lobby with player names/colors
- Live scoreboard

## Build order
1. Map expansion + rebalancing + minimap
2. PvP HP/lives/respawn + player-vs-player hits
3. Server (Node.js ws)
4. Client networking
5. Lobby + scoreboard + win condition
