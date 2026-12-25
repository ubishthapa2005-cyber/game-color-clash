import type {
  CharacterDef,
  CharacterId,
  GameConfig,
  MapId,
  PowerUpConfig,
  PowerUpType,
  UserSettings,
} from './types.ts';

export const DEFAULT_GAME_CONFIG: GameConfig = {
  cols: 30,
  rows: 30,
  durationSec: 180,
  minPlayers: 2,
  maxPlayers: 8,
  mapId: 'classic_arena',
  powerUpIntervalSec: 7,
  maxPowerUpsOnMap: 5,
  baseSpeedTilesPerSec: 6.4,
  speedBoostMultiplier: 1.48,
  bombRadius: 2.35,
  magnetRadius: 1.9,
  shieldProtectMs: 4000,
  tickRateHz: 20,
};

export const DURATION_OPTIONS: ReadonlyArray<60 | 120 | 180> = [60, 120, 180];

export const CHARACTERS: CharacterDef[] = [
  {
    id: 'coral',
    name: 'Blaze',
    color: '#FF5A5F',
    colorInt: 0xff5a5f,
    lightColor: '#FF8A8E',
    darkColor: '#C83238',
    darkColorInt: 0xc83238,
    accessory: 'cap',
  },
  {
    id: 'sky',
    name: 'Splash',
    color: '#0EA5E9',
    colorInt: 0x0ea5e9,
    lightColor: '#56C4F7',
    darkColor: '#0369A1',
    darkColorInt: 0x0369a1,
    accessory: 'visor',
  },
  {
    id: 'lime',
    name: 'Sprout',
    color: '#22C55E',
    colorInt: 0x22c55e,
    lightColor: '#6BE094',
    darkColor: '#15803D',
    darkColorInt: 0x15803d,
    accessory: 'headphones',
  },
  {
    id: 'amber',
    name: 'Zest',
    color: '#F59E0B',
    colorInt: 0xf59e0b,
    lightColor: '#FCD06B',
    darkColor: '#B45309',
    darkColorInt: 0xb45309,
    accessory: 'crown',
  },
  {
    id: 'violet',
    name: 'Plum',
    color: '#8B5CF6',
    colorInt: 0x8b5cf6,
    lightColor: '#B79AFB',
    darkColor: '#5B21B6',
    darkColorInt: 0x5b21b6,
    accessory: 'horns',
  },
  {
    id: 'rose',
    name: 'Berry',
    color: '#EC4899',
    colorInt: 0xec4899,
    lightColor: '#F48CC1',
    darkColor: '#9D174D',
    darkColorInt: 0x9d174d,
    accessory: 'halo',
  },
  {
    id: 'teal',
    name: 'Wave',
    color: '#14B8A6',
    colorInt: 0x14b8a6,
    lightColor: '#5EDBC9',
    darkColor: '#0F766E',
    darkColorInt: 0x0f766e,
    accessory: 'goggles',
  },
  {
    id: 'orange',
    name: 'Turbo',
    color: '#F97316',
    colorInt: 0xf97316,
    lightColor: '#FDBA74',
    darkColor: '#C2410C',
    darkColorInt: 0xc2410c,
    accessory: 'bandana',
  },
];

export const CHARACTER_MAP: Record<CharacterId, CharacterDef> = CHARACTERS.reduce(
  (acc, ch) => {
    acc[ch.id] = ch;
    return acc;
  },
  {} as Record<CharacterId, CharacterDef>
);

export const POWERUP_CONFIGS: Record<PowerUpType, PowerUpConfig> = {
  bomb: {
    type: 'bomb',
    label: 'Paint Bomb',
    shortDesc: 'Splashes a wide blast of paint around you',
    color: '#EF4444',
    colorInt: 0xef4444,
    durationMs: 0,
    spawnWeight: 28,
  },
  speed: {
    type: 'speed',
    label: 'Speed Boost',
    shortDesc: 'Sprint 48% faster for 6 seconds',
    color: '#F59E0B',
    colorInt: 0xf59e0b,
    durationMs: 6000,
    spawnWeight: 26,
  },
  shield: {
    type: 'shield',
    label: 'Paint Shield',
    shortDesc: 'Locks tiles you paint against stealing for 6 seconds',
    color: '#06B6D4',
    colorInt: 0x06b6d4,
    durationMs: 6000,
    spawnWeight: 24,
  },
  magnet: {
    type: 'magnet',
    label: 'Paint Magnet',
    shortDesc: 'Paints a wide aura around you for 5 seconds',
    color: '#A855F7',
    colorInt: 0xa855f7,
    durationMs: 5000,
    spawnWeight: 22,
  },
};

export interface MapPresetDef {
  id: MapId;
  name: string;
  description: string;
}

export const MAP_PRESETS: MapPresetDef[] = [
  {
    id: 'classic_arena',
    name: 'Classic Arena',
    description: 'Balanced central cross walls with wide flanking lanes',
  },
  {
    id: 'four_pillars',
    name: 'Four Pillars',
    description: 'Open high-speed court anchored by four chunky blocks',
  },
  {
    id: 'paint_fortress',
    name: 'Paint Fortress',
    description: 'Ring-shaped cover protecting a contested center plaza',
  },
];

export const DEFAULT_USER_SETTINGS: UserSettings = {
  soundEnabled: true,
  musicEnabled: true,
  sfxVolume: 0.65,
  musicVolume: 0.3,
  botDifficulty: 'medium',
  preferredDurationSec: 180,
  preferredMapId: 'classic_arena',
};

export const BOT_NAMES = [
  'Pip',
  'Mochi',
  'Nova',
  'Tango',
  'Pixel',
  'Fizz',
  'Bloop',
  'Ziggy',
];

/**
 * Generates deterministic obstacle masks for the 30×30 arena.
 * Returns a Set of tile indices (row * cols + col) that are obstacles.
 */
export function buildObstacleSet(mapId: MapId, cols = 30, rows = 30): Set<number> {
  const obstacles = new Set<number>();
  const addRect = (c0: number, r0: number, w: number, h: number) => {
    for (let r = r0; r < r0 + h; r++) {
      for (let c = c0; c < c0 + w; c++) {
        if (c >= 0 && c < cols && r >= 0 && r < rows) {
          obstacles.add(r * cols + c);
        }
      }
    }
  };

  if (mapId === 'classic_arena') {
    // Center island (2x2)
    addRect(14, 14, 2, 2);
    // Symmetric L-style corner shields facing the center
    addRect(7, 7, 3, 1);
    addRect(7, 7, 1, 3);

    addRect(20, 7, 3, 1);
    addRect(22, 7, 1, 3);

    addRect(7, 22, 3, 1);
    addRect(7, 20, 1, 3);

    addRect(20, 22, 3, 1);
    addRect(22, 20, 1, 3);

    // Mid lane bumpers
    addRect(13, 5, 4, 1);
    addRect(13, 24, 4, 1);
    addRect(5, 13, 1, 4);
    addRect(24, 13, 1, 4);
  } else if (mapId === 'four_pillars') {
    addRect(7, 7, 3, 3);
    addRect(20, 7, 3, 3);
    addRect(7, 20, 3, 3);
    addRect(20, 20, 3, 3);
    addRect(14, 14, 2, 2);
  } else if (mapId === 'paint_fortress') {
    // Inner square ring with 4 entry gates
    addRect(10, 10, 4, 1);
    addRect(16, 10, 4, 1);
    addRect(10, 19, 4, 1);
    addRect(16, 19, 4, 1);

    addRect(10, 10, 1, 4);
    addRect(10, 16, 1, 4);
    addRect(19, 10, 1, 4);
    addRect(19, 16, 1, 4);

    // Outer corner blocks
    addRect(4, 14, 2, 2);
    addRect(24, 14, 2, 2);
    addRect(14, 4, 2, 2);
    addRect(14, 24, 2, 2);
  }

  return obstacles;
}

/**
 * Evenly spaced spawn points around the 30×30 arena perimeter, guaranteed clear of obstacles.
 */
export const SPAWN_POINTS: ReadonlyArray<{ col: number; row: number }> = [
  { col: 2, row: 2 },
  { col: 27, row: 27 },
  { col: 27, row: 2 },
  { col: 2, row: 27 },
  { col: 14, row: 2 },
  { col: 15, row: 27 },
  { col: 2, row: 14 },
  { col: 27, row: 15 },
];

export function formatTimeMMSS(ms: number): string {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}
