import {
  Bot,
  Check,
  Copy,
  Crown,
  LogOut,
  Play,
  Trash2,
} from 'lucide-react';
import { useState } from 'react';
import { CHARACTERS, DURATION_OPTIONS, MAP_PRESETS } from '../shared/constants.ts';
import type { CharacterId, MapId, RoomSnapshot } from '../shared/types.ts';
import { CharacterAvatar } from './CharacterAvatar.tsx';

interface RoomLobbyProps {
  room: RoomSnapshot;
  localPlayerId: string;
  errorMsg: string | null;
  onSelectCharacter: (id: CharacterId) => void;
  onUpdateConfig: (updates: {
    durationSec?: 60 | 120 | 180;
    mapId?: MapId;
  }) => void;
  onAddBot: () => void;
  onRemoveBot: (botId: string) => void;
  onStartMatch: () => void;
  onLeave: () => void;
}

export function RoomLobby({
  room,
  localPlayerId,
  errorMsg,
  onSelectCharacter,
  onUpdateConfig,
  onAddBot,
  onRemoveBot,
  onStartMatch,
  onLeave,
}: RoomLobbyProps) {
  const [copied, setCopied] = useState(false);
  const me = room.players.find((p) => p.id === localPlayerId);
  const isHost = Boolean(me?.isHost);
  const canStart = isHost && room.players.length >= room.config.minPlayers;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(room.roomCode);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard restrictions
    }
  };

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-[#0F172A]/80">
      <div className="animate-modal-pop w-full max-w-2xl bg-[#0F172A] border-2 border-slate-700 rounded-2xl p-6 shadow-2xl max-h-[92vh] overflow-y-auto arcade-scroll">
        {/* Header with room code */}
        <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-800">
          <div>
            <h2 className="font-display text-2xl font-bold text-white leading-tight">
              Private Room Lobby
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Share this code so friends can join from another browser or device
            </p>
          </div>

          <button
            type="button"
            onClick={handleCopy}
            className="btn-arcade flex items-center gap-2.5 px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 cursor-pointer"
            title="Copy room code"
          >
            <span className="font-mono-tabular text-xl font-bold tracking-widest text-amber-300">
              {room.roomCode}
            </span>
            {copied ? (
              <Check size={16} className="text-emerald-400" />
            ) : (
              <Copy size={16} className="text-slate-300" />
            )}
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-5 gap-5 mt-5">
          {/* Player list */}
          <div className="md:col-span-3 space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-200 tabular-nums">
                Players ({room.players.length}/{room.config.maxPlayers})
              </h3>
              {isHost && room.players.length < room.config.maxPlayers && (
                <button
                  type="button"
                  onClick={onAddBot}
                  className="btn-arcade text-xs font-semibold px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-100 flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <Bot size={14} />
                  Add Bot
                </button>
              )}
            </div>

            <div className="space-y-1.5">
              {room.players.map((p) => {
                const isMe = p.id === localPlayerId;
                return (
                  <div
                    key={p.id}
                    className={`flex items-center justify-between gap-3 px-3 py-2 rounded-xl border ${
                      isMe
                        ? 'bg-slate-800/95 border-amber-400/60'
                        : 'bg-slate-800/60 border-slate-700/70'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <CharacterAvatar characterId={p.characterId} size={32} />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 text-sm font-semibold text-white truncate">
                          <span className="truncate">{p.name}</span>
                          {isMe && <span className="text-xs text-amber-300">(You)</span>}
                          {p.isHost && <Crown size={14} className="text-amber-400 shrink-0" />}
                        </div>
                        <div className="text-[11px] text-slate-400">
                          {p.isBot ? 'AI Opponent' : p.connected ? 'Ready' : 'Reconnecting…'}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        className="w-4 h-4 rounded-full border border-white/40"
                        style={{ backgroundColor: p.color }}
                      />
                      {isHost && p.isBot && (
                        <button
                          type="button"
                          onClick={() => onRemoveBot(p.id)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-slate-700 cursor-pointer"
                          title="Remove bot"
                          aria-label={`Remove ${p.name}`}
                        >
                          <Trash2 size={14} />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right column: character switcher + host settings */}
          <div className="md:col-span-2 space-y-4">
            <div>
              <h3 className="text-sm font-semibold text-slate-200 mb-2">Your Character</h3>
              <div className="grid grid-cols-4 gap-1.5">
                {CHARACTERS.map((ch) => {
                  const takenByOther = room.players.some(
                    (p) => p.id !== localPlayerId && p.characterId === ch.id
                  );
                  const selected = me?.characterId === ch.id;
                  return (
                    <button
                      key={ch.id}
                      type="button"
                      disabled={takenByOther}
                      onClick={() => onSelectCharacter(ch.id)}
                      title={takenByOther ? `${ch.name} (taken)` : ch.name}
                      className={`aspect-square rounded-xl flex items-center justify-center cursor-pointer transition-transform ${
                        selected
                          ? 'bg-slate-700 ring-2 ring-amber-400 scale-105'
                          : takenByOther
                          ? 'bg-slate-900 opacity-30 cursor-not-allowed'
                          : 'bg-slate-800 hover:bg-slate-700'
                      }`}
                    >
                      <CharacterAvatar characterId={ch.id} size={32} />
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-3 pt-2 border-t border-slate-800">
              <div>
                <label className="block text-xs font-semibold text-slate-400 mb-1.5">
                  Match Duration
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  {DURATION_OPTIONS.map((sec) => (
                    <button
                      key={sec}
                      type="button"
                      disabled={!isHost}
                      onClick={() => onUpdateConfig({ durationSec: sec })}
                      className={`h-8 rounded-lg text-xs font-semibold tabular-nums cursor-pointer ${
                        room.config.durationSec === sec
                          ? 'bg-amber-400 text-[#0F172A]'
                          : 'bg-slate-800 text-slate-200 hover:bg-slate-700 disabled:opacity-60 disabled:cursor-default'
                      }`}
                    >
                      {sec}s
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-400 mb-1.5">
                  Arena Map
                </label>
                <div className="space-y-1.5">
                  {MAP_PRESETS.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      disabled={!isHost}
                      onClick={() => onUpdateConfig({ mapId: m.id })}
                      className={`w-full text-left px-3 py-2 rounded-lg text-xs font-semibold cursor-pointer ${
                        room.config.mapId === m.id
                          ? 'bg-sky-500/20 border border-sky-400 text-sky-200'
                          : 'bg-slate-800 border border-slate-700 text-slate-300 hover:bg-slate-700 disabled:opacity-60 disabled:cursor-default'
                      }`}
                    >
                      <div>{m.name}</div>
                      <div className="text-[11px] font-normal text-slate-400 mt-0.5">
                        {m.description}
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>

        {errorMsg && (
          <p className="mt-4 px-3 py-2 rounded-lg bg-rose-500/15 border border-rose-500/40 text-xs text-rose-200">
            {errorMsg}
          </p>
        )}

        {/* Footer actions */}
        <div className="flex flex-wrap items-center justify-between gap-3 mt-6 pt-4 border-t border-slate-800">
          <button
            type="button"
            onClick={onLeave}
            className="btn-arcade h-10 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-200 text-sm font-semibold flex items-center gap-2 cursor-pointer whitespace-nowrap"
          >
            <LogOut size={16} />
            Leave Room
          </button>

          {isHost ? (
            <button
              type="button"
              onClick={onStartMatch}
              disabled={!canStart}
              className="btn-arcade h-11 px-6 rounded-xl bg-[#22C55E] hover:bg-[#16A34A] disabled:bg-slate-700 disabled:text-slate-400 text-[#052E16] font-display font-bold text-base flex items-center gap-2 shadow-[0_4px_0_#15803D] disabled:shadow-none cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
            >
              <Play size={18} fill="currentColor" />
              {room.players.length < room.config.minPlayers
                ? `Waiting (${room.players.length}/${room.config.minPlayers} min)`
                : 'Start Match'}
            </button>
          ) : (
            <span className="text-sm font-medium text-slate-400">
              Waiting for host to start the match…
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
