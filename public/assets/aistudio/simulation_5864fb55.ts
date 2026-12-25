import {
  CHARACTER_MAP,
  POWERUP_CONFIGS,
  SPAWN_POINTS,
  buildObstacleSet,
} from './constants.ts';
import type {
  BotDifficulty,
  GameConfig,
  GameEffectEvent,
  MatchResult,
  MatchResultEntry,
  PlayerInputPayload,
  PlayerState,
  PowerUpEntity,
  PowerUpType,
  RoomMode,
  RoomPhase,
  TileDelta,
} from './types.ts';
import { normalizeMoveVector } from './validation.ts';

/**
 * Core deterministic territory simulation engine for Color Clash.
 * Runs authoritatively on the Node.js server for online multiplayer rooms,
 * and locally in Solo Practice mode so physics and rules are 100% identical.
 */
export class ColorClashSimulation {
  public readonly config: GameConfig;
  public readonly tiles: number[];
  public readonly protectedUntil: Map<number, number> = new Map();
  public players: PlayerState[] = [];
  public powerUps: PowerUpEntity[] = [];
  public totalPaintableTiles = 0;
  public phase: RoomPhase = 'lobby';
  public countdownRemainingSec = 0;
  public timeRemainingMs = 0;
  private countdownMs = 0;
  private lastCountdownInt = 0;
  private nextPowerUpSpawnAt = 0;
  private powerUpCounter = 1;
  private pendingDeltas: Map<number, TileDelta> = new Map();
  private pendingEvents: GameEffectEvent[] = [];
  private inputs: Map<string, { moveX: number; moveY: number; usePowerUp: boolean; seq: number }> =
    new Map();
  private botMemory: Map<string, { targetX: number; targetY: number; retargetAt: number }> =
    new Map();
  private lastResult: MatchResult | null = null;
  private readonly roomCode: string | null;
  private readonly mode: RoomMode | 'practice';
  private matchCounter = 1;
  private readonly botDifficulty: BotDifficulty;
  private readonly rng: () => number;

  constructor(
    config: GameConfig,
    options?: {
      roomCode?: string | null;
      mode?: RoomMode | 'practice';
      botDifficulty?: BotDifficulty;
      rng?: () => number;
    }
  ) {
    this.config = { ...config };
    this.roomCode = options?.roomCode ?? null;
    this.mode = options?.mode ?? 'practice';
    this.botDifficulty = options?.botDifficulty ?? 'medium';
    this.rng = options?.rng ?? Math.random;
    this.tiles = new Array(config.cols * config.rows).fill(0);
    this.timeRemainingMs = config.durationSec * 1000;
    this.resetGrid();
  }

  public resetGrid(): void {
    const obstacles = buildObstacleSet(this.config.mapId, this.config.cols, this.config.rows);
    let paintable = 0;
    for (let i = 0; i < this.tiles.length; i++) {
      if (obstacles.has(i)) {
        this.tiles[i] = -1;
      } else {
        this.tiles[i] = 0;
        paintable++;
      }
    }
    this.totalPaintableTiles = paintable;
    this.protectedUntil.clear();
    this.powerUps = [];
    this.pendingDeltas.clear();
    this.pendingEvents = [];
    this.botMemory.clear();
  }

  public isObstacle(col: number, row: number): boolean {
    if (col < 0 || row < 0 || col >= this.config.cols || row >= this.config.rows) {
      return true;
    }
    return this.tiles[row * this.config.cols + col] === -1;
  }

  public updateConfig(partial: Partial<GameConfig>): void {
    Object.assign(this.config, partial);
    if (this.phase === 'lobby') {
      this.timeRemainingMs = this.config.durationSec * 1000;
      this.resetGrid();
    }
  }

  public setPlayers(players: PlayerState[]): void {
    this.players = players;
    this.recomputeScores();
  }

  public startCountdown(nowMs: number, seconds = 3): void {
    this.resetGrid();
    this.lastResult = null;
    this.phase = 'countdown';
    this.countdownMs = seconds * 1000;
    this.countdownRemainingSec = seconds;
    this.lastCountdownInt = seconds;
    this.timeRemainingMs = this.config.durationSec * 1000;
    this.nextPowerUpSpawnAt = nowMs + 3500;

    // Position players on evenly spaced spawn pads & paint a 3×3 starting splash
    this.players.forEach((p, idx) => {
      const slot = idx;
      p.slotIndex = slot;
      const spawn = SPAWN_POINTS[slot % SPAWN_POINTS.length];
      p.x = spawn.col + 0.5;
      p.y = spawn.row + 0.5;
      p.dirX = p.x < this.config.cols / 2 ? 1 : -1;
      p.dirY = 0;
      p.moving = false;
      p.heldPowerUp = null;
      p.activeEffects = [];
      p.tilesOwned = 0;
      p.territoryPct = 0;
      p.tilesCaptured = 0;
      p.tilesStolen = 0;
      p.powerUpsUsed = 0;
      p.wantsRematch = false;

      // Paint starting 2×2-ish cross pad
      const ownerCode = slot + 1;
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          if (Math.abs(dr) + Math.abs(dc) <= 1) {
            this.paintTile(spawn.col + dc, spawn.row + dr, ownerCode, p, nowMs, false);
          }
        }
      }
    });

    // Clear initial spawn deltas since client receives full snapshot on match start
    this.pendingDeltas.clear();
    this.recomputeScores();
  }

  public startPlayingImmediately(nowMs: number): void {
    this.startCountdown(nowMs, 0);
    this.phase = 'playing';
    this.countdownRemainingSec = 0;
  }

  public setPlayerInput(playerId: string, input: PlayerInputPayload): void {
    const existing = this.inputs.get(playerId);
    if (existing && input.seq < existing.seq) {
      return;
    }
    const norm = normalizeMoveVector(input.moveX, input.moveY);
    this.inputs.set(playerId, {
      seq: input.seq,
      moveX: norm.x,
      moveY: norm.y,
      usePowerUp: Boolean(input.usePowerUp) || Boolean(existing?.usePowerUp),
    });
  }

  public clearPlayerInput(playerId: string): void {
    this.inputs.delete(playerId);
  }

  public getLastResult(): MatchResult | null {
    return this.lastResult;
  }

  public drainDeltas(): { tileDeltas: TileDelta[]; events: GameEffectEvent[] } {
    const tileDeltas = Array.from(this.pendingDeltas.values());
    const events = this.pendingEvents;
    this.pendingDeltas.clear();
    this.pendingEvents = [];
    return { tileDeltas, events };
  }

  public getProtectedTilesSnapshot(nowMs: number): Array<{ index: number; until: number }> {
    const out: Array<{ index: number; until: number }> = [];
    for (const [index, until] of this.protectedUntil.entries()) {
      if (until > nowMs) {
        out.push({ index, until });
      } else {
        this.protectedUntil.delete(index);
      }
    }
    return out;
  }

  public step(dtSec: number, nowMs: number): { finishedNow: boolean } {
    const clampedDt = Math.min(Math.max(dtSec, 0), 0.05);

    if (this.phase === 'countdown') {
      this.countdownMs = Math.max(0, this.countdownMs - clampedDt * 1000);
      const ceilSec = Math.ceil(this.countdownMs / 1000);
      this.countdownRemainingSec = ceilSec;
      if (ceilSec !== this.lastCountdownInt && ceilSec > 0) {
        this.lastCountdownInt = ceilSec;
        this.pendingEvents.push({ type: 'countdown_tick', value: ceilSec });
      }
      if (this.countdownMs <= 0) {
        this.phase = 'playing';
        this.countdownRemainingSec = 0;
        this.pendingEvents.push({ type: 'countdown_tick', value: 0 });
      }
      return { finishedNow: false };
    }

    if (this.phase !== 'playing') {
      return { finishedNow: false };
    }

    // 1. Update match clock
    this.timeRemainingMs = Math.max(0, this.timeRemainingMs - clampedDt * 1000);

    // 2. Prune expired active effects
    for (const p of this.players) {
      if (p.activeEffects.length > 0) {
        p.activeEffects = p.activeEffects.filter((ef) => ef.endsAt > nowMs);
      }
    }

    // 3. Prune expired shield tile locks
    for (const [index, until] of this.protectedUntil.entries()) {
      if (until <= nowMs) {
        this.protectedUntil.delete(index);
      }
    }

    // 4. Spawn power-ups periodically
    if (
      this.powerUps.length < this.config.maxPowerUpsOnMap &&
      nowMs >= this.nextPowerUpSpawnAt
    ) {
      this.spawnRandomPowerUp(nowMs);
      this.nextPowerUpSpawnAt = nowMs + this.config.powerUpIntervalSec * 1000;
    }

    // 5. Move players & apply tile capture / magnet / power-up activations
    for (const p of this.players) {
      let mx = 0;
      let my = 0;
      let usePowerUp = false;

      if (p.isBot) {
        const botCmd = this.computeBotInput(p, nowMs);
        mx = botCmd.moveX;
        my = botCmd.moveY;
        usePowerUp = botCmd.usePowerUp;
      } else {
        const inp = this.inputs.get(p.id);
        if (inp && p.connected) {
          mx = inp.moveX;
          my = inp.moveY;
          usePowerUp = inp.usePowerUp;
          p.lastInputSeq = inp.seq;
          inp.usePowerUp = false;
        }
      }

      if (usePowerUp && p.heldPowerUp) {
        this.activatePowerUp(p, nowMs);
      }

      const hasSpeed = p.activeEffects.some((e) => e.type === 'speed');
      const hasShield = p.activeEffects.some((e) => e.type === 'shield');
      const hasMagnet = p.activeEffects.some((e) => e.type === 'magnet');

      const speed =
        this.config.baseSpeedTilesPerSec * (hasSpeed ? this.config.speedBoostMultiplier : 1);

      const moveLen = Math.hypot(mx, my);
      if (moveLen > 0.01) {
        p.moving = true;
        p.dirX = mx / moveLen;
        p.dirY = my / moveLen;

        const targetX = p.x + p.dirX * speed * clampedDt;
        const targetY = p.y + p.dirY * speed * clampedDt;

        // Separate-axis collision resolution against arena bounds & obstacle tiles
        const radius = 0.34;
        if (!this.collidesAt(targetX, p.y, radius)) {
          p.x = targetX;
        } else {
          // Subtle slide nudging around corners
          p.x = this.clampToGrid(p.x, radius);
        }
        if (!this.collidesAt(p.x, targetY, radius)) {
          p.y = targetY;
        } else {
          p.y = this.clampToGrid(p.y, radius);
        }
      } else {
        p.moving = false;
      }

      const ownerCode = p.slotIndex + 1;
      const curCol = Math.floor(p.x);
      const curRow = Math.floor(p.y);

      // Paint standing tile
      this.paintTile(curCol, curRow, ownerCode, p, nowMs, hasShield);

      // Magnet pulls nearby tiles around the player
      if (hasMagnet) {
        const r = Math.ceil(this.config.magnetRadius);
        for (let dr = -r; dr <= r; dr++) {
          for (let dc = -r; dc <= r; dc++) {
            const dist = Math.hypot(dc, dr);
            if (dist <= this.config.magnetRadius && (dc !== 0 || dr !== 0)) {
              this.paintTile(curCol + dc, curRow + dr, ownerCode, p, nowMs, hasShield);
            }
          }
        }
      }

      // Check power-up pickup
      if (p.heldPowerUp === null) {
        for (let i = this.powerUps.length - 1; i >= 0; i--) {
          const pu = this.powerUps[i];
          const dist = Math.hypot(p.x - (pu.col + 0.5), p.y - (pu.row + 0.5));
          if (dist < 0.82) {
            p.heldPowerUp = pu.type;
            this.powerUps.splice(i, 1);
            this.pendingEvents.push({
              type: 'powerup_pickup',
              x: pu.col + 0.5,
              y: pu.row + 0.5,
              powerUp: pu.type,
              playerId: p.id,
              color: POWERUP_CONFIGS[pu.type].color,
            });
            break;
          }
        }
      }
    }

    // 6. Soft player-to-player separation so players don't stack invisibly
    for (let i = 0; i < this.players.length; i++) {
      for (let j = i + 1; j < this.players.length; j++) {
        const a = this.players[i];
        const b = this.players[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dist = Math.hypot(dx, dy);
        const minDist = 0.62;
        if (dist > 0.001 && dist < minDist) {
          const overlap = (minDist - dist) * 0.5;
          const nx = dx / dist;
          const ny = dy / dist;
          if (!this.collidesAt(a.x - nx * overlap, a.y - ny * overlap, 0.34)) {
            a.x -= nx * overlap;
            a.y -= ny * overlap;
          }
          if (!this.collidesAt(b.x + nx * overlap, b.y + ny * overlap, 0.34)) {
            b.x += nx * overlap;
            b.y += ny * overlap;
          }
        }
      }
    }

    // 7. Recompute authoritative territory counts & percentages
    this.recomputeScores();

    // 8. Check match completion
    if (this.timeRemainingMs <= 0) {
      this.finishMatch();
      return { finishedNow: true };
    }

    return { finishedNow: false };
  }

  private clampToGrid(coord: number, radius: number): number {
    return Math.max(radius, Math.min(this.config.cols - radius, coord));
  }

  private collidesAt(x: number, y: number, radius: number): boolean {
    if (
      x - radius < 0 ||
      y - radius < 0 ||
      x + radius > this.config.cols ||
      y + radius > this.config.rows
    ) {
      return true;
    }

    const minC = Math.floor(x - radius);
    const maxC = Math.floor(x + radius);
    const minR = Math.floor(y - radius);
    const maxR = Math.floor(y + radius);

    for (let r = minR; r <= maxR; r++) {
      for (let c = minC; c <= maxC; c++) {
        if (this.isObstacle(c, r)) {
          const closestX = Math.max(c, Math.min(x, c + 1));
          const closestY = Math.max(r, Math.min(y, r + 1));
          if (Math.hypot(x - closestX, y - closestY) < radius) {
            return true;
          }
        }
      }
    }
    return false;
  }

  public paintTile(
    col: number,
    row: number,
    ownerCode: number,
    player: PlayerState,
    nowMs: number,
    grantProtection: boolean
  ): boolean {
    if (col < 0 || row < 0 || col >= this.config.cols || row >= this.config.rows) {
      return false;
    }
    const index = row * this.config.cols + col;
    const currentOwner = this.tiles[index];
    if (currentOwner === -1) return false; // obstacle

    // If same owner, optionally refresh shield protection lock
    if (currentOwner === ownerCode) {
      if (grantProtection) {
        const until = nowMs + this.config.shieldProtectMs;
        this.protectedUntil.set(index, until);
        this.pendingDeltas.set(index, { index, owner: ownerCode, protectedUntil: until });
      }
      return false;
    }

    // Check if tile is protected by another player's Paint Shield
    const shieldExp = this.protectedUntil.get(index);
    if (shieldExp && shieldExp > nowMs) {
      // Throttled block feedback
      if (this.rng() < 0.25) {
        this.pendingEvents.push({
          type: 'shield_block',
          x: col + 0.5,
          y: row + 0.5,
          playerId: player.id,
        });
      }
      return false;
    }

    this.tiles[index] = ownerCode;
    player.tilesCaptured++;
    if (currentOwner > 0) {
      player.tilesStolen++;
    }

    let until: number | undefined;
    if (grantProtection) {
      until = nowMs + this.config.shieldProtectMs;
      this.protectedUntil.set(index, until);
    } else {
      this.protectedUntil.delete(index);
    }

    this.pendingDeltas.set(index, {
      index,
      owner: ownerCode,
      ...(until ? { protectedUntil: until } : {}),
    });
    return true;
  }

  public activatePowerUp(player: PlayerState, nowMs: number): void {
    const type = player.heldPowerUp;
    if (!type) return;
    player.heldPowerUp = null;
    player.powerUpsUsed++;

    const cfg = POWERUP_CONFIGS[type];
    const ownerCode = player.slotIndex + 1;

    if (type === 'bomb') {
      const centerCol = Math.floor(player.x);
      const centerRow = Math.floor(player.y);
      const rad = Math.ceil(this.config.bombRadius);
      let paintedCount = 0;

      for (let dr = -rad; dr <= rad; dr++) {
        for (let dc = -rad; dc <= rad; dc++) {
          if (Math.hypot(dc, dr) <= this.config.bombRadius) {
            const changed = this.paintTile(
              centerCol + dc,
              centerRow + dr,
              ownerCode,
              player,
              nowMs,
              player.activeEffects.some((e) => e.type === 'shield')
            );
            if (changed) paintedCount++;
          }
        }
      }

      this.pendingEvents.push({
        type: 'paint_bomb',
        x: player.x,
        y: player.y,
        color: player.color,
        playerId: player.id,
        count: paintedCount,
      });
    } else {
      // Timed effect: replace existing of same type
      player.activeEffects = player.activeEffects.filter((e) => e.type !== type);
      player.activeEffects.push({
        type,
        endsAt: nowMs + cfg.durationMs,
        durationMs: cfg.durationMs,
      });
      this.pendingEvents.push({
        type: 'powerup_activate',
        x: player.x,
        y: player.y,
        color: cfg.color,
        powerUp: type,
        playerId: player.id,
      });
    }
  }

  private spawnRandomPowerUp(nowMs: number): void {
    const weighted: PowerUpType[] = [];
    (Object.keys(POWERUP_CONFIGS) as PowerUpType[]).forEach((t) => {
      const w = POWERUP_CONFIGS[t].spawnWeight;
      for (let i = 0; i < w; i++) weighted.push(t);
    });
    const chosen = weighted[Math.floor(this.rng() * weighted.length)];

    // Try up to 40 random non-obstacle cells far from players & other power-ups
    for (let attempt = 0; attempt < 40; attempt++) {
      const col = 1 + Math.floor(this.rng() * (this.config.cols - 2));
      const row = 1 + Math.floor(this.rng() * (this.config.rows - 2));
      if (this.isObstacle(col, row)) continue;
      if (this.powerUps.some((pu) => Math.hypot(pu.col - col, pu.row - row) < 4)) continue;
      if (this.players.some((p) => Math.hypot(p.x - (col + 0.5), p.y - (row + 0.5)) < 2.2)) {
        continue;
      }
      this.powerUps.push({
        id: `pu-${this.powerUpCounter++}`,
        type: chosen,
        col,
        row,
        spawnedAt: nowMs,
      });
      return;
    }
  }

  public recomputeScores(): void {
    const counts = new Array(this.config.maxPlayers + 1).fill(0);
    for (let i = 0; i < this.tiles.length; i++) {
      const v = this.tiles[i];
      if (v > 0 && v < counts.length) {
        counts[v]++;
      }
    }
    const denom = Math.max(1, this.totalPaintableTiles);
    for (const p of this.players) {
      const owned = counts[p.slotIndex + 1] ?? 0;
      p.tilesOwned = owned;
      p.territoryPct = Math.round((owned / denom) * 1000) / 10;
    }
  }

  private finishMatch(): MatchResult {
    this.phase = 'finished';
    this.recomputeScores();

    const sorted = [...this.players].sort((a, b) => {
      if (b.tilesOwned !== a.tilesOwned) return b.tilesOwned - a.tilesOwned;
      if (b.tilesStolen !== a.tilesStolen) return b.tilesStolen - a.tilesStolen;
      return b.tilesCaptured - a.tilesCaptured;
    });

    const entries: MatchResultEntry[] = sorted.map((p, idx) => ({
      playerId: p.id,
      slotIndex: p.slotIndex,
      name: p.name,
      characterId: p.characterId,
      color: p.color,
      isBot: p.isBot,
      rank: idx + 1,
      tilesOwned: p.tilesOwned,
      territoryPct: p.territoryPct,
      tilesCaptured: p.tilesCaptured,
      tilesStolen: p.tilesStolen,
      powerUpsUsed: p.powerUpsUsed,
    }));

    const isDraw =
      entries.length >= 2 && entries[0].tilesOwned === entries[1].tilesOwned;

    const result: MatchResult = {
      matchId: `match-${Date.now()}-${this.matchCounter++}`,
      roomCode: this.roomCode,
      mode: this.mode,
      mapId: this.config.mapId,
      durationSec: this.config.durationSec,
      totalPaintableTiles: this.totalPaintableTiles,
      finishedAt: new Date().toISOString(),
      winnerId: isDraw ? null : entries[0]?.playerId ?? null,
      isDraw,
      entries,
      finalTiles: [...this.tiles],
      cols: this.config.cols,
      rows: this.config.rows,
    };
    this.lastResult = result;
    return result;
  }

  /**
   * Competent AI bot behavior for Solo Practice and optional host-added bots in private rooms.
   * Targets nearby power-ups, unpainted clusters, or rival territory based on difficulty.
   */
  private computeBotInput(
    bot: PlayerState,
    nowMs: number
  ): { moveX: number; moveY: number; usePowerUp: boolean } {
    const ownerCode = bot.slotIndex + 1;
    const { cols } = this.config;
    const here = Math.floor(bot.y) * cols + Math.floor(bot.x);
    let mem = this.botMemory.get(bot.id);

    const arrived =
      mem !== undefined && Math.hypot(mem.targetX - bot.x, mem.targetY - bot.y) < 0.6;

    const painted =
      mem !== undefined &&
      this.tiles[Math.floor(mem.targetY) * cols + Math.floor(mem.targetX)] === ownerCode;

    if (!mem || arrived || painted || nowMs >= mem.retargetAt) {
      const target = this.pickBotTarget(bot, here, nowMs);
      const retargetMs =
        this.botDifficulty === 'easy' ? 1800 : this.botDifficulty === 'hard' ? 2500 : 2000;
      mem = {
        targetX: (target % cols) + 0.5,
        targetY: Math.floor(target / cols) + 0.5,
        retargetAt: nowMs + retargetMs,
      };
      this.botMemory.set(bot.id, mem);
    }

    // Follow the shortest open route, so walls never trap the bot
    const goal = Math.floor(mem.targetY) * cols + Math.floor(mem.targetX);
    const { parent } = this.searchFrom(here);
    let step = goal;
    while (parent[step] !== -1 && parent[step] !== here) step = parent[step];
    const dx = (step % cols) + 0.5 - bot.x;
    const dy = Math.floor(step / cols) + 0.5 - bot.y;
    const len = Math.hypot(dx, dy) || 1;

    // Use held power-up smartly
    let usePowerUp = false;
    if (bot.heldPowerUp === 'bomb') {
      // Trigger bomb near non-owned tiles
      const c = Math.floor(bot.x);
      const r = Math.floor(bot.y);
      let foreignNearby = 0;
      for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          const nc = c + dc;
          const nr = r + dr;
          if (nc >= 0 && nr >= 0 && nc < this.config.cols && nr < this.config.rows) {
            const v = this.tiles[nr * this.config.cols + nc];
            if (v !== -1 && v !== ownerCode) foreignNearby++;
          }
        }
      }
      if (foreignNearby >= 7) {
        usePowerUp = true;
      }
    } else if (bot.heldPowerUp) {
      usePowerUp = true;
    }

    // Easy bots pause occasionally
    if (this.botDifficulty === 'easy' && this.rng() < 0.3) {
      return { moveX: 0, moveY: 0, usePowerUp };
    }

    return { moveX: dx / len, moveY: dy / len, usePowerUp };
  }

  /** Breadth-first search over open tiles. Diagonals may not cut wall corners. */
  private searchFrom(start: number): { dist: number[]; parent: number[] } {
    const { cols, rows } = this.config;
    const dist = new Array<number>(cols * rows).fill(-1);
    const parent = new Array<number>(cols * rows).fill(-1);
    const queue = [start];
    dist[start] = 0;
    for (let head = 0; head < queue.length; head++) {
      const cur = queue[head];
      const c = cur % cols;
      const r = Math.floor(cur / cols);
      for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        if (this.isObstacle(c + dc, r + dr)) continue;
        if (dc && dr && (this.isObstacle(c + dc, r) || this.isObstacle(c, r + dr))) continue;
        const next = (r + dr) * cols + c + dc;
        if (dist[next] !== -1) continue;
        dist[next] = dist[cur] + 1;
        parent[next] = cur;
        queue.push(next);
      }
    }
    return { dist, parent };
  }

  /** Best tile = most paintable ground nearby for the shortest walk. */
  private pickBotTarget(bot: PlayerState, here: number, nowMs: number): number {
    const { cols, rows } = this.config;
    const ownerCode = bot.slotIndex + 1;
    const { dist } = this.searchFrom(here);
    const rivalValue = this.botDifficulty === 'hard' ? 1.6 : 1;
    // Weaker bots judge the board less accurately
    const noise = this.botDifficulty === 'easy' ? 3 : this.botDifficulty === 'medium' ? 2.5 : 0.8;
    let best = here;
    let bestScore = -Infinity;

    for (let i = 0; i < this.tiles.length; i++) {
      if (dist[i] < 1 || this.tiles[i] === ownerCode) continue;
      const c = i % cols;
      const r = Math.floor(i / cols);
      let gain = 0;
      for (let y = Math.max(0, r - 2); y <= Math.min(rows - 1, r + 2); y++) {
        for (let x = Math.max(0, c - 2); x <= Math.min(cols - 1, c + 2); x++) {
          const k = y * cols + x;
          const v = this.tiles[k];
          if (v === 0) gain += 1;
          else if (v > 0 && v !== ownerCode && (this.protectedUntil.get(k) ?? 0) <= nowMs) {
            gain += rivalValue;
          }
        }
      }
      // Prefer close, dense patches roughly ahead, so the bot sweeps without doubling back
      const ahead =
        ((c + 0.5 - bot.x) * bot.dirX + (r + 0.5 - bot.y) * bot.dirY) /
        (Math.hypot(c + 0.5 - bot.x, r + 0.5 - bot.y) || 1);
      let score = (gain * (1 + 0.6 * ahead)) / Math.pow(dist[i] + 1, 2);
      if (this.botDifficulty !== 'easy' && !bot.heldPowerUp) {
        if (this.powerUps.some((pu) => pu.col === c && pu.row === r)) score += 30 / (dist[i] + 2);
      }
      // Spread out instead of chasing the same patch as another bot
      for (const [id, other] of this.botMemory) {
        if (id !== bot.id && Math.hypot(other.targetX - c, other.targetY - r) < 4) score *= 0.6;
      }
      score *= 1 + this.rng() * noise;
      if (score > bestScore) {
        bestScore = score;
        best = i;
      }
    }
    return best;
  }
}

export function createPlayerState(params: {
  id: string;
  slotIndex: number;
  name: string;
  characterId: PlayerState['characterId'];
  isBot?: boolean;
  isHost?: boolean;
}): PlayerState {
  const ch = CHARACTER_MAP[params.characterId];
  const spawn = SPAWN_POINTS[params.slotIndex % SPAWN_POINTS.length];
  return {
    id: params.id,
    slotIndex: params.slotIndex,
    name: params.name,
    characterId: params.characterId,
    color: ch.color,
    isBot: Boolean(params.isBot),
    isHost: Boolean(params.isHost),
    connected: true,
    x: spawn.col + 0.5,
    y: spawn.row + 0.5,
    dirX: 1,
    dirY: 0,
    moving: false,
    heldPowerUp: null,
    activeEffects: [],
    tilesOwned: 0,
    territoryPct: 0,
    tilesCaptured: 0,
    tilesStolen: 0,
    powerUpsUsed: 0,
    lastInputSeq: 0,
    wantsRematch: false,
  };
}
