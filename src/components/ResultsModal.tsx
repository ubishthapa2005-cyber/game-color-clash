import { Home, RotateCcw, Trophy } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { CHARACTER_MAP } from '../shared/constants.ts';
import type { MatchResult } from '../shared/types.ts';
import { CharacterAvatar } from './CharacterAvatar.tsx';

interface ResultsModalProps {
  result: MatchResult;
  localPlayerId: string | null;
  isOnline: boolean;
  rematchReadyCount: number;
  humanCount: number;
  myWantsRematch: boolean;
  onRematch: () => void;
  onExit: () => void;
}

export function ResultsModal({
  result,
  localPlayerId,
  isOnline,
  rematchReadyCount,
  humanCount,
  myWantsRematch,
  onRematch,
  onExit,
}: ResultsModalProps) {
  const mapCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const winner = result.entries[0];
  const iWon = !result.isDraw && result.winnerId === localPlayerId;

  // Draw crisp final painted territory minimap
  useEffect(() => {
    const canvas = mapCanvasRef.current;
    if (!canvas || result.finalTiles.length === 0) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const tilePx = 6;
    canvas.width = result.cols * tilePx;
    canvas.height = result.rows * tilePx;

    const slotColors: string[] = [];
    result.entries.forEach((e) => {
      slotColors[e.slotIndex] = CHARACTER_MAP[e.characterId].color;
    });

    for (let r = 0; r < result.rows; r++) {
      for (let c = 0; c < result.cols; c++) {
        const val = result.finalTiles[r * result.cols + c];
        if (val === -1) ctx.fillStyle = '#334155';
        else if (val === 0) ctx.fillStyle = '#E2E8F0';
        else ctx.fillStyle = slotColors[val - 1] ?? '#94A3B8';
        ctx.fillRect(c * tilePx, r * tilePx, tilePx, tilePx);
      }
    }
  }, [result]);

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-[#0F172A]/85">
      <div className="animate-modal-pop w-full max-w-2xl bg-[#0F172A] border-2 border-slate-700 rounded-2xl p-6 shadow-2xl max-h-[92vh] overflow-y-auto arcade-scroll">
        {/* Top victory header */}
        <div className="text-center pb-4 border-b border-slate-800">
          <div className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-amber-400/15 border border-amber-400/40 text-amber-300 mb-2">
            <Trophy size={26} />
          </div>
          <h2 className="font-display text-3xl sm:text-4xl font-bold text-white">
            {result.isDraw
              ? 'Tie Match!'
              : iWon
              ? 'Victory!'
              : `${winner?.name ?? 'Winner'} Wins!`}
          </h2>
          <p className="text-xs text-slate-400 mt-1 tabular-nums">
            {result.durationSec}s Match · {result.totalPaintableTiles} Paintable Tiles ·{' '}
            {winner?.territoryPct.toFixed(1)}% Winning Share
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-5 gap-5 mt-5">
          {/* Standings table */}
          <div className="md:col-span-3 space-y-1.5">
            {result.entries.map((entry) => {
              const isMe = entry.playerId === localPlayerId;
              const isFirst = entry.rank === 1 && !result.isDraw;
              return (
                <div
                  key={entry.playerId}
                  className={`flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl border ${
                    isMe
                      ? 'bg-slate-800 border-amber-400/70'
                      : isFirst
                      ? 'bg-slate-800/80 border-slate-600'
                      : 'bg-slate-800/45 border-slate-800'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className={`w-6 text-center font-display font-bold text-lg tabular-nums ${
                        entry.rank === 1
                          ? 'text-amber-300'
                          : entry.rank === 2
                          ? 'text-slate-300'
                          : entry.rank === 3
                          ? 'text-orange-300'
                          : 'text-slate-500'
                      }`}
                    >
                      {entry.rank}
                    </span>
                    <CharacterAvatar characterId={entry.characterId} size={32} />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 text-sm font-semibold text-white truncate">
                        <span className="truncate">{entry.name}</span>
                        {isMe && <span className="text-xs text-amber-300">(You)</span>}
                      </div>
                      <div className="text-[11px] text-slate-400 tabular-nums">
                        {entry.tilesCaptured} painted · {entry.tilesStolen} stolen ·{' '}
                        {entry.powerUpsUsed} items
                      </div>
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <div
                      className="font-mono-tabular text-base font-bold"
                      style={{ color: entry.color }}
                    >
                      {entry.territoryPct.toFixed(1)}%
                    </div>
                    <div className="text-[10px] text-slate-400 tabular-nums">
                      {entry.tilesOwned} tiles
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Final arena map snapshot */}
          <div className="md:col-span-2 flex flex-col items-center justify-center bg-slate-900/90 border border-slate-800 rounded-xl p-3">
            <span className="text-[11px] font-semibold text-slate-400 mb-2">Final Arena Map</span>
            <canvas
              ref={mapCanvasRef}
              className="w-full max-w-[190px] aspect-square rounded-lg border-2 border-slate-700"
            />
          </div>
        </div>

        {/* Actions */}
        <div className="flex flex-wrap items-center justify-between gap-3 mt-6 pt-4 border-t border-slate-800">
          <button
            type="button"
            onClick={onExit}
            className="btn-arcade h-11 px-5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-100 text-sm font-semibold flex items-center gap-2 cursor-pointer whitespace-nowrap"
          >
            <Home size={16} />
            Back to Menu
          </button>

          <button
            type="button"
            onClick={onRematch}
            disabled={isOnline && myWantsRematch && humanCount > 1}
            className="btn-arcade h-11 px-6 rounded-xl bg-[#22C55E] hover:bg-[#16A34A] disabled:bg-slate-700 disabled:text-slate-300 text-[#052E16] font-display font-bold text-base flex items-center gap-2 shadow-[0_4px_0_#15803D] disabled:shadow-none cursor-pointer whitespace-nowrap"
          >
            <RotateCcw size={18} />
            {isOnline && humanCount > 1
              ? myWantsRematch
                ? `Waiting (${rematchReadyCount}/${humanCount})`
                : `Rematch (${rematchReadyCount}/${humanCount})`
              : 'Play Again'}
          </button>
        </div>
      </div>
    </div>
  );
}
