/**
 * Competitive ranking tiers, XP levels, achievements, and daily challenges.
 * Shared across server calculation and React profile/leaderboard views.
 */

export interface RankTier {
  id: 'bronze' | 'silver' | 'gold' | 'platinum' | 'diamond' | 'master';
  label: string;
  color: string;
  minRating: number;
}

export const RANK_TIERS: RankTier[] = [
  { id: 'master', label: 'Master', color: '#F43F5E', minRating: 1650 },
  { id: 'diamond', label: 'Diamond', color: '#38BDF8', minRating: 1450 },
  { id: 'platinum', label: 'Platinum', color: '#2DD4BF', minRating: 1280 },
  { id: 'gold', label: 'Gold', color: '#F59E0B', minRating: 1140 },
  { id: 'silver', label: 'Silver', color: '#CBD5E1', minRating: 1030 },
  { id: 'bronze', label: 'Bronze', color: '#D97706', minRating: 0 },
];

export function getRankTier(rating: number): RankTier {
  for (const tier of RANK_TIERS) {
    if (rating >= tier.minRating) return tier;
  }
  return RANK_TIERS[RANK_TIERS.length - 1];
}

export function getLevelFromXp(xp: number): {
  level: number;
  currentXp: number;
  nextLevelXp: number;
} {
  const perLevel = 250;
  const level = Math.floor(Math.max(0, xp) / perLevel) + 1;
  return {
    level,
    currentXp: Math.max(0, xp) % perLevel,
    nextLevelXp: perLevel,
  };
}

export interface AchievementDef {
  id: string;
  title: string;
  description: string;
  xpReward: number;
  accent: string;
}

export const ACHIEVEMENTS: AchievementDef[] = [
  {
    id: 'first_splash',
    title: 'First Splash',
    description: 'Complete your first Color Clash match',
    xpReward: 75,
    accent: '#0EA5E9',
  },
  {
    id: 'first_victory',
    title: 'Crown Claimer',
    description: 'Win your first match',
    xpReward: 120,
    accent: '#F59E0B',
  },
  {
    id: 'paint_thief',
    title: 'Turf Thief',
    description: 'Steal 25 or more opponent tiles in one match',
    xpReward: 110,
    accent: '#8B5CF6',
  },
  {
    id: 'power_play',
    title: 'Power Player',
    description: 'Activate 3 or more power-ups in a single match',
    xpReward: 90,
    accent: '#EF4444',
  },
  {
    id: 'dominant_coat',
    title: 'Dominant Coat',
    description: 'Finish a match owning 40% or more of the arena',
    xpReward: 150,
    accent: '#22C55E',
  },
  {
    id: 'hot_streak',
    title: 'Hot Streak',
    description: 'Win 3 matches in a row',
    xpReward: 180,
    accent: '#F97316',
  },
  {
    id: 'veteran_painter',
    title: 'Arena Veteran',
    description: 'Play 10 total matches',
    xpReward: 160,
    accent: '#14B8A6',
  },
  {
    id: 'master_painter',
    title: 'Color Master',
    description: 'Paint 2,500 lifetime tiles',
    xpReward: 250,
    accent: '#EC4899',
  },
];

export interface DailyChallengeDef {
  id: string;
  title: string;
  description: string;
  target: number;
  xpReward: number;
  metric: 'tilesCaptured' | 'tilesStolen' | 'powerUpsUsed' | 'matchesPlayed' | 'wins';
}

const DAILY_POOL: DailyChallengeDef[] = [
  {
    id: 'paint_150',
    title: 'Brush Sprinter',
    description: 'Capture 150 tiles across matches today',
    target: 150,
    xpReward: 120,
    metric: 'tilesCaptured',
  },
  {
    id: 'steal_35',
    title: 'Border Bandit',
    description: 'Steal 35 opponent tiles today',
    target: 35,
    xpReward: 140,
    metric: 'tilesStolen',
  },
  {
    id: 'powerups_4',
    title: 'Power Collector',
    description: 'Activate 4 power-ups today',
    target: 4,
    xpReward: 100,
    metric: 'powerUpsUsed',
  },
  {
    id: 'play_2',
    title: 'Arena Regular',
    description: 'Complete 2 matches today',
    target: 2,
    xpReward: 110,
    metric: 'matchesPlayed',
  },
  {
    id: 'win_1',
    title: 'Daily Champion',
    description: 'Win 1 match today',
    target: 1,
    xpReward: 150,
    metric: 'wins',
  },
];

export function getTodayUtcKey(): string {
  return new Date().toISOString().slice(0, 10);
}

/**
 * Picks 3 deterministic daily challenges for a given YYYY-MM-DD UTC date.
 */
export function getDailyChallengesForDate(dateKey: string): DailyChallengeDef[] {
  let hash = 0;
  for (let i = 0; i < dateKey.length; i++) {
    hash = (hash * 31 + dateKey.charCodeAt(i)) >>> 0;
  }
  const start = hash % DAILY_POOL.length;
  return [
    DAILY_POOL[start % DAILY_POOL.length],
    DAILY_POOL[(start + 1) % DAILY_POOL.length],
    DAILY_POOL[(start + 3) % DAILY_POOL.length],
  ];
}

export interface PlayerAccountSummary {
  id: number;
  displayName: string;
  characterId: string;
  isGuest: boolean;
  email: string | null;
  matchesPlayed: number;
  wins: number;
  losses: number;
  draws: number;
  winRatePct: number;
  totalTilesCaptured: number;
  totalTilesStolen: number;
  totalPowerUpsUsed: number;
  bestTerritoryPct: number;
  rating: number;
  rankTier: RankTier;
  currentStreak: number;
  bestStreak: number;
  xp: number;
  level: number;
  currentLevelXp: number;
  nextLevelXp: number;
}

export interface DailyChallengeStatus {
  challengeId: string;
  title: string;
  description: string;
  progress: number;
  target: number;
  xpReward: number;
  completed: boolean;
}

export interface LeaderboardEntry {
  rank: number;
  playerId: number;
  displayName: string;
  characterId: string;
  isGuest: boolean;
  rating: number;
  rankTier: RankTier;
  wins: number;
  matchesPlayed: number;
  winRatePct: number;
  bestTerritoryPct: number;
  totalTilesCaptured: number;
}

export interface MatchHistoryItem {
  id: number;
  matchUid: string;
  roomCode: string | null;
  mode: string;
  mapId: string;
  durationSec: number;
  rank: number;
  outcome: string;
  territoryPct: number;
  tilesCaptured: number;
  tilesStolen: number;
  powerUpsUsed: number;
  ratingDelta: number;
  playerCount: number;
  winnerName: string | null;
  finishedAt: string;
}
