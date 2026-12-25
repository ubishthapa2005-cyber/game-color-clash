import { ArrowRight, RefreshCw, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { RoomPublicSummary } from '../shared/types.ts';

interface JoinRoomModalProps {
  errorMsg: string | null;
  onJoinCode: (code: string) => void;
  onClose: () => void;
}

export function JoinRoomModal({ errorMsg, onJoinCode, onClose }: JoinRoomModalProps) {
  const [code, setCode] = useState('');
  const [rooms, setRooms] = useState<RoomPublicSummary[]>([]);
  const [loading, setLoading] = useState(false);

  const fetchRooms = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/rooms');
      if (res.ok) {
        const data = (await res.json()) as { rooms: RoomPublicSummary[] };
        setRooms(data.rooms);
      }
    } catch {
      // ignore network blip
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void fetchRooms();
  }, []);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = code.trim().toUpperCase();
    if (clean.length >= 4) {
      onJoinCode(clean);
    }
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-[#0F172A]/85">
      <div className="animate-modal-pop w-full max-w-md bg-[#0F172A] border-2 border-slate-700 rounded-2xl p-6 shadow-2xl">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-display text-2xl font-bold text-white">Join Room</h2>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 flex items-center justify-center cursor-pointer"
            aria-label="Close join dialog"
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={submit} className="space-y-3">
          <label htmlFor="room-code-input" className="block text-xs font-semibold text-slate-400">
            Enter 6-character room code
          </label>
          <div className="flex gap-2">
            <input
              id="room-code-input"
              type="text"
              maxLength={8}
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
              placeholder="ABC123"
              autoFocus
              className="flex-1 h-11 px-4 rounded-xl bg-slate-800 border border-slate-600 font-mono-tabular text-lg font-bold tracking-widest text-amber-300 placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
            />
            <button
              type="submit"
              disabled={code.trim().length < 4}
              className="btn-arcade h-11 px-5 rounded-xl bg-[#0EA5E9] hover:bg-[#0284C7] disabled:bg-slate-700 disabled:text-slate-400 text-white font-display font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              Join
              <ArrowRight size={16} />
            </button>
          </div>
          {errorMsg && (
            <p className="px-3 py-2 rounded-lg bg-rose-500/15 border border-rose-500/40 text-xs text-rose-200">
              {errorMsg}
            </p>
          )}
        </form>

        <div className="mt-6 pt-4 border-t border-slate-800">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-slate-400">Open Lobbies</span>
            <button
              type="button"
              onClick={fetchRooms}
              className="text-xs text-sky-400 hover:text-sky-300 flex items-center gap-1 cursor-pointer"
            >
              <RefreshCw size={12} className={loading ? 'animate-spin' : ''} />
              Refresh
            </button>
          </div>

          {rooms.length === 0 ? (
            <p className="text-xs text-slate-500 py-4 text-center">
              No open rooms yet — create one and share the code!
            </p>
          ) : (
            <div className="space-y-1.5 max-h-44 overflow-y-auto arcade-scroll">
              {rooms.map((r) => (
                <button
                  key={r.roomId}
                  type="button"
                  onClick={() => onJoinCode(r.roomCode)}
                  className="w-full flex items-center justify-between px-3 py-2.5 rounded-xl bg-slate-800/80 hover:bg-slate-700 border border-slate-700 text-left cursor-pointer"
                >
                  <div>
                    <div className="text-sm font-semibold text-white">
                      {r.hostName}&apos;s Room
                    </div>
                    <div className="text-[11px] text-slate-400 tabular-nums">
                      {r.playerCount}/{r.maxPlayers} players · {r.durationSec}s
                    </div>
                  </div>
                  <span className="font-mono-tabular text-sm font-bold text-amber-300">
                    {r.roomCode}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
