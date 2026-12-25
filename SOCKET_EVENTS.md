# Color Clash — Socket.IO & REST API Contract

## REST Endpoints

| Method | Path | Description |
| :--- | :--- | :--- |
| `GET` | `/api/health` | Server health and live room/player counts |
| `GET` | `/api/config` | Default arena rules, map presets, and power-up definitions |
| `GET` | `/api/rooms` | List of open private lobbies waiting for players |
| `GET` | `/api/matches` | Recent finished match summaries (in-memory until Phase 4 DB) |

## Socket.IO Events

### Client → Server

| Event | Payload | Ack |
| :--- | :--- | :--- |
| `room:create` | `{ playerName, characterId, durationSec?, mapId?, maxPlayers? }` | `{ ok, error?, room?, playerId?, playerToken? }` |
| `room:join` | `{ roomCode, playerName, characterId, playerToken? }` | `{ ok, error?, room?, playerId?, playerToken? }` |
| `room:reconnect` | `{ roomCode, playerToken }` | `{ ok, error?, room?, playerId?, playerToken? }` |
| `room:leave` | none | `{ ok: true }` |
| `room:updateConfig` | `{ durationSec?, mapId?, maxPlayers? }` (host only) | `{ ok, error? }` |
| `room:selectCharacter` | `{ characterId }` | `{ ok, error? }` |
| `room:addBot` | none (host only) | `{ ok, error? }` |
| `room:removeBot` | `{ botId }` (host only) | `{ ok, error? }` |
| `room:start` | none (host only, ≥ 2 players) | `{ ok, error? }` |
| `room:rematch` | none | `{ ok, error? }` |
| `matchmaking:join` | `{ playerName, characterId }` | `{ ok, error?, queueSize? }` |
| `matchmaking:leave` | none | `{ ok: true }` |
| `game:input` | `{ seq, moveX, moveY, usePowerUp? }` | none (rate-limited server-side) |
| `net:ping` | `clientSentAt: number` | `(clientSentAt, serverTime)` |

### Server → Client

| Event | Payload |
| :--- | :--- |
| `room:snapshot` | Full `RoomSnapshot` (sent on join, lobby updates, match start, reconnect, and match finish) |
| `game:tick` | Compact `TickDeltaSnapshot` emitted at 20Hz during countdown & live gameplay |
| `game:finished` | Authoritative `MatchResult` including ranked standings and final 30×30 tile grid |
| `matchmaking:status` | `{ inQueue, queueSize, minPlayers, countdownSec }` |
| `matchmaking:matched` | `{ room, playerId, playerToken }` |
| `room:error` | `{ message }` |
