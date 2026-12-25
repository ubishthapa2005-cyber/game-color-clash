var __defProp = Object.defineProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};

// server.ts
import "dotenv/config";
import express from "express";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Server } from "socket.io";
import { createServer as createViteServer } from "vite";

// src/shared/constants.ts
var DEFAULT_GAME_CONFIG = {
  cols: 30,
  rows: 30,
  durationSec: 180,
  minPlayers: 2,
  maxPlayers: 8,
  mapId: "classic_arena",
  powerUpIntervalSec: 7,
  maxPowerUpsOnMap: 5,
  baseSpeedTilesPerSec: 6.4,
  speedBoostMultiplier: 1.48,
  bombRadius: 2.35,
  magnetRadius: 1.9,
  shieldProtectMs: 4e3,
  tickRateHz: 20
};
var CHARACTERS = [
  {
    id: "coral",
    name: "Blaze",
    color: "#FF5A5F",
    colorInt: 16734815,
    lightColor: "#FF8A8E",
    darkColor: "#C83238",
    darkColorInt: 13120056,
    accessory: "cap"
  },
  {
    id: "sky",
    name: "Splash",
    color: "#0EA5E9",
    colorInt: 959977,
    lightColor: "#56C4F7",
    darkColor: "#0369A1",
    darkColorInt: 223649,
    accessory: "visor"
  },
  {
    id: "lime",
    name: "Sprout",
    color: "#22C55E",
    colorInt: 2278750,
    lightColor: "#6BE094",
    darkColor: "#15803D",
    darkColorInt: 1409085,
    accessory: "headphones"
  },
  {
    id: "amber",
    name: "Zest",
    color: "#F59E0B",
    colorInt: 16096779,
    lightColor: "#FCD06B",
    darkColor: "#B45309",
    darkColorInt: 11817737,
    accessory: "crown"
  },
  {
    id: "violet",
    name: "Plum",
    color: "#8B5CF6",
    colorInt: 9133302,
    lightColor: "#B79AFB",
    darkColor: "#5B21B6",
    darkColorInt: 5972406,
    accessory: "horns"
  },
  {
    id: "rose",
    name: "Berry",
    color: "#EC4899",
    colorInt: 15485081,
    lightColor: "#F48CC1",
    darkColor: "#9D174D",
    darkColorInt: 10295117,
    accessory: "halo"
  },
  {
    id: "teal",
    name: "Wave",
    color: "#14B8A6",
    colorInt: 1357990,
    lightColor: "#5EDBC9",
    darkColor: "#0F766E",
    darkColorInt: 1013358,
    accessory: "goggles"
  },
  {
    id: "orange",
    name: "Turbo",
    color: "#F97316",
    colorInt: 16347926,
    lightColor: "#FDBA74",
    darkColor: "#C2410C",
    darkColorInt: 12730636,
    accessory: "bandana"
  }
];
var CHARACTER_MAP = CHARACTERS.reduce(
  (acc, ch) => {
    acc[ch.id] = ch;
    return acc;
  },
  {}
);
var POWERUP_CONFIGS = {
  bomb: {
    type: "bomb",
    label: "Paint Bomb",
    shortDesc: "Splashes a wide blast of paint around you",
    color: "#EF4444",
    colorInt: 15680580,
    durationMs: 0,
    spawnWeight: 28
  },
  speed: {
    type: "speed",
    label: "Speed Boost",
    shortDesc: "Sprint 48% faster for 6 seconds",
    color: "#F59E0B",
    colorInt: 16096779,
    durationMs: 6e3,
    spawnWeight: 26
  },
  shield: {
    type: "shield",
    label: "Paint Shield",
    shortDesc: "Locks tiles you paint against stealing for 6 seconds",
    color: "#06B6D4",
    colorInt: 440020,
    durationMs: 6e3,
    spawnWeight: 24
  },
  magnet: {
    type: "magnet",
    label: "Paint Magnet",
    shortDesc: "Paints a wide aura around you for 5 seconds",
    color: "#A855F7",
    colorInt: 11032055,
    durationMs: 5e3,
    spawnWeight: 22
  }
};
var MAP_PRESETS = [
  {
    id: "classic_arena",
    name: "Classic Arena",
    description: "Balanced central cross walls with wide flanking lanes"
  },
  {
    id: "four_pillars",
    name: "Four Pillars",
    description: "Open high-speed court anchored by four chunky blocks"
  },
  {
    id: "paint_fortress",
    name: "Paint Fortress",
    description: "Ring-shaped cover protecting a contested center plaza"
  }
];
var BOT_NAMES = [
  "Pip",
  "Mochi",
  "Nova",
  "Tango",
  "Pixel",
  "Fizz",
  "Bloop",
  "Ziggy"
];
function buildObstacleSet(mapId, cols = 30, rows = 30) {
  const obstacles = /* @__PURE__ */ new Set();
  const addRect = (c0, r0, w, h) => {
    for (let r = r0; r < r0 + h; r++) {
      for (let c = c0; c < c0 + w; c++) {
        if (c >= 0 && c < cols && r >= 0 && r < rows) {
          obstacles.add(r * cols + c);
        }
      }
    }
  };
  if (mapId === "classic_arena") {
    addRect(14, 14, 2, 2);
    addRect(7, 7, 3, 1);
    addRect(7, 7, 1, 3);
    addRect(20, 7, 3, 1);
    addRect(22, 7, 1, 3);
    addRect(7, 22, 3, 1);
    addRect(7, 20, 1, 3);
    addRect(20, 22, 3, 1);
    addRect(22, 20, 1, 3);
    addRect(13, 5, 4, 1);
    addRect(13, 24, 4, 1);
    addRect(5, 13, 1, 4);
    addRect(24, 13, 1, 4);
  } else if (mapId === "four_pillars") {
    addRect(7, 7, 3, 3);
    addRect(20, 7, 3, 3);
    addRect(7, 20, 3, 3);
    addRect(20, 20, 3, 3);
    addRect(14, 14, 2, 2);
  } else if (mapId === "paint_fortress") {
    addRect(10, 10, 4, 1);
    addRect(16, 10, 4, 1);
    addRect(10, 19, 4, 1);
    addRect(16, 19, 4, 1);
    addRect(10, 10, 1, 4);
    addRect(10, 16, 1, 4);
    addRect(19, 10, 1, 4);
    addRect(19, 16, 1, 4);
    addRect(4, 14, 2, 2);
    addRect(24, 14, 2, 2);
    addRect(14, 4, 2, 2);
    addRect(14, 24, 2, 2);
  }
  return obstacles;
}
var SPAWN_POINTS = [
  { col: 2, row: 2 },
  { col: 27, row: 27 },
  { col: 27, row: 2 },
  { col: 2, row: 27 },
  { col: 14, row: 2 },
  { col: 15, row: 27 },
  { col: 2, row: 14 },
  { col: 27, row: 15 }
];

// src/shared/validation.ts
import { z } from "zod";
var characterIdSchema = z.enum([
  "coral",
  "sky",
  "lime",
  "amber",
  "violet",
  "rose",
  "teal",
  "orange"
]);
var mapIdSchema = z.enum([
  "classic_arena",
  "four_pillars",
  "paint_fortress"
]);
var durationSchema = z.union([z.literal(60), z.literal(120), z.literal(180)]);
var playerNameSchema = z.string().trim().min(1, "Enter a nickname").max(16, "Max 16 characters").transform((val) => val.replace(/[<>]/g, "").trim() || "Player");
var roomCodeSchema = z.string().trim().toUpperCase().regex(/^[A-Z0-9]{4,8}$/, "Invalid room code");
var createRoomSchema = z.object({
  playerName: playerNameSchema,
  characterId: characterIdSchema,
  durationSec: durationSchema.optional(),
  mapId: mapIdSchema.optional(),
  maxPlayers: z.number().int().min(2).max(8).optional(),
  firebaseIdToken: z.string().max(4096).optional(),
  guestToken: z.string().max(128).optional()
});
var joinRoomSchema = z.object({
  roomCode: roomCodeSchema,
  playerName: playerNameSchema,
  characterId: characterIdSchema,
  playerToken: z.string().min(8).max(128).optional(),
  firebaseIdToken: z.string().max(4096).optional(),
  guestToken: z.string().max(128).optional()
});
var reconnectRoomSchema = z.object({
  roomCode: roomCodeSchema,
  playerToken: z.string().min(8).max(128)
});
var updateConfigSchema = z.object({
  durationSec: durationSchema.optional(),
  mapId: mapIdSchema.optional(),
  maxPlayers: z.number().int().min(2).max(8).optional()
});
var selectCharacterSchema = z.object({
  characterId: characterIdSchema
});
var removeBotSchema = z.object({
  botId: z.string().min(1).max(64)
});
var matchmakingJoinSchema = z.object({
  playerName: playerNameSchema,
  characterId: characterIdSchema,
  firebaseIdToken: z.string().max(4096).optional(),
  guestToken: z.string().max(128).optional()
});
var profileUpdateSchema = z.object({
  displayName: playerNameSchema.optional(),
  characterId: characterIdSchema.optional()
});
var guestAuthSchema = z.object({
  guestToken: z.string().max(128).optional(),
  displayName: playerNameSchema.optional(),
  characterId: characterIdSchema.optional()
});
var firebaseSyncSchema = z.object({
  guestTokenToUpgrade: z.string().max(128).optional(),
  characterId: characterIdSchema.optional()
});
var recordPracticeSchema = z.object({
  matchId: z.string().min(4).max(80),
  mapId: mapIdSchema,
  durationSec: durationSchema,
  totalPaintableTiles: z.number().int().min(100).max(2e3),
  isDraw: z.boolean(),
  localPlayerId: z.string().min(1).max(64),
  entries: z.array(
    z.object({
      playerId: z.string().min(1).max(64),
      name: playerNameSchema,
      characterId: characterIdSchema,
      isBot: z.boolean(),
      rank: z.number().int().min(1).max(8),
      tilesOwned: z.number().int().min(0).max(1500),
      territoryPct: z.number().min(0).max(100),
      tilesCaptured: z.number().int().min(0).max(5e3),
      tilesStolen: z.number().int().min(0).max(5e3),
      powerUpsUsed: z.number().int().min(0).max(50)
    })
  ).min(2).max(8)
});
var playerInputSchema = z.object({
  seq: z.number().int().min(0).max(1e7),
  moveX: z.number().finite().min(-1.5).max(1.5),
  moveY: z.number().finite().min(-1.5).max(1.5),
  usePowerUp: z.boolean().optional()
});
function normalizeMoveVector(mx, my) {
  if (!Number.isFinite(mx) || !Number.isFinite(my)) {
    return { x: 0, y: 0 };
  }
  const len = Math.hypot(mx, my);
  if (len < 1e-3) return { x: 0, y: 0 };
  if (len > 1) return { x: mx / len, y: my / len };
  return { x: mx, y: my };
}

// src/db/repository.ts
import crypto from "node:crypto";
import { and, desc, eq } from "drizzle-orm";

// src/shared/progression.ts
var RANK_TIERS = [
  { id: "master", label: "Master", color: "#F43F5E", minRating: 1650 },
  { id: "diamond", label: "Diamond", color: "#38BDF8", minRating: 1450 },
  { id: "platinum", label: "Platinum", color: "#2DD4BF", minRating: 1280 },
  { id: "gold", label: "Gold", color: "#F59E0B", minRating: 1140 },
  { id: "silver", label: "Silver", color: "#CBD5E1", minRating: 1030 },
  { id: "bronze", label: "Bronze", color: "#D97706", minRating: 0 }
];
function getRankTier(rating) {
  for (const tier of RANK_TIERS) {
    if (rating >= tier.minRating) return tier;
  }
  return RANK_TIERS[RANK_TIERS.length - 1];
}
function getLevelFromXp(xp) {
  const perLevel = 250;
  const level = Math.floor(Math.max(0, xp) / perLevel) + 1;
  return {
    level,
    currentXp: Math.max(0, xp) % perLevel,
    nextLevelXp: perLevel
  };
}
var ACHIEVEMENTS = [
  {
    id: "first_splash",
    title: "First Splash",
    description: "Complete your first Color Clash match",
    xpReward: 75,
    accent: "#0EA5E9"
  },
  {
    id: "first_victory",
    title: "Crown Claimer",
    description: "Win your first match",
    xpReward: 120,
    accent: "#F59E0B"
  },
  {
    id: "paint_thief",
    title: "Turf Thief",
    description: "Steal 25 or more opponent tiles in one match",
    xpReward: 110,
    accent: "#8B5CF6"
  },
  {
    id: "power_play",
    title: "Power Player",
    description: "Activate 3 or more power-ups in a single match",
    xpReward: 90,
    accent: "#EF4444"
  },
  {
    id: "dominant_coat",
    title: "Dominant Coat",
    description: "Finish a match owning 40% or more of the arena",
    xpReward: 150,
    accent: "#22C55E"
  },
  {
    id: "hot_streak",
    title: "Hot Streak",
    description: "Win 3 matches in a row",
    xpReward: 180,
    accent: "#F97316"
  },
  {
    id: "veteran_painter",
    title: "Arena Veteran",
    description: "Play 10 total matches",
    xpReward: 160,
    accent: "#14B8A6"
  },
  {
    id: "master_painter",
    title: "Color Master",
    description: "Paint 2,500 lifetime tiles",
    xpReward: 250,
    accent: "#EC4899"
  }
];
var DAILY_POOL = [
  {
    id: "paint_150",
    title: "Brush Sprinter",
    description: "Capture 150 tiles across matches today",
    target: 150,
    xpReward: 120,
    metric: "tilesCaptured"
  },
  {
    id: "steal_35",
    title: "Border Bandit",
    description: "Steal 35 opponent tiles today",
    target: 35,
    xpReward: 140,
    metric: "tilesStolen"
  },
  {
    id: "powerups_4",
    title: "Power Collector",
    description: "Activate 4 power-ups today",
    target: 4,
    xpReward: 100,
    metric: "powerUpsUsed"
  },
  {
    id: "play_2",
    title: "Arena Regular",
    description: "Complete 2 matches today",
    target: 2,
    xpReward: 110,
    metric: "matchesPlayed"
  },
  {
    id: "win_1",
    title: "Daily Champion",
    description: "Win 1 match today",
    target: 1,
    xpReward: 150,
    metric: "wins"
  }
];
function getTodayUtcKey() {
  return (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
}
function getDailyChallengesForDate(dateKey) {
  let hash = 0;
  for (let i = 0; i < dateKey.length; i++) {
    hash = hash * 31 + dateKey.charCodeAt(i) >>> 0;
  }
  const start = hash % DAILY_POOL.length;
  return [
    DAILY_POOL[start % DAILY_POOL.length],
    DAILY_POOL[(start + 1) % DAILY_POOL.length],
    DAILY_POOL[(start + 3) % DAILY_POOL.length]
  ];
}

// src/db/index.ts
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";

// src/db/schema.ts
var schema_exports = {};
__export(schema_exports, {
  dailyChallengeProgress: () => dailyChallengeProgress,
  matchParticipants: () => matchParticipants,
  matches: () => matches,
  playerAchievements: () => playerAchievements,
  players: () => players
});
import {
  boolean,
  integer,
  pgTable,
  real,
  serial,
  text,
  timestamp,
  uniqueIndex
} from "drizzle-orm/pg-core";
var players = pgTable("players", {
  id: serial("id").primaryKey(),
  firebaseUid: text("firebase_uid").unique(),
  email: text("email"),
  isGuest: boolean("is_guest").notNull().default(true),
  /** SHA-256 hash of opaque guest identity token (never store raw tokens) */
  guestKeyHash: text("guest_key_hash").unique(),
  displayName: text("display_name").notNull(),
  characterId: text("character_id").notNull().default("coral"),
  matchesPlayed: integer("matches_played").notNull().default(0),
  wins: integer("wins").notNull().default(0),
  losses: integer("losses").notNull().default(0),
  draws: integer("draws").notNull().default(0),
  totalTilesCaptured: integer("total_tiles_captured").notNull().default(0),
  totalTilesStolen: integer("total_tiles_stolen").notNull().default(0),
  totalPowerUpsUsed: integer("total_power_ups_used").notNull().default(0),
  bestTerritoryPct: real("best_territory_pct").notNull().default(0),
  rating: integer("rating").notNull().default(1e3),
  currentStreak: integer("current_streak").notNull().default(0),
  bestStreak: integer("best_streak").notNull().default(0),
  xp: integer("xp").notNull().default(0),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull()
});
var matches = pgTable("matches", {
  id: serial("id").primaryKey(),
  matchUid: text("match_uid").notNull().unique(),
  roomCode: text("room_code"),
  mode: text("mode").notNull(),
  // 'public' | 'private' | 'practice'
  mapId: text("map_id").notNull(),
  durationSec: integer("duration_sec").notNull(),
  totalPaintableTiles: integer("total_paintable_tiles").notNull(),
  isDraw: boolean("is_draw").notNull().default(false),
  winnerName: text("winner_name"),
  winnerPlayerId: integer("winner_player_id").references(() => players.id, {
    onDelete: "set null"
  }),
  playerCount: integer("player_count").notNull(),
  finishedAt: timestamp("finished_at").defaultNow().notNull()
});
var matchParticipants = pgTable("match_participants", {
  id: serial("id").primaryKey(),
  matchId: integer("match_id").notNull().references(() => matches.id, { onDelete: "cascade" }),
  playerId: integer("player_id").references(() => players.id, {
    onDelete: "set null"
  }),
  nameSnapshot: text("name_snapshot").notNull(),
  characterId: text("character_id").notNull(),
  isBot: boolean("is_bot").notNull().default(false),
  rank: integer("rank").notNull(),
  tilesOwned: integer("tiles_owned").notNull(),
  territoryPct: real("territory_pct").notNull(),
  tilesCaptured: integer("tiles_captured").notNull(),
  tilesStolen: integer("tiles_stolen").notNull(),
  powerUpsUsed: integer("power_ups_used").notNull(),
  ratingDelta: integer("rating_delta").notNull().default(0),
  outcome: text("outcome").notNull()
  // 'win' | 'loss' | 'draw'
});
var playerAchievements = pgTable(
  "player_achievements",
  {
    id: serial("id").primaryKey(),
    playerId: integer("player_id").notNull().references(() => players.id, { onDelete: "cascade" }),
    achievementId: text("achievement_id").notNull(),
    unlockedAt: timestamp("unlocked_at").defaultNow().notNull()
  },
  (table) => [uniqueIndex("player_achievements_unique_idx").on(table.playerId, table.achievementId)]
);
var dailyChallengeProgress = pgTable(
  "daily_challenge_progress",
  {
    id: serial("id").primaryKey(),
    playerId: integer("player_id").notNull().references(() => players.id, { onDelete: "cascade" }),
    challengeDate: text("challenge_date").notNull(),
    // YYYY-MM-DD (UTC)
    challengeId: text("challenge_id").notNull(),
    progress: integer("progress").notNull().default(0),
    target: integer("target").notNull(),
    completedAt: timestamp("completed_at")
  },
  (table) => [
    uniqueIndex("daily_challenge_unique_idx").on(
      table.playerId,
      table.challengeDate,
      table.challengeId
    )
  ]
);

// src/db/index.ts
var createPool = () => {
  if (!global._postgresPool) {
    global._postgresPool = new Pool({
      host: process.env["SQL_HOST"],
      user: process.env["SQL_USER"],
      password: process.env["SQL_PASSWORD"],
      database: process.env["SQL_DB_NAME"],
      max: 10,
      connectionTimeoutMillis: 15e3
    });
    global._postgresPool.on("error", (err) => {
      console.error("Unexpected error on idle SQL pool client:", err);
    });
  }
  return global._postgresPool;
};
var pool = createPool();
var db = drizzle(pool, { schema: schema_exports });

// src/db/repository.ts
function hashGuestToken(rawToken) {
  return crypto.createHash("sha256").update(rawToken).digest("hex");
}
function generateGuestToken() {
  return crypto.randomBytes(24).toString("hex");
}
function toAccountSummary(p) {
  const winRatePct = p.matchesPlayed > 0 ? Math.round(p.wins / p.matchesPlayed * 1e3) / 10 : 0;
  const lvl = getLevelFromXp(p.xp);
  return {
    id: p.id,
    displayName: p.displayName,
    characterId: p.characterId,
    isGuest: p.isGuest,
    email: p.email ?? null,
    matchesPlayed: p.matchesPlayed,
    wins: p.wins,
    losses: p.losses,
    draws: p.draws,
    winRatePct,
    totalTilesCaptured: p.totalTilesCaptured,
    totalTilesStolen: p.totalTilesStolen,
    totalPowerUpsUsed: p.totalPowerUpsUsed,
    bestTerritoryPct: Math.round(p.bestTerritoryPct * 10) / 10,
    rating: p.rating,
    rankTier: getRankTier(p.rating),
    currentStreak: p.currentStreak,
    bestStreak: p.bestStreak,
    xp: p.xp,
    level: lvl.level,
    currentLevelXp: lvl.currentXp,
    nextLevelXp: lvl.nextLevelXp
  };
}
async function getOrCreateFirebasePlayer(params) {
  try {
    const existing = await db.select().from(players).where(eq(players.firebaseUid, params.uid)).limit(1);
    if (existing[0]) {
      if (params.email && existing[0].email !== params.email) {
        const updated = await db.update(players).set({ email: params.email, updatedAt: /* @__PURE__ */ new Date() }).where(eq(players.id, existing[0].id)).returning();
        return updated[0];
      }
      return existing[0];
    }
    if (params.guestTokenToUpgrade) {
      const hash = hashGuestToken(params.guestTokenToUpgrade);
      const guestRows = await db.select().from(players).where(and(eq(players.guestKeyHash, hash), eq(players.isGuest, true))).limit(1);
      if (guestRows[0]) {
        const upgraded = await db.update(players).set({
          firebaseUid: params.uid,
          email: params.email,
          isGuest: false,
          guestKeyHash: null,
          displayName: guestRows[0].displayName || params.displayName || "Player",
          updatedAt: /* @__PURE__ */ new Date()
        }).where(eq(players.id, guestRows[0].id)).returning();
        return upgraded[0];
      }
    }
    const safeName = (params.displayName || params.email.split("@")[0] || "Player").replace(/[<>]/g, "").trim().slice(0, 16) || "Player";
    const inserted = await db.insert(players).values({
      firebaseUid: params.uid,
      email: params.email,
      isGuest: false,
      displayName: safeName,
      characterId: params.characterId || "coral"
    }).onConflictDoUpdate({
      target: players.firebaseUid,
      set: { email: params.email, updatedAt: /* @__PURE__ */ new Date() }
    }).returning();
    return inserted[0];
  } catch (error) {
    console.error("Database firebase player upsert failed:", error);
    throw new Error("Failed to load player account. Please try again.", { cause: error });
  }
}
async function getOrCreateGuestPlayer(params) {
  try {
    if (params.guestToken) {
      const hash2 = hashGuestToken(params.guestToken);
      const existing = await db.select().from(players).where(and(eq(players.guestKeyHash, hash2), eq(players.isGuest, true))).limit(1);
      if (existing[0]) {
        return { player: existing[0], guestToken: params.guestToken, created: false };
      }
    }
    const newToken = generateGuestToken();
    const hash = hashGuestToken(newToken);
    const safeName = (params.displayName || `Painter${Math.floor(10 + Math.random() * 89)}`).replace(/[<>]/g, "").trim().slice(0, 16) || "Painter";
    const inserted = await db.insert(players).values({
      isGuest: true,
      guestKeyHash: hash,
      displayName: safeName,
      characterId: params.characterId || "coral"
    }).returning();
    return { player: inserted[0], guestToken: newToken, created: true };
  } catch (error) {
    console.error("Database guest player upsert failed:", error);
    throw new Error("Failed to initialize guest account. Please try again.", { cause: error });
  }
}
async function findPlayerByGuestToken(rawToken) {
  try {
    const hash = hashGuestToken(rawToken);
    const rows = await db.select().from(players).where(and(eq(players.guestKeyHash, hash), eq(players.isGuest, true))).limit(1);
    return rows[0] ?? null;
  } catch (error) {
    console.error("Database guest lookup failed:", error);
    return null;
  }
}
async function findPlayerByFirebaseUid(uid) {
  try {
    const rows = await db.select().from(players).where(eq(players.firebaseUid, uid)).limit(1);
    return rows[0] ?? null;
  } catch (error) {
    console.error("Database firebase lookup failed:", error);
    return null;
  }
}
async function updatePlayerIdentity(params) {
  try {
    const updates = { updatedAt: /* @__PURE__ */ new Date() };
    if (params.displayName !== void 0) {
      updates.displayName = params.displayName.replace(/[<>]/g, "").trim().slice(0, 16) || "Player";
    }
    if (params.characterId !== void 0) {
      updates.characterId = params.characterId;
    }
    const updated = await db.update(players).set(updates).where(eq(players.id, params.playerId)).returning();
    if (!updated[0]) {
      throw new Error("Player not found.");
    }
    return updated[0];
  } catch (error) {
    console.error("Database player update failed:", error);
    throw new Error("Failed to update player profile.", { cause: error });
  }
}
async function getPlayerDetails(playerId) {
  try {
    const playerRows = await db.select().from(players).where(eq(players.id, playerId)).limit(1);
    const player = playerRows[0];
    if (!player) throw new Error("Player not found.");
    const [achRows, dailyRows, historyRows] = await Promise.all([
      db.select({ achievementId: playerAchievements.achievementId }).from(playerAchievements).where(eq(playerAchievements.playerId, playerId)),
      db.select().from(dailyChallengeProgress).where(
        and(
          eq(dailyChallengeProgress.playerId, playerId),
          eq(dailyChallengeProgress.challengeDate, getTodayUtcKey())
        )
      ),
      db.select({
        id: matches.id,
        matchUid: matches.matchUid,
        roomCode: matches.roomCode,
        mode: matches.mode,
        mapId: matches.mapId,
        durationSec: matches.durationSec,
        rank: matchParticipants.rank,
        outcome: matchParticipants.outcome,
        territoryPct: matchParticipants.territoryPct,
        tilesCaptured: matchParticipants.tilesCaptured,
        tilesStolen: matchParticipants.tilesStolen,
        powerUpsUsed: matchParticipants.powerUpsUsed,
        ratingDelta: matchParticipants.ratingDelta,
        playerCount: matches.playerCount,
        winnerName: matches.winnerName,
        finishedAt: matches.finishedAt
      }).from(matchParticipants).innerJoin(matches, eq(matchParticipants.matchId, matches.id)).where(eq(matchParticipants.playerId, playerId)).orderBy(desc(matches.finishedAt)).limit(15)
    ]);
    const todayDefs = getDailyChallengesForDate(getTodayUtcKey());
    const progressById = new Map(dailyRows.map((r) => [r.challengeId, r]));
    const dailyChallenges = todayDefs.map((def) => {
      const row = progressById.get(def.id);
      return {
        challengeId: def.id,
        title: def.title,
        description: def.description,
        progress: Math.min(def.target, row?.progress ?? 0),
        target: def.target,
        xpReward: def.xpReward,
        completed: Boolean(row?.completedAt)
      };
    });
    const recentMatches = historyRows.map((h) => ({
      ...h,
      territoryPct: Math.round(h.territoryPct * 10) / 10,
      finishedAt: h.finishedAt.toISOString()
    }));
    return {
      account: toAccountSummary(player),
      unlockedAchievements: achRows.map((a) => a.achievementId),
      dailyChallenges,
      recentMatches
    };
  } catch (error) {
    console.error("Database fetch player details failed:", error);
    throw new Error("Failed to load player profile details.", { cause: error });
  }
}
async function getGlobalLeaderboard(limit = 25) {
  try {
    const safeLimit = Math.max(1, Math.min(100, limit));
    const rows = await db.select().from(players).orderBy(desc(players.rating), desc(players.wins), desc(players.totalTilesCaptured)).limit(safeLimit);
    return rows.map((p, idx) => ({
      rank: idx + 1,
      playerId: p.id,
      displayName: p.displayName,
      characterId: p.characterId,
      isGuest: p.isGuest,
      rating: p.rating,
      rankTier: getRankTier(p.rating),
      wins: p.wins,
      matchesPlayed: p.matchesPlayed,
      winRatePct: p.matchesPlayed > 0 ? Math.round(p.wins / p.matchesPlayed * 1e3) / 10 : 0,
      bestTerritoryPct: Math.round(p.bestTerritoryPct * 10) / 10,
      totalTilesCaptured: p.totalTilesCaptured
    }));
  } catch (error) {
    console.error("Database leaderboard query failed:", error);
    throw new Error("Failed to load leaderboard.", { cause: error });
  }
}
async function recordFinishedMatch(params) {
  const rewards = /* @__PURE__ */ new Map();
  const { result, dbPlayerIdBySocketPlayerId } = params;
  try {
    const existingMatch = await db.select({ id: matches.id }).from(matches).where(eq(matches.matchUid, result.matchId)).limit(1);
    if (existingMatch[0]) return rewards;
    const winnerEntry = result.entries.find((e) => e.playerId === result.winnerId);
    const winnerDbId = winnerEntry ? dbPlayerIdBySocketPlayerId.get(winnerEntry.playerId) ?? null : null;
    const [insertedMatch] = await db.insert(matches).values({
      matchUid: result.matchId,
      roomCode: result.roomCode,
      mode: result.mode,
      mapId: result.mapId,
      durationSec: result.durationSec,
      totalPaintableTiles: result.totalPaintableTiles,
      isDraw: result.isDraw,
      winnerName: result.isDraw ? null : winnerEntry?.name ?? null,
      winnerPlayerId: result.isDraw ? null : winnerDbId,
      playerCount: result.entries.length,
      finishedAt: new Date(result.finishedAt)
    }).returning();
    const todayKey = getTodayUtcKey();
    const todayDefs = getDailyChallengesForDate(todayKey);
    for (const entry of result.entries) {
      const dbPlayerId = entry.isBot ? null : dbPlayerIdBySocketPlayerId.get(entry.playerId) ?? null;
      const outcome = result.isDraw ? "draw" : entry.playerId === result.winnerId ? "win" : "loss";
      let ratingDelta = 0;
      let xpEarned = 0;
      const newlyUnlockedAchievements = [];
      const completedDailyChallenges = [];
      if (dbPlayerId !== null) {
        const playerRows = await db.select().from(players).where(eq(players.id, dbPlayerId)).limit(1);
        const current = playerRows[0];
        if (current) {
          const humanCount = result.entries.filter((e) => !e.isBot).length;
          if (result.mode !== "practice" && humanCount >= 2) {
            if (outcome === "win") ratingDelta = 24 + Math.min(12, humanCount * 2);
            else if (outcome === "draw") ratingDelta = 0;
            else if (entry.rank === 2 && humanCount >= 4) ratingDelta = 8;
            else ratingDelta = -Math.min(18, Math.max(6, entry.rank * 4));
          }
          xpEarned = 35 + Math.round(entry.tilesCaptured * 0.4) + (outcome === "win" ? 60 : outcome === "draw" ? 25 : 10);
          const nextMatchesPlayed = current.matchesPlayed + 1;
          const nextWins = current.wins + (outcome === "win" ? 1 : 0);
          const nextLosses = current.losses + (outcome === "loss" ? 1 : 0);
          const nextDraws = current.draws + (outcome === "draw" ? 1 : 0);
          const nextStreak = outcome === "win" ? current.currentStreak + 1 : 0;
          const nextBestStreak = Math.max(current.bestStreak, nextStreak);
          const nextTilesCaptured = current.totalTilesCaptured + entry.tilesCaptured;
          const nextTilesStolen = current.totalTilesStolen + entry.tilesStolen;
          const nextPowerUps = current.totalPowerUpsUsed + entry.powerUpsUsed;
          const nextBestPct = Math.max(current.bestTerritoryPct, entry.territoryPct);
          const nextRating = Math.max(100, current.rating + ratingDelta);
          const existingAch = await db.select({ achievementId: playerAchievements.achievementId }).from(playerAchievements).where(eq(playerAchievements.playerId, dbPlayerId));
          const alreadyHas = new Set(existingAch.map((a) => a.achievementId));
          const qualifies = (id) => {
            switch (id) {
              case "first_splash":
                return nextMatchesPlayed >= 1;
              case "first_victory":
                return nextWins >= 1;
              case "paint_thief":
                return entry.tilesStolen >= 25;
              case "power_play":
                return entry.powerUpsUsed >= 3;
              case "dominant_coat":
                return entry.territoryPct >= 40;
              case "hot_streak":
                return nextStreak >= 3;
              case "veteran_painter":
                return nextMatchesPlayed >= 10;
              case "master_painter":
                return nextTilesCaptured >= 2500;
              default:
                return false;
            }
          };
          for (const ach of ACHIEVEMENTS) {
            if (!alreadyHas.has(ach.id) && qualifies(ach.id)) {
              await db.insert(playerAchievements).values({ playerId: dbPlayerId, achievementId: ach.id }).onConflictDoNothing();
              newlyUnlockedAchievements.push(ach.id);
              xpEarned += ach.xpReward;
            }
          }
          for (const def of todayDefs) {
            let delta = 0;
            if (def.metric === "tilesCaptured") delta = entry.tilesCaptured;
            else if (def.metric === "tilesStolen") delta = entry.tilesStolen;
            else if (def.metric === "powerUpsUsed") delta = entry.powerUpsUsed;
            else if (def.metric === "matchesPlayed") delta = 1;
            else if (def.metric === "wins") delta = outcome === "win" ? 1 : 0;
            if (delta <= 0) continue;
            const existingProg = await db.select().from(dailyChallengeProgress).where(
              and(
                eq(dailyChallengeProgress.playerId, dbPlayerId),
                eq(dailyChallengeProgress.challengeDate, todayKey),
                eq(dailyChallengeProgress.challengeId, def.id)
              )
            ).limit(1);
            const prevProgress = existingProg[0]?.progress ?? 0;
            const wasDone = Boolean(existingProg[0]?.completedAt);
            const nextProgress = Math.min(def.target, prevProgress + delta);
            const nowDone = wasDone || nextProgress >= def.target;
            if (existingProg[0]) {
              await db.update(dailyChallengeProgress).set({
                progress: nextProgress,
                completedAt: wasDone ? existingProg[0].completedAt : nowDone ? /* @__PURE__ */ new Date() : null
              }).where(eq(dailyChallengeProgress.id, existingProg[0].id));
            } else {
              await db.insert(dailyChallengeProgress).values({
                playerId: dbPlayerId,
                challengeDate: todayKey,
                challengeId: def.id,
                progress: nextProgress,
                target: def.target,
                completedAt: nowDone ? /* @__PURE__ */ new Date() : null
              }).onConflictDoNothing();
            }
            if (!wasDone && nowDone) {
              completedDailyChallenges.push(def.id);
              xpEarned += def.xpReward;
            }
          }
          await db.update(players).set({
            matchesPlayed: nextMatchesPlayed,
            wins: nextWins,
            losses: nextLosses,
            draws: nextDraws,
            totalTilesCaptured: nextTilesCaptured,
            totalTilesStolen: nextTilesStolen,
            totalPowerUpsUsed: nextPowerUps,
            bestTerritoryPct: nextBestPct,
            rating: nextRating,
            currentStreak: nextStreak,
            bestStreak: nextBestStreak,
            xp: current.xp + xpEarned,
            updatedAt: /* @__PURE__ */ new Date()
          }).where(eq(players.id, dbPlayerId));
          rewards.set(entry.playerId, {
            ratingDelta,
            xpEarned,
            newlyUnlockedAchievements,
            completedDailyChallenges
          });
        }
      }
      await db.insert(matchParticipants).values({
        matchId: insertedMatch.id,
        playerId: dbPlayerId,
        nameSnapshot: entry.name,
        characterId: entry.characterId,
        isBot: entry.isBot,
        rank: entry.rank,
        tilesOwned: entry.tilesOwned,
        territoryPct: entry.territoryPct,
        tilesCaptured: entry.tilesCaptured,
        tilesStolen: entry.tilesStolen,
        powerUpsUsed: entry.powerUpsUsed,
        ratingDelta,
        outcome
      });
    }
    return rewards;
  } catch (error) {
    console.error("Database failed to record match result:", error);
    return rewards;
  }
}

// src/lib/firebase-admin.ts
import { getApp, getApps, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";

// firebase-applet-config.json
var firebase_applet_config_default = {
  projectId: "moonlit-circle-q3zd3",
  appId: "1:249072042780:web:666a9bc5319b233c7230d9",
  apiKey: "AIzaSyBWfxpfvT_SGx6nWLMukVwkxsQRlWd9UHE",
  authDomain: "moonlit-circle-q3zd3.firebaseapp.com",
  firestoreDatabaseId: "ai-studio-colorclashubisht-4966db5d-0ce8-46c0-a9ed-4b06804fc5e6",
  storageBucket: "moonlit-circle-q3zd3.firebasestorage.app",
  messagingSenderId: "249072042780",
  measurementId: "",
  oAuthClientId: "249072042780-boi4isbil1rrkd5lacuc7ni884s4p9ta.apps.googleusercontent.com",
  recaptchaSiteKey: ""
};

// src/lib/firebase-admin.ts
var adminApp = getApps().length ? getApp() : initializeApp({
  projectId: firebase_applet_config_default.projectId
});
var adminAuth = getAuth(adminApp);

// src/middleware/auth.ts
var requireAuth = async (req, res, next) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    res.status(401).json({ error: "Unauthorized: Missing token" });
    return;
  }
  const token = authHeader.slice("Bearer ".length).trim();
  if (!token) {
    res.status(401).json({ error: "Unauthorized: Empty token" });
    return;
  }
  try {
    req.user = await adminAuth.verifyIdToken(token);
    next();
  } catch (error) {
    console.error("Error verifying Firebase ID token:", error);
    res.status(401).json({ error: "Unauthorized: Invalid token" });
  }
};
var optionalAuth = async (req, _res, next) => {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith("Bearer ")) {
    const token = authHeader.slice("Bearer ".length).trim();
    if (token) {
      try {
        req.user = await adminAuth.verifyIdToken(token);
      } catch {
      }
    }
  }
  const rawGuest = req.headers["x-guest-token"];
  if (typeof rawGuest === "string" && rawGuest.trim().length >= 16 && rawGuest.trim().length <= 128) {
    req.guestToken = rawGuest.trim();
  }
  next();
};

// server/roomManager.ts
import crypto3 from "node:crypto";

// server/gameRoom.ts
import crypto2 from "node:crypto";

// src/shared/simulation.ts
var ColorClashSimulation = class {
  constructor(config, options) {
    this.protectedUntil = /* @__PURE__ */ new Map();
    this.players = [];
    this.powerUps = [];
    this.totalPaintableTiles = 0;
    this.phase = "lobby";
    this.countdownRemainingSec = 0;
    this.timeRemainingMs = 0;
    this.countdownMs = 0;
    this.lastCountdownInt = 0;
    this.nextPowerUpSpawnAt = 0;
    this.powerUpCounter = 1;
    this.pendingDeltas = /* @__PURE__ */ new Map();
    this.pendingEvents = [];
    this.inputs = /* @__PURE__ */ new Map();
    this.botMemory = /* @__PURE__ */ new Map();
    this.lastResult = null;
    this.matchCounter = 1;
    this.config = { ...config };
    this.roomCode = options?.roomCode ?? null;
    this.mode = options?.mode ?? "practice";
    this.botDifficulty = options?.botDifficulty ?? "medium";
    this.rng = options?.rng ?? Math.random;
    this.tiles = new Array(config.cols * config.rows).fill(0);
    this.timeRemainingMs = config.durationSec * 1e3;
    this.resetGrid();
  }
  resetGrid() {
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
  isObstacle(col, row) {
    if (col < 0 || row < 0 || col >= this.config.cols || row >= this.config.rows) {
      return true;
    }
    return this.tiles[row * this.config.cols + col] === -1;
  }
  updateConfig(partial) {
    Object.assign(this.config, partial);
    if (this.phase === "lobby") {
      this.timeRemainingMs = this.config.durationSec * 1e3;
      this.resetGrid();
    }
  }
  setPlayers(players2) {
    this.players = players2;
    this.recomputeScores();
  }
  startCountdown(nowMs, seconds = 3) {
    this.resetGrid();
    this.lastResult = null;
    this.phase = "countdown";
    this.countdownMs = seconds * 1e3;
    this.countdownRemainingSec = seconds;
    this.lastCountdownInt = seconds;
    this.timeRemainingMs = this.config.durationSec * 1e3;
    this.nextPowerUpSpawnAt = nowMs + 3500;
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
      const ownerCode = slot + 1;
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          if (Math.abs(dr) + Math.abs(dc) <= 1) {
            this.paintTile(spawn.col + dc, spawn.row + dr, ownerCode, p, nowMs, false);
          }
        }
      }
    });
    this.pendingDeltas.clear();
    this.recomputeScores();
  }
  startPlayingImmediately(nowMs) {
    this.startCountdown(nowMs, 0);
    this.phase = "playing";
    this.countdownRemainingSec = 0;
  }
  setPlayerInput(playerId, input) {
    const existing = this.inputs.get(playerId);
    if (existing && input.seq < existing.seq) {
      return;
    }
    const norm = normalizeMoveVector(input.moveX, input.moveY);
    this.inputs.set(playerId, {
      seq: input.seq,
      moveX: norm.x,
      moveY: norm.y,
      usePowerUp: Boolean(input.usePowerUp) || Boolean(existing?.usePowerUp)
    });
  }
  clearPlayerInput(playerId) {
    this.inputs.delete(playerId);
  }
  getLastResult() {
    return this.lastResult;
  }
  drainDeltas() {
    const tileDeltas = Array.from(this.pendingDeltas.values());
    const events = this.pendingEvents;
    this.pendingDeltas.clear();
    this.pendingEvents = [];
    return { tileDeltas, events };
  }
  getProtectedTilesSnapshot(nowMs) {
    const out = [];
    for (const [index, until] of this.protectedUntil.entries()) {
      if (until > nowMs) {
        out.push({ index, until });
      } else {
        this.protectedUntil.delete(index);
      }
    }
    return out;
  }
  step(dtSec, nowMs) {
    const clampedDt = Math.min(Math.max(dtSec, 0), 0.05);
    if (this.phase === "countdown") {
      this.countdownMs = Math.max(0, this.countdownMs - clampedDt * 1e3);
      const ceilSec = Math.ceil(this.countdownMs / 1e3);
      this.countdownRemainingSec = ceilSec;
      if (ceilSec !== this.lastCountdownInt && ceilSec > 0) {
        this.lastCountdownInt = ceilSec;
        this.pendingEvents.push({ type: "countdown_tick", value: ceilSec });
      }
      if (this.countdownMs <= 0) {
        this.phase = "playing";
        this.countdownRemainingSec = 0;
        this.pendingEvents.push({ type: "countdown_tick", value: 0 });
      }
      return { finishedNow: false };
    }
    if (this.phase !== "playing") {
      return { finishedNow: false };
    }
    this.timeRemainingMs = Math.max(0, this.timeRemainingMs - clampedDt * 1e3);
    for (const p of this.players) {
      if (p.activeEffects.length > 0) {
        p.activeEffects = p.activeEffects.filter((ef) => ef.endsAt > nowMs);
      }
    }
    for (const [index, until] of this.protectedUntil.entries()) {
      if (until <= nowMs) {
        this.protectedUntil.delete(index);
      }
    }
    if (this.powerUps.length < this.config.maxPowerUpsOnMap && nowMs >= this.nextPowerUpSpawnAt) {
      this.spawnRandomPowerUp(nowMs);
      this.nextPowerUpSpawnAt = nowMs + this.config.powerUpIntervalSec * 1e3;
    }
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
      const hasSpeed = p.activeEffects.some((e) => e.type === "speed");
      const hasShield = p.activeEffects.some((e) => e.type === "shield");
      const hasMagnet = p.activeEffects.some((e) => e.type === "magnet");
      const speed = this.config.baseSpeedTilesPerSec * (hasSpeed ? this.config.speedBoostMultiplier : 1);
      const moveLen = Math.hypot(mx, my);
      if (moveLen > 0.01) {
        p.moving = true;
        p.dirX = mx / moveLen;
        p.dirY = my / moveLen;
        const targetX = p.x + p.dirX * speed * clampedDt;
        const targetY = p.y + p.dirY * speed * clampedDt;
        const radius = 0.34;
        if (!this.collidesAt(targetX, p.y, radius)) {
          p.x = targetX;
        } else {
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
      this.paintTile(curCol, curRow, ownerCode, p, nowMs, hasShield);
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
      if (p.heldPowerUp === null) {
        for (let i = this.powerUps.length - 1; i >= 0; i--) {
          const pu = this.powerUps[i];
          const dist = Math.hypot(p.x - (pu.col + 0.5), p.y - (pu.row + 0.5));
          if (dist < 0.82) {
            p.heldPowerUp = pu.type;
            this.powerUps.splice(i, 1);
            this.pendingEvents.push({
              type: "powerup_pickup",
              x: pu.col + 0.5,
              y: pu.row + 0.5,
              powerUp: pu.type,
              playerId: p.id,
              color: POWERUP_CONFIGS[pu.type].color
            });
            break;
          }
        }
      }
    }
    for (let i = 0; i < this.players.length; i++) {
      for (let j = i + 1; j < this.players.length; j++) {
        const a = this.players[i];
        const b = this.players[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dist = Math.hypot(dx, dy);
        const minDist = 0.62;
        if (dist > 1e-3 && dist < minDist) {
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
    this.recomputeScores();
    if (this.timeRemainingMs <= 0) {
      this.finishMatch();
      return { finishedNow: true };
    }
    return { finishedNow: false };
  }
  clampToGrid(coord, radius) {
    return Math.max(radius, Math.min(this.config.cols - radius, coord));
  }
  collidesAt(x, y, radius) {
    if (x - radius < 0 || y - radius < 0 || x + radius > this.config.cols || y + radius > this.config.rows) {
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
  paintTile(col, row, ownerCode, player, nowMs, grantProtection) {
    if (col < 0 || row < 0 || col >= this.config.cols || row >= this.config.rows) {
      return false;
    }
    const index = row * this.config.cols + col;
    const currentOwner = this.tiles[index];
    if (currentOwner === -1) return false;
    if (currentOwner === ownerCode) {
      if (grantProtection) {
        const until2 = nowMs + this.config.shieldProtectMs;
        this.protectedUntil.set(index, until2);
        this.pendingDeltas.set(index, { index, owner: ownerCode, protectedUntil: until2 });
      }
      return false;
    }
    const shieldExp = this.protectedUntil.get(index);
    if (shieldExp && shieldExp > nowMs) {
      if (this.rng() < 0.25) {
        this.pendingEvents.push({
          type: "shield_block",
          x: col + 0.5,
          y: row + 0.5,
          playerId: player.id
        });
      }
      return false;
    }
    this.tiles[index] = ownerCode;
    player.tilesCaptured++;
    if (currentOwner > 0) {
      player.tilesStolen++;
    }
    let until;
    if (grantProtection) {
      until = nowMs + this.config.shieldProtectMs;
      this.protectedUntil.set(index, until);
    } else {
      this.protectedUntil.delete(index);
    }
    this.pendingDeltas.set(index, {
      index,
      owner: ownerCode,
      ...until ? { protectedUntil: until } : {}
    });
    return true;
  }
  activatePowerUp(player, nowMs) {
    const type = player.heldPowerUp;
    if (!type) return;
    player.heldPowerUp = null;
    player.powerUpsUsed++;
    const cfg = POWERUP_CONFIGS[type];
    const ownerCode = player.slotIndex + 1;
    if (type === "bomb") {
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
              player.activeEffects.some((e) => e.type === "shield")
            );
            if (changed) paintedCount++;
          }
        }
      }
      this.pendingEvents.push({
        type: "paint_bomb",
        x: player.x,
        y: player.y,
        color: player.color,
        playerId: player.id,
        count: paintedCount
      });
    } else {
      player.activeEffects = player.activeEffects.filter((e) => e.type !== type);
      player.activeEffects.push({
        type,
        endsAt: nowMs + cfg.durationMs,
        durationMs: cfg.durationMs
      });
      this.pendingEvents.push({
        type: "powerup_activate",
        x: player.x,
        y: player.y,
        color: cfg.color,
        powerUp: type,
        playerId: player.id
      });
    }
  }
  spawnRandomPowerUp(nowMs) {
    const weighted = [];
    Object.keys(POWERUP_CONFIGS).forEach((t) => {
      const w = POWERUP_CONFIGS[t].spawnWeight;
      for (let i = 0; i < w; i++) weighted.push(t);
    });
    const chosen = weighted[Math.floor(this.rng() * weighted.length)];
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
        spawnedAt: nowMs
      });
      return;
    }
  }
  recomputeScores() {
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
      p.territoryPct = Math.round(owned / denom * 1e3) / 10;
    }
  }
  finishMatch() {
    this.phase = "finished";
    this.recomputeScores();
    const sorted = [...this.players].sort((a, b) => {
      if (b.tilesOwned !== a.tilesOwned) return b.tilesOwned - a.tilesOwned;
      if (b.tilesStolen !== a.tilesStolen) return b.tilesStolen - a.tilesStolen;
      return b.tilesCaptured - a.tilesCaptured;
    });
    const entries = sorted.map((p, idx) => ({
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
      powerUpsUsed: p.powerUpsUsed
    }));
    const isDraw = entries.length >= 2 && entries[0].tilesOwned === entries[1].tilesOwned;
    const result = {
      matchId: `match-${Date.now()}-${this.matchCounter++}`,
      roomCode: this.roomCode,
      mode: this.mode,
      mapId: this.config.mapId,
      durationSec: this.config.durationSec,
      totalPaintableTiles: this.totalPaintableTiles,
      finishedAt: (/* @__PURE__ */ new Date()).toISOString(),
      winnerId: isDraw ? null : entries[0]?.playerId ?? null,
      isDraw,
      entries,
      finalTiles: [...this.tiles],
      cols: this.config.cols,
      rows: this.config.rows
    };
    this.lastResult = result;
    return result;
  }
  /**
   * Competent AI bot behavior for Solo Practice and optional host-added bots in private rooms.
   * Targets nearby power-ups, unpainted clusters, or rival territory based on difficulty.
   */
  computeBotInput(bot, nowMs) {
    const ownerCode = bot.slotIndex + 1;
    const { cols } = this.config;
    const here = Math.floor(bot.y) * cols + Math.floor(bot.x);
    let mem = this.botMemory.get(bot.id);
    const arrived = mem !== void 0 && Math.hypot(mem.targetX - bot.x, mem.targetY - bot.y) < 0.6;
    const painted = mem !== void 0 && this.tiles[Math.floor(mem.targetY) * cols + Math.floor(mem.targetX)] === ownerCode;
    if (!mem || arrived || painted || nowMs >= mem.retargetAt) {
      const target = this.pickBotTarget(bot, here, nowMs);
      const retargetMs = this.botDifficulty === "easy" ? 1800 : this.botDifficulty === "hard" ? 2500 : 2e3;
      mem = {
        targetX: target % cols + 0.5,
        targetY: Math.floor(target / cols) + 0.5,
        retargetAt: nowMs + retargetMs
      };
      this.botMemory.set(bot.id, mem);
    }
    const goal = Math.floor(mem.targetY) * cols + Math.floor(mem.targetX);
    const { parent } = this.searchFrom(here);
    let step = goal;
    while (parent[step] !== -1 && parent[step] !== here) step = parent[step];
    const dx = step % cols + 0.5 - bot.x;
    const dy = Math.floor(step / cols) + 0.5 - bot.y;
    const len = Math.hypot(dx, dy) || 1;
    let usePowerUp = false;
    if (bot.heldPowerUp === "bomb") {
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
    if (this.botDifficulty === "easy" && this.rng() < 0.3) {
      return { moveX: 0, moveY: 0, usePowerUp };
    }
    return { moveX: dx / len, moveY: dy / len, usePowerUp };
  }
  /** Breadth-first search over open tiles. Diagonals may not cut wall corners. */
  searchFrom(start) {
    const { cols, rows } = this.config;
    const dist = new Array(cols * rows).fill(-1);
    const parent = new Array(cols * rows).fill(-1);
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
  pickBotTarget(bot, here, nowMs) {
    const { cols, rows } = this.config;
    const ownerCode = bot.slotIndex + 1;
    const { dist } = this.searchFrom(here);
    const rivalValue = this.botDifficulty === "hard" ? 1.6 : 1;
    const noise = this.botDifficulty === "easy" ? 3 : this.botDifficulty === "medium" ? 2.5 : 0.8;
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
      const ahead = ((c + 0.5 - bot.x) * bot.dirX + (r + 0.5 - bot.y) * bot.dirY) / (Math.hypot(c + 0.5 - bot.x, r + 0.5 - bot.y) || 1);
      let score = gain * (1 + 0.6 * ahead) / Math.pow(dist[i] + 1, 2);
      if (this.botDifficulty !== "easy" && !bot.heldPowerUp) {
        if (this.powerUps.some((pu) => pu.col === c && pu.row === r)) score += 30 / (dist[i] + 2);
      }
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
};
function createPlayerState(params) {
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
    wantsRematch: false
  };
}

// server/gameRoom.ts
var RECONNECT_GRACE_MS = 6e4;
var GameRoom = class {
  constructor(params) {
    this.authByPlayerId = /* @__PURE__ */ new Map();
    this.playerIdByToken = /* @__PURE__ */ new Map();
    this.playerIdBySocket = /* @__PURE__ */ new Map();
    this.tickTimer = null;
    this.lastTickMs = 0;
    this.botCounter = 1;
    this.playerCounter = 1;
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
  getPlayerCount() {
    return this.sim.players.length;
  }
  getHumanConnectedCount() {
    return this.sim.players.filter((p) => !p.isBot && p.connected).length;
  }
  hasAnyHuman() {
    return this.sim.players.some((p) => !p.isBot);
  }
  isEmpty(nowMs) {
    const activeHumans = this.sim.players.filter((p) => {
      if (p.isBot) return false;
      if (p.connected) return true;
      const rec = this.authByPlayerId.get(p.id);
      return rec?.disconnectedAt !== null && nowMs - (rec?.disconnectedAt ?? 0) < RECONNECT_GRACE_MS;
    });
    return activeHumans.length === 0;
  }
  getPublicSummary() {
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
      hostName: host?.name ?? "Arena"
    };
  }
  getSnapshot(includeTiles = true) {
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
        activeEffects: p.activeEffects.map((e) => ({ ...e }))
      })),
      powerUps: this.sim.powerUps.map((pu) => ({ ...pu })),
      ...includeTiles ? { tiles: [...this.sim.tiles] } : {},
      protectedTiles: includeTiles ? this.sim.getProtectedTilesSnapshot(nowMs) : void 0,
      result: this.sim.phase === "finished" ? this.sim.getLastResult() : null
    };
  }
  broadcastSnapshot(includeTiles = false) {
    this.io.to(this.roomId).emit("room:snapshot", this.getSnapshot(includeTiles));
  }
  pickAvailableCharacter(preferred) {
    const taken = new Set(this.sim.players.map((p) => p.characterId));
    if (!taken.has(preferred)) return preferred;
    const free = CHARACTERS.find((c) => !taken.has(c.id));
    return free ? free.id : preferred;
  }
  reassignSlots() {
    this.sim.players.forEach((p, idx) => {
      p.slotIndex = idx;
    });
  }
  addPlayer(params) {
    this.lastActivityAt = Date.now();
    if (this.sim.phase !== "lobby") {
      return { ok: false, error: "Match already in progress. Use reconnect or join another room." };
    }
    if (this.sim.players.length >= this.sim.config.maxPlayers) {
      return { ok: false, error: "Room is full." };
    }
    const playerId = `p-${crypto2.randomBytes(6).toString("hex")}-${this.playerCounter++}`;
    const token = crypto2.randomBytes(24).toString("hex");
    const assignedChar = this.pickAvailableCharacter(params.characterId);
    const shouldBeHost = Boolean(params.isHost) || !this.sim.players.some((p) => !p.isBot && p.isHost);
    const player = createPlayerState({
      id: playerId,
      slotIndex: this.sim.players.length,
      name: params.name,
      characterId: assignedChar,
      isHost: shouldBeHost,
      isBot: false
    });
    this.sim.players.push(player);
    this.authByPlayerId.set(playerId, {
      playerId,
      token,
      socketId: params.socketId,
      disconnectedAt: null,
      dbPlayerId: params.dbPlayerId ?? null
    });
    this.playerIdByToken.set(token, playerId);
    this.playerIdBySocket.set(params.socketId, playerId);
    this.reassignSlots();
    this.sim.recomputeScores();
    this.broadcastSnapshot(false);
    return { ok: true, player, token };
  }
  reconnectPlayer(params) {
    const playerId = this.playerIdByToken.get(params.token);
    if (!playerId) {
      return { ok: false, error: "Session token not found for this room." };
    }
    const player = this.sim.players.find((p) => p.id === playerId);
    const auth = this.authByPlayerId.get(playerId);
    if (!player || !auth) {
      return { ok: false, error: "Player no longer in room." };
    }
    if (auth.socketId && auth.socketId !== params.socketId) {
      this.playerIdBySocket.delete(auth.socketId);
    }
    auth.socketId = params.socketId;
    auth.disconnectedAt = null;
    this.sim.clearPlayerInput(playerId);
    this.playerIdBySocket.set(params.socketId, playerId);
    player.connected = true;
    this.lastActivityAt = Date.now();
    this.broadcastSnapshot(false);
    return { ok: true, player };
  }
  getPlayerIdBySocket(socketId) {
    return this.playerIdBySocket.get(socketId) ?? null;
  }
  handleDisconnect(socketId) {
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
    if (this.sim.phase === "lobby") {
      if (player.isHost) {
        this.migrateHost();
      }
    }
    this.broadcastSnapshot(false);
  }
  removePlayer(socketId) {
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
    if (this.sim.phase === "lobby") {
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
  migrateHost() {
    const currentHost = this.sim.players.find((p) => p.isHost && !p.isBot && p.connected);
    if (currentHost) return;
    this.sim.players.forEach((p) => {
      p.isHost = false;
    });
    const next = this.sim.players.find((p) => !p.isBot && p.connected) ?? this.sim.players.find((p) => !p.isBot);
    if (next) {
      next.isHost = true;
    }
  }
  selectCharacter(socketId, characterId) {
    const playerId = this.playerIdBySocket.get(socketId);
    const player = this.sim.players.find((p) => p.id === playerId);
    if (!player) return { ok: false, error: "Player not found." };
    if (this.sim.phase !== "lobby") {
      return { ok: false, error: "Cannot change character after match starts." };
    }
    const takenByOther = this.sim.players.some(
      (p) => p.id !== player.id && p.characterId === characterId
    );
    if (takenByOther) {
      return { ok: false, error: "That character is already chosen by another player." };
    }
    player.characterId = characterId;
    player.color = CHARACTER_MAP[characterId].color;
    this.broadcastSnapshot(false);
    return { ok: true };
  }
  updateConfig(socketId, updates) {
    const playerId = this.playerIdBySocket.get(socketId);
    const player = this.sim.players.find((p) => p.id === playerId);
    if (!player?.isHost) {
      return { ok: false, error: "Only the host can change match settings." };
    }
    if (this.sim.phase !== "lobby" && this.sim.phase !== "finished") {
      return { ok: false, error: "Cannot edit settings during a live match." };
    }
    if (updates.maxPlayers !== void 0 && updates.maxPlayers < this.sim.players.length) {
      return { ok: false, error: "Max players cannot be lower than current player count." };
    }
    this.sim.updateConfig(updates);
    this.lastActivityAt = Date.now();
    this.broadcastSnapshot(true);
    return { ok: true };
  }
  addBot(socketId) {
    const playerId = this.playerIdBySocket.get(socketId);
    const player = this.sim.players.find((p) => p.id === playerId);
    if (!player?.isHost) {
      return { ok: false, error: "Only the host can add bots." };
    }
    if (this.sim.phase !== "lobby") {
      return { ok: false, error: "Cannot add bots mid-match." };
    }
    if (this.sim.players.length >= this.sim.config.maxPlayers) {
      return { ok: false, error: "Room is full." };
    }
    const taken = new Set(this.sim.players.map((p) => p.characterId));
    const freeChar = CHARACTERS.find((c) => !taken.has(c.id)) ?? CHARACTERS[0];
    const botName = `${BOT_NAMES[(this.botCounter - 1) % BOT_NAMES.length]} [BOT]`;
    const bot = createPlayerState({
      id: `bot-${crypto2.randomBytes(4).toString("hex")}-${this.botCounter++}`,
      slotIndex: this.sim.players.length,
      name: botName,
      characterId: freeChar.id,
      isBot: true,
      isHost: false
    });
    this.sim.players.push(bot);
    this.reassignSlots();
    this.broadcastSnapshot(false);
    return { ok: true };
  }
  removeBot(socketId, botId) {
    const playerId = this.playerIdBySocket.get(socketId);
    const player = this.sim.players.find((p) => p.id === playerId);
    if (!player?.isHost) {
      return { ok: false, error: "Only the host can remove bots." };
    }
    if (this.sim.phase !== "lobby") {
      return { ok: false, error: "Cannot remove bots mid-match." };
    }
    const target = this.sim.players.find((p) => p.id === botId && p.isBot);
    if (!target) {
      return { ok: false, error: "Bot not found." };
    }
    this.sim.players = this.sim.players.filter((p) => p.id !== botId);
    this.reassignSlots();
    this.broadcastSnapshot(false);
    return { ok: true };
  }
  startMatch(socketId) {
    if (socketId) {
      const playerId = this.playerIdBySocket.get(socketId);
      const player = this.sim.players.find((p) => p.id === playerId);
      if (!player?.isHost) {
        return { ok: false, error: "Only the host can start the match." };
      }
    }
    if (this.sim.players.length < this.sim.config.minPlayers) {
      return {
        ok: false,
        error: `Need at least ${this.sim.config.minPlayers} players to start.`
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
  requestRematch(socketId) {
    const playerId = this.playerIdBySocket.get(socketId);
    const player = this.sim.players.find((p) => p.id === playerId);
    if (!player) return { ok: false, error: "Player not found." };
    if (this.sim.phase !== "finished") {
      return { ok: false, error: "Match is not finished yet." };
    }
    player.wantsRematch = true;
    const connectedHumans = this.sim.players.filter((p) => !p.isBot && p.connected);
    const readyHumans = connectedHumans.filter((p) => p.wantsRematch);
    if (connectedHumans.length > 0 && (readyHumans.length === connectedHumans.length || connectedHumans.length === 1 && player.isHost)) {
      return this.startMatch();
    }
    this.broadcastSnapshot(false);
    return { ok: true };
  }
  handleInput(socketId, input) {
    const playerId = this.playerIdBySocket.get(socketId);
    if (!playerId) return;
    if (this.sim.phase !== "playing") return;
    this.lastActivityAt = Date.now();
    this.sim.setPlayerInput(playerId, input);
  }
  startLoop() {
    this.stopLoop();
    const intervalMs = Math.round(1e3 / this.sim.config.tickRateHz);
    this.lastTickMs = Date.now();
    this.tickTimer = setInterval(() => {
      const nowMs = Date.now();
      const dtSec = (nowMs - this.lastTickMs) / 1e3;
      this.lastTickMs = nowMs;
      const { finishedNow } = this.sim.step(dtSec, nowMs);
      const { tileDeltas, events } = this.sim.drainDeltas();
      this.io.to(this.roomId).emit("game:tick", {
        serverTime: nowMs,
        phase: this.sim.phase,
        countdownRemainingSec: this.sim.countdownRemainingSec,
        timeRemainingMs: this.sim.timeRemainingMs,
        players: this.sim.players.map((p) => ({
          ...p,
          activeEffects: p.activeEffects.map((e) => ({ ...e }))
        })),
        powerUps: this.sim.powerUps.map((pu) => ({ ...pu })),
        tileDeltas,
        events
      });
      if (finishedNow) {
        this.stopLoop();
        const result = this.sim.getLastResult();
        if (result) {
          const dbMap = /* @__PURE__ */ new Map();
          this.authByPlayerId.forEach((rec) => {
            if (rec.dbPlayerId) dbMap.set(rec.playerId, rec.dbPlayerId);
          });
          this.onMatchFinished(result, dbMap);
          this.io.to(this.roomId).emit("game:finished", result);
        }
        this.broadcastSnapshot(true);
      }
    }, intervalMs);
  }
  stopLoop() {
    if (this.tickTimer) {
      clearInterval(this.tickTimer);
      this.tickTimer = null;
    }
  }
  cleanupDisconnectedInLobby(nowMs) {
    let changed = false;
    for (const [playerId, auth] of Array.from(this.authByPlayerId.entries())) {
      if (auth.disconnectedAt && nowMs - auth.disconnectedAt > RECONNECT_GRACE_MS) {
        this.authByPlayerId.delete(playerId);
        this.playerIdByToken.delete(auth.token);
        if (this.sim.phase === "lobby") {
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
  dispose() {
    this.stopLoop();
  }
};

// server/roomManager.ts
var CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
var MATCHMAKING_GATHER_SEC = 5;
var RoomManager = class {
  constructor(io) {
    this.roomsById = /* @__PURE__ */ new Map();
    this.roomIdByCode = /* @__PURE__ */ new Map();
    this.roomIdBySocket = /* @__PURE__ */ new Map();
    this.matchHistory = [];
    this.queue = [];
    this.queueCountdownSec = null;
    this.queueTimer = null;
    this.io = io;
    this.cleanupTimer = setInterval(() => this.cleanupStaleRooms(), 15e3);
  }
  generateRoomCode() {
    for (let attempt = 0; attempt < 50; attempt++) {
      let code = "";
      for (let i = 0; i < 6; i++) {
        code += CODE_CHARS[crypto3.randomInt(0, CODE_CHARS.length)];
      }
      if (!this.roomIdByCode.has(code)) return code;
    }
    return crypto3.randomBytes(3).toString("hex").toUpperCase();
  }
  createRoom(params) {
    this.leaveCurrentRoom(params.socket);
    this.leaveQueue(params.socket.id);
    const roomId = `room-${crypto3.randomBytes(6).toString("hex")}`;
    const roomCode = this.generateRoomCode();
    const room = new GameRoom({
      io: this.io,
      roomId,
      roomCode,
      mode: params.mode,
      config: {
        durationSec: params.durationSec ?? DEFAULT_GAME_CONFIG.durationSec,
        mapId: params.mapId ?? DEFAULT_GAME_CONFIG.mapId,
        maxPlayers: params.maxPlayers ?? DEFAULT_GAME_CONFIG.maxPlayers
      },
      onMatchFinished: (result, dbMap) => this.recordMatchResult(result, dbMap)
    });
    this.roomsById.set(roomId, room);
    this.roomIdByCode.set(roomCode, roomId);
    const added = room.addPlayer({
      socketId: params.socket.id,
      name: params.playerName,
      characterId: params.characterId,
      isHost: true,
      dbPlayerId: params.dbPlayerId ?? null
    });
    if (!added.ok) {
      this.destroyRoom(roomId);
      return { ok: false, error: added.error };
    }
    params.socket.join(roomId);
    this.roomIdBySocket.set(params.socket.id, roomId);
    return {
      ok: true,
      room: room.getSnapshot(true),
      playerId: added.player.id,
      playerToken: added.token
    };
  }
  joinRoomByCode(params) {
    const code = params.roomCode.toUpperCase();
    const roomId = this.roomIdByCode.get(code);
    if (!roomId) {
      return { ok: false, error: `Room "${code}" not found.` };
    }
    const room = this.roomsById.get(roomId);
    if (!room) {
      return { ok: false, error: `Room "${code}" is no longer available.` };
    }
    if (params.playerToken) {
      const recon = room.reconnectPlayer({
        socketId: params.socket.id,
        token: params.playerToken
      });
      if (recon.ok) {
        this.leaveQueue(params.socket.id);
        params.socket.join(roomId);
        this.roomIdBySocket.set(params.socket.id, roomId);
        return {
          ok: true,
          room: room.getSnapshot(true),
          playerId: recon.player.id,
          playerToken: params.playerToken
        };
      }
    }
    this.leaveCurrentRoom(params.socket);
    this.leaveQueue(params.socket.id);
    const added = room.addPlayer({
      socketId: params.socket.id,
      name: params.playerName,
      characterId: params.characterId,
      dbPlayerId: params.dbPlayerId ?? null
    });
    if (!added.ok) {
      return { ok: false, error: added.error };
    }
    params.socket.join(roomId);
    this.roomIdBySocket.set(params.socket.id, roomId);
    return {
      ok: true,
      room: room.getSnapshot(true),
      playerId: added.player.id,
      playerToken: added.token
    };
  }
  reconnectByToken(params) {
    const roomId = this.roomIdByCode.get(params.roomCode.toUpperCase());
    if (!roomId) return { ok: false, error: "Room expired." };
    const room = this.roomsById.get(roomId);
    if (!room) return { ok: false, error: "Room expired." };
    const recon = room.reconnectPlayer({
      socketId: params.socket.id,
      token: params.playerToken
    });
    if (!recon.ok) {
      return { ok: false, error: recon.error };
    }
    this.leaveQueue(params.socket.id);
    params.socket.join(roomId);
    this.roomIdBySocket.set(params.socket.id, roomId);
    return {
      ok: true,
      room: room.getSnapshot(true),
      playerId: recon.player.id,
      playerToken: params.playerToken
    };
  }
  getRoomForSocket(socketId) {
    const roomId = this.roomIdBySocket.get(socketId);
    if (!roomId) return null;
    return this.roomsById.get(roomId) ?? null;
  }
  leaveCurrentRoom(socket) {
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
  handleDisconnect(socketId) {
    this.leaveQueue(socketId);
    const roomId = this.roomIdBySocket.get(socketId);
    if (!roomId) return;
    this.roomIdBySocket.delete(socketId);
    const room = this.roomsById.get(roomId);
    if (room) {
      room.handleDisconnect(socketId);
    }
  }
  joinQueue(socket, playerName, characterId, meta) {
    this.leaveCurrentRoom(socket);
    this.leaveQueue(socket.id);
    this.queue.push({
      socketId: socket.id,
      playerName,
      characterId,
      joinedAt: Date.now(),
      dbPlayerId: meta?.dbPlayerId ?? null,
      rating: meta?.rating ?? 1e3
    });
    this.evaluateQueue();
    return { ok: true, queueSize: this.queue.length };
  }
  leaveQueue(socketId) {
    const idx = this.queue.findIndex((e) => e.socketId === socketId);
    if (idx !== -1) {
      this.queue.splice(idx, 1);
      this.io.to(socketId).emit("matchmaking:status", {
        inQueue: false,
        queueSize: this.queue.length,
        minPlayers: DEFAULT_GAME_CONFIG.minPlayers,
        countdownSec: null
      });
      this.evaluateQueue();
    }
  }
  evaluateQueue() {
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
        }, 1e3);
      }
    } else {
      this.stopQueueTimer();
      this.queueCountdownSec = null;
    }
    this.broadcastQueueStatus();
  }
  stopQueueTimer() {
    if (this.queueTimer) {
      clearInterval(this.queueTimer);
      this.queueTimer = null;
    }
    this.queueCountdownSec = null;
  }
  broadcastQueueStatus() {
    for (const entry of this.queue) {
      this.io.to(entry.socketId).emit("matchmaking:status", {
        inQueue: true,
        queueSize: this.queue.length,
        minPlayers: DEFAULT_GAME_CONFIG.minPlayers,
        countdownSec: this.queueCountdownSec
      });
    }
  }
  launchMatchedRoom() {
    this.queue.sort((a, b) => a.rating - b.rating);
    const batch = this.queue.splice(0, DEFAULT_GAME_CONFIG.maxPlayers);
    if (batch.length < DEFAULT_GAME_CONFIG.minPlayers) {
      this.queue.unshift(...batch);
      return;
    }
    const roomId = `room-${crypto3.randomBytes(6).toString("hex")}`;
    const roomCode = this.generateRoomCode();
    const room = new GameRoom({
      io: this.io,
      roomId,
      roomCode,
      mode: "public",
      config: {
        durationSec: 120,
        mapId: "classic_arena",
        maxPlayers: DEFAULT_GAME_CONFIG.maxPlayers
      },
      onMatchFinished: (result, dbMap) => this.recordMatchResult(result, dbMap)
    });
    this.roomsById.set(roomId, room);
    this.roomIdByCode.set(roomCode, roomId);
    const assignments = [];
    batch.forEach((entry, index) => {
      const sock = this.io.sockets.sockets.get(entry.socketId);
      if (!sock) return;
      const added = room.addPlayer({
        socketId: sock.id,
        name: entry.playerName,
        characterId: entry.characterId,
        isHost: index === 0,
        dbPlayerId: entry.dbPlayerId ?? null
      });
      if (added.ok) {
        sock.join(roomId);
        this.roomIdBySocket.set(sock.id, roomId);
        assignments.push({
          socketId: sock.id,
          playerId: added.player.id,
          playerToken: added.token
        });
      }
    });
    if (assignments.length < DEFAULT_GAME_CONFIG.minPlayers) {
      this.destroyRoom(roomId);
      return;
    }
    const snapshot = room.getSnapshot(true);
    for (const a of assignments) {
      this.io.to(a.socketId).emit("matchmaking:matched", {
        room: snapshot,
        playerId: a.playerId,
        playerToken: a.playerToken
      });
    }
    room.startMatch();
    this.broadcastQueueStatus();
  }
  recordMatchResult(result, dbPlayerIdBySocketPlayerId) {
    const compact = {
      ...result,
      roomCode: null,
      // history is public, so never leak codes
      finalTiles: []
    };
    this.matchHistory.unshift(compact);
    if (this.matchHistory.length > 50) {
      this.matchHistory.length = 50;
    }
    void recordFinishedMatch({ result, dbPlayerIdBySocketPlayerId }).catch((err) => {
      console.error("[Color Clash] Failed to persist online match:", err);
    });
  }
  listPublicRooms() {
    return Array.from(this.roomsById.values()).filter(
      (r) => r.mode === "public" && // never expose private codes
      r.sim.phase === "lobby" && r.getPlayerCount() < r.sim.config.maxPlayers
    ).slice(0, 20).map((r) => r.getPublicSummary());
  }
  getStats() {
    let activePlayers = 0;
    for (const room of this.roomsById.values()) {
      activePlayers += room.getHumanConnectedCount();
    }
    return {
      activeRooms: this.roomsById.size,
      activePlayers,
      queueSize: this.queue.length,
      recentMatches: this.matchHistory.slice(0, 15)
    };
  }
  destroyRoom(roomId) {
    const room = this.roomsById.get(roomId);
    if (!room) return;
    room.dispose();
    this.roomIdByCode.delete(room.roomCode);
    this.roomsById.delete(roomId);
  }
  cleanupStaleRooms() {
    const nowMs = Date.now();
    for (const [roomId, room] of Array.from(this.roomsById.entries())) {
      room.cleanupDisconnectedInLobby(nowMs);
      if (room.isEmpty(nowMs) && nowMs - room.lastActivityAt > 65e3) {
        this.destroyRoom(roomId);
      }
    }
  }
  dispose() {
    clearInterval(this.cleanupTimer);
    this.stopQueueTimer();
    for (const room of this.roomsById.values()) {
      room.dispose();
    }
  }
};

// server.ts
var __filename = fileURLToPath(import.meta.url);
var __dirname = path.dirname(__filename);
var PORT = Number(process.env.PORT || 3e3);
var isProduction = process.env.NODE_ENV === "production" || path.basename(__dirname) === "dist-server";
var ACK_ONLY_EVENTS = /* @__PURE__ */ new Set([
  "room:leave",
  "room:addBot",
  "room:start",
  "room:rematch",
  "matchmaking:leave"
]);
async function bootstrap() {
  const app = express();
  const server = http.createServer(app);
  app.set("trust proxy", 1);
  app.use(express.json({ limit: "64kb" }));
  app.use((_req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    next();
  });
  const io = new Server(server, {
    cors: {
      origin: true,
      credentials: true
    },
    pingInterval: 1e4,
    pingTimeout: 2e4,
    maxHttpBufferSize: 1e5
  });
  const roomManager = new RoomManager(io);
  async function resolveSocketPlayerIdentity(tokens) {
    if (tokens.firebaseIdToken) {
      try {
        const decoded = await adminAuth.verifyIdToken(tokens.firebaseIdToken);
        const found = await findPlayerByFirebaseUid(decoded.uid);
        if (found) return { dbPlayerId: found.id, rating: found.rating };
      } catch {
      }
    }
    if (tokens.guestToken) {
      const found = await findPlayerByGuestToken(tokens.guestToken);
      if (found) return { dbPlayerId: found.id, rating: found.rating };
    }
    return null;
  }
  io.on("connection", (socket) => {
    let lastInputAt = 0;
    socket.use((packet, next) => {
      const ackIndex = ACK_ONLY_EVENTS.has(String(packet[0])) ? 1 : 2;
      if (packet.length > ackIndex && typeof packet[ackIndex] !== "function") return;
      next();
    });
    socket.on("room:create", async (rawPayload, ack) => {
      const parsed = createRoomSchema.safeParse(rawPayload);
      if (!parsed.success) {
        return ack?.({ ok: false, error: parsed.error.issues[0]?.message ?? "Invalid request" });
      }
      const identity = await resolveSocketPlayerIdentity({
        firebaseIdToken: parsed.data.firebaseIdToken,
        guestToken: parsed.data.guestToken
      });
      const res = roomManager.createRoom({
        socket,
        mode: "private",
        playerName: parsed.data.playerName,
        characterId: parsed.data.characterId,
        durationSec: parsed.data.durationSec,
        mapId: parsed.data.mapId,
        maxPlayers: parsed.data.maxPlayers,
        dbPlayerId: identity?.dbPlayerId ?? null
      });
      ack?.(res);
    });
    socket.on("room:join", async (rawPayload, ack) => {
      const parsed = joinRoomSchema.safeParse(rawPayload);
      if (!parsed.success) {
        return ack?.({ ok: false, error: parsed.error.issues[0]?.message ?? "Invalid room code" });
      }
      const identity = await resolveSocketPlayerIdentity({
        firebaseIdToken: parsed.data.firebaseIdToken,
        guestToken: parsed.data.guestToken
      });
      const res = roomManager.joinRoomByCode({
        socket,
        roomCode: parsed.data.roomCode,
        playerName: parsed.data.playerName,
        characterId: parsed.data.characterId,
        playerToken: parsed.data.playerToken,
        dbPlayerId: identity?.dbPlayerId ?? null
      });
      ack?.(res);
    });
    socket.on("room:reconnect", (rawPayload, ack) => {
      const parsed = reconnectRoomSchema.safeParse(rawPayload);
      if (!parsed.success) {
        return ack?.({ ok: false, error: "Invalid reconnect token" });
      }
      const res = roomManager.reconnectByToken({
        socket,
        ...parsed.data
      });
      ack?.(res);
    });
    socket.on("room:leave", (ack) => {
      roomManager.leaveCurrentRoom(socket);
      ack?.({ ok: true });
    });
    socket.on("room:updateConfig", (rawPayload, ack) => {
      const parsed = updateConfigSchema.safeParse(rawPayload);
      if (!parsed.success) {
        return ack?.({ ok: false, error: "Invalid match settings" });
      }
      const room = roomManager.getRoomForSocket(socket.id);
      if (!room) return ack?.({ ok: false, error: "Not in a room" });
      ack?.(room.updateConfig(socket.id, parsed.data));
    });
    socket.on("room:selectCharacter", (rawPayload, ack) => {
      const parsed = selectCharacterSchema.safeParse(rawPayload);
      if (!parsed.success) {
        return ack?.({ ok: false, error: "Invalid character selection" });
      }
      const room = roomManager.getRoomForSocket(socket.id);
      if (!room) return ack?.({ ok: false, error: "Not in a room" });
      ack?.(room.selectCharacter(socket.id, parsed.data.characterId));
    });
    socket.on("room:addBot", (ack) => {
      const room = roomManager.getRoomForSocket(socket.id);
      if (!room) return ack?.({ ok: false, error: "Not in a room" });
      ack?.(room.addBot(socket.id));
    });
    socket.on("room:removeBot", (rawPayload, ack) => {
      const parsed = removeBotSchema.safeParse(rawPayload);
      if (!parsed.success) return ack?.({ ok: false, error: "Invalid bot id" });
      const room = roomManager.getRoomForSocket(socket.id);
      if (!room) return ack?.({ ok: false, error: "Not in a room" });
      ack?.(room.removeBot(socket.id, parsed.data.botId));
    });
    socket.on("room:start", (ack) => {
      const room = roomManager.getRoomForSocket(socket.id);
      if (!room) return ack?.({ ok: false, error: "Not in a room" });
      ack?.(room.startMatch(socket.id));
    });
    socket.on("room:rematch", (ack) => {
      const room = roomManager.getRoomForSocket(socket.id);
      if (!room) return ack?.({ ok: false, error: "Not in a room" });
      ack?.(room.requestRematch(socket.id));
    });
    socket.on("matchmaking:join", async (rawPayload, ack) => {
      const parsed = matchmakingJoinSchema.safeParse(rawPayload);
      if (!parsed.success) {
        return ack?.({ ok: false, error: parsed.error.issues[0]?.message ?? "Invalid profile" });
      }
      const identity = await resolveSocketPlayerIdentity({
        firebaseIdToken: parsed.data.firebaseIdToken,
        guestToken: parsed.data.guestToken
      });
      const res = roomManager.joinQueue(socket, parsed.data.playerName, parsed.data.characterId, {
        dbPlayerId: identity?.dbPlayerId ?? null,
        rating: identity?.rating ?? 1e3
      });
      ack?.(res);
    });
    socket.on("matchmaking:leave", (ack) => {
      roomManager.leaveQueue(socket.id);
      ack?.({ ok: true });
    });
    socket.on("game:input", (rawPayload) => {
      const now = Date.now();
      const isAction = Boolean(
        rawPayload && typeof rawPayload === "object" && "usePowerUp" in rawPayload && rawPayload.usePowerUp
      );
      if (!isAction && now - lastInputAt < 14) return;
      lastInputAt = now;
      const parsed = playerInputSchema.safeParse(rawPayload);
      if (!parsed.success) return;
      const room = roomManager.getRoomForSocket(socket.id);
      if (!room) return;
      room.handleInput(socket.id, parsed.data);
    });
    socket.on("net:ping", (clientSentAt, ack) => {
      if (typeof clientSentAt === "number" && typeof ack === "function") {
        ack(clientSentAt, Date.now());
      }
    });
    socket.on("disconnect", () => {
      roomManager.handleDisconnect(socket.id);
    });
  });
  app.get("/api/health", (_req, res) => {
    const stats = roomManager.getStats();
    res.json({
      ok: true,
      service: "color-clash-server",
      activeRooms: stats.activeRooms,
      activePlayers: stats.activePlayers,
      queueSize: stats.queueSize,
      persistence: "postgresql"
    });
  });
  app.get("/api/config", (_req, res) => {
    res.json({
      gameConfig: DEFAULT_GAME_CONFIG,
      maps: MAP_PRESETS,
      powerUps: POWERUP_CONFIGS
    });
  });
  app.get("/api/rooms", (_req, res) => {
    res.json({
      rooms: roomManager.listPublicRooms(),
      stats: {
        activeRooms: roomManager.getStats().activeRooms,
        activePlayers: roomManager.getStats().activePlayers,
        queueSize: roomManager.getStats().queueSize
      }
    });
  });
  app.get("/api/matches", (_req, res) => {
    const stats = roomManager.getStats();
    res.json({ matches: stats.recentMatches });
  });
  app.post("/api/account/guest", async (req, res) => {
    const parsed = guestAuthSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Invalid request" });
      return;
    }
    try {
      const { player, guestToken, created } = await getOrCreateGuestPlayer(parsed.data);
      const details = await getPlayerDetails(player.id);
      res.json({ ...details, guestToken, created });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unable to load guest profile";
      res.status(500).json({ error: message });
    }
  });
  app.post("/api/account/sync", requireAuth, async (req, res) => {
    const parsed = firebaseSyncSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid sync payload" });
      return;
    }
    try {
      const player = await getOrCreateFirebasePlayer({
        uid: req.user.uid,
        email: req.user.email ?? "",
        displayName: typeof req.user.name === "string" ? req.user.name : void 0,
        characterId: parsed.data.characterId,
        guestTokenToUpgrade: parsed.data.guestTokenToUpgrade
      });
      const details = await getPlayerDetails(player.id);
      res.json(details);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unable to sync account";
      res.status(500).json({ error: message });
    }
  });
  app.get("/api/account/me", optionalAuth, async (req, res) => {
    try {
      let player = req.user ? await findPlayerByFirebaseUid(req.user.uid) : null;
      if (!player && req.guestToken) {
        player = await findPlayerByGuestToken(req.guestToken);
      }
      if (!player) {
        res.status(404).json({ error: "No player profile found" });
        return;
      }
      const details = await getPlayerDetails(player.id);
      res.json(details);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unable to load account";
      res.status(500).json({ error: message });
    }
  });
  app.patch("/api/account/profile", optionalAuth, async (req, res) => {
    const parsed = profileUpdateSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Invalid profile update" });
      return;
    }
    try {
      let player = req.user ? await findPlayerByFirebaseUid(req.user.uid) : null;
      if (!player && req.guestToken) {
        player = await findPlayerByGuestToken(req.guestToken);
      }
      if (!player) {
        res.status(401).json({ error: "Sign in or initialize a guest profile first" });
        return;
      }
      await updatePlayerIdentity({
        playerId: player.id,
        displayName: parsed.data.displayName,
        characterId: parsed.data.characterId
      });
      const details = await getPlayerDetails(player.id);
      res.json(details);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unable to update profile";
      res.status(500).json({ error: message });
    }
  });
  app.post("/api/matches/practice", optionalAuth, async (req, res) => {
    const parsed = recordPracticeSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid match summary" });
      return;
    }
    try {
      let player = req.user ? await findPlayerByFirebaseUid(req.user.uid) : null;
      if (!player && req.guestToken) {
        player = await findPlayerByGuestToken(req.guestToken);
      }
      if (!player) {
        res.status(401).json({ error: "Player identity required to record stats" });
        return;
      }
      const data = parsed.data;
      const sorted = [...data.entries].sort((a, b) => a.rank - b.rank);
      const winner = data.isDraw ? null : sorted[0];
      const dbMap = /* @__PURE__ */ new Map();
      dbMap.set(data.localPlayerId, player.id);
      const rewards = await recordFinishedMatch({
        result: {
          matchId: data.matchId,
          roomCode: null,
          mode: "practice",
          mapId: data.mapId,
          durationSec: data.durationSec,
          totalPaintableTiles: data.totalPaintableTiles,
          finishedAt: (/* @__PURE__ */ new Date()).toISOString(),
          winnerId: winner?.playerId ?? null,
          isDraw: data.isDraw,
          entries: sorted.map((e, idx) => ({
            ...e,
            slotIndex: idx,
            color: "#000000"
          })),
          finalTiles: [],
          cols: 30,
          rows: 30
        },
        dbPlayerIdBySocketPlayerId: dbMap
      });
      const details = await getPlayerDetails(player.id);
      res.json({
        reward: rewards.get(data.localPlayerId) ?? null,
        ...details
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unable to save match result";
      res.status(500).json({ error: message });
    }
  });
  app.get("/api/leaderboard", async (req, res) => {
    try {
      const rawLimit = Number(req.query.limit ?? 25);
      const limit = Number.isFinite(rawLimit) ? Math.min(50, Math.max(5, Math.floor(rawLimit))) : 25;
      const entries = await getGlobalLeaderboard(limit);
      res.json({ entries });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unable to load leaderboard";
      res.status(500).json({ error: message });
    }
  });
  if (!isProduction) {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false
      },
      appType: "spa"
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, "../dist");
    app.use(express.static(distDir));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distDir, "index.html"));
    });
  }
  server.listen(PORT, "0.0.0.0", () => {
    console.log(`[Color Clash] Server listening on http://localhost:${PORT}`);
  });
  const shutdown = () => {
    roomManager.dispose();
    server.close(() => process.exit(0));
  };
  process.on("SIGTERM", shutdown);
  process.on("SIGINT", shutdown);
}
bootstrap().catch((err) => {
  console.error("[Color Clash] Failed to start server:", err);
  process.exit(1);
});
