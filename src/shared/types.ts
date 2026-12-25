/**
 * Shared TypeScript contracts for Color Clash.
 * Used identically by the Express + Socket.IO authoritative server
 * and the React + Phaser 3 client.
 */

export type CharacterId =
  | 'coral'
  | 'sky'
  | 'lime'
  | 'amber'
  | 'violet'
  | 'rose'
  | 'teal'
  | 'orange';

export type PowerUpType = 'bomb' | 'speed' | 'shield' | 'magnet';

export type MapId = 'classic_arena' | 'four_pillars' | 'paint_fortress';

export type RoomMode = 'private' | 'public';

export type RoomPhase = 'lobby' | 'countdown' | 'playing' | 'finished';

export type BotDifficulty = 'easy' | 'medium' | 'hard';

export interface CharacterDef {
  id: CharacterId;
  name: string;
  color: string;
  colorInt: number;
  lightColor: string;
  darkColor: string;
  darkColorInt: number;
  accessory: 'crown' | 'visor' | 'cap' | 'horns' | 'headphones' | 'halo' | 'goggles' | 'bandana';
}

export interface PowerUpConfig {
  type: PowerUpType;
  label: string;
  shortDesc: string;
  color: string;
  colorInt: number;
  durationMs: number;
  spawnWeight: number;
}

export interface GameConfig {
  cols: number;
  rows: number;
  durationSec: number;
  minPlayers: number;
  maxPlayers: number;
  mapId: MapId;
  powerUpIntervalSec: number;
  maxPowerUpsOnMap: number;
  baseSpeedTilesPerSec: number;
  speedBoostMultiplier: number;
  bombRadius: number;
  magnetRadius: number;
  shieldProtectMs: number;
  tickRateHz: number;
}

export interface ActiveEffect {
  type: Exclude<PowerUpType, 'bomb'>;
  endsAt: number;
  durationMs: number;
}

export interface PlayerState {
  id: string;
  slotIndex: number;
  name: string;
  characterId: CharacterId;
  color: string;
  isBot: boolean;
  isHost: boolean;
  connected: boolean;
  /** Position in continuous tile coordinates (0..cols, 0..rows). Center of tile (cx, cy) is (cx + 0.5, cy + 0.5). */
  x: number;
  y: number;
  /** Last facing direction unit vector */
  dirX: number;
  dirY: number;
  /** Current velocity magnitude indicator for animation (0..1+) */
  moving: boolean;
  /** Held single-use power-up waiting to be activated with Space/Button */
  heldPowerUp: PowerUpType | null;
  /** Currently active timed effects */
  activeEffects: ActiveEffect[];
  /** Number of tiles currently owned */
  tilesOwned: number;
  /** Percentage of paintable (non-obstacle) tiles owned (0..100) */
  territoryPct: number;
  /** Lifetime match metrics */
  tilesCaptured: number;
  tilesStolen: number;
  powerUpsUsed: number;
  /** Last processed client input sequence number */
  lastInputSeq: number;
  /** Rematch readiness flag during finished phase */
  wantsRematch: boolean;
}

export interface PowerUpEntity {
  id: string;
  type: PowerUpType;
  col: number;
  row: number;
  spawnedAt: number;
}

/**
 * Tile encoding:
 * -1 = obstacle (impassable & unpaintable)
 *  0 = neutral / unpainted
 *  1..8 = owned by player at slotIndex = value - 1
 */
export type TileValue = number;

export interface TileDelta {
  index: number;
  owner: TileValue;
  /** Optional timestamp (ms) until which the tile resists opponent theft (Paint Shield) */
  protectedUntil?: number;
}

export type GameEventType =
  | 'paint_bomb'
  | 'powerup_pickup'
  | 'powerup_activate'
  | 'shield_block'
  | 'player_joined'
  | 'player_left'
  | 'countdown_tick';

export interface GameEffectEvent {
  type: GameEventType;
  x?: number;
  y?: number;
  color?: string;
  powerUp?: PowerUpType;
  playerId?: string;
  count?: number;
  value?: number;
}

export interface MatchResultEntry {
  playerId: string;
  slotIndex: number;
  name: string;
  characterId: CharacterId;
  color: string;
  isBot: boolean;
  rank: number;
  tilesOwned: number;
  territoryPct: number;
  tilesCaptured: number;
  tilesStolen: number;
  powerUpsUsed: number;
}

export interface MatchResult {
  matchId: string;
  roomCode: string | null;
  mode: RoomMode | 'practice';
  mapId: MapId;
  durationSec: number;
  totalPaintableTiles: number;
  finishedAt: string;
  winnerId: string | null;
  isDraw: boolean;
  entries: MatchResultEntry[];
  /** Compact final grid snapshot for results screen minimap */
  finalTiles: number[];
  cols: number;
  rows: number;
}

export interface RoomPublicSummary {
  roomId: string;
  roomCode: string;
  mode: RoomMode;
  phase: RoomPhase;
  playerCount: number;
  maxPlayers: number;
  durationSec: number;
  mapId: MapId;
  hostName: string;
}

export interface RoomSnapshot {
  roomId: string;
  roomCode: string;
  mode: RoomMode;
  phase: RoomPhase;
  config: GameConfig;
  countdownRemainingSec: number;
  timeRemainingMs: number;
  totalPaintableTiles: number;
  serverTime: number;
  players: PlayerState[];
  powerUps: PowerUpEntity[];
  /** Full flattened grid (cols * rows) sent on initial join / reconnect / match start */
  tiles?: number[];
  /** Tile shield expirations (parallel array or sparse list) */
  protectedTiles?: Array<{ index: number; until: number }>;
  result?: MatchResult | null;
}

export interface TickDeltaSnapshot {
  serverTime: number;
  phase: RoomPhase;
  countdownRemainingSec: number;
  timeRemainingMs: number;
  players: PlayerState[];
  powerUps: PowerUpEntity[];
  tileDeltas: TileDelta[];
  events: GameEffectEvent[];
}

export interface PlayerInputPayload {
  seq: number;
  moveX: number;
  moveY: number;
  usePowerUp?: boolean;
}

export interface JoinRoomAck {
  ok: boolean;
  error?: string;
  room?: RoomSnapshot;
  playerId?: string;
  playerToken?: string;
}

export interface UserSettings {
  soundEnabled: boolean;
  musicEnabled: boolean;
  sfxVolume: number; // 0..1
  musicVolume: number; // 0..1
  botDifficulty: BotDifficulty;
  preferredDurationSec: 60 | 120 | 180;
  preferredMapId: MapId;
}

export interface LocalProfile {
  displayName: string;
  characterId: CharacterId;
  matchesPlayed: number;
  wins: number;
  bestTerritoryPct: number;
  totalTilesCaptured: number;
}

/**
 * Socket.IO typed event maps for server & client symmetry.
 */
export interface ClientToServerEvents {
  'room:create': (
    payload: {
      playerName: string;
      characterId: CharacterId;
      durationSec?: 60 | 120 | 180;
      mapId?: MapId;
      maxPlayers?: number;
      firebaseIdToken?: string;
      guestToken?: string;
    },
    ack: (res: JoinRoomAck) => void
  ) => void;
  'room:join': (
    payload: {
      roomCode: string;
      playerName: string;
      characterId: CharacterId;
      playerToken?: string;
      firebaseIdToken?: string;
      guestToken?: string;
    },
    ack: (res: JoinRoomAck) => void
  ) => void;
  'room:reconnect': (
    payload: {
      roomCode: string;
      playerToken: string;
    },
    ack: (res: JoinRoomAck) => void
  ) => void;
  'room:leave': (ack?: (res: { ok: boolean }) => void) => void;
  'room:updateConfig': (
    payload: {
      durationSec?: 60 | 120 | 180;
      mapId?: MapId;
      maxPlayers?: number;
    },
    ack?: (res: { ok: boolean; error?: string }) => void
  ) => void;
  'room:selectCharacter': (
    payload: { characterId: CharacterId },
    ack?: (res: { ok: boolean; error?: string }) => void
  ) => void;
  'room:addBot': (ack?: (res: { ok: boolean; error?: string }) => void) => void;
  'room:removeBot': (
    payload: { botId: string },
    ack?: (res: { ok: boolean; error?: string }) => void
  ) => void;
  'room:start': (ack?: (res: { ok: boolean; error?: string }) => void) => void;
  'room:rematch': (ack?: (res: { ok: boolean; error?: string }) => void) => void;
  'matchmaking:join': (
    payload: {
      playerName: string;
      characterId: CharacterId;
      firebaseIdToken?: string;
      guestToken?: string;
    },
    ack: (res: { ok: boolean; error?: string; queueSize?: number }) => void
  ) => void;
  'matchmaking:leave': (ack?: (res: { ok: boolean }) => void) => void;
  'game:input': (payload: PlayerInputPayload) => void;
  'net:ping': (clientSentAt: number, ack: (clientSentAt: number, serverTime: number) => void) => void;
}

export interface ServerToClientEvents {
  'room:snapshot': (snapshot: RoomSnapshot) => void;
  'game:tick': (delta: TickDeltaSnapshot) => void;
  'game:finished': (result: MatchResult) => void;
  'matchmaking:status': (status: {
    inQueue: boolean;
    queueSize: number;
    minPlayers: number;
    countdownSec: number | null;
  }) => void;
  'matchmaking:matched': (payload: {
    room: RoomSnapshot;
    playerId: string;
    playerToken: string;
  }) => void;
  'room:error': (payload: { message: string }) => void;
}
