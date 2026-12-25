import crypto from 'node:crypto';
import type { Server } from 'socket.io';
import {
  BOT_NAMES,
  CHARACTERS,
  CHARACTER_MAP,
  DEFAULT_GAME_CONFIG,
} from '../src/shared/constants.ts';
import { ColorClashSimulation, createPlayerState } from '../src/shared/simulation.ts';
import type {
  CharacterId,
  ClientToServerEvents,
  GameConfig,
  MapId,
  MatchResult,
  PlayerInputPayload,
  PlayerState,
  RoomMode,
  RoomPublicSummary,
  RoomSnapshot,
  ServerToClientEvents,
} from '../src/shared/types.ts';

interface PlayerAuthRecord {
  playerId: string;
  token: string;
  socketId: string | null;
  disconnectedAt: number | null;
  dbPlayerId?: number | null;
}

const RECONNECT_GRACE_MS = 60_000;

export class GameRoom {
  public readonly roomId: string;
  public readonly roomCode: string;
  public readonly mode: RoomMode;
  public readonly sim: ColorClashSimulation;
  public readonly createdAt: number;
  public lastActivityAt: number;

  private readonly io: Server<ClientToServerEvents, ServerToClientEvents>;
  private readonly onMatchFinished: (
    result: MatchResult,
    dbPlayerIdBySocketPlayerId: Map<string, number>
  ) => void;
  private readonly authByPlayerId = new Map<string, PlayerAuthRecord>();
  private readonly playerIdByToken = new Map<string, string>();
  private readonly playerIdBySocket = new Map<string, string>();
  private tickTimer: NodeJS.Timeout | null = null;
  private lastTickMs = 0;
  private botCounter = 1;
  private playerCounter = 1;

  constructor(params: {
    io: Server<ClientToServerEvents, ServerToClientEvents>;
    roomId: string;
    roomCode: string;
    mode: RoomMode;
    config?: Partial<GameConfig>;
    onMatchFinished: (
      result: MatchResult,
      dbPlayerIdBySocketPlayerId: Map<string, number>
    ) => void;
  }) {
    this.io = params.io;
    this.roomId = params.roomId;
    this.roomCode = params.roomCode;
    this.mode = params.mode;
    this.onMatchFinished = params.onMatchFinished;
    this.createdAt = Date.now();
    this.lastActivityAt = this.createdAt;
    this.sim = new ColorClashSimulation(
      { ...DEFAULT_GAME_CONFIG, ...params.config },
      { roomCode: params.roomCode, mode: params.mode }
    );
  }

  public getPlayerCount(): number {
    return this.sim.players.length;
  }

  public getHumanConnectedCount(): number {
    return this.sim.players.filter((p) => !p.isBot && p.connected).length;
  }

  public hasAnyHuman(): boolean {
    return this.sim.players.some((p) => !p.isBot);
  }

  public isEmpty(nowMs: number): boolean {
    const activeHumans = this.sim.players.filter((p) => {
      if (p.isBot) return false;
      if (p.connected) return true;
      const rec = this.authByPlayerId.get(p.id);
      return rec?.disconnectedAt !== null && nowMs - (rec?.disconnectedAt ?? 0) < RECONNECT_GRACE_MS;
    });
    return activeHumans.length === 0;
  }

  public getPublicSummary(): RoomPublicSummary {
    const host = this.sim.players.find((p) => p.isHost) ?? this.sim.players[0];
    return {
      roomId: this.roomId,
      roomCode: this.roomCode,
      mode: this.mode,
      phase: this.sim.phase,
      playerCount: this.sim.players.length,
      maxPlayers: this.sim.config.maxPlayers,
      durationSec: this.sim.config.durationSec,
      mapId: this.sim.config.mapId,
      hostName: host?.name ?? 'Arena',
    };
  }

  public getSnapshot(includeTiles = true): RoomSnapshot {
    const nowMs = Date.now();
    return {
      roomId: this.roomId,
      roomCode: this.roomCode,
      mode: this.mode,
      phase: this.sim.phase,
      config: { ...this.sim.config },
      countdownRemainingSec: this.sim.countdownRemainingSec,
      timeRemainingMs: this.sim.timeRemainingMs,
      totalPaintableTiles: this.sim.totalPaintableTiles,
      serverTime: nowMs,
      players: this.sim.players.map((p) => ({
        ...p,
        activeEffects: p.activeEffects.map((e) => ({ ...e })),
      })),
      powerUps: this.sim.powerUps.map((pu) => ({ ...pu })),
      ...(includeTiles ? { tiles: [...this.sim.tiles] } : {}),
      protectedTiles: includeTiles ? this.sim.getProtectedTilesSnapshot(nowMs) : undefined,
      result: this.sim.phase === 'finished' ? this.sim.getLastResult() : null,
    };
  }

  private broadcastSnapshot(includeTiles = false): void {
    this.io.to(this.roomId).emit('room:snapshot', this.getSnapshot(includeTiles));
  }

  private pickAvailableCharacter(preferred: CharacterId): CharacterId {
    const taken = new Set(this.sim.players.map((p) => p.characterId));
    if (!taken.has(preferred)) return preferred;
    const free = CHARACTERS.find((c) => !taken.has(c.id));
    return free ? free.id : preferred;
  }

  private reassignSlots(): void {
    this.sim.players.forEach((p, idx) => {
      p.slotIndex = idx;
    });
  }

  public addPlayer(params: {
    socketId: string;
    name: string;
    characterId: CharacterId;
    isHost?: boolean;
    dbPlayerId?: number | null;
  }): { ok: true; player: PlayerState; token: string } | { ok: false; error: string } {
    this.lastActivityAt = Date.now();

    if (this.sim.phase !== 'lobby') {
      return { ok: false, error: 'Match already in progress. Use reconnect or join another room.' };
    }
    if (this.sim.players.length >= this.sim.config.maxPlayers) {
      return { ok: false, error: 'Room is full.' };
    }

    const playerId = `p-${crypto.randomBytes(6).toString('hex')}-${this.playerCounter++}`;
    const token = crypto.randomBytes(24).toString('hex');
    const assignedChar = this.pickAvailableCharacter(params.characterId);
    const shouldBeHost =
      Boolean(params.isHost) || !this.sim.players.some((p) => !p.isBot && p.isHost);

    const player = createPlayerState({
      id: playerId,
      slotIndex: this.sim.players.length,
      name: params.name,
      characterId: assignedChar,
      isHost: shouldBeHost,
      isBot: false,
    });

    this.sim.players.push(player);
    this.authByPlayerId.set(playerId, {
      playerId,
      token,
      socketId: params.socketId,
      disconnectedAt: null,
      dbPlayerId: params.dbPlayerId ?? null,
    });
    this.playerIdByToken.set(token, playerId);
    this.playerIdBySocket.set(params.socketId, playerId);

    this.reassignSlots();
    this.sim.recomputeScores();
    this.broadcastSnapshot(false);

    return { ok: true, player, token };
  }

  public reconnectPlayer(params: {
    socketId: string;
    token: string;
  }): { ok: true; player: PlayerState } | { ok: false; error: string } {
    const playerId = this.playerIdByToken.get(params.token);
    if (!playerId) {
      return { ok: false, error: 'Session token not found for this room.' };
    }
    const player = this.sim.players.find((p) => p.id === playerId);
    const auth = this.authByPlayerId.get(playerId);
    if (!player || !auth) {
      return { ok: false, error: 'Player no longer in room.' };
    }

    if (auth.socketId && auth.socketId !== params.socketId) {
      this.playerIdBySocket.delete(auth.socketId);
    }
    auth.socketId = params.socketId;
    auth.disconnectedAt = null;
    // A reloaded page restarts its input sequence at 1, so forget the old one
    this.sim.clearPlayerInput(playerId);
    this.playerIdBySocket.set(params.socketId, playerId);
    player.connected = true;
    this.lastActivityAt = Date.now();

    this.broadcastSnapshot(false);
    return { ok: true, player };
  }

  public getPlayerIdBySocket(socketId: string): string | null {
    return this.playerIdBySocket.get(socketId) ?? null;
  }

  public handleDisconnect(socketId: string): void {
    const playerId = this.playerIdBySocket.get(socketId);
    if (!playerId) return;
    this.playerIdBySocket.delete(socketId);

    const player = this.sim.players.find((p) => p.id === playerId);
    const auth = this.authByPlayerId.get(playerId);
    if (!player || !auth) return;

    auth.socketId = null;
    auth.disconnectedAt = Date.now();
    player.connected = false;
    this.sim.clearPlayerInput(playerId);

    if (this.sim.phase === 'lobby') {
      // Remove quickly if they disconnect while in lobby? Keep briefly or drop on explicit leave.
      // For clean UX on tab close during lobby, migrate host immediately if needed.
      if (player.isHost) {
        this.migrateHost();
      }
    }
    this.broadcastSnapshot(false);
  }

  public removePlayer(socketId: string): void {
    const playerId = this.playerIdBySocket.get(socketId);
    if (!playerId) return;
    this.playerIdBySocket.delete(socketId);

    const auth = this.authByPlayerId.get(playerId);
    if (auth) {
      this.playerIdByToken.delete(auth.token);
      this.authByPlayerId.delete(playerId);
    }

    this.sim.clearPlayerInput(playerId);
    this.sim.players = this.sim.players.filter((p) => p.id !== playerId);

    if (this.sim.phase === 'lobby') {
      this.reassignSlots();
    }
    this.migrateHost();
    this.lastActivityAt = Date.now();

    if (this.getHumanConnectedCount() === 0 && !this.sim.players.some((p) => !p.isBot)) {
      this.stopLoop();
    } else {
      this.broadcastSnapshot(false);
    }
  }

  private migrateHost(): void {
    const currentHost = this.sim.players.find((p) => p.isHost && !p.isBot && p.connected);
    if (currentHost) return;
    this.sim.players.forEach((p) => {
      p.isHost = false;
    });
    const next =
      this.sim.players.find((p) => !p.isBot && p.connected) ??
      this.sim.players.find((p) => !p.isBot);
    if (next) {
      next.isHost = true;
    }
  }

  public selectCharacter(
    socketId: string,
    characterId: CharacterId
  ): { ok: boolean; error?: string } {
    const playerId = this.playerIdBySocket.get(socketId);
    const player = this.sim.players.find((p) => p.id === playerId);
    if (!player) return { ok: false, error: 'Player not found.' };
    if (this.sim.phase !== 'lobby') {
      return { ok: false, error: 'Cannot change character after match starts.' };
    }
    const takenByOther = this.sim.players.some(
      (p) => p.id !== player.id && p.characterId === characterId
    );
    if (takenByOther) {
      return { ok: false, error: 'That character is already chosen by another player.' };
    }
    player.characterId = characterId;
    player.color = CHARACTER_MAP[characterId].color;
    this.broadcastSnapshot(false);
    return { ok: true };
  }

  public updateConfig(
    socketId: string,
    updates: { durationSec?: 60 | 120 | 180; mapId?: MapId; maxPlayers?: number }
  ): { ok: boolean; error?: string } {
    const playerId = this.playerIdBySocket.get(socketId);
    const player = this.sim.players.find((p) => p.id === playerId);
    if (!player?.isHost) {
      return { ok: false, error: 'Only the host can change match settings.' };
    }
    if (this.sim.phase !== 'lobby' && this.sim.phase !== 'finished') {
      return { ok: false, error: 'Cannot edit settings during a live match.' };
    }
    if (updates.maxPlayers !== undefined && updates.maxPlayers < this.sim.players.length) {
      return { ok: false, error: 'Max players cannot be lower than current player count.' };
    }
    this.sim.updateConfig(updates);
    this.lastActivityAt = Date.now();
    this.broadcastSnapshot(true);
    return { ok: true };
  }

  public addBot(socketId: string): { ok: boolean; error?: string } {
    const playerId = this.playerIdBySocket.get(socketId);
    const player = this.sim.players.find((p) => p.id === playerId);
    if (!player?.isHost) {
      return { ok: false, error: 'Only the host can add bots.' };
    }
    if (this.sim.phase !== 'lobby') {
      return { ok: false, error: 'Cannot add bots mid-match.' };
    }
    if (this.sim.players.length >= this.sim.config.maxPlayers) {
      return { ok: false, error: 'Room is full.' };
    }

    const taken = new Set(this.sim.players.map((p) => p.characterId));
    const freeChar = CHARACTERS.find((c) => !taken.has(c.id)) ?? CHARACTERS[0];
    const botName = `${BOT_NAMES[(this.botCounter - 1) % BOT_NAMES.length]} [BOT]`;
    const bot = createPlayerState({
      id: `bot-${crypto.randomBytes(4).toString('hex')}-${this.botCounter++}`,
      slotIndex: this.sim.players.length,
      name: botName,
      characterId: freeChar.id,
      isBot: true,
      isHost: false,
    });
    this.sim.players.push(bot);
    this.reassignSlots();
    this.broadcastSnapshot(false);
    return { ok: true };
  }

  public removeBot(socketId: string, botId: string): { ok: boolean; error?: string } {
    const playerId = this.playerIdBySocket.get(socketId);
    const player = this.sim.players.find((p) => p.id === playerId);
    if (!player?.isHost) {
      return { ok: false, error: 'Only the host can remove bots.' };
    }
    if (this.sim.phase !== 'lobby') {
      return { ok: false, error: 'Cannot remove bots mid-match.' };
    }
    const target = this.sim.players.find((p) => p.id === botId && p.isBot);
    if (!target) {
      return { ok: false, error: 'Bot not found.' };
    }
    this.sim.players = this.sim.players.filter((p) => p.id !== botId);
    this.reassignSlots();
    this.broadcastSnapshot(false);
    return { ok: true };
  }

  public startMatch(socketId?: string): { ok: boolean; error?: string } {
    if (socketId) {
      const playerId = this.playerIdBySocket.get(socketId);
      const player = this.sim.players.find((p) => p.id === playerId);
      if (!player?.isHost) {
        return { ok: false, error: 'Only the host can start the match.' };
      }
    }
    if (this.sim.players.length < this.sim.config.minPlayers) {
      return {
        ok: false,
        error: `Need at least ${this.sim.config.minPlayers} players to start.`,
      };
    }

    const nowMs = Date.now();
    this.lastActivityAt = nowMs;
    this.reassignSlots();
    this.sim.startCountdown(nowMs, 3);
    this.broadcastSnapshot(true);
    this.startLoop();
    return { ok: true };
  }

  public requestRematch(socketId: string): { ok: boolean; error?: string } {
    const playerId = this.playerIdBySocket.get(socketId);
    const player = this.sim.players.find((p) => p.id === playerId);
    if (!player) return { ok: false, error: 'Player not found.' };
    if (this.sim.phase !== 'finished') {
      return { ok: false, error: 'Match is not finished yet.' };
    }

    player.wantsRematch = true;
    const connectedHumans = this.sim.players.filter((p) => !p.isBot && p.connected);
    const readyHumans = connectedHumans.filter((p) => p.wantsRematch);

    // Restart automatically once all connected humans want a rematch, or if the host clicks rematch in a solo+bot room
    if (
      connectedHumans.length > 0 &&
      (readyHumans.length === connectedHumans.length ||
        (connectedHumans.length === 1 && player.isHost))
    ) {
      return this.startMatch();
    }

    this.broadcastSnapshot(false);
    return { ok: true };
  }

  public handleInput(socketId: string, input: PlayerInputPayload): void {
    const playerId = this.playerIdBySocket.get(socketId);
    if (!playerId) return;
    if (this.sim.phase !== 'playing') return;
    this.lastActivityAt = Date.now();
    this.sim.setPlayerInput(playerId, input);
  }

  private startLoop(): void {
    this.stopLoop();
    const intervalMs = Math.round(1000 / this.sim.config.tickRateHz);
    this.lastTickMs = Date.now();

    this.tickTimer = setInterval(() => {
      const nowMs = Date.now();
      const dtSec = (nowMs - this.lastTickMs) / 1000;
      this.lastTickMs = nowMs;

      const { finishedNow } = this.sim.step(dtSec, nowMs);
      const { tileDeltas, events } = this.sim.drainDeltas();

      this.io.to(this.roomId).emit('game:tick', {
        serverTime: nowMs,
        phase: this.sim.phase,
        countdownRemainingSec: this.sim.countdownRemainingSec,
        timeRemainingMs: this.sim.timeRemainingMs,
        players: this.sim.players.map((p) => ({
          ...p,
          activeEffects: p.activeEffects.map((e) => ({ ...e })),
        })),
        powerUps: this.sim.powerUps.map((pu) => ({ ...pu })),
        tileDeltas,
        events,
      });

      if (finishedNow) {
        this.stopLoop();
        const result = this.sim.getLastResult();
        if (result) {
          const dbMap = new Map<string, number>();
          this.authByPlayerId.forEach((rec) => {
            if (rec.dbPlayerId) dbMap.set(rec.playerId, rec.dbPlayerId);
          });
          this.onMatchFinished(result, dbMap);
          this.io.to(this.roomId).emit('game:finished', result);
        }
        this.broadcastSnapshot(true);
      }
    }, intervalMs);
  }

  public stopLoop(): void {
    if (this.tickTimer) {
      clearInterval(this.tickTimer);
      this.tickTimer = null;
    }
  }

  public cleanupDisconnectedInLobby(nowMs: number): boolean {
    let changed = false;
    for (const [playerId, auth] of Array.from(this.authByPlayerId.entries())) {
      if (auth.disconnectedAt && nowMs - auth.disconnectedAt > RECONNECT_GRACE_MS) {
        this.authByPlayerId.delete(playerId);
        this.playerIdByToken.delete(auth.token);
        if (this.sim.phase === 'lobby') {
          this.sim.players = this.sim.players.filter((p) => p.id !== playerId);
          changed = true;
        }
      }
    }
    if (changed) {
      this.reassignSlots();
      this.migrateHost();
      this.broadcastSnapshot(false);
    }
    return changed;
  }

  public dispose(): void {
    this.stopLoop();
  }
}
