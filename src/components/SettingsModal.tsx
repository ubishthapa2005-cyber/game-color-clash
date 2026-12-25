import { X } from 'lucide-react';
import { DURATION_OPTIONS, MAP_PRESETS, POWERUP_CONFIGS } from '../shared/constants.ts';
import type { BotDifficulty, PowerUpType, UserSettings } from '../shared/types.ts';
import { PowerUpIcon } from './PowerUpIcon.tsx';

interface SettingsModalProps {
  settings: UserSettings;
  botCount: number;
  onChange: (next: UserSettings) => void;
  onBotCountChange: (count: number) => void;
  onClose: () => void;
}

export function SettingsModal({
  settings,
  botCount,
  onChange,
  onBotCountChange,
  onClose,
}: SettingsModalProps) {
  const difficulties: BotDifficulty[] = ['easy', 'medium', 'hard'];

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-[#0F172A]/85">
      <div className="animate-modal-pop w-full max-w-lg bg-[#0F172A] border-2 border-slate-700 rounded-2xl p-6 shadow-2xl max-h-[90vh] overflow-y-auto arcade-scroll">
        <div className="flex items-center justify-between pb-3 border-b border-slate-800">
          <h2 className="font-display text-2xl font-bold text-white">Game Settings</h2>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 flex items-center justify-center cursor-pointer"
            aria-label="Close settings"
          >
            <X size={18} />
          </button>
        </div>

        <div className="space-y-5 mt-5">
          {/* Audio section */}
          <div className="space-y-3">
            <h3 className="text-sm font-semibold text-slate-200">Audio</h3>
            <div className="flex items-center justify-between">
              <span className="text-sm text-slate-300">Sound Effects</span>
              <button
                type="button"
                onClick={() => onChange({ ...settings, soundEnabled: !settings.soundEnabled })}
                className={`w-16 h-8 rounded-lg text-xs font-bold cursor-pointer ${
                  settings.soundEnabled
                    ? 'bg-emerald-500 text-[#052E16]'
                    : 'bg-slate-800 text-slate-400 border border-slate-700'
                }`}
              >
                {settings.soundEnabled ? 'ON' : 'OFF'}
              </button>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={settings.sfxVolume}
              onChange={(e) => onChange({ ...settings, sfxVolume: Number(e.target.value) })}
              className="w-full accent-emerald-400"
              aria-label="Sound effects volume"
            />

            <div className="flex items-center justify-between pt-1">
              <span className="text-sm text-slate-300">Arcade Music</span>
              <button
                type="button"
                onClick={() => onChange({ ...settings, musicEnabled: !settings.musicEnabled })}
                className={`w-16 h-8 rounded-lg text-xs font-bold cursor-pointer ${
                  settings.musicEnabled
                    ? 'bg-sky-500 text-white'
                    : 'bg-slate-800 text-slate-400 border border-slate-700'
                }`}
              >
                {settings.musicEnabled ? 'ON' : 'OFF'}
              </button>
            </div>
            <input
              type="range"
              min={0}
              max={0.8}
              step={0.05}
              value={settings.musicVolume}
              onChange={(e) => onChange({ ...settings, musicVolume: Number(e.target.value) })}
              className="w-full accent-sky-400"
              aria-label="Music volume"
            />
          </div>

          {/* Solo practice options */}
          <div className="space-y-3 pt-4 border-t border-slate-800">
            <h3 className="text-sm font-semibold text-slate-200">Solo Practice Setup</h3>

            <div>
              <span className="block text-xs text-slate-400 mb-1.5">AI Difficulty</span>
              <div className="grid grid-cols-3 gap-2">
                {difficulties.map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => onChange({ ...settings, botDifficulty: d })}
                    className={`h-9 rounded-lg text-xs font-semibold capitalize cursor-pointer ${
                      settings.botDifficulty === d
                        ? 'bg-amber-400 text-[#0F172A]'
                        : 'bg-slate-800 text-slate-200 hover:bg-slate-700'
                    }`}
                  >
                    {d}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <span className="block text-xs text-slate-400 mb-1.5">
                AI Opponents: {botCount} ({botCount + 1} total players)
              </span>
              <div className="grid grid-cols-4 gap-2">
                {[1, 3, 5, 7].map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => onBotCountChange(c)}
                    className={`h-9 rounded-lg text-xs font-semibold tabular-nums cursor-pointer ${
                      botCount === c
                        ? 'bg-sky-500 text-white'
                        : 'bg-slate-800 text-slate-200 hover:bg-slate-700'
                    }`}
                  >
                    {c} Bots
                  </button>
                ))}
              </div>
            </div>

            <div>
              <span className="block text-xs text-slate-400 mb-1.5">Match Duration</span>
              <div className="grid grid-cols-3 gap-2">
                {DURATION_OPTIONS.map((sec) => (
                  <button
                    key={sec}
                    type="button"
                    onClick={() => onChange({ ...settings, preferredDurationSec: sec })}
                    className={`h-9 rounded-lg text-xs font-semibold tabular-nums cursor-pointer ${
                      settings.preferredDurationSec === sec
                        ? 'bg-amber-400 text-[#0F172A]'
                        : 'bg-slate-800 text-slate-200 hover:bg-slate-700'
                    }`}
                  >
                    {sec}s
                  </button>
                ))}
              </div>
            </div>

            <div>
              <span className="block text-xs text-slate-400 mb-1.5">Preferred Map</span>
              <div className="grid grid-cols-3 gap-2">
                {MAP_PRESETS.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => onChange({ ...settings, preferredMapId: m.id })}
                    className={`h-9 px-2 rounded-lg text-xs font-semibold truncate cursor-pointer ${
                      settings.preferredMapId === m.id
                        ? 'bg-emerald-500 text-[#052E16]'
                        : 'bg-slate-800 text-slate-200 hover:bg-slate-700'
                    }`}
                  >
                    {m.name}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Power-Up reference */}
          <div className="space-y-2 pt-4 border-t border-slate-800">
            <h3 className="text-sm font-semibold text-slate-200">Power-Ups</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {(Object.keys(POWERUP_CONFIGS) as PowerUpType[]).map((t) => {
                const cfg = POWERUP_CONFIGS[t];
                return (
                  <div
                    key={t}
                    className="flex items-center gap-2.5 px-3 py-2 rounded-xl bg-slate-800/70 border border-slate-700/70"
                  >
                    <PowerUpIcon type={t} size={28} />
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-white">{cfg.label}</div>
                      <div className="text-[11px] text-slate-400 leading-snug">{cfg.shortDesc}</div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="btn-arcade w-full h-11 mt-6 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-white font-display font-bold text-base cursor-pointer"
        >
          Done
        </button>
      </div>
    </div>
  );
}
