import Phaser from 'phaser';
import {
  BOT_NAMES,
  CHARACTERS,
  CHARACTER_MAP,
  DEFAULT_GAME_CONFIG,
  POWERUP_CONFIGS,
} from '../shared/constants.ts';
import { ColorClashSimulation, createPlayerState } from '../shared/simulation.ts';
import type {
  BotDifficulty,
  CharacterId,
  GameEffectEvent,
  MapId,
  MatchResult,
  PlayerInputPayload,
  PlayerState,
  PowerUpEntity,
  RoomPhase,
  RoomSnapshot,
  TickDeltaSnapshot,
  TileDelta,
} from '../shared/types.ts';
import { ensureArenaTextures, getCharacterKey } from './arenaTextures.ts';
import { soundEngine } from './audio.ts';

export type EngineMode = 'showcase' | 'practice' | 'online';

export interface HudSnapshot {
  phase: RoomPhase;
  countdownRemainingSec: number;
  timeRemainingMs: number;
  totalPaintableTiles: number;
  players: PlayerState[];
  localPlayerId: string | null;
  paused: boolean;
}

export interface PracticeStartOptions {
  playerName: string;
  characterId: CharacterId;
  botCount: number;
  difficulty: BotDifficulty;
  durationSec: 60 | 120 | 180;
  mapId: MapId;
}

export interface SceneCallbacks {
  onHudUpdate: (hud: HudSnapshot) => void;
  onMatchFinished: (result: MatchResult, localPlayerId: string | null) => void;
  onSendInput?: (input: PlayerInputPayload) => void;
  onPauseToggle?: () => void;
}

interface PlayerVisual {
  container: Phaser.GameObjects.Container;
  shadow: Phaser.GameObjects.Ellipse;
  selfRing: Phaser.GameObjects.Arc;
  auraRing: Phaser.GameObjects.Arc;
  sprite: Phaser.GameObjects.Image;
  eyeLeft: Phaser.GameObjects.Arc;
  eyeRight: Phaser.GameObjects.Arc;
  pupilLeft: Phaser.GameObjects.Arc;
  pupilRight: Phaser.GameObjects.Arc;
  label: Phaser.GameObjects.Text;
  curX: number;
  curY: number;
  targetX: number;
  targetY: number;
  bobPhase: number;
  colorInt: number;
  characterId: CharacterId;
  dirX: number;
  dirY: number;
  moving: boolean;
}

interface PowerUpVisual {
  container: Phaser.GameObjects.Container;
  shadow: Phaser.GameObjects.Ellipse;
  sprite: Phaser.GameObjects.Image;
  baseY: number;
  spawnedAt: number;
}

interface TileRipple {
  col: number;
  row: number;
  colorInt: number;
  age: number;
  maxAge: number;
}

interface Shockwave {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  colorInt: number;
  age: number;
  maxAge: number;
}

const TILE_PX = 24;
const BOARD_PADDING = 18;

export class ColorClashScene extends Phaser.Scene {
  private callbacks: SceneCallbacks;
  private mode: EngineMode = 'showcase';
  private paused = false;

  // Authoritative local sim (used for showcase & practice)
  private localSim: ColorClashSimulation | null = null;
  private localPlayerId: string | null = null;

  // Grid state mirrored for rendering in ALL modes
  private cols = DEFAULT_GAME_CONFIG.cols;
  private rows = DEFAULT_GAME_CONFIG.rows;
  private tiles: number[] = [];
  private protectedMap = new Map<number, number>();
  private playersData: PlayerState[] = [];
  private powerUpsData: PowerUpEntity[] = [];
  private currentPhase: RoomPhase = 'lobby';
  private countdownRemainingSec = 0;
  private timeRemainingMs = DEFAULT_GAME_CONFIG.durationSec * 1000;
  private totalPaintableTiles = 850;
  private slotColors: number[] = CHARACTERS.map((c) => c.colorInt);

  // Phaser layers
  private worldContainer!: Phaser.GameObjects.Container;
  private trayGfx!: Phaser.GameObjects.Graphics;
  private tileGfx!: Phaser.GameObjects.Graphics;
  private fxGfx!: Phaser.GameObjects.Graphics;
  private obstacleGfx!: Phaser.GameObjects.Graphics;
  private playerLayer!: Phaser.GameObjects.Container;
  private powerUpLayer!: Phaser.GameObjects.Container;
  private particleEmitter!: Phaser.GameObjects.Particles.ParticleEmitter;

  private tileDirty = true;
  private obstaclesDirty = true;
  private playerVisuals = new Map<string, PlayerVisual>();
  private powerUpVisuals = new Map<string, PowerUpVisual>();
  private ripples: TileRipple[] = [];
  private shockwaves: Shockwave[] = [];

  // Screen layout metrics
  private boardOriginX = 0;
  private boardOriginY = 0;
  private boardScale = 1;
  private shakeIntensity = 0;
  private hitstopTimer = 0;

  // Input tracking
  private heldKeys = new Set<string>();
  private pendingPowerUpPress = false;
  private touchVector = { x: 0, y: 0 };
  private inputSeq = 1;
  private lastInputSentAt = 0;
  private lastHudPushAt = 0;
  private showcaseRestartTimer = 0;

  private onKeyDownBound = (e: KeyboardEvent) => this.handleKeyDown(e);
  private onKeyUpBound = (e: KeyboardEvent) => this.handleKeyUp(e);
  private onBlurBound = () => this.clearInputs();
  private onResizeBound = () => this.layoutBoard();

  constructor(callbacks: SceneCallbacks) {
    super('ColorClashScene');
    this.callbacks = callbacks;
  }

  public updateCallbacks(callbacks: SceneCallbacks): void {
    this.callbacks = callbacks;
  }

  public create(): void {
    ensureArenaTextures(this);

    this.cameras.main.setBackgroundColor('#0F172A');

    this.worldContainer = this.add.container(0, 0);
    this.trayGfx = this.add.graphics();
    this.tileGfx = this.add.graphics();
    this.fxGfx = this.add.graphics();
    this.obstacleGfx = this.add.graphics();
    this.powerUpLayer = this.add.container(0, 0);
    this.playerLayer = this.add.container(0, 0);

    this.particleEmitter = this.add.particles(0, 0, 'particle_dot', {
      emitting: false,
      lifespan: { min: 220, max: 480 },
      speed: { min: 45, max: 185 },
      scale: { start: 0.42, end: 0 },
      alpha: { start: 0.95, end: 0 },
      gravityY: 120,
      blendMode: 'NORMAL',
    });

    this.worldContainer.add([
      this.trayGfx,
      this.tileGfx,
      this.fxGfx,
      this.obstacleGfx,
      this.powerUpLayer,
      this.playerLayer,
      this.particleEmitter,
    ]);

    window.addEventListener('keydown', this.onKeyDownBound);
    window.addEventListener('keyup', this.onKeyUpBound);
    window.addEventListener('blur', this.onBlurBound);
    this.scale.on('resize', this.onResizeBound);

    this.events.once('shutdown', () => this.cleanupListeners());
    this.events.once('destroy', () => this.cleanupListeners());

    this.layoutBoard();
    this.startShowcase();
  }

  private cleanupListeners(): void {
    window.removeEventListener('keydown', this.onKeyDownBound);
    window.removeEventListener('keyup', this.onKeyUpBound);
    window.removeEventListener('blur', this.onBlurBound);
    this.scale.off('resize', this.onResizeBound);
  }

  private handleKeyDown(e: KeyboardEvent): void {
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

    const code = e.code;
    if (
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'ArrowLeft' ||
      code === 'ArrowRight' ||
      code === 'Space'
    ) {
      e.preventDefault();
    }

    if (code === 'Escape' && this.mode === 'practice' && this.currentPhase === 'playing') {
      this.callbacks.onPauseToggle?.();
      return;
    }

    if (code === 'Space' && !e.repeat) {
      this.pendingPowerUpPress = true;
    }
    this.heldKeys.add(code);
  }

  private handleKeyUp(e: KeyboardEvent): void {
    this.heldKeys.delete(e.code);
  }

  public clearInputs(): void {
    this.heldKeys.clear();
    this.pendingPowerUpPress = false;
    this.touchVector.x = 0;
    this.touchVector.y = 0;
  }

  public setTouchVector(x: number, y: number): void {
    this.touchVector.x = x;
    this.touchVector.y = y;
  }

  public triggerPowerUpAction(): void {
    this.pendingPowerUpPress = true;
  }

  public setPaused(paused: boolean): void {
    this.paused = paused;
    if (paused) this.clearInputs();
    this.pushHud(true);
  }

  private readMoveInput(): { x: number; y: number } {
    let mx = this.touchVector.x;
    let my = this.touchVector.y;
    if (this.heldKeys.has('KeyA') || this.heldKeys.has('ArrowLeft')) mx -= 1;
    if (this.heldKeys.has('KeyD') || this.heldKeys.has('ArrowRight')) mx += 1;
    if (this.heldKeys.has('KeyW') || this.heldKeys.has('ArrowUp')) my -= 1;
    if (this.heldKeys.has('KeyS') || this.heldKeys.has('ArrowDown')) my += 1;
    const len = Math.hypot(mx, my);
    if (len > 1) {
      mx /= len;
      my /= len;
    }
    return { x: mx, y: my };
  }

  public startShowcase(): void {
    this.mode = 'showcase';
    this.paused = false;
    this.localPlayerId = null;
    this.clearVisuals();

    const maps: MapId[] = ['classic_arena', 'four_pillars', 'paint_fortress'];
    const mapId = maps[Math.floor(Math.random() * maps.length)];

    this.localSim = new ColorClashSimulation(
      {
        ...DEFAULT_GAME_CONFIG,
        durationSec: 60,
        mapId,
        powerUpIntervalSec: 4,
        maxPowerUpsOnMap: 5,
      },
      { mode: 'practice', botDifficulty: 'hard' }
    );

    const showcaseBots = CHARACTERS.slice(0, 6).map((ch, idx) =>
      createPlayerState({
        id: `showcase-${idx}`,
        slotIndex: idx,
        name: ch.name,
        characterId: ch.id,
        isBot: true,
      })
    );

    this.localSim.setPlayers(showcaseBots);
    this.localSim.startPlayingImmediately(Date.now());
    this.syncFromLocalSim(true);
    this.showcaseRestartTimer = 0;
  }

  public startPracticeMatch(opts: PracticeStartOptions): void {
    this.mode = 'practice';
    this.paused = false;
    this.clearInputs();
    this.clearVisuals();

    const chosenChar = CHARACTER_MAP[opts.characterId];
    const otherChars = CHARACTERS.filter((c) => c.id !== chosenChar.id);
    const myId = 'local-player';
    this.localPlayerId = myId;

    const players: PlayerState[] = [
      createPlayerState({
        id: myId,
        slotIndex: 0,
        name: opts.playerName,
        characterId: opts.characterId,
        isBot: false,
        isHost: true,
      }),
    ];

    for (let i = 0; i < opts.botCount; i++) {
      const bc = otherChars[i % otherChars.length];
      players.push(
        createPlayerState({
          id: `bot-${i + 1}`,
          slotIndex: i + 1,
          name: BOT_NAMES[i % BOT_NAMES.length],
          characterId: bc.id,
          isBot: true,
        })
      );
    }

    this.localSim = new ColorClashSimulation(
      {
        ...DEFAULT_GAME_CONFIG,
        durationSec: opts.durationSec,
        mapId: opts.mapId,
      },
      { mode: 'practice', botDifficulty: opts.difficulty }
    );
    this.localSim.setPlayers(players);
    this.localSim.startCountdown(Date.now(), 3);
    this.syncFromLocalSim(true);
    this.pushHud(true);
  }

  public enterOnlineMode(snapshot: RoomSnapshot, localPlayerId: string): void {
    this.mode = 'online';
    this.paused = false;
    this.localSim = null;
    this.localPlayerId = localPlayerId;
    this.applyOnlineSnapshot(snapshot);
  }

  public applyOnlineSnapshot(snapshot: RoomSnapshot): void {
    this.cols = snapshot.config.cols;
    this.rows = snapshot.config.rows;
    this.totalPaintableTiles = snapshot.totalPaintableTiles;
    this.currentPhase = snapshot.phase;
    this.countdownRemainingSec = snapshot.countdownRemainingSec;
    this.timeRemainingMs = snapshot.timeRemainingMs;
    this.playersData = snapshot.players;
    this.powerUpsData = snapshot.powerUps;

    this.slotColors = CHARACTERS.map((c) => c.colorInt);
    snapshot.players.forEach((p) => {
      this.slotColors[p.slotIndex] = CHARACTER_MAP[p.characterId].colorInt;
    });

    if (snapshot.tiles && snapshot.tiles.length === this.cols * this.rows) {
      this.tiles = [...snapshot.tiles];
      this.tileDirty = true;
      this.obstaclesDirty = true;
    }

    if (snapshot.protectedTiles) {
      this.protectedMap.clear();
      snapshot.protectedTiles.forEach((pt) => this.protectedMap.set(pt.index, pt.until));
    }

    this.syncEntities(true);
    this.layoutBoard();
    this.pushHud(true);
  }

  public applyOnlineTick(delta: TickDeltaSnapshot): void {
    if (this.mode !== 'online') return;
    this.currentPhase = delta.phase;
    this.countdownRemainingSec = delta.countdownRemainingSec;
    this.timeRemainingMs = delta.timeRemainingMs;
    this.playersData = delta.players;
    this.powerUpsData = delta.powerUps;

    this.slotColors = CHARACTERS.map((c) => c.colorInt);
    delta.players.forEach((p) => {
      this.slotColors[p.slotIndex] = CHARACTER_MAP[p.characterId].colorInt;
    });

    this.applyTileDeltas(delta.tileDeltas, true);
    this.handleEffectEvents(delta.events, true);
    this.syncEntities(false);
    this.pushHud(false);
  }

  private syncFromLocalSim(resetObstacles: boolean): void {
    if (!this.localSim) return;
    this.cols = this.localSim.config.cols;
    this.rows = this.localSim.config.rows;
    this.totalPaintableTiles = this.localSim.totalPaintableTiles;
    this.tiles = [...this.localSim.tiles];
    this.playersData = this.localSim.players;
    this.powerUpsData = this.localSim.powerUps;
    this.currentPhase = this.localSim.phase;
    this.countdownRemainingSec = this.localSim.countdownRemainingSec;
    this.timeRemainingMs = this.localSim.timeRemainingMs;

    this.slotColors = CHARACTERS.map((c) => c.colorInt);
    this.playersData.forEach((p) => {
      this.slotColors[p.slotIndex] = CHARACTER_MAP[p.characterId].colorInt;
    });

    this.tileDirty = true;
    if (resetObstacles) {
      this.obstaclesDirty = true;
      this.layoutBoard();
    }
    this.syncEntities(resetObstacles);
  }

  private applyTileDeltas(deltas: TileDelta[], playAudio: boolean): void {
    if (deltas.length === 0) return;
    const myPlayer = this.playersData.find((p) => p.id === this.localPlayerId);
    const myOwnerCode = myPlayer ? myPlayer.slotIndex + 1 : -99;
    let paintedByMe = false;
    let stolenByMe = false;

    for (const d of deltas) {
      const prev = this.tiles[d.index];
      this.tiles[d.index] = d.owner;
      if (d.protectedUntil) {
        this.protectedMap.set(d.index, d.protectedUntil);
      } else {
        this.protectedMap.delete(d.index);
      }

      if (prev !== d.owner && d.owner > 0) {
        const col = d.index % this.cols;
        const row = Math.floor(d.index / this.cols);
        const colorInt = this.slotColors[d.owner - 1] ?? 0xffffff;
        if (this.ripples.length < 180) {
          this.ripples.push({ col, row, colorInt, age: 0, maxAge: 0.28 });
        }
        if (d.owner === myOwnerCode) {
          paintedByMe = true;
          if (prev > 0) stolenByMe = true;
        }
      }
    }
    this.tileDirty = true;

    if (playAudio && this.mode !== 'showcase' && paintedByMe) {
      soundEngine.playPaintTile(stolenByMe);
    }
  }

  private handleEffectEvents(events: GameEffectEvent[], playAudio: boolean): void {
    for (const ev of events) {
      if (ev.type === 'countdown_tick' && playAudio && this.mode !== 'showcase') {
        soundEngine.playCountdownTick(ev.value ?? 0);
      } else if (ev.type === 'powerup_pickup') {
        if (playAudio && this.mode !== 'showcase' && ev.playerId === this.localPlayerId) {
          soundEngine.playPowerUpPickup();
        }
        if (ev.x !== undefined && ev.y !== undefined && ev.color) {
          this.spawnParticles(ev.x, ev.y, Phaser.Display.Color.HexStringToColor(ev.color).color, 12);
        }
      } else if (ev.type === 'powerup_activate') {
        if (playAudio && this.mode !== 'showcase' && ev.playerId === this.localPlayerId && ev.powerUp) {
          soundEngine.playPowerUpActivate(ev.powerUp);
        }
        if (ev.x !== undefined && ev.y !== undefined && ev.color) {
          const cInt = Phaser.Display.Color.HexStringToColor(ev.color).color;
          this.shockwaves.push({
            x: ev.x * TILE_PX,
            y: ev.y * TILE_PX,
            radius: 10,
            maxRadius: 56,
            colorInt: cInt,
            age: 0,
            maxAge: 0.34,
          });
        }
      } else if (ev.type === 'paint_bomb') {
        const cInt = ev.color
          ? Phaser.Display.Color.HexStringToColor(ev.color).color
          : 0xff5a5f;
        if (ev.x !== undefined && ev.y !== undefined) {
          this.shockwaves.push({
            x: ev.x * TILE_PX,
            y: ev.y * TILE_PX,
            radius: 8,
            maxRadius: TILE_PX * 3.1,
            colorInt: cInt,
            age: 0,
            maxAge: 0.38,
          });
          this.spawnParticles(ev.x, ev.y, cInt, 28);
        }
        if (this.mode !== 'showcase') {
          this.shakeIntensity = Math.max(this.shakeIntensity, ev.playerId === this.localPlayerId ? 9 : 4.5);
          if (ev.playerId === this.localPlayerId) {
            this.hitstopTimer = 0.04;
          }
          if (playAudio) {
            soundEngine.playPowerUpActivate('bomb');
          }
        }
      }
    }
  }

  private spawnParticles(tileX: number, tileY: number, colorInt: number, count: number): void {
    const px = tileX * TILE_PX;
    const py = tileY * TILE_PX;
    this.particleEmitter.setParticleTint(colorInt);
    this.particleEmitter.explode(count, px, py);
  }

  private clearVisuals(): void {
    this.playerVisuals.forEach((v) => v.container.destroy(true));
    this.playerVisuals.clear();
    this.powerUpVisuals.forEach((v) => v.container.destroy(true));
    this.powerUpVisuals.clear();
    this.ripples = [];
    this.shockwaves = [];
    this.protectedMap.clear();
    this.tileDirty = true;
    this.obstaclesDirty = true;
  }

  private syncEntities(snapPositions: boolean): void {
    // 1. Players
    const activePlayerIds = new Set<string>();
    for (const p of this.playersData) {
      activePlayerIds.add(p.id);
      let vis = this.playerVisuals.get(p.id);
      const px = p.x * TILE_PX;
      const py = p.y * TILE_PX;

      if (!vis) {
        vis = this.createPlayerVisual(p);
        vis.curX = px;
        vis.curY = py;
        this.playerVisuals.set(p.id, vis);
      }

      if (vis.characterId !== p.characterId) {
        vis.sprite.setTexture(getCharacterKey(p.characterId));
        vis.characterId = p.characterId;
        vis.colorInt = CHARACTER_MAP[p.characterId].colorInt;
      }

      vis.targetX = px;
      vis.targetY = py;
      vis.dirX = p.dirX;
      vis.dirY = p.dirY;
      vis.moving = p.moving;
      vis.label.setText(p.name);
      vis.selfRing.setVisible(p.id === this.localPlayerId);
      vis.container.setAlpha(p.connected ? 1 : 0.45);

      if (snapPositions) {
        vis.curX = px;
        vis.curY = py;
      }

      // Active effect aura
      const shield = p.activeEffects.some((e) => e.type === 'shield');
      const magnet = p.activeEffects.some((e) => e.type === 'magnet');
      const speed = p.activeEffects.some((e) => e.type === 'speed');

      if (shield) {
        vis.auraRing.setVisible(true);
        vis.auraRing.setStrokeStyle(3, 0x06b6d4, 0.92);
        vis.auraRing.setRadius(19);
      } else if (magnet) {
        vis.auraRing.setVisible(true);
        vis.auraRing.setStrokeStyle(2.5, 0xa855f7, 0.78);
        vis.auraRing.setRadius(TILE_PX * 1.9);
      } else if (speed) {
        vis.auraRing.setVisible(true);
        vis.auraRing.setStrokeStyle(2.5, 0xf59e0b, 0.85);
        vis.auraRing.setRadius(16);
      } else {
        vis.auraRing.setVisible(false);
      }
    }

    for (const [id, vis] of Array.from(this.playerVisuals.entries())) {
      if (!activePlayerIds.has(id)) {
        vis.container.destroy(true);
        this.playerVisuals.delete(id);
      }
    }

    // 2. Power-ups
    const activePuIds = new Set<string>();
    for (const pu of this.powerUpsData) {
      activePuIds.add(pu.id);
      if (!this.powerUpVisuals.has(pu.id)) {
        const px = (pu.col + 0.5) * TILE_PX;
        const py = (pu.row + 0.5) * TILE_PX;
        const container = this.add.container(px, py);
        const shadow = this.add.ellipse(0, 10, 20, 8, 0x0f172a, 0.28);
        const sprite = this.add.image(0, -2, `pu_${pu.type}`).setDisplaySize(26, 26);
        container.add([shadow, sprite]);
        this.powerUpLayer.add(container);
        this.powerUpVisuals.set(pu.id, {
          container,
          shadow,
          sprite,
          baseY: py,
          spawnedAt: pu.spawnedAt,
        });
      }
    }

    for (const [id, vis] of Array.from(this.powerUpVisuals.entries())) {
      if (!activePuIds.has(id)) {
        vis.container.destroy(true);
        this.powerUpVisuals.delete(id);
      }
    }
  }

  private createPlayerVisual(p: PlayerState): PlayerVisual {
    const ch = CHARACTER_MAP[p.characterId];
    const container = this.add.container(p.x * TILE_PX, p.y * TILE_PX);

    const selfRing = this.add.circle(0, 2, 17);
    selfRing.setStrokeStyle(3, 0xffffff, 0.95);
    selfRing.setFillStyle(ch.colorInt, 0.14);
    selfRing.setVisible(p.id === this.localPlayerId);

    const auraRing = this.add.circle(0, 0, 19);
    auraRing.setFillStyle(0xffffff, 0);
    auraRing.setVisible(false);

    const shadow = this.add.ellipse(0, 9, 20, 8, 0x0f172a, 0.25);
    const sprite = this.add.image(0, -2, getCharacterKey(p.characterId)).setDisplaySize(30, 30);

    // Expressive cartoon eyes tracking movement direction
    const eyeLeft = this.add.circle(-4.5, -2.5, 3.3, 0xffffff);
    eyeLeft.setStrokeStyle(1.3, 0x0f172a);
    const eyeRight = this.add.circle(4.5, -2.5, 3.3, 0xffffff);
    eyeRight.setStrokeStyle(1.3, 0x0f172a);
    const pupilLeft = this.add.circle(-4.5, -2.5, 1.5, 0x0f172a);
    const pupilRight = this.add.circle(4.5, -2.5, 1.5, 0x0f172a);

    const label = this.add
      .text(0, -22, p.name, {
        fontFamily: 'Fredoka, sans-serif',
        fontSize: '10px',
        fontStyle: 'bold',
        color: '#FFFFFF',
        stroke: '#0F172A',
        strokeThickness: 3,
      })
      .setOrigin(0.5, 0.5);

    container.add([
      auraRing,
      selfRing,
      shadow,
      sprite,
      eyeLeft,
      eyeRight,
      pupilLeft,
      pupilRight,
      label,
    ]);
    this.playerLayer.add(container);

    return {
      container,
      shadow,
      selfRing,
      auraRing,
      sprite,
      eyeLeft,
      eyeRight,
      pupilLeft,
      pupilRight,
      label,
      curX: p.x * TILE_PX,
      curY: p.y * TILE_PX,
      targetX: p.x * TILE_PX,
      targetY: p.y * TILE_PX,
      bobPhase: Math.random() * Math.PI * 2,
      colorInt: ch.colorInt,
      characterId: p.characterId,
      dirX: p.dirX,
      dirY: p.dirY,
      moving: p.moving,
    };
  }

  public layoutBoard(): void {
    const viewW = this.scale.width;
    const viewH = this.scale.height;
    if (!viewW || !viewH || !this.worldContainer) return;

    const boardW = this.cols * TILE_PX + BOARD_PADDING * 2;
    const boardH = this.rows * TILE_PX + BOARD_PADDING * 2;

    // Reserve gentle breathing room for top timer strip during active gameplay
    const topMargin = this.mode === 'showcase' ? 16 : 74;
    const bottomMargin = this.mode === 'showcase' ? 16 : 62;
    const sideMargin = viewW < 640 ? 12 : 28;

    const availW = Math.max(120, viewW - sideMargin * 2);
    const availH = Math.max(120, viewH - topMargin - bottomMargin);

    this.boardScale = Math.min(availW / boardW, availH / boardH);
    if (this.mode === 'showcase') {
      // Let the showcase arena fill heroically edge-to-edge behind the Title Screen
      this.boardScale = Math.max(availW / boardW, availH / boardH) * 0.92;
    }

    const scaledW = this.cols * TILE_PX * this.boardScale;
    const scaledH = this.rows * TILE_PX * this.boardScale;
    this.boardOriginX = (viewW - scaledW) / 2;
    this.boardOriginY =
      this.mode === 'showcase'
        ? (viewH - scaledH) / 2
        : topMargin + (availH - scaledH) / 2;

    this.worldContainer.setScale(this.boardScale);
    this.worldContainer.setPosition(this.boardOriginX, this.boardOriginY);

    this.drawTray();
    this.obstaclesDirty = true;
    this.tileDirty = true;
  }

  private drawTray(): void {
    const w = this.cols * TILE_PX;
    const h = this.rows * TILE_PX;
    this.trayGfx.clear();

    // Extruded bottom tray drop shadow
    this.trayGfx.fillStyle(0x020617, 0.55);
    this.trayGfx.fillRoundedRect(-14, -6, w + 28, h + 30, 18);

    // Extruded 3D navy arcade bevel frame
    this.trayGfx.fillStyle(0x1e293b, 1);
    this.trayGfx.fillRoundedRect(-12, -12, w + 24, h + 28, 16);

    // Inner bright crisp trim
    this.trayGfx.fillStyle(0x334155, 1);
    this.trayGfx.fillRoundedRect(-6, -6, w + 12, h + 12, 10);
  }

  private redrawTiles(): void {
    this.tileGfx.clear();
    const nowMs = Date.now();

    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) {
        const idx = r * this.cols + c;
        const val = this.tiles[idx] ?? 0;
        const x = c * TILE_PX;
        const y = r * TILE_PX;

        if (val === -1) {
          // Floor underneath obstacle gets filled once by obstacle pass
          this.tileGfx.fillStyle(0xdbe4ee, 1);
          this.tileGfx.fillRect(x, y, TILE_PX, TILE_PX);
          continue;
        }

        if (val === 0) {
          // Crisp checkerboard studio tile
          const isAlt = (r + c) % 2 === 0;
          this.tileGfx.fillStyle(isAlt ? 0xf8fafc : 0xeef2f7, 1);
          this.tileGfx.fillRect(x, y, TILE_PX, TILE_PX);
          this.tileGfx.fillStyle(0xe2e8f0, 0.65);
          this.tileGfx.fillRect(x, y + TILE_PX - 1, TILE_PX, 1);
        } else {
          const colorInt = this.slotColors[val - 1] ?? 0x94a3b8;
          this.tileGfx.fillStyle(colorInt, 1);
          this.tileGfx.fillRect(x, y, TILE_PX, TILE_PX);

          // Glossy subtle bevel highlight top + darker edge bottom
          this.tileGfx.fillStyle(0xffffff, 0.16);
          this.tileGfx.fillRect(x + 1, y + 1, TILE_PX - 2, 3);
          this.tileGfx.fillStyle(0x0f172a, 0.12);
          this.tileGfx.fillRect(x, y + TILE_PX - 2, TILE_PX, 2);

          // Shielded tile lock mark
          const until = this.protectedMap.get(idx);
          if (until && until > nowMs) {
            this.tileGfx.lineStyle(1.5, 0xe0f2fe, 0.9);
            this.tileGfx.strokeRect(x + 2, y + 2, TILE_PX - 4, TILE_PX - 4);
          }
        }
      }
    }
    this.tileDirty = false;
  }

  private redrawObstacles(): void {
    this.obstacleGfx.clear();

    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) {
        if (this.tiles[r * this.cols + c] !== -1) continue;
        const x = c * TILE_PX;
        const y = r * TILE_PX;

        // Ground cast shadow
        this.obstacleGfx.fillStyle(0x0f172a, 0.22);
        this.obstacleGfx.fillRoundedRect(x + 2, y + 4, TILE_PX, TILE_PX - 1, 4);

        // Front extruded face (3D depth)
        this.obstacleGfx.fillStyle(0x1e293b, 1);
        this.obstacleGfx.fillRoundedRect(x, y, TILE_PX, TILE_PX, 4);

        // Top face lifted slightly up
        this.obstacleGfx.fillStyle(0x475569, 1);
        this.obstacleGfx.fillRoundedRect(x + 1, y - 3, TILE_PX - 2, TILE_PX - 3, 4);

        // Top bevel specular bar
        this.obstacleGfx.fillStyle(0x64748b, 0.85);
        this.obstacleGfx.fillRoundedRect(x + 3, y - 1, TILE_PX - 6, 4, 2);
      }
    }
    this.obstaclesDirty = false;
  }

  private redrawEffects(dtSec: number): void {
    this.fxGfx.clear();

    // Tile capture pop ripples
    for (let i = this.ripples.length - 1; i >= 0; i--) {
      const rp = this.ripples[i];
      rp.age += dtSec;
      if (rp.age >= rp.maxAge) {
        this.ripples.splice(i, 1);
        continue;
      }
      const t = rp.age / rp.maxAge;
      const cx = (rp.col + 0.5) * TILE_PX;
      const cy = (rp.row + 0.5) * TILE_PX;
      const rad = 4 + t * 14;
      this.fxGfx.lineStyle(2.5 * (1 - t), 0xffffff, 0.72 * (1 - t));
      this.fxGfx.strokeCircle(cx, cy, rad);
    }

    // Power-up & Paint Bomb expanding shockwaves
    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const sw = this.shockwaves[i];
      sw.age += dtSec;
      if (sw.age >= sw.maxAge) {
        this.shockwaves.splice(i, 1);
        continue;
      }
      const t = sw.age / sw.maxAge;
      const eased = 1 - Math.pow(1 - t, 3);
      const r = sw.radius + (sw.maxRadius - sw.radius) * eased;
      this.fxGfx.lineStyle(7 * (1 - t), 0xffffff, 0.9 * (1 - t));
      this.fxGfx.strokeCircle(sw.x, sw.y, r);
      this.fxGfx.lineStyle(4 * (1 - t), sw.colorInt, 0.95 * (1 - t));
      this.fxGfx.strokeCircle(sw.x, sw.y, r * 0.88);
    }
  }

  private pushHud(force: boolean): void {
    const now = performance.now();
    if (!force && now - this.lastHudPushAt < 90) return;
    this.lastHudPushAt = now;

    this.callbacks.onHudUpdate({
      phase: this.currentPhase,
      countdownRemainingSec: this.countdownRemainingSec,
      timeRemainingMs: this.timeRemainingMs,
      totalPaintableTiles: this.totalPaintableTiles,
      players: this.playersData.map((p) => ({
        ...p,
        activeEffects: p.activeEffects.map((e) => ({ ...e })),
      })),
      localPlayerId: this.localPlayerId,
      paused: this.paused,
    });
  }

  public update(_time: number, rawDeltaMs: number): void {
    const dtSec = Math.min(rawDeltaMs / 1000, 0.05);
    const nowMs = Date.now();

    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - dtSec);
      this.applyCameraShake(dtSec);
      return;
    }

    // 1. Simulation stepping for showcase / practice
    if ((this.mode === 'showcase' || this.mode === 'practice') && this.localSim && !this.paused) {
      if (this.mode === 'practice' && this.localPlayerId && this.localSim.phase === 'playing') {
        const move = this.readMoveInput();
        const usePU = this.pendingPowerUpPress;
        this.pendingPowerUpPress = false;
        this.localSim.setPlayerInput(this.localPlayerId, {
          seq: this.inputSeq++,
          moveX: move.x,
          moveY: move.y,
          usePowerUp: usePU,
        });
      }

      const { finishedNow } = this.localSim.step(dtSec, nowMs);
      const { tileDeltas, events } = this.localSim.drainDeltas();

      this.currentPhase = this.localSim.phase;
      this.countdownRemainingSec = this.localSim.countdownRemainingSec;
      this.timeRemainingMs = this.localSim.timeRemainingMs;
      this.playersData = this.localSim.players;
      this.powerUpsData = this.localSim.powerUps;

      this.applyTileDeltas(tileDeltas, this.mode === 'practice');
      this.handleEffectEvents(events, this.mode === 'practice');
      this.syncEntities(false);

      if (this.mode === 'practice') {
        this.pushHud(finishedNow);
      }

      if (finishedNow) {
        if (this.mode === 'showcase') {
          this.showcaseRestartTimer = 2.0;
        } else {
          const result = this.localSim.getLastResult();
          if (result) {
            soundEngine.playVictory();
            this.callbacks.onMatchFinished(result, this.localPlayerId);
          }
        }
      }
    }

    // Restart showcase loop seamlessly after brief pause
    if (this.mode === 'showcase' && this.localSim?.phase === 'finished') {
      this.showcaseRestartTimer -= dtSec;
      if (this.showcaseRestartTimer <= 0) {
        this.startShowcase();
      }
    }

    // 2. Send online inputs at ~30Hz (plus immediate edge-triggered power-up tap)
    if (this.mode === 'online' && this.currentPhase === 'playing') {
      const nowPerf = performance.now();
      const usePU = this.pendingPowerUpPress;
      if (usePU || nowPerf - this.lastInputSentAt >= 33) {
        this.pendingPowerUpPress = false;
        this.lastInputSentAt = nowPerf;
        const move = this.readMoveInput();
        this.callbacks.onSendInput?.({
          seq: this.inputSeq++,
          moveX: move.x,
          moveY: move.y,
          ...(usePU ? { usePowerUp: true } : {}),
        });
      }
    }

    // 3. Smoothly animate players (interpolation + squash-and-stretch + directional eyes)
    const lerpFactor = this.mode === 'online' ? Math.min(1, dtSec * 16) : 1;
    this.playerVisuals.forEach((vis) => {
      vis.curX += (vis.targetX - vis.curX) * lerpFactor;
      vis.curY += (vis.targetY - vis.curY) * lerpFactor;
      vis.container.setPosition(vis.curX, vis.curY);

      if (vis.moving) {
        vis.bobPhase += dtSec * 16;
        const bounce = Math.sin(vis.bobPhase);
        vis.sprite.setScale(1 + bounce * 0.08, 1 - bounce * 0.08);
        vis.sprite.setY(-2 - Math.abs(bounce) * 3.5);
        vis.shadow.setScale(1 - Math.abs(bounce) * 0.14, 1);
      } else {
        vis.sprite.setScale(1, 1);
        vis.sprite.setY(-2);
        vis.shadow.setScale(1, 1);
      }

      // Pupils track facing direction
      const ex = vis.dirX * 1.4;
      const ey = vis.dirY * 1.2;
      vis.pupilLeft.setPosition(-4.5 + ex, -2.5 + ey);
      vis.pupilRight.setPosition(4.5 + ex, -2.5 + ey);
      vis.eyeLeft.setPosition(-4.5 + vis.dirX * 2.2, -2.5 + vis.dirY * 1.6);
      vis.eyeRight.setPosition(4.5 + vis.dirX * 2.2, -2.5 + vis.dirY * 1.6);

      // Subtle pulse on aura ring
      if (vis.auraRing.visible) {
        vis.auraRing.setScale(1 + Math.sin(nowMs / 120) * 0.05);
      }

      // Sort depth by Y position so lower characters overlap upper ones naturally
      vis.container.setDepth(vis.curY);
    });
    this.playerLayer.sort('depth');

    // 4. Bob power-ups smoothly
    this.powerUpVisuals.forEach((vis) => {
      const bob = Math.sin((nowMs - vis.spawnedAt) / 260) * 3.2;
      vis.sprite.setY(-3 + bob);
      vis.shadow.setScale(1 - bob * 0.04, 1);
      const pulse = 1 + Math.sin((nowMs - vis.spawnedAt) / 360) * 0.07;
      vis.sprite.setScale(pulse);
    });

    // 5. Redraw dirty layers & effects
    if (this.tileDirty) this.redrawTiles();
    if (this.obstaclesDirty) this.redrawObstacles();
    this.redrawEffects(dtSec);
    this.applyCameraShake(dtSec);
  }

  private applyCameraShake(dtSec: number): void {
    if (this.shakeIntensity > 0.2) {
      const ox = (Math.random() * 2 - 1) * this.shakeIntensity;
      const oy = (Math.random() * 2 - 1) * this.shakeIntensity;
      this.worldContainer.setPosition(this.boardOriginX + ox, this.boardOriginY + oy);
      this.shakeIntensity *= Math.pow(0.015, dtSec);
    } else {
      this.shakeIntensity = 0;
      this.worldContainer.setPosition(this.boardOriginX, this.boardOriginY);
    }
  }
}

export function createPowerUpSummaryList() {
  return Object.values(POWERUP_CONFIGS);
}
