import {
  Check,
  Copy,
  LogOut,
  Pause,
  Play,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useRef, useState } from 'react';
import { POWERUP_CONFIGS, formatTimeMMSS } from '../shared/constants.ts';
import type { HudSnapshot } from '../game/ColorClashScene.ts';
import { CharacterAvatar } from './CharacterAvatar.tsx';
import { PowerUpIcon } from './PowerUpIcon.tsx';

interface GameplayHudProps {
  hud: HudSnapshot;
  isOnline: boolean;
  roomCode: string | null;
  pingMs: number | null;
  soundEnabled: boolean;
  onToggleSound: () => void;
  onPauseToggle: () => void;
  onLeave: () => void;
  onTriggerPowerUp: () => void;
  onJoystickChange: (x: number, y: number) => void;
}

export function GameplayHud({
  hud,
  isOnline,
  roomCode,
  pingMs,
  soundEnabled,
  onToggleSound,
  onPauseToggle,
  onLeave,
  onTriggerPowerUp,
  onJoystickChange,
}: GameplayHudProps) {
  const [copied, setCopied] = useState(false);
  const [joyKnob, setJoyKnob] = useState({ x: 0, y: 0 });
  const joyBaseRef = useRef<HTMLDivElement | null>(null);
  const joyPointerId = useRef<number | null>(null);

  const sortedPlayers = [...hud.players].sort((a, b) => b.tilesOwned - a.tilesOwned);
  const me = hud.players.find((p) => p.id === hud.localPlayerId);
  const isUrgent = hud.phase === 'playing' && hud.timeRemainingMs <= 10_000;
  const isWarning = hud.phase === 'playing' && hud.timeRemainingMs <= 30_000 && !isUrgent;
  const nowMs = Date.now();

  const handleCopyCode = async () => {
    if (!roomCode) return;
    try {
      await navigator.clipboard.writeText(roomCode);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      // ignore
    }
  };

  // Virtual joystick touch/pointer math
  const updateJoystick = (clientX: number, clientY: number) => {
    const el = joyBaseRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const maxR = rect.width * 0.36;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxR) {
      dx = (dx / dist) * maxR;
      dy = (dy / dist) * maxR;
    }
    setJoyKnob({ x: dx, y: dy });
    onJoystickChange(dx / maxR, dy / maxR);
  };

  const resetJoystick = () => {
    joyPointerId.current = null;
    setJoyKnob({ x: 0, y: 0 });
    onJoystickChange(0, 0);
  };

  const totalPainted = sortedPlayers.reduce((sum, p) => sum + p.tilesOwned, 0);
  const barDenom = Math.max(1, hud.totalPaintableTiles, totalPainted);

  return (
    <div className="fixed inset-0 z-20 pointer-events-none flex flex-col justify-between p-2.5 sm:p-4">
      {/* Top perimeter row */}
      <div className="flex items-start justify-between gap-2">
        {/* Top-left compact live leaderboard */}
        <div className="hidden sm:flex flex-col gap-1 w-48 bg-[#0F172A]/88 border border-slate-700/85 rounded-xl p-2 shadow-lg">
          {sortedPlayers.slice(0, 6).map((p, idx) => {
            const isMe = p.id === hud.localPlayerId;
            return (
              <div
                key={p.id}
                className={`flex items-center justify-between gap-1.5 px-2 py-1 rounded-lg text-xs ${
                  isMe ? 'bg-slate-700/90 ring-1 ring-amber-400/70' : ''
                }`}
              >
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="w-3.5 text-[11px] font-bold text-slate-400 tabular-nums">
                    {idx + 1}
                  </span>
                  <CharacterAvatar characterId={p.characterId} size={18} />
                  <span
                    className={`truncate font-semibold ${
                      isMe ? 'text-amber-300' : 'text-slate-100'
                    }`}
                  >
                    {p.name}
                  </span>
                </div>
                <span className="font-mono-tabular font-bold text-white shrink-0">
                  {p.territoryPct.toFixed(1)}%
                </span>
              </div>
            );
          })}
        </div>

        {/* Top-center timer + horizontal territory bar */}
        <div className="flex flex-col items-center mx-auto gap-1.5 min-w-[200px] sm:min-w-[280px]">
          <div
            className={`px-5 py-1.5 rounded-2xl border-2 font-mono-tabular text-2xl sm:text-3xl font-bold shadow-lg ${
              isUrgent
                ? 'bg-rose-600 border-rose-300 text-white animate-timer-urgent'
                : isWarning
                ? 'bg-amber-500 border-amber-200 text-[#0F172A]'
                : 'bg-[#0F172A]/95 border-slate-600 text-white'
            }`}
          >
            {formatTimeMMSS(hud.timeRemainingMs)}
          </div>

          {/* Slim live territory proportion bar */}
          <div className="w-full h-2.5 rounded-full bg-slate-900/90 border border-slate-700 overflow-hidden flex shadow">
            {sortedPlayers.map((p) => {
              const widthPct = (p.tilesOwned / barDenom) * 100;
              if (widthPct <= 0.1) return null;
              return (
                <div
                  key={p.id}
                  style={{ width: `${widthPct}%`, backgroundColor: p.color }}
                  className="h-full transition-[width] duration-150"
                />
              );
            })}
          </div>

          {/* Mobile compact leader line */}
          {me && (
            <div className="sm:hidden text-[11px] font-bold text-white bg-[#0F172A]/85 px-2.5 py-0.5 rounded-lg tabular-nums border border-slate-700">
              You: {me.territoryPct.toFixed(1)}% · #{sortedPlayers.findIndex((p) => p.id === me.id) + 1}
            </div>
          )}
        </div>

        {/* Top-right compact utility buttons */}
        <div className="pointer-events-auto flex items-center gap-1.5">
          {isOnline && roomCode && (
            <button
              type="button"
              onClick={handleCopyCode}
              className="hidden md:flex items-center gap-1.5 h-9 px-3 rounded-xl bg-[#0F172A]/90 border border-slate-700 text-xs font-mono-tabular font-bold text-amber-300 hover:bg-slate-800 cursor-pointer"
              title="Copy room code"
            >
              {roomCode}
              {copied ? <Check size={13} className="text-emerald-400" /> : <Copy size={13} />}
            </button>
          )}
          {isOnline && pingMs !== null && (
            <div className="hidden md:flex h-9 px-2.5 items-center rounded-xl bg-[#0F172A]/90 border border-slate-700 text-[11px] font-mono-tabular text-slate-300">
              {pingMs}ms
            </div>
          )}
          <button
            type="button"
            onClick={onToggleSound}
            className="w-9 h-9 rounded-xl bg-[#0F172A]/90 hover:bg-slate-800 border border-slate-700 text-slate-100 flex items-center justify-center cursor-pointer"
            aria-label={soundEnabled ? 'Mute sound' : 'Unmute sound'}
          >
            {soundEnabled ? <Volume2 size={16} /> : <VolumeX size={16} />}
          </button>
          {!isOnline && (
            <button
              type="button"
              onClick={onPauseToggle}
              className="w-9 h-9 rounded-xl bg-[#0F172A]/90 hover:bg-slate-800 border border-slate-700 text-slate-100 flex items-center justify-center cursor-pointer"
              aria-label={hud.paused ? 'Resume game' : 'Pause game'}
            >
              {hud.paused ? <Play size={16} /> : <Pause size={16} />}
            </button>
          )}
          <button
            type="button"
            onClick={onLeave}
            className="w-9 h-9 rounded-xl bg-[#0F172A]/90 hover:bg-rose-900/70 border border-slate-700 text-slate-100 flex items-center justify-center cursor-pointer"
            title="Leave match"
            aria-label="Leave match"
          >
            <LogOut size={16} />
          </button>
        </div>
      </div>

      {/* Center 3-2-1-GO countdown */}
      {hud.phase === 'countdown' && (
        <div className="fixed inset-0 flex items-center justify-center pointer-events-none">
          <div className="font-display text-8xl sm:text-9xl font-bold text-amber-300 drop-shadow-[0_8px_0_#0F172A] animate-modal-pop">
            {hud.countdownRemainingSec > 0 ? hud.countdownRemainingSec : 'GO!'}
          </div>
        </div>
      )}

      {/* Pause modal (solo practice) */}
      {hud.paused && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#0F172A]/75 pointer-events-auto">
          <div className="animate-modal-pop bg-[#0F172A] border-2 border-slate-700 rounded-2xl p-6 w-72 text-center shadow-2xl">
            <h2 className="font-display text-3xl font-bold text-white mb-5">Paused</h2>
            <div className="space-y-2.5">
              <button
                type="button"
                onClick={onPauseToggle}
                className="btn-arcade w-full h-11 rounded-xl bg-[#22C55E] text-[#052E16] font-display font-bold text-base shadow-[0_4px_0_#15803D] cursor-pointer"
              >
                Resume
              </button>
              <button
                type="button"
                onClick={onLeave}
                className="btn-arcade w-full h-10 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-100 text-sm font-semibold cursor-pointer"
              >
                Exit to Menu
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Bottom row: mobile joystick, active power-up slot, mobile action trigger */}
      <div className="flex items-end justify-between gap-4">
        {/* Touch virtual joystick (visible on coarse pointers / mobile screens) */}
        <div
          ref={joyBaseRef}
          onPointerDown={(e) => {
            joyPointerId.current = e.pointerId;
            e.currentTarget.setPointerCapture(e.pointerId);
            updateJoystick(e.clientX, e.clientY);
          }}
          onPointerMove={(e) => {
            if (joyPointerId.current === e.pointerId) {
              updateJoystick(e.clientX, e.clientY);
            }
          }}
          onPointerUp={resetJoystick}
          onPointerCancel={resetJoystick}
          className="pointer-events-auto pointer-fine:hidden w-28 h-28 rounded-full bg-[#0F172A]/65 border-2 border-slate-500/70 flex items-center justify-center touch-none select-none"
          aria-label="Movement joystick"
        >
          <div
            style={{ transform: `translate(${joyKnob.x}px, ${joyKnob.y}px)` }}
            className="w-11 h-11 rounded-full bg-white/90 border-2 border-[#0F172A] shadow-md"
          />
        </div>

        {/* Center active effects & held power-up slot */}
        <div className="flex flex-col items-center gap-2 mx-auto">
          {/* Active timed effect meters */}
          {me && me.activeEffects.length > 0 && (
            <div className="flex items-center gap-2">
              {me.activeEffects.map((ef) => {
                const cfg = POWERUP_CONFIGS[ef.type];
                const pct = Math.max(0, Math.min(100, ((ef.endsAt - nowMs) / ef.durationMs) * 100));
                return (
                  <div
                    key={ef.type}
                    className="flex items-center gap-2 px-2.5 py-1 rounded-xl bg-[#0F172A]/90 border border-slate-600"
                  >
                    <PowerUpIcon type={ef.type} size={20} />
                    <div className="w-16 h-2 rounded-full bg-slate-700 overflow-hidden">
                      <div
                        className="h-full"
                        style={{ width: `${pct}%`, backgroundColor: cfg.color }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Held power-up button */}
          <button
            type="button"
            onClick={onTriggerPowerUp}
            disabled={!me?.heldPowerUp}
            className={`pointer-events-auto flex items-center gap-2.5 px-4 py-2 rounded-2xl border-2 shadow-lg transition-transform ${
              me?.heldPowerUp
                ? 'bg-[#0F172A]/95 border-amber-400 text-white hover:scale-105 cursor-pointer'
                : 'bg-[#0F172A]/70 border-slate-700/70 text-slate-500 cursor-default'
            }`}
          >
            {me?.heldPowerUp ? (
              <>
                <PowerUpIcon type={me.heldPowerUp} size={28} />
                <div className="text-left leading-tight">
                  <div className="text-xs font-bold text-amber-300">
                    {POWERUP_CONFIGS[me.heldPowerUp].label}
                  </div>
                  <div className="text-[10px] text-slate-300">Press Space or Tap</div>
                </div>
              </>
            ) : (
              <span className="text-xs font-medium px-2">No Power-Up · Space</span>
            )}
          </button>
        </div>

        {/* Dedicated mobile action button */}
        <button
          type="button"
          onPointerDown={(e) => {
            e.preventDefault();
            onTriggerPowerUp();
          }}
          disabled={!me?.heldPowerUp}
          className={`pointer-events-auto pointer-fine:hidden w-20 h-20 rounded-full border-2 flex items-center justify-center shadow-lg touch-none ${
            me?.heldPowerUp
              ? 'bg-amber-400 border-[#0F172A] text-[#0F172A] active:scale-95'
              : 'bg-[#0F172A]/60 border-slate-600/60 text-slate-500'
          }`}
          aria-label="Use power-up"
        >
          {me?.heldPowerUp ? (
            <PowerUpIcon type={me.heldPowerUp} size={42} />
          ) : (
            <span className="text-[11px] font-bold">USE</span>
          )}
        </button>
      </div>
    </div>
  );
}
