import {
  Award,
  CheckCircle2,
  Flame,
  History,
  LogIn,
  LogOut,
  RefreshCw,
  Trophy,
  User,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  ACHIEVEMENTS,
  type DailyChallengeStatus,
  type LeaderboardEntry,
  type MatchHistoryItem,
  type PlayerAccountSummary,
} from '../shared/progression.ts';
import type { CharacterId } from '../shared/types.ts';
import { CharacterAvatar } from './CharacterAvatar.tsx';

export type AccountTab = 'profile' | 'leaderboard' | 'challenges' | 'history';

interface AccountModalProps {
  initialTab?: AccountTab;
  account: PlayerAccountSummary | null;
  unlockedAchievements: string[];
  dailyChallenges: DailyChallengeStatus[];
  recentMatches: MatchHistoryItem[];
  authBusy: boolean;
  authError: string | null;
  onSignInGoogle: () => void;
  onSignOut: () => void;
  onRefreshAccount: () => void;
  onClose: () => void;
}

export function AccountModal({
  initialTab = 'profile',
  account,
  unlockedAchievements,
  dailyChallenges,
  recentMatches,
  authBusy,
  authError,
  onSignInGoogle,
  onSignOut,
  onRefreshAccount,
  onClose,
}: AccountModalProps) {
  const [tab, setTab] = useState<AccountTab>(initialTab);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [lbLoading, setLbLoading] = useState(false);

  const loadLeaderboard = async () => {
    setLbLoading(true);
    try {
      const res = await fetch('/api/leaderboard?limit=25');
      if (res.ok) {
        const data = (await res.json()) as { entries: LeaderboardEntry[] };
        setLeaderboard(data.entries);
      }
    } catch {
      // ignore transient error
    } finally {
      setLbLoading(false);
    }
  };

  useEffect(() => {
    if (tab === 'leaderboard') {
      void loadLeaderboard();
    }
  }, [tab]);

  const unlockedSet = new Set(unlockedAchievements);

  const tabs: Array<{ id: AccountTab; label: string; icon: typeof User }> = [
    { id: 'profile', label: 'Profile', icon: User },
    { id: 'leaderboard', label: 'Leaderboard', icon: Trophy },
    { id: 'challenges', label: 'Challenges', icon: Flame },
    { id: 'history', label: 'History', icon: History },
  ];

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-[#0F172A]/85">
      <div className="animate-modal-pop w-full max-w-2xl bg-[#0F172A] border-2 border-slate-700 rounded-2xl p-5 sm:p-6 shadow-2xl max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-slate-800 shrink-0">
          <div>
            <h2 className="font-display text-2xl font-bold text-white leading-tight">
              Player Hub
            </h2>
            <p className="text-xs text-slate-400">
              {account?.isGuest
                ? 'Guest identity saved to server — sign in with Google to keep it anywhere'
                : account?.email || 'Persistent ranked account'}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                onRefreshAccount();
                if (tab === 'leaderboard') void loadLeaderboard();
              }}
              className="w-9 h-9 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 flex items-center justify-center cursor-pointer"
              title="Refresh data"
              aria-label="Refresh profile and rankings"
            >
              <RefreshCw size={16} />
            </button>
            <button
              type="button"
              onClick={onClose}
              className="w-9 h-9 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 flex items-center justify-center cursor-pointer"
              aria-label="Close player hub"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Segmented tabs */}
        <div className="grid grid-cols-4 gap-1.5 mt-4 p-1 bg-slate-900 rounded-xl border border-slate-800 shrink-0">
          {tabs.map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`h-9 px-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-slate-700 text-white shadow-sm'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Icon size={14} className="shrink-0" />
                <span className="hidden sm:inline">{t.label}</span>
              </button>
            );
          })}
        </div>

        {/* Scrollable body */}
        <div className="flex-1 overflow-y-auto arcade-scroll mt-4 pr-1 space-y-5">
          {authError && (
            <div className="px-3 py-2 rounded-xl bg-rose-500/15 border border-rose-500/40 text-xs text-rose-200">
              {authError}
            </div>
          )}

          {tab === 'profile' && (
            <>
              {!account ? (
                <div className="py-10 text-center text-sm text-slate-400">
                  Loading player profile…
                </div>
              ) : (
                <>
                  {/* Identity header card */}
                  <div className="flex flex-wrap items-center justify-between gap-4 p-4 rounded-xl bg-slate-800/75 border border-slate-700/80">
                    <div className="flex items-center gap-3.5 min-w-0">
                      <CharacterAvatar
                        characterId={(account.characterId as CharacterId) || 'coral'}
                        size={52}
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-display text-xl font-bold text-white truncate">
                            {account.displayName}
                          </span>
                          <span className="text-xs font-semibold text-slate-400">
                            · {account.isGuest ? 'Guest' : 'Verified'}
                          </span>
                        </div>
                        <div className="text-xs font-semibold mt-0.5 tabular-nums">
                          <span style={{ color: account.rankTier.color }}>
                            {account.rankTier.label}
                          </span>
                          <span className="text-slate-500 mx-1.5">·</span>
                          <span className="text-white">{account.rating} Rating</span>
                          <span className="text-slate-500 mx-1.5">·</span>
                          <span className="text-sky-300">Level {account.level}</span>
                        </div>
                        {/* XP Bar */}
                        <div className="mt-2 w-44 h-2 rounded-full bg-slate-900 overflow-hidden">
                          <div
                            className="h-full bg-sky-400"
                            style={{
                              width: `${Math.min(
                                100,
                                Math.round((account.currentLevelXp / account.nextLevelXp) * 100)
                              )}%`,
                            }}
                          />
                        </div>
                      </div>
                    </div>

                    {account.isGuest ? (
                      <button
                        type="button"
                        disabled={authBusy}
                        onClick={onSignInGoogle}
                        className="btn-arcade h-10 px-4 rounded-xl bg-white hover:bg-slate-100 text-[#0F172A] text-xs font-bold flex items-center gap-2 cursor-pointer disabled:opacity-60 whitespace-nowrap"
                      >
                        <LogIn size={15} />
                        {authBusy ? 'Signing in…' : 'Sign in with Google'}
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={authBusy}
                        onClick={onSignOut}
                        className="btn-arcade h-9 px-3.5 rounded-xl bg-slate-900 hover:bg-slate-700 border border-slate-600 text-slate-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                      >
                        <LogOut size={14} />
                        Sign Out
                      </button>
                    )}
                  </div>

                  {/* Stats Grid */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    <StatBox label="Record" value={`${account.wins}W · ${account.losses}L`} />
                    <StatBox label="Win Rate" value={`${account.winRatePct.toFixed(1)}%`} />
                    <StatBox label="Best Territory" value={`${account.bestTerritoryPct.toFixed(1)}%`} />
                    <StatBox
                      label="Tiles Painted"
                      value={account.totalTilesCaptured.toLocaleString()}
                    />
                    <StatBox
                      label="Tiles Stolen"
                      value={account.totalTilesStolen.toLocaleString()}
                    />
                    <StatBox
                      label="Power-Ups Used"
                      value={account.totalPowerUpsUsed.toLocaleString()}
                    />
                    <StatBox label="Current Streak" value={`${account.currentStreak} wins`} />
                    <StatBox label="Best Streak" value={`${account.bestStreak} wins`} />
                  </div>

                  {/* Achievements showcase */}
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <h3 className="text-sm font-semibold text-slate-200 flex items-center gap-1.5">
                        <Award size={15} className="text-amber-300" />
                        Achievements ({unlockedAchievements.length}/{ACHIEVEMENTS.length})
                      </h3>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {ACHIEVEMENTS.map((ach) => {
                        const unlocked = unlockedSet.has(ach.id);
                        return (
                          <div
                            key={ach.id}
                            className={`flex items-start justify-between gap-2.5 p-3 rounded-xl border ${
                              unlocked
                                ? 'bg-slate-800/85 border-slate-600'
                                : 'bg-slate-900/60 border-slate-800 opacity-60'
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 text-xs font-bold text-white">
                                {unlocked && (
                                  <CheckCircle2
                                    size={14}
                                    style={{ color: ach.accent }}
                                    className="shrink-0"
                                  />
                                )}
                                <span className="truncate">{ach.title}</span>
                              </div>
                              <div className="text-[11px] text-slate-400 mt-0.5 leading-snug">
                                {ach.description}
                              </div>
                            </div>
                            <span className="text-[11px] font-mono-tabular font-semibold text-amber-300 shrink-0">
                              +{ach.xpReward} XP
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </>
              )}
            </>
          )}

          {tab === 'leaderboard' && (
            <div className="space-y-2">
              {lbLoading ? (
                <div className="py-10 text-center text-sm text-slate-400">
                  Loading global rankings…
                </div>
              ) : leaderboard.length === 0 ? (
                <div className="py-10 text-center text-sm text-slate-400">
                  No ranked players yet — finish a match to claim #1!
                </div>
              ) : (
                leaderboard.map((row) => {
                  const isMe = account?.id === row.playerId;
                  return (
                    <div
                      key={row.playerId}
                      className={`flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl border ${
                        isMe
                          ? 'bg-slate-800 border-amber-400/70'
                          : 'bg-slate-800/50 border-slate-800'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className={`w-6 text-center font-display font-bold text-base tabular-nums ${
                            row.rank === 1
                              ? 'text-amber-300'
                              : row.rank === 2
                              ? 'text-slate-200'
                              : row.rank === 3
                              ? 'text-orange-300'
                              : 'text-slate-500'
                          }`}
                        >
                          {row.rank}
                        </span>
                        <CharacterAvatar
                          characterId={(row.characterId as CharacterId) || 'coral'}
                          size={32}
                        />
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-white truncate">
                            {row.displayName}{' '}
                            {isMe && <span className="text-xs text-amber-300">(You)</span>}
                          </div>
                          <div className="text-[11px] text-slate-400 tabular-nums">
                            <span style={{ color: row.rankTier.color }}>
                              {row.rankTier.label}
                            </span>
                            <span className="mx-1.5">·</span>
                            {row.wins}W / {row.matchesPlayed}M ({row.winRatePct.toFixed(0)}%)
                          </div>
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="font-mono-tabular text-base font-bold text-white">
                          {row.rating}
                        </div>
                        <div className="text-[10px] text-slate-400 tabular-nums">
                          Best {row.bestTerritoryPct.toFixed(1)}%
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}

          {tab === 'challenges' && (
            <div className="space-y-3">
              <p className="text-xs text-slate-400">
                Daily challenges reset at midnight UTC. Complete them in Solo or Online matches for bonus XP.
              </p>
              {dailyChallenges.map((c) => {
                const pct = Math.min(100, Math.round((c.progress / Math.max(1, c.target)) * 100));
                return (
                  <div
                    key={c.challengeId}
                    className={`p-4 rounded-xl border ${
                      c.completed
                        ? 'bg-emerald-500/10 border-emerald-500/40'
                        : 'bg-slate-800/70 border-slate-700'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2 text-sm font-bold text-white">
                          {c.completed && <CheckCircle2 size={16} className="text-emerald-400" />}
                          {c.title}
                        </div>
                        <div className="text-xs text-slate-300 mt-0.5">{c.description}</div>
                      </div>
                      <span className="font-mono-tabular text-xs font-bold text-amber-300 shrink-0">
                        +{c.xpReward} XP
                      </span>
                    </div>
                    <div className="flex items-center gap-3 mt-3">
                      <div className="flex-1 h-2.5 rounded-full bg-slate-900 overflow-hidden">
                        <div
                          className={c.completed ? 'h-full bg-emerald-400' : 'h-full bg-sky-400'}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <span className="font-mono-tabular text-xs font-semibold text-slate-200 shrink-0">
                        {c.progress}/{c.target}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {tab === 'history' && (
            <div className="space-y-2">
              {recentMatches.length === 0 ? (
                <div className="py-10 text-center text-sm text-slate-400">
                  No saved matches yet. Finish a match to see your history here!
                </div>
              ) : (
                recentMatches.map((m) => (
                  <div
                    key={m.id}
                    className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-slate-800/60 border border-slate-800"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 text-sm font-semibold text-white">
                        <span
                          className={
                            m.outcome === 'win'
                              ? 'text-emerald-400'
                              : m.outcome === 'draw'
                              ? 'text-amber-300'
                              : 'text-rose-400'
                          }
                        >
                          {m.outcome === 'win' ? 'Win' : m.outcome === 'draw' ? 'Tie' : 'Loss'}
                        </span>
                        <span className="text-slate-500">·</span>
                        <span className="capitalize text-slate-200">{m.mode}</span>
                        <span className="text-slate-500">·</span>
                        <span className="text-slate-300 tabular-nums">
                          #{m.rank}/{m.playerCount}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-400 tabular-nums mt-0.5">
                        {m.tilesCaptured} painted · {m.tilesStolen} stolen · {m.powerUpsUsed} items ·{' '}
                        {new Date(m.finishedAt).toLocaleDateString()}
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <div className="font-mono-tabular text-sm font-bold text-white">
                        {m.territoryPct.toFixed(1)}%
                      </div>
                      <div
                        className={`font-mono-tabular text-[11px] font-semibold ${
                          m.ratingDelta > 0
                            ? 'text-emerald-400'
                            : m.ratingDelta < 0
                            ? 'text-rose-400'
                            : 'text-slate-500'
                        }`}
                      >
                        {m.ratingDelta > 0 ? `+${m.ratingDelta}` : m.ratingDelta} rating
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function StatBox({ label, value }: { label: string; value: string }) {
  return (
    <div className="p-3 rounded-xl bg-slate-800/60 border border-slate-800">
      <div className="text-[11px] font-medium text-slate-400">{label}</div>
      <div className="font-mono-tabular text-base font-bold text-white mt-0.5">{value}</div>
    </div>
  );
}
