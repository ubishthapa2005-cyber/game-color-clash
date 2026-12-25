import { z } from 'zod';

export const characterIdSchema = z.enum([
  'coral',
  'sky',
  'lime',
  'amber',
  'violet',
  'rose',
  'teal',
  'orange',
]);

export const mapIdSchema = z.enum([
  'classic_arena',
  'four_pillars',
  'paint_fortress',
]);

export const durationSchema = z.union([z.literal(60), z.literal(120), z.literal(180)]);

export const playerNameSchema = z
  .string()
  .trim()
  .min(1, 'Enter a nickname')
  .max(16, 'Max 16 characters')
  .transform((val) => val.replace(/[<>]/g, '').trim() || 'Player');

export const roomCodeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z0-9]{4,8}$/, 'Invalid room code');

export const createRoomSchema = z.object({
  playerName: playerNameSchema,
  characterId: characterIdSchema,
  durationSec: durationSchema.optional(),
  mapId: mapIdSchema.optional(),
  maxPlayers: z.number().int().min(2).max(8).optional(),
  firebaseIdToken: z.string().max(4096).optional(),
  guestToken: z.string().max(128).optional(),
});

export const joinRoomSchema = z.object({
  roomCode: roomCodeSchema,
  playerName: playerNameSchema,
  characterId: characterIdSchema,
  playerToken: z.string().min(8).max(128).optional(),
  firebaseIdToken: z.string().max(4096).optional(),
  guestToken: z.string().max(128).optional(),
});

export const reconnectRoomSchema = z.object({
  roomCode: roomCodeSchema,
  playerToken: z.string().min(8).max(128),
});

export const updateConfigSchema = z.object({
  durationSec: durationSchema.optional(),
  mapId: mapIdSchema.optional(),
  maxPlayers: z.number().int().min(2).max(8).optional(),
});

export const selectCharacterSchema = z.object({
  characterId: characterIdSchema,
});

export const removeBotSchema = z.object({
  botId: z.string().min(1).max(64),
});

export const matchmakingJoinSchema = z.object({
  playerName: playerNameSchema,
  characterId: characterIdSchema,
  firebaseIdToken: z.string().max(4096).optional(),
  guestToken: z.string().max(128).optional(),
});

export const profileUpdateSchema = z.object({
  displayName: playerNameSchema.optional(),
  characterId: characterIdSchema.optional(),
});

export const guestAuthSchema = z.object({
  guestToken: z.string().max(128).optional(),
  displayName: playerNameSchema.optional(),
  characterId: characterIdSchema.optional(),
});

export const firebaseSyncSchema = z.object({
  guestTokenToUpgrade: z.string().max(128).optional(),
  characterId: characterIdSchema.optional(),
});

export const recordPracticeSchema = z.object({
  matchId: z.string().min(4).max(80),
  mapId: mapIdSchema,
  durationSec: durationSchema,
  totalPaintableTiles: z.number().int().min(100).max(2000),
  isDraw: z.boolean(),
  localPlayerId: z.string().min(1).max(64),
  entries: z
    .array(
      z.object({
        playerId: z.string().min(1).max(64),
        name: playerNameSchema,
        characterId: characterIdSchema,
        isBot: z.boolean(),
        rank: z.number().int().min(1).max(8),
        tilesOwned: z.number().int().min(0).max(1500),
        territoryPct: z.number().min(0).max(100),
        tilesCaptured: z.number().int().min(0).max(5000),
        tilesStolen: z.number().int().min(0).max(5000),
        powerUpsUsed: z.number().int().min(0).max(50),
      })
    )
    .min(2)
    .max(8),
});

export const playerInputSchema = z.object({
  seq: z.number().int().min(0).max(10_000_000),
  moveX: z.number().finite().min(-1.5).max(1.5),
  moveY: z.number().finite().min(-1.5).max(1.5),
  usePowerUp: z.boolean().optional(),
});

export function normalizeMoveVector(mx: number, my: number): { x: number; y: number } {
  if (!Number.isFinite(mx) || !Number.isFinite(my)) {
    return { x: 0, y: 0 };
  }
  const len = Math.hypot(mx, my);
  if (len < 0.001) return { x: 0, y: 0 };
  if (len > 1) return { x: mx / len, y: my / len };
  return { x: mx, y: my };
}
