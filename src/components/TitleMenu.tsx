import {
  Play,
  Plus,
  Settings,
  Swords,
  Trophy,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { CHARACTERS } from '../shared/constants.ts';
import type { PlayerAccountSummary } from '../shared/progression.ts';
import type { CharacterId, LocalProfile } from '../shared/types.ts';
import { CharacterAvatar } from './CharacterAvatar.tsx';

interface TitleMenuProps {
  profile: LocalProfile;
  account: PlayerAccountSummary | null;
  soundEnabled: boolean;
  onlineConnected: boolean;
  errorMsg: string | null;
  onNameChange: (name: string) => void;
  onSelectCharacter: (id: CharacterId) => void;
  onQuickMatch: () => void;
  onCreateRoom: () => void;
  onOpenJoin: () => void;
  onStartPractice: () => void;
  onToggleSound: () => void;
  onOpenSettings: () => void;
  onOpenAccount: (tab: 'profile' | 'leaderboard' | 'challenges') => void;
}

export function TitleMenu({
  profile,
  account,
  soundEnabled,
  onlineConnected,
  errorMsg,
  onNameChange,
  onSelectCharacter,
  onQuickMatch,
  onCreateRoom,
  onOpenJoin,
  onStartPractice,
  onToggleSound,
  onOpenSettings,
  onOpenAccount,
}: TitleMenuProps) {
  const wins = account?.wins ?? profile.wins;
  const bestPct = account?.bestTerritoryPct ?? profile.bestTerritoryPct;
  const rating = account?.rating ?? 1000;

  return (
    <div className="fixed inset-0 z-20 flex flex-col justify-between gap-3 p-4 sm:p-6 overflow-y-auto [&>*]:shrink-0">
      {/* Top quiet utility bar */}
      <div className="flex items-center justify-between gap-4">
        <button
          type="button"
          onClick={() => onOpenAccount('profile')}
          className="pointer-events-auto btn-arcade flex items-center gap-2.5 text-xs font-semibold text-slate-100 bg-[#0F172A]/90 hover:bg-slate-800 border border-slate-700/90 px-3.5 py-2 rounded-xl cursor-pointer"
          title="Open player profile & achievements"
        >
          <span
            className="font-mono-tabular font-bold"
            style={{ color: account?.rankTier.color ?? '#F59E0B' }}
          >
            {account?.rankTier.label ?? 'Bronze'} {rating}
          </span>
          <span aria-hidden="true" className="text-slate-500">·</span>
          <span className="tabular-nums">{wins}W</span>
          <span aria-hidden="true" className="text-slate-500">·</span>
          <span className="tabular-nums hidden sm:inline">{bestPct.toFixed(1)}% Best</span>
          <span className="text-sky-300 hidden sm:inline">
            · {account?.isGuest === false ? 'Signed In' : 'Guest'}
          </span>
        </button>

        <div className="pointer-events-auto flex items-center gap-2">
          <button
            type="button"
            onClick={() => onOpenAccount('leaderboard')}
            className="btn-arcade h-10 px-3 flex items-center gap-1.5 rounded-xl bg-[#0F172A]/90 border border-slate-700 text-amber-300 text-xs font-semibold hover:bg-slate-800 cursor-pointer whitespace-nowrap"
            title="Global Leaderboard"
            aria-label="Open leaderboard"
          >
            <Trophy size={16} />
            <span className="hidden sm:inline">Rankings</span>
          </button>
          <button
            type="button"
            onClick={onToggleSound}
            className="btn-arcade w-10 h-10 flex items-center justify-center rounded-xl bg-[#0F172A]/90 border border-slate-700 text-slate-100 hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400 cursor-pointer"
            title={soundEnabled ? 'Mute sound' : 'Unmute sound'}
            aria-label={soundEnabled ? 'Mute sound' : 'Unmute sound'}
          >
            {soundEnabled ? <Volume2 size={18} /> : <VolumeX size={18} />}
          </button>
          <button
            type="button"
            onClick={onOpenSettings}
            className="btn-arcade w-10 h-10 flex items-center justify-center rounded-xl bg-[#0F172A]/90 border border-slate-700 text-slate-100 hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400 cursor-pointer"
            title="Settings"
            aria-label="Open settings"
          >
            <Settings size={18} />
          </button>
        </div>
      </div>

      {/* Center hero lockup & action card */}
      <div className="flex flex-col items-center justify-center my-auto w-full max-w-md mx-auto">
        {/* Bespoke inline SVG arcade title lockup */}
        <svg
          viewBox="0 0 460 116"
          className="w-full max-w-[380px] sm:max-w-[430px] h-auto mb-4 drop-shadow-[0_10px_22px_rgba(2,6,23,0.65)]"
          role="img"
          aria-label="Color Clash"
        >
          {/* Paint splash backing accents */}
          <circle cx="88" cy="46" r="24" fill="#FF5A5F" />
          <circle cx="372" cy="52" r="22" fill="#0EA5E9" />
          <circle cx="222" cy="24" r="14" fill="#F59E0B" />
          <circle cx="144" cy="90" r="12" fill="#22C55E" />
          <circle cx="322" cy="92" r="11" fill="#8B5CF6" />

          {/* Main bold chunky typography */}
          <text
            x="230"
            y="56"
            textAnchor="middle"
            fill="#FFFFFF"
            stroke="#0F172A"
            strokeWidth="12"
            paintOrder="stroke fill"
            style={{
              fontFamily: 'Fredoka, sans-serif',
              fontSize: '58px',
              fontWeight: 700,
              letterSpacing: '1px',
            }}
          >
            COLOR
          </text>
          <text
            x="230"
            y="102"
            textAnchor="middle"
            fill="#FDE047"
            stroke="#0F172A"
            strokeWidth="12"
            paintOrder="stroke fill"
            style={{
              fontFamily: 'Fredoka, sans-serif',
              fontSize: '56px',
              fontWeight: 700,
              letterSpacing: '2px',
            }}
          >
            CLASH
          </text>
        </svg>

        {/* Crisp floating play panel (solid opaque surface — no backdrop blur over canvas) */}
        <div className="pointer-events-auto w-full bg-[#0F172A]/95 border-2 border-slate-700/90 rounded-2xl p-5 shadow-[0_18px_40px_rgba(2,6,23,0.6)]">
          {/* Player nickname input */}
          <div className="flex items-center gap-3 mb-4">
            <div className="w-12 h-12 rounded-xl bg-slate-800/90 border border-slate-700 flex items-center justify-center shrink-0">
              <CharacterAvatar characterId={profile.characterId} size={42} />
            </div>
            <div className="flex-1 min-w-0">
              <label
                htmlFor="player-name-input"
                className="block text-[11px] font-semibold text-slate-400 mb-1"
              >
                Player Name
              </label>
              <input
                id="player-name-input"
                type="text"
                maxLength={16}
                value={profile.displayName}
                onChange={(e) => onNameChange(e.target.value)}
                placeholder="Enter nickname"
                className="w-full h-9 px-3 rounded-lg bg-slate-800 border border-slate-600 text-sm font-semibold text-white placeholder:text-slate-400 focus:outline-none focus:border-amber-400"
              />
            </div>
          </div>

          {/* 8-character selector grid */}
          <div className="grid grid-cols-8 gap-1.5 mb-4">
            {CHARACTERS.map((ch) => {
              const selected = ch.id === profile.characterId;
              return (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() => onSelectCharacter(ch.id)}
                  title={ch.name}
                  aria-label={`Choose ${ch.name}`}
                  aria-pressed={selected}
                  className={`aspect-square rounded-xl flex items-center justify-center transition-transform cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-400 ${
                    selected
                      ? 'bg-slate-700 ring-2 ring-amber-400 scale-105'
                      : 'bg-slate-800/70 hover:bg-slate-700/80'
                  }`}
                >
                  <CharacterAvatar characterId={ch.id} size={30} />
                </button>
              );
            })}
          </div>

          {errorMsg && (
            <p className="mb-3 px-3 py-2 rounded-lg bg-rose-500/15 border border-rose-500/40 text-xs font-medium text-rose-200">
              {errorMsg}
            </p>
          )}

          {/* Primary Play Action: Instant Solo Practice OR Real Online Quick Match */}
          <div className="grid grid-cols-1 gap-2.5">
            <button
              type="button"
              onClick={onStartPractice}
              className="btn-arcade w-full h-12 rounded-xl bg-[#22C55E] hover:bg-[#16A34A] text-[#052E16] font-display font-bold text-lg flex items-center justify-center gap-2 shadow-[0_4px_0_#15803D] cursor-pointer whitespace-nowrap"
            >
              <Play size={20} fill="currentColor" />
              Play Now (Solo vs Bots)
            </button>

            <button
              type="button"
              onClick={onQuickMatch}
              disabled={!onlineConnected}
              className="btn-arcade w-full h-11 rounded-xl bg-[#0EA5E9] hover:bg-[#0284C7] disabled:bg-slate-700 disabled:text-slate-400 text-white font-display font-semibold text-base flex items-center justify-center gap-2 shadow-[0_4px_0_#0369A1] disabled:shadow-none cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
            >
              <Swords size={18} />
              {onlineConnected ? 'Quick Match Online' : 'Connecting to Server…'}
            </button>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={onCreateRoom}
                disabled={!onlineConnected}
                className="btn-arcade h-10 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-50 border border-slate-600 text-slate-100 text-sm font-semibold flex items-center justify-center gap-1.5 cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
              >
                <Plus size={16} />
                Create Room
              </button>
              <button
                type="button"
                onClick={onOpenJoin}
                disabled={!onlineConnected}
                className="btn-arcade h-10 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-50 border border-slate-600 text-slate-100 text-sm font-semibold flex items-center justify-center gap-1.5 cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
              >
                <Users size={16} />
                Join Code
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Single flat control-hint footer line */}
      <div className="text-center text-xs font-medium text-slate-200/90 drop-shadow-[0_2px_4px_rgba(0,0,0,0.9)]">
        WASD / Arrows Move · Space Power-Up · Esc Pause · 2–8 Players Online
      </div>
    </div>
  );
}
