import { ChevronLeft, Wallet, CheckCircle2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { api } from '../api/client';
import type { RegistrationRecord, Tournament, UserProfile } from '../types';
import { CoinIcon } from './CoinIcon';

interface JoinTournamentModalProps {
  tournament: Tournament | null;
  allTournaments: Tournament[];
  user: UserProfile | null;
  registrations: RegistrationRecord[];
  onClose: () => void;
  onSuccess: (updatedTournament: Tournament, updatedUser: UserProfile, reg: RegistrationRecord) => void;
  onOpenAuth: () => void;
}

export function JoinTournamentModal({
  tournament,
  user,
  onClose,
  onSuccess,
  onOpenAuth,
}: JoinTournamentModalProps) {
  const [step, setStep] = useState<'slots' | 'details' | 'confirm' | 'done'>('slots');
  const [selectedTeam, setSelectedTeam] = useState<number | null>(null);
  const [selectedPos, setSelectedPos] = useState<number | null>(null);
  const [inGameName, setInGameName] = useState(user?.username || '');
  const [inGameId, setInGameId] = useState(user?.gameUid || '');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [successReg, setSuccessReg] = useState<RegistrationRecord | null>(null);

  useEffect(() => {
    if (tournament) {
      setStep('slots');
      setSelectedTeam(null);
      setSelectedPos(null);
      setError('');
      setSuccessReg(null);
    }
  }, [tournament]);

  useEffect(() => {
    if (user) {
      setInGameName(user.username);
      setInGameId(user.gameUid);
    }
  }, [user]);

  if (!tournament) {
    return null;
  }

  const positionsPerTeam =
    tournament.matchType === 'Squad' ? 4 : tournament.matchType === 'Duo' ? 2 : 1;
  const teamCount = Math.max(4, Math.ceil(tournament.totalSlots / positionsPerTeam));

  const isSlotTaken = (teamNum: number, posNum: number) =>
    tournament.participants.some(
      (p) => p.teamSlot === teamNum && p.positionSlot === posNum,
    );

  const handleSlotContinue = () => {
    if (!user) {
      onOpenAuth();
      return;
    }
    if (!selectedTeam || !selectedPos) {
      setError('Please select an available Team & Position slot.');
      return;
    }
    setError('');
    setStep('details');
  };

  const handleSaveDetails = (e: React.FormEvent) => {
    e.preventDefault();
    if (inGameName.trim().length < 2) {
      setError('Please enter your valid In-Game Name.');
      return;
    }
    if (!/^\d{8,12}$/.test(inGameId.trim())) {
      setError('In-Game UID must be 8–12 digits.');
      return;
    }
    setError('');
    setStep('confirm');
  };

  const handleFinalJoin = async () => {
    if (!user || !selectedTeam || !selectedPos) return;
    setError('');
    setSubmitting(true);
    try {
      const res = await api.joinTournament(tournament.id, {
        playerUsername: inGameName.trim(),
        gameUid: inGameId.trim(),
        teamName: `Team ${selectedTeam}`,
        teamSlot: selectedTeam,
        positionSlot: selectedPos,
        teamMembers: [],
      });
      setSuccessReg(res.registration);
      setStep('done');
      onSuccess(res.tournament, res.user, res.registration);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to join match.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Joining Match"
    >
      <div className="w-full h-full sm:h-auto sm:max-h-[92vh] sm:max-w-lg sm:rounded-2xl bg-[#081833] text-white shadow-2xl overflow-hidden flex flex-col">
        {/* Top Bar matching Screenshots 3, 5, 10 */}
        <div className="h-14 px-3 bg-[#081730] border-b border-white/10 flex items-center justify-between shrink-0">
          <button
            type="button"
            onClick={() => {
              if (step === 'details') setStep('slots');
              else if (step === 'confirm') setStep('details');
              else onClose();
            }}
            aria-label="Back"
            className="min-w-[44px] min-h-[44px] rounded-xl hover:bg-white/10 flex items-center justify-center"
          >
            <ChevronLeft className="w-6 h-6" />
          </button>
          <h2 className="font-display text-base sm:text-lg font-bold">Joining Match</h2>
          <div className="w-[44px]" />
        </div>

        {/* STEP 1: Team & Position Slot Grid (Screenshot 3) */}
        {step === 'slots' && (
          <>
            <div className="flex-1 overflow-y-auto p-4 space-y-2">
              {error && (
                <div className="rounded-xl bg-rose-500/20 border border-rose-400/50 px-3.5 py-2.5 text-xs text-rose-200 mb-3">
                  {error}
                </div>
              )}

              {Array.from({ length: teamCount }, (_, i) => i + 1).map((teamNum) => (
                <div
                  key={teamNum}
                  className="py-2.5 border-b border-white/10 flex items-center justify-between gap-4"
                >
                  <span className="text-sm sm:text-base font-medium text-slate-100">
                    Team {teamNum}
                  </span>
                  <div className="flex items-center gap-5">
                    {Array.from({ length: positionsPerTeam }, (_, j) => j + 1).map((posNum) => {
                      const taken = isSlotTaken(teamNum, posNum);
                      const isPicked = selectedTeam === teamNum && selectedPos === posNum;
                      return (
                        <button
                          key={posNum}
                          type="button"
                          disabled={taken}
                          onClick={() => {
                            setSelectedTeam(teamNum);
                            setSelectedPos(posNum);
                            setError('');
                          }}
                          className="flex items-center gap-2 text-sm font-mono tabular-nums disabled:opacity-45"
                        >
                          <span className="text-slate-200">{posNum}</span>
                          <span
                            className={`w-6 h-6 rounded flex items-center justify-center border transition-colors ${
                              taken
                                ? 'bg-slate-400 border-slate-400 text-slate-900'
                                : isPicked
                                  ? 'bg-[#489cf2] border-[#489cf2] text-white'
                                  : 'bg-white border-white/80 text-transparent'
                            }`}
                          >
                            {taken ? '×' : isPicked ? '✓' : ''}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>

            <div className="p-4 bg-[#081730] border-t border-white/10 shrink-0">
              <button
                type="button"
                onClick={handleSlotContinue}
                className="w-full min-h-[48px] rounded-xl bg-[#ea5446] hover:bg-[#dc4436] text-white font-bold text-base shadow-lg transition-colors"
              >
                Join Now
              </button>
            </div>
          </>
        )}

        {/* STEP 2 & 3 Top Wallet Summary (Screenshots 5 & 10) */}
        {(step === 'details' || step === 'confirm') && (
          <div className="flex-1 overflow-y-auto p-5 space-y-6">
            <div className="flex items-center justify-between gap-4">
              <div className="w-16 h-16 rounded-2xl bg-amber-400/15 border border-amber-400/40 flex items-center justify-center shrink-0">
                <Wallet className="w-9 h-9 text-amber-400" />
              </div>
              <div className="space-y-1.5 text-sm font-medium text-right flex-1">
                <p className="flex items-center justify-end gap-1.5">
                  <span className="text-slate-300">Your Current Balance :</span>
                  <CoinIcon size={16} />
                  <span className="font-mono font-bold text-white">{user?.walletBalance ?? 0}</span>
                </p>
                <p className="flex items-center justify-end gap-1.5">
                  <span className="text-slate-300">Entry Fee Per Person :</span>
                  <CoinIcon size={16} />
                  <span className="font-mono font-bold text-white">{tournament.entryFee}</span>
                </p>
                <p className="flex items-center justify-end gap-1.5">
                  <span className="text-slate-300">Total Payable Amount :</span>
                  <CoinIcon size={16} />
                  <span className="font-mono font-bold text-white">{tournament.entryFee}</span>
                </p>
              </div>
            </div>

            {error && (
              <div className="rounded-xl bg-rose-500/20 border border-rose-400/50 px-3.5 py-2.5 text-xs text-rose-200">
                {error}
              </div>
            )}

            {step === 'details' && (
              <form
                onSubmit={handleSaveDetails}
                className="rounded-xl bg-[#0e1f3d] border border-white/10 overflow-hidden shadow-xl"
              >
                <div className="bg-[#2393e3] py-3 px-4 text-center font-display font-bold text-base text-white">
                  Player Game Details
                </div>
                <div className="p-5 space-y-5">
                  <div>
                    <label className="block text-xs text-slate-300 mb-1">inGameName</label>
                    <input
                      type="text"
                      required
                      value={inGameName}
                      onChange={(e) => setInGameName(e.target.value)}
                      placeholder="Enter Free Fire IGN"
                      className="w-full h-10 bg-transparent border-b border-white/30 text-sm text-white focus:outline-none focus:border-[#2393e3]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-300 mb-1">inGameId</label>
                    <input
                      type="text"
                      required
                      value={inGameId}
                      onChange={(e) => setInGameId(e.target.value)}
                      placeholder="8–12 digit Free Fire UID"
                      className="w-full h-10 bg-transparent border-b border-white/30 text-sm text-white font-mono focus:outline-none focus:border-[#2393e3]"
                    />
                  </div>
                  <p className="text-xs text-slate-300">
                    Make sure you have entered correct inGameName & inGameId
                  </p>
                  <div className="grid grid-cols-2 gap-4 pt-2">
                    <button
                      type="button"
                      onClick={() => setStep('slots')}
                      className="min-h-[44px] rounded-lg bg-[#ea6b6b] hover:bg-[#dc5a5a] text-white font-bold text-sm"
                    >
                      CANCEL
                    </button>
                    <button
                      type="submit"
                      className="min-h-[44px] rounded-lg bg-[#5cd6a5] hover:bg-[#49c392] text-white font-bold text-sm"
                    >
                      SAVE
                    </button>
                  </div>
                </div>
              </form>
            )}

            {step === 'confirm' && (
              <div className="space-y-6">
                {/* White Selected Position Card matching Screenshot 5 */}
                <div className="rounded-xl bg-white text-slate-900 p-5 shadow-xl space-y-4">
                  <h3 className="font-display text-lg font-bold text-center text-[#556681]">
                    Selected Position
                  </h3>
                  <div className="grid grid-cols-3 text-center text-sm font-bold text-[#3f516c]">
                    <span>Team</span>
                    <span>Position</span>
                    <span>InGameName</span>
                  </div>
                  <div className="grid grid-cols-3 text-center text-sm font-medium text-slate-700">
                    <span>Team {selectedTeam}</span>
                    <span className="font-mono">{selectedPos}</span>
                    <span className="truncate">{inGameName}</span>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <button
                    type="button"
                    onClick={() => setStep('details')}
                    className="min-h-[46px] rounded-lg bg-[#ea6b6b] hover:bg-[#dc5a5a] text-white font-bold text-sm"
                  >
                    CANCEL
                  </button>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={handleFinalJoin}
                    className="min-h-[46px] rounded-lg bg-[#5cd6a5] hover:bg-[#49c392] text-white font-bold text-sm disabled:opacity-60"
                  >
                    {submitting ? 'JOINING...' : 'JOIN'}
                  </button>
                </div>

                <p className="text-center text-sm text-slate-300">
                  Note - Please verify your In Game Username/Name before joining
                </p>
              </div>
            )}
          </div>
        )}

        {/* STEP 4: Confirmation */}
        {step === 'done' && successReg && (
          <div className="flex-1 p-6 flex flex-col items-center justify-center text-center space-y-4">
            <div className="w-16 h-16 rounded-full bg-emerald-500/20 border border-emerald-400/50 flex items-center justify-center">
              <CheckCircle2 className="w-9 h-9 text-emerald-400" />
            </div>
            <h3 className="font-display text-xl font-bold text-white">
              Joined #{successReg.tournamentCode}
            </h3>
            <p className="text-sm text-slate-300">
              {successReg.teamName} · Position {successReg.positionSlot ?? 1} · {successReg.playerUsername}
            </p>
            <button
              type="button"
              onClick={onClose}
              className="w-full max-w-xs min-h-[46px] rounded-xl bg-[#7ad300] text-slate-950 font-bold text-sm"
            >
              Done
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
