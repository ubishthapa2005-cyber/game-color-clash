import crypto from 'node:crypto';
import { and, desc, eq } from 'drizzle-orm';
import {
  ACHIEVEMENTS,
  type DailyChallengeStatus,
  type LeaderboardEntry,
  type MatchHistoryItem,
  type PlayerAccountSummary,
  getDailyChallengesForDate,
  getLevelFromXp,
  getRankTier,
  getTodayUtcKey,
} from '../shared/progression.ts';
import type { MatchResult } from '../shared/types.ts';
import { db } from './index.ts';
import {
  dailyChallengeProgress,
  matchParticipants,
  matches,
  playerAchievements,
  players,
  type DbPlayer,
} from './schema.ts';

function hashGuestToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

export function generateGuestToken(): string {
  return crypto.randomBytes(24).toString('hex');
}

export function toAccountSummary(p: DbPlayer): PlayerAccountSummary {
  const winRatePct =
    p.matchesPlayed > 0 ? Math.round((p.wins / p.matchesPlayed) * 1000) / 10 : 0;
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
    nextLevelXp: lvl.nextLevelXp,
  };
}

export async function getOrCreateFirebasePlayer(params: {
  uid: string;
  email: string;
  displayName?: string;
  characterId?: string;
  guestTokenToUpgrade?: string;
}): Promise<DbPlayer> {
  try {
    const existing = await db
      .select()
      .from(players)
      .where(eq(players.firebaseUid, params.uid))
      .limit(1);

    if (existing[0]) {
      if (params.email && existing[0].email !== params.email) {
        const updated = await db
          .update(players)
          .set({ email: params.email, updatedAt: new Date() })
          .where(eq(players.id, existing[0].id))
          .returning();
        return updated[0];
      }
      return existing[0];
    }

    // If the user played as a guest first, seamlessly upgrade that guest row to keep all stats!
    if (params.guestTokenToUpgrade) {
      const hash = hashGuestToken(params.guestTokenToUpgrade);
      const guestRows = await db
        .select()
        .from(players)
        .where(and(eq(players.guestKeyHash, hash), eq(players.isGuest, true)))
        .limit(1);
      if (guestRows[0]) {
        const upgraded = await db
          .update(players)
          .set({
            firebaseUid: params.uid,
            email: params.email,
            isGuest: false,
            guestKeyHash: null,
            displayName: guestRows[0].displayName || params.displayName || 'Player',
            updatedAt: new Date(),
          })
          .where(eq(players.id, guestRows[0].id))
          .returning();
        return upgraded[0];
      }
    }

    const safeName =
      (params.displayName || params.email.split('@')[0] || 'Player')
        .replace(/[<>]/g, '')
        .trim()
        .slice(0, 16) || 'Player';

    const inserted = await db
      .insert(players)
      .values({
        firebaseUid: params.uid,
        email: params.email,
        isGuest: false,
        displayName: safeName,
        characterId: params.characterId || 'coral',
      })
      .onConflictDoUpdate({
        target: players.firebaseUid,
        set: { email: params.email, updatedAt: new Date() },
      })
      .returning();
    return inserted[0];
  } catch (error) {
    console.error('Database firebase player upsert failed:', error);
    throw new Error('Failed to load player account. Please try again.', { cause: error });
  }
}

export async function getOrCreateGuestPlayer(params: {
  guestToken?: string;
  displayName?: string;
  characterId?: string;
}): Promise<{ player: DbPlayer; guestToken: string; created: boolean }> {
  try {
    if (params.guestToken) {
      const hash = hashGuestToken(params.guestToken);
      const existing = await db
        .select()
        .from(players)
        .where(and(eq(players.guestKeyHash, hash), eq(players.isGuest, true)))
        .limit(1);
      if (existing[0]) {
        return { player: existing[0], guestToken: params.guestToken, created: false };
      }
    }

    const newToken = generateGuestToken();
    const hash = hashGuestToken(newToken);
    const safeName =
      (params.displayName || `Painter${Math.floor(10 + Math.random() * 89)}`)
        .replace(/[<>]/g, '')
        .trim()
        .slice(0, 16) || 'Painter';

    const inserted = await db
      .insert(players)
      .values({
        isGuest: true,
        guestKeyHash: hash,
        displayName: safeName,
        characterId: params.characterId || 'coral',
      })
      .returning();

    return { player: inserted[0], guestToken: newToken, created: true };
  } catch (error) {
    console.error('Database guest player upsert failed:', error);
    throw new Error('Failed to initialize guest account. Please try again.', { cause: error });
  }
}

export async function findPlayerByGuestToken(rawToken: string): Promise<DbPlayer | null> {
  try {
    const hash = hashGuestToken(rawToken);
    const rows = await db
      .select()
      .from(players)
      .where(and(eq(players.guestKeyHash, hash), eq(players.isGuest, true)))
      .limit(1);
    return rows[0] ?? null;
  } catch (error) {
    console.error('Database guest lookup failed:', error);
    return null;
  }
}

export async function findPlayerByFirebaseUid(uid: string): Promise<DbPlayer | null> {
  try {
    const rows = await db
      .select()
      .from(players)
      .where(eq(players.firebaseUid, uid))
      .limit(1);
    return rows[0] ?? null;
  } catch (error) {
    console.error('Database firebase lookup failed:', error);
    return null;
  }
}

export async function updatePlayerIdentity(params: {
  playerId: number;
  displayName?: string;
  characterId?: string;
}): Promise<DbPlayer> {
  try {
    const updates: Partial<DbPlayer> = { updatedAt: new Date() };
    if (params.displayName !== undefined) {
      updates.displayName = params.displayName.replace(/[<>]/g, '').trim().slice(0, 16) || 'Player';
    }
    if (params.characterId !== undefined) {
      updates.characterId = params.characterId;
    }
    const updated = await db
      .update(players)
      .set(updates)
      .where(eq(players.id, params.playerId))
      .returning();
    if (!updated[0]) {
      throw new Error('Player not found.');
    }
    return updated[0];
  } catch (error) {
    console.error('Database player update failed:', error);
    throw new Error('Failed to update player profile.', { cause: error });
  }
}

export async function getPlayerDetails(playerId: number): Promise<{
  account: PlayerAccountSummary;
  unlockedAchievements: string[];
  dailyChallenges: DailyChallengeStatus[];
  recentMatches: MatchHistoryItem[];
}> {
  try {
    const playerRows = await db
      .select()
      .from(players)
      .where(eq(players.id, playerId))
      .limit(1);
    const player = playerRows[0];
    if (!player) throw new Error('Player not found.');

    const [achRows, dailyRows, historyRows] = await Promise.all([
      db
        .select({ achievementId: playerAchievements.achievementId })
        .from(playerAchievements)
        .where(eq(playerAchievements.playerId, playerId)),
      db
        .select()
        .from(dailyChallengeProgress)
        .where(
          and(
            eq(dailyChallengeProgress.playerId, playerId),
            eq(dailyChallengeProgress.challengeDate, getTodayUtcKey())
          )
        ),
      db
        .select({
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
          finishedAt: matches.finishedAt,
        })
        .from(matchParticipants)
        .innerJoin(matches, eq(matchParticipants.matchId, matches.id))
        .where(eq(matchParticipants.playerId, playerId))
        .orderBy(desc(matches.finishedAt))
        .limit(15),
    ]);

    const todayDefs = getDailyChallengesForDate(getTodayUtcKey());
    const progressById = new Map(dailyRows.map((r) => [r.challengeId, r]));
    const dailyChallenges: DailyChallengeStatus[] = todayDefs.map((def) => {
      const row = progressById.get(def.id);
      return {
        challengeId: def.id,
        title: def.title,
        description: def.description,
        progress: Math.min(def.target, row?.progress ?? 0),
        target: def.target,
        xpReward: def.xpReward,
        completed: Boolean(row?.completedAt),
      };
    });

    const recentMatches: MatchHistoryItem[] = historyRows.map((h) => ({
      ...h,
      territoryPct: Math.round(h.territoryPct * 10) / 10,
      finishedAt: h.finishedAt.toISOString(),
    }));

    return {
      account: toAccountSummary(player),
      unlockedAchievements: achRows.map((a) => a.achievementId),
      dailyChallenges,
      recentMatches,
    };
  } catch (error) {
    console.error('Database fetch player details failed:', error);
    throw new Error('Failed to load player profile details.', { cause: error });
  }
}

export async function getGlobalLeaderboard(limit = 25): Promise<LeaderboardEntry[]> {
  try {
    const safeLimit = Math.max(1, Math.min(100, limit));
    const rows = await db
      .select()
      .from(players)
      .orderBy(desc(players.rating), desc(players.wins), desc(players.totalTilesCaptured))
      .limit(safeLimit);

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
      winRatePct:
        p.matchesPlayed > 0 ? Math.round((p.wins / p.matchesPlayed) * 1000) / 10 : 0,
      bestTerritoryPct: Math.round(p.bestTerritoryPct * 10) / 10,
      totalTilesCaptured: p.totalTilesCaptured,
    }));
  } catch (error) {
    console.error('Database leaderboard query failed:', error);
    throw new Error('Failed to load leaderboard.', { cause: error });
  }
}

export interface PersistedMatchReward {
  ratingDelta: number;
  xpEarned: number;
  newlyUnlockedAchievements: string[];
  completedDailyChallenges: string[];
}

/**
 * Authoritatively records a finished match, updates ratings/stats/streaks,
 * advances daily challenges, and awards newly unlocked achievements.
 */
export async function recordFinishedMatch(params: {
  result: MatchResult;
  dbPlayerIdBySocketPlayerId: Map<string, number>;
}): Promise<Map<string, PersistedMatchReward>> {
  const rewards = new Map<string, PersistedMatchReward>();
  const { result, dbPlayerIdBySocketPlayerId } = params;

  try {
    // Avoid duplicate writes if matchUid already recorded
    const existingMatch = await db
      .select({ id: matches.id })
      .from(matches)
      .where(eq(matches.matchUid, result.matchId))
      .limit(1);
    if (existingMatch[0]) return rewards;

    const winnerEntry = result.entries.find((e) => e.playerId === result.winnerId);
    const winnerDbId = winnerEntry
      ? (dbPlayerIdBySocketPlayerId.get(winnerEntry.playerId) ?? null)
      : null;

    const [insertedMatch] = await db
      .insert(matches)
      .values({
        matchUid: result.matchId,
        roomCode: result.roomCode,
        mode: result.mode,
        mapId: result.mapId,
        durationSec: result.durationSec,
        totalPaintableTiles: result.totalPaintableTiles,
        isDraw: result.isDraw,
        winnerName: result.isDraw ? null : (winnerEntry?.name ?? null),
        winnerPlayerId: result.isDraw ? null : winnerDbId,
        playerCount: result.entries.length,
        finishedAt: new Date(result.finishedAt),
      })
      .returning();

    const todayKey = getTodayUtcKey();
    const todayDefs = getDailyChallengesForDate(todayKey);

    for (const entry of result.entries) {
      const dbPlayerId = entry.isBot ? null : (dbPlayerIdBySocketPlayerId.get(entry.playerId) ?? null);
      const outcome: 'win' | 'loss' | 'draw' = result.isDraw
        ? 'draw'
        : entry.playerId === result.winnerId
        ? 'win'
        : 'loss';

      let ratingDelta = 0;
      let xpEarned = 0;
      const newlyUnlockedAchievements: string[] = [];
      const completedDailyChallenges: string[] = [];

      if (dbPlayerId !== null) {
        const playerRows = await db
          .select()
          .from(players)
          .where(eq(players.id, dbPlayerId))
          .limit(1);
        const current = playerRows[0];

        if (current) {
          // Only adjust competitive rating in real multiplayer matches (public or private with 2+ humans)
          const humanCount = result.entries.filter((e) => !e.isBot).length;
          if (result.mode !== 'practice' && humanCount >= 2) {
            if (outcome === 'win') ratingDelta = 24 + Math.min(12, humanCount * 2);
            else if (outcome === 'draw') ratingDelta = 0;
            else if (entry.rank === 2 && humanCount >= 4) ratingDelta = 8;
            else ratingDelta = -Math.min(18, Math.max(6, entry.rank * 4));
          }

          xpEarned =
            35 +
            Math.round(entry.tilesCaptured * 0.4) +
            (outcome === 'win' ? 60 : outcome === 'draw' ? 25 : 10);

          const nextMatchesPlayed = current.matchesPlayed + 1;
          const nextWins = current.wins + (outcome === 'win' ? 1 : 0);
          const nextLosses = current.losses + (outcome === 'loss' ? 1 : 0);
          const nextDraws = current.draws + (outcome === 'draw' ? 1 : 0);
          const nextStreak = outcome === 'win' ? current.currentStreak + 1 : 0;
          const nextBestStreak = Math.max(current.bestStreak, nextStreak);
          const nextTilesCaptured = current.totalTilesCaptured + entry.tilesCaptured;
          const nextTilesStolen = current.totalTilesStolen + entry.tilesStolen;
          const nextPowerUps = current.totalPowerUpsUsed + entry.powerUpsUsed;
          const nextBestPct = Math.max(current.bestTerritoryPct, entry.territoryPct);
          const nextRating = Math.max(100, current.rating + ratingDelta);

          // Check achievements
          const existingAch = await db
            .select({ achievementId: playerAchievements.achievementId })
            .from(playerAchievements)
            .where(eq(playerAchievements.playerId, dbPlayerId));
          const alreadyHas = new Set(existingAch.map((a) => a.achievementId));

          const qualifies = (id: string): boolean => {
            switch (id) {
              case 'first_splash':
                return nextMatchesPlayed >= 1;
              case 'first_victory':
                return nextWins >= 1;
              case 'paint_thief':
                return entry.tilesStolen >= 25;
              case 'power_play':
                return entry.powerUpsUsed >= 3;
              case 'dominant_coat':
                return entry.territoryPct >= 40;
              case 'hot_streak':
                return nextStreak >= 3;
              case 'veteran_painter':
                return nextMatchesPlayed >= 10;
              case 'master_painter':
                return nextTilesCaptured >= 2500;
              default:
                return false;
            }
          };

          for (const ach of ACHIEVEMENTS) {
            if (!alreadyHas.has(ach.id) && qualifies(ach.id)) {
              await db
                .insert(playerAchievements)
                .values({ playerId: dbPlayerId, achievementId: ach.id })
                .onConflictDoNothing();
              newlyUnlockedAchievements.push(ach.id);
              xpEarned += ach.xpReward;
            }
          }

          // Advance today's daily challenges
          for (const def of todayDefs) {
            let delta = 0;
            if (def.metric === 'tilesCaptured') delta = entry.tilesCaptured;
            else if (def.metric === 'tilesStolen') delta = entry.tilesStolen;
            else if (def.metric === 'powerUpsUsed') delta = entry.powerUpsUsed;
            else if (def.metric === 'matchesPlayed') delta = 1;
            else if (def.metric === 'wins') delta = outcome === 'win' ? 1 : 0;

            if (delta <= 0) continue;

            const existingProg = await db
              .select()
              .from(dailyChallengeProgress)
              .where(
                and(
                  eq(dailyChallengeProgress.playerId, dbPlayerId),
                  eq(dailyChallengeProgress.challengeDate, todayKey),
                  eq(dailyChallengeProgress.challengeId, def.id)
                )
              )
              .limit(1);

            const prevProgress = existingProg[0]?.progress ?? 0;
            const wasDone = Boolean(existingProg[0]?.completedAt);
            const nextProgress = Math.min(def.target, prevProgress + delta);
            const nowDone = wasDone || nextProgress >= def.target;

            if (existingProg[0]) {
              await db
                .update(dailyChallengeProgress)
                .set({
                  progress: nextProgress,
                  completedAt: wasDone
                    ? existingProg[0].completedAt
                    : nowDone
                    ? new Date()
                    : null,
                })
                .where(eq(dailyChallengeProgress.id, existingProg[0].id));
            } else {
              await db
                .insert(dailyChallengeProgress)
                .values({
                  playerId: dbPlayerId,
                  challengeDate: todayKey,
                  challengeId: def.id,
                  progress: nextProgress,
                  target: def.target,
                  completedAt: nowDone ? new Date() : null,
                })
                .onConflictDoNothing();
            }

            if (!wasDone && nowDone) {
              completedDailyChallenges.push(def.id);
              xpEarned += def.xpReward;
            }
          }

          await db
            .update(players)
            .set({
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
              updatedAt: new Date(),
            })
            .where(eq(players.id, dbPlayerId));

          rewards.set(entry.playerId, {
            ratingDelta,
            xpEarned,
            newlyUnlockedAchievements,
            completedDailyChallenges,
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
        outcome,
      });
    }

    return rewards;
  } catch (error) {
    console.error('Database failed to record match result:', error);
    return rewards;
  }
}
