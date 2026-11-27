import { X, KeyRound, Copy, Check, Lock, Calendar, Clock, Users, Trophy } from 'lucide-react';
import { useEffect, useState } from 'react';
import { api } from '../api/client';
import type { RoomDetails, Tournament } from '../types';

interface MatchRoomModalProps {
  tournament: Tournament | null;
  onClose: () => void;
}

export function MatchRoomModal({ tournament, onClose }: MatchRoomModalProps) {
  const [room, setRoom] = useState<RoomDetails | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [copiedField, setCopiedField] = useState<'id' | 'pass' | null>(null);

  useEffect(() => {
    if (!tournament) {
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError('');
    setRoom(null);

    api
      .getRoomDetails(tournament.id)
      .then((data) => {
        if (!cancelled) {
          setRoom(data);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Unable to fetch room credentials.');
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [tournament]);

  if (!tournament) {
    return null;
  }

  const copyValue = async (val: string, field: 'id' | 'pass') => {
    try {
      await navigator.clipboard.writeText(val);
      setCopiedField(field);
      window.setTimeout(() => setCopiedField(null), 1800);
    } catch {
      // Clipboard fallback ignored
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Match Room Details"
    >
      <div className="w-full sm:max-w-lg rounded-t-3xl sm:rounded-2xl bg-[#0a1936] border border-cyan-400/50 text-slate-100 shadow-2xl overflow-hidden max-h-[92vh] flex flex-col">
        <div className="px-5 py-4 bg-gradient-to-r from-[#0e2a62] to-[#0a1936] border-b border-cyan-400/25 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <KeyRound className="w-5 h-5 text-cyan-400" />
            <h2 className="font-display text-lg font-bold text-white">Match Room Details</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close room modal"
            className="min-w-[40px] min-h-[40px] rounded-xl hover:bg-white/10 flex items-center justify-center text-slate-300"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4">
          <div className="rounded-xl bg-[#061024] border border-cyan-400/25 p-4">
            <p className="text-xs font-mono text-cyan-300">#{tournament.code}</p>
            <h3 className="font-display text-lg font-bold text-white mt-0.5">{tournament.name}</h3>
            <div className="flex flex-wrap items-center gap-3 text-xs text-slate-300 mt-2 font-mono tabular-nums">
              <span className="inline-flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5 text-cyan-400" />
                {tournament.matchDate}
              </span>
              <span className="inline-flex items-center gap-1">
                <Clock className="w-3.5 h-3.5 text-cyan-400" />
                {tournament.matchTime}
              </span>
              <span>Status: {tournament.matchStatus}</span>
            </div>
          </div>

          {loading ? (
            <div className="py-10 text-center text-sm text-slate-300">
              Verifying participant authorization...
            </div>
          ) : error ? (
            <div className="rounded-xl bg-[#061024] border border-amber-400/40 p-5 text-center space-y-2.5">
              <Lock className="w-9 h-9 text-amber-300 mx-auto" />
              <h4 className="font-display text-base font-bold text-white">
                Protected Room Credentials
              </h4>
              <p className="text-xs sm:text-sm text-slate-300">{error}</p>
            </div>
          ) : room ? (
            <>
              {/* Room ID & Password Box */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="rounded-xl bg-[#061024] border border-cyan-400/50 p-3.5 flex items-center justify-between gap-2">
                  <div>
                    <p className="text-[11px] text-slate-400">Room ID</p>
                    <p className="font-mono text-lg font-bold text-cyan-300 tabular-nums">
                      {room.roomId}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => copyValue(room.roomId, 'id')}
                    className="min-h-[40px] px-3 rounded-lg bg-cyan-400/15 hover:bg-cyan-400/25 text-cyan-200 text-xs font-semibold flex items-center gap-1"
                  >
                    {copiedField === 'id' ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                    <span>{copiedField === 'id' ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>

                <div className="rounded-xl bg-[#061024] border border-cyan-400/50 p-3.5 flex items-center justify-between gap-2">
                  <div>
                    <p className="text-[11px] text-slate-400">Room Password</p>
                    <p className="font-mono text-lg font-bold text-cyan-300 tabular-nums">
                      {room.roomPassword}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => copyValue(room.roomPassword, 'pass')}
                    className="min-h-[40px] px-3 rounded-lg bg-cyan-400/15 hover:bg-cyan-400/25 text-cyan-200 text-xs font-semibold flex items-center gap-1"
                  >
                    {copiedField === 'pass' ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                    <span>{copiedField === 'pass' ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>
              </div>

              <div className="rounded-xl bg-[#061024] border border-cyan-400/20 p-3.5 text-xs sm:text-sm text-slate-200">
                <p className="font-semibold text-cyan-300 mb-1">Match Instructions</p>
                <p>{room.matchInstructions}</p>
              </div>

              <div className="rounded-xl bg-[#061024] border border-cyan-400/20 p-3.5 text-xs">
                <div className="flex items-center justify-between mb-2">
                  <span className="font-semibold text-white inline-flex items-center gap-1.5">
                    <Trophy className="w-4 h-4 text-amber-400" />
                    Result Status: {room.resultStatus}
                  </span>
                </div>
                <p className="text-slate-300">
                  {room.winnerInfo || 'Winners will be published right after match verification.'}
                </p>
              </div>

              <div>
                <p className="text-xs font-semibold text-slate-300 mb-2 inline-flex items-center gap-1.5">
                  <Users className="w-4 h-4 text-cyan-400" />
                  Registered Players ({room.registeredPlayers.length})
                </p>
                <div className="divide-y divide-cyan-400/15 rounded-xl bg-[#061024] border border-cyan-400/20 max-h-40 overflow-y-auto">
                  {room.registeredPlayers.map((p, i) => (
                    <div key={`${p.username}-${i}`} className="px-3.5 py-2 flex items-center justify-between text-xs">
                      <span className="text-white font-medium">{p.username}</span>
                      <span className="text-slate-400">{p.teamName}</span>
                      <span className="font-mono text-cyan-300">{p.gameUidMasked}</span>
                    </div>
                  ))}
                </div>
              </div>
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}
