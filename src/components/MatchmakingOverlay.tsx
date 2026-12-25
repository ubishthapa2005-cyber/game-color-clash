import { Loader2, X } from 'lucide-react';

interface MatchmakingOverlayProps {
  queueSize: number;
  minPlayers: number;
  countdownSec: number | null;
  onCancel: () => void;
}

export function MatchmakingOverlay({
  queueSize,
  minPlayers,
  countdownSec,
  onCancel,
}: MatchmakingOverlayProps) {
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-[#0F172A]/85">
      <div className="animate-modal-pop w-full max-w-sm bg-[#0F172A] border-2 border-slate-700 rounded-2xl p-6 text-center shadow-2xl">
        <div className="w-14 h-14 mx-auto mb-4 rounded-2xl bg-sky-500/15 border border-sky-400/40 flex items-center justify-center text-sky-400">
          <Loader2 size={28} className="animate-spin" />
        </div>

        <h2 className="font-display text-2xl font-bold text-white mb-1">
          {countdownSec !== null ? 'Match Found!' : 'Finding Players…'}
        </h2>
        <p className="text-sm text-slate-300 tabular-nums mb-5">
          {countdownSec !== null
            ? `Launching in ${countdownSec}s with ${queueSize} players`
            : `${queueSize} of ${minPlayers}+ players waiting in queue`}
        </p>

        <p className="text-xs text-slate-400 mb-6">
          Open this app in a second browser window or share the URL to test real online matchmaking with friends.
        </p>

        <button
          type="button"
          onClick={onCancel}
          className="btn-arcade w-full h-10 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-200 text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer"
        >
          <X size={16} />
          Cancel Search
        </button>
      </div>
    </div>
  );
}
