import crypto from 'node:crypto';
import type { Server, Socket } from 'socket.io';
import { DEFAULT_GAME_CONFIG } from '../src/shared/constants.ts';
import type {
  CharacterId,
  ClientToServerEvents,
  MapId,
  MatchResult,
  RoomMode,
  RoomPublicSummary,
  ServerToClientEvents,
} from '../src/shared/types.ts';
import { recordFinishedMatch } from '../src/db/repository.ts';
import { GameRoom } from './gameRoom.ts';

interface QueueEntry {
  socketId: string;
  playerName: string;
  characterId: CharacterId;
  joinedAt: number;
  dbPlayerId?: number | null;
  rating: number;
}

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const MATCHMAKING_GATHER_SEC = 5;

export class RoomManager {
  private readonly io: Server<ClientToServerEvents, ServerToClientEvents>;
  private readonly roomsById = new Map<string, GameRoom>();
  private readonly roomIdByCode = new Map<string, string>();
  private readonly roomIdBySocket = new Map<string, string>();
  private readonly matchHistory: MatchResult[] = [];
  private readonly queue: QueueEntry[] = [];
  private queueCountdownSec: number | null = null;
  private queueTimer: NodeJS.Timeout | null = null;
  private cleanupTimer: NodeJS.Timeout;

  constructor(io: Server<ClientToServerEvents, ServerToClientEvents>) {
    this.io = io;
    this.cleanupTimer = setInterval(() => this.cleanupStaleRooms(), 15_000);
  }

  private generateRoomCode(): string {
    for (let attempt = 0; attempt < 50; attempt++) {
      let code = '';
      for (let i = 0; i < 6; i++) {
        code += CODE_CHARS[crypto.randomInt(0, CODE_CHARS.length)];
      }
      if (!this.roomIdByCode.has(code)) return code;
    }
    return crypto.randomBytes(3).toString('hex').toUpperCase();
  }

  public createRoom(params: {
    socket: Socket<ClientToServerEvents, ServerToClientEvents>;
    mode: RoomMode;
    playerName: string;
    characterId: CharacterId;
    durationSec?: 60 | 120 | 180;
    mapId?: MapId;
    maxPlayers?: number;
    dbPlayerId?: number | null;
  }) {
    this.leaveCurrentRoom(params.socket);
    this.leaveQueue(params.socket.id);

    const roomId = `room-${crypto.randomBytes(6).toString('hex')}`;
    const roomCode = this.generateRoomCode();
    const room = new GameRoom({
      io: this.io,
      roomId,
      roomCode,
      mode: params.mode,
      config: {
        durationSec: params.durationSec ?? DEFAULT_GAME_CONFIG.durationSec,
        mapId: params.mapId ?? DEFAULT_GAME_CONFIG.mapId,
        maxPlayers: params.maxPlayers ?? DEFAULT_GAME_CONFIG.maxPlayers,
      },
      onMatchFinished: (result, dbMap) => this.recordMatchResult(result, dbMap),
    });

    this.roomsById.set(roomId, room);
    this.roomIdByCode.set(roomCode, roomId);

    const added = room.addPlayer({
      socketId: params.socket.id,
      name: params.playerName,
      characterId: params.characterId,
      isHost: true,
      dbPlayerId: params.dbPlayerId ?? null,
    });

    if (!added.ok) {
      this.destroyRoom(roomId);
      return { ok: false as const, error: added.error };
    }

    params.socket.join(roomId);
    this.roomIdBySocket.set(params.socket.id, roomId);

    return {
      ok: true as const,
      room: room.getSnapshot(true),
      playerId: added.player.id,
      playerToken: added.token,
    };
  }

  public joinRoomByCode(params: {
    socket: Socket<ClientToServerEvents, ServerToClientEvents>;
    roomCode: string;
    playerName: string;
    characterId: CharacterId;
    playerToken?: string;
    dbPlayerId?: number | null;
  }) {
    const code = params.roomCode.toUpperCase();
    const roomId = this.roomIdByCode.get(code);
    if (!roomId) {
      return { ok: false as const, error: `Room "${code}" not found.` };
    }
    const room = this.roomsById.get(roomId);
    if (!room) {
      return { ok: false as const, error: `Room "${code}" is no longer available.` };
    }

    // Attempt token reconnection if supplied
    if (params.playerToken) {
      const recon = room.reconnectPlayer({
        socketId: params.socket.id,
        token: params.playerToken,
      });
      if (recon.ok) {
        this.leaveQueue(params.socket.id);
        params.socket.join(roomId);
        this.roomIdBySocket.set(params.socket.id, roomId);
        return {
          ok: true as const,
          room: room.getSnapshot(true),
          playerId: recon.player.id,
          playerToken: params.playerToken,
        };
      }
    }

    this.leaveCurrentRoom(params.socket);
    this.leaveQueue(params.socket.id);

    const added = room.addPlayer({
      socketId: params.socket.id,
      name: params.playerName,
      characterId: params.characterId,
      dbPlayerId: params.dbPlayerId ?? null,
    });
    if (!added.ok) {
      return { ok: false as const, error: added.error };
    }

    params.socket.join(roomId);
    this.roomIdBySocket.set(params.socket.id, roomId);

    return {
      ok: true as const,
      room: room.getSnapshot(true),
      playerId: added.player.id,
      playerToken: added.token,
    };
  }

  public reconnectByToken(params: {
    socket: Socket<ClientToServerEvents, ServerToClientEvents>;
    roomCode: string;
    playerToken: string;
  }) {
    const roomId = this.roomIdByCode.get(params.roomCode.toUpperCase());
    if (!roomId) return { ok: false as const, error: 'Room expired.' };
    const room = this.roomsById.get(roomId);
    if (!room) return { ok: false as const, error: 'Room expired.' };

    const recon = room.reconnectPlayer({
      socketId: params.socket.id,
      token: params.playerToken,
    });
    if (!recon.ok) {
      return { ok: false as const, error: recon.error };
    }

    this.leaveQueue(params.socket.id);
    params.socket.join(roomId);
    this.roomIdBySocket.set(params.socket.id, roomId);

    return {
      ok: true as const,
      room: room.getSnapshot(true),
      playerId: recon.player.id,
      playerToken: params.playerToken,
    };
  }

  public getRoomForSocket(socketId: string): GameRoom | null {
    const roomId = this.roomIdBySocket.get(socketId);
    if (!roomId) return null;
    return this.roomsById.get(roomId) ?? null;
  }

  public leaveCurrentRoom(socket: Socket<ClientToServerEvents, ServerToClientEvents>): void {
    const roomId = this.roomIdBySocket.get(socket.id);
    if (!roomId) return;
    this.roomIdBySocket.delete(socket.id);
    socket.leave(roomId);

    const room = this.roomsById.get(roomId);
    if (!room) return;

    room.removePlayer(socket.id);
    if (!room.hasAnyHuman()) {
      this.destroyRoom(roomId);
    }
  }

  public handleDisconnect(socketId: string): void {
    this.leaveQueue(socketId);
    const roomId = this.roomIdBySocket.get(socketId);
    if (!roomId) return;
    this.roomIdBySocket.delete(socketId);

    const room = this.roomsById.get(roomId);
    if (room) {
      room.handleDisconnect(socketId);
    }
  }

  public joinQueue(
    socket: Socket<ClientToServerEvents, ServerToClientEvents>,
    playerName: string,
    characterId: CharacterId,
    meta?: { dbPlayerId?: number | null; rating?: number }
  ): { ok: true; queueSize: number } {
    this.leaveCurrentRoom(socket);
    this.leaveQueue(socket.id);

    this.queue.push({
      socketId: socket.id,
      playerName,
      characterId,
      joinedAt: Date.now(),
      dbPlayerId: meta?.dbPlayerId ?? null,
      rating: meta?.rating ?? 1000,
    });

    this.evaluateQueue();
    return { ok: true, queueSize: this.queue.length };
  }

  public leaveQueue(socketId: string): void {
    const idx = this.queue.findIndex((e) => e.socketId === socketId);
    if (idx !== -1) {
      this.queue.splice(idx, 1);
      this.io.to(socketId).emit('matchmaking:status', {
        inQueue: false,
        queueSize: this.queue.length,
        minPlayers: DEFAULT_GAME_CONFIG.minPlayers,
        countdownSec: null,
      });
      this.evaluateQueue();
    }
  }

  private evaluateQueue(): void {
    // Drop disconnected sockets
    for (let i = this.queue.length - 1; i >= 0; i--) {
      if (!this.io.sockets.sockets.get(this.queue[i].socketId)) {
        this.queue.splice(i, 1);
      }
    }

    if (this.queue.length >= DEFAULT_GAME_CONFIG.maxPlayers) {
      this.stopQueueTimer();
      this.launchMatchedRoom();
      return;
    }

    if (this.queue.length >= DEFAULT_GAME_CONFIG.minPlayers) {
      if (!this.queueTimer) {
        this.queueCountdownSec = MATCHMAKING_GATHER_SEC;
        this.queueTimer = setInterval(() => {
          if (this.queue.length < DEFAULT_GAME_CONFIG.minPlayers) {
            this.stopQueueTimer();
            this.broadcastQueueStatus();
            return;
          }
          this.queueCountdownSec = Math.max(0, (this.queueCountdownSec ?? 1) - 1);
          if (this.queueCountdownSec <= 0) {
            this.stopQueueTimer();
            this.launchMatchedRoom();
          } else {
            this.broadcastQueueStatus();
          }
        }, 1000);
      }
    } else {
      this.stopQueueTimer();
      this.queueCountdownSec = null;
    }

    this.broadcastQueueStatus();
  }

  private stopQueueTimer(): void {
    if (this.queueTimer) {
      clearInterval(this.queueTimer);
      this.queueTimer = null;
    }
    this.queueCountdownSec = null;
  }

  private broadcastQueueStatus(): void {
    for (const entry of this.queue) {
      this.io.to(entry.socketId).emit('matchmaking:status', {
        inQueue: true,
        queueSize: this.queue.length,
        minPlayers: DEFAULT_GAME_CONFIG.minPlayers,
        countdownSec: this.queueCountdownSec,
      });
    }
  }

  private launchMatchedRoom(): void {
    // Group players by closest skill rating so competitive lobbies stay balanced
    this.queue.sort((a, b) => a.rating - b.rating);
    const batch = this.queue.splice(0, DEFAULT_GAME_CONFIG.maxPlayers);
    if (batch.length < DEFAULT_GAME_CONFIG.minPlayers) {
      this.queue.unshift(...batch);
      return;
    }

    const roomId = `room-${crypto.randomBytes(6).toString('hex')}`;
    const roomCode = this.generateRoomCode();
    const room = new GameRoom({
      io: this.io,
      roomId,
      roomCode,
      mode: 'public',
      config: {
        durationSec: 120,
        mapId: 'classic_arena',
        maxPlayers: DEFAULT_GAME_CONFIG.maxPlayers,
      },
      onMatchFinished: (result, dbMap) => this.recordMatchResult(result, dbMap),
    });

    this.roomsById.set(roomId, room);
    this.roomIdByCode.set(roomCode, roomId);

    const assignments: Array<{ socketId: string; playerId: string; playerToken: string }> = [];

    batch.forEach((entry, index) => {
      const sock = this.io.sockets.sockets.get(entry.socketId);
      if (!sock) return;
      const added = room.addPlayer({
        socketId: sock.id,
        name: entry.playerName,
        characterId: entry.characterId,
        isHost: index === 0,
        dbPlayerId: entry.dbPlayerId ?? null,
      });
      if (added.ok) {
        sock.join(roomId);
        this.roomIdBySocket.set(sock.id, roomId);
        assignments.push({
          socketId: sock.id,
          playerId: added.player.id,
          playerToken: added.token,
        });
      }
    });

    if (assignments.length < DEFAULT_GAME_CONFIG.minPlayers) {
      this.destroyRoom(roomId);
      return;
    }

    const snapshot = room.getSnapshot(true);
    for (const a of assignments) {
      this.io.to(a.socketId).emit('matchmaking:matched', {
        room: snapshot,
        playerId: a.playerId,
        playerToken: a.playerToken,
      });
    }

    room.startMatch();
    this.broadcastQueueStatus();
  }

  private recordMatchResult(
    result: MatchResult,
    dbPlayerIdBySocketPlayerId: Map<string, number>
  ): void {
    const compact: MatchResult = {
      ...result,
      roomCode: null, // history is public, so never leak codes
      finalTiles: [],
    };
    this.matchHistory.unshift(compact);
    if (this.matchHistory.length > 50) {
      this.matchHistory.length = 50;
    }
    // Persist authoritatively into PostgreSQL (non-blocking)
    void recordFinishedMatch({ result, dbPlayerIdBySocketPlayerId }).catch((err) => {
      console.error('[Color Clash] Failed to persist online match:', err);
    });
  }

  public listPublicRooms(): RoomPublicSummary[] {
    return Array.from(this.roomsById.values())
      .filter(
        (r) =>
          r.mode === 'public' && // never expose private codes
          r.sim.phase === 'lobby' &&
          r.getPlayerCount() < r.sim.config.maxPlayers
      )
      .slice(0, 20)
      .map((r) => r.getPublicSummary());
  }

  public getStats() {
    let activePlayers = 0;
    for (const room of this.roomsById.values()) {
      activePlayers += room.getHumanConnectedCount();
    }
    return {
      activeRooms: this.roomsById.size,
      activePlayers,
      queueSize: this.queue.length,
      recentMatches: this.matchHistory.slice(0, 15),
    };
  }

  private destroyRoom(roomId: string): void {
    const room = this.roomsById.get(roomId);
    if (!room) return;
    room.dispose();
    this.roomIdByCode.delete(room.roomCode);
    this.roomsById.delete(roomId);
  }

  private cleanupStaleRooms(): void {
    const nowMs = Date.now();
    for (const [roomId, room] of Array.from(this.roomsById.entries())) {
      room.cleanupDisconnectedInLobby(nowMs);
      if (room.isEmpty(nowMs) && nowMs - room.lastActivityAt > 65_000) {
        this.destroyRoom(roomId);
      }
    }
  }

  public dispose(): void {
    clearInterval(this.cleanupTimer);
    this.stopQueueTimer();
    for (const room of this.roomsById.values()) {
      room.dispose();
    }
  }
}
