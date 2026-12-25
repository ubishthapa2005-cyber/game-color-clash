import {
  boolean,
  integer,
  pgTable,
  real,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

export const players = pgTable('players', {
  id: serial('id').primaryKey(),
  firebaseUid: text('firebase_uid').unique(),
  email: text('email'),
  isGuest: boolean('is_guest').notNull().default(true),
  /** SHA-256 hash of opaque guest identity token (never store raw tokens) */
  guestKeyHash: text('guest_key_hash').unique(),
  displayName: text('display_name').notNull(),
  characterId: text('character_id').notNull().default('coral'),
  matchesPlayed: integer('matches_played').notNull().default(0),
  wins: integer('wins').notNull().default(0),
  losses: integer('losses').notNull().default(0),
  draws: integer('draws').notNull().default(0),
  totalTilesCaptured: integer('total_tiles_captured').notNull().default(0),
  totalTilesStolen: integer('total_tiles_stolen').notNull().default(0),
  totalPowerUpsUsed: integer('total_power_ups_used').notNull().default(0),
  bestTerritoryPct: real('best_territory_pct').notNull().default(0),
  rating: integer('rating').notNull().default(1000),
  currentStreak: integer('current_streak').notNull().default(0),
  bestStreak: integer('best_streak').notNull().default(0),
  xp: integer('xp').notNull().default(0),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const matches = pgTable('matches', {
  id: serial('id').primaryKey(),
  matchUid: text('match_uid').notNull().unique(),
  roomCode: text('room_code'),
  mode: text('mode').notNull(), // 'public' | 'private' | 'practice'
  mapId: text('map_id').notNull(),
  durationSec: integer('duration_sec').notNull(),
  totalPaintableTiles: integer('total_paintable_tiles').notNull(),
  isDraw: boolean('is_draw').notNull().default(false),
  winnerName: text('winner_name'),
  winnerPlayerId: integer('winner_player_id').references(() => players.id, {
    onDelete: 'set null',
  }),
  playerCount: integer('player_count').notNull(),
  finishedAt: timestamp('finished_at').defaultNow().notNull(),
});

export const matchParticipants = pgTable('match_participants', {
  id: serial('id').primaryKey(),
  matchId: integer('match_id')
    .notNull()
    .references(() => matches.id, { onDelete: 'cascade' }),
  playerId: integer('player_id').references(() => players.id, {
    onDelete: 'set null',
  }),
  nameSnapshot: text('name_snapshot').notNull(),
  characterId: text('character_id').notNull(),
  isBot: boolean('is_bot').notNull().default(false),
  rank: integer('rank').notNull(),
  tilesOwned: integer('tiles_owned').notNull(),
  territoryPct: real('territory_pct').notNull(),
  tilesCaptured: integer('tiles_captured').notNull(),
  tilesStolen: integer('tiles_stolen').notNull(),
  powerUpsUsed: integer('power_ups_used').notNull(),
  ratingDelta: integer('rating_delta').notNull().default(0),
  outcome: text('outcome').notNull(), // 'win' | 'loss' | 'draw'
});

export const playerAchievements = pgTable(
  'player_achievements',
  {
    id: serial('id').primaryKey(),
    playerId: integer('player_id')
      .notNull()
      .references(() => players.id, { onDelete: 'cascade' }),
    achievementId: text('achievement_id').notNull(),
    unlockedAt: timestamp('unlocked_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('player_achievements_unique_idx').on(table.playerId, table.achievementId)]
);

export const dailyChallengeProgress = pgTable(
  'daily_challenge_progress',
  {
    id: serial('id').primaryKey(),
    playerId: integer('player_id')
      .notNull()
      .references(() => players.id, { onDelete: 'cascade' }),
    challengeDate: text('challenge_date').notNull(), // YYYY-MM-DD (UTC)
    challengeId: text('challenge_id').notNull(),
    progress: integer('progress').notNull().default(0),
    target: integer('target').notNull(),
    completedAt: timestamp('completed_at'),
  },
  (table) => [
    uniqueIndex('daily_challenge_unique_idx').on(
      table.playerId,
      table.challengeDate,
      table.challengeId
    ),
  ]
);

export type DbPlayer = typeof players.$inferSelect;
export type DbMatch = typeof matches.$inferSelect;
export type DbMatchParticipant = typeof matchParticipants.$inferSelect;
