import { useState } from 'react';
import {
  Award,
  Bell,
  CheckCircle2,
  Download,
  Edit3,
  Eye,
  EyeOff,
  KeyRound,
  Plus,
  Search,
  Trash2,
  Trophy,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { api, type ManageOverviewResponse } from '../../api/client';
import type { AppInteriorConfig, MatchItem, MatchResultRecord, Tournament } from '../../types';
import { exportRowsToCsv, fmtDate } from './adminUtils';

interface AdminArenaTabProps {
  section: 'tournaments' | 'matches' | 'results' | 'wallet' | 'rewards' | 'leaderboard';
  data: ManageOverviewResponse;
  appConfig: AppInteriorConfig;
  isAdmin: boolean;
  onRefresh: () => Promise<void>;
  onToast: (msg: string) => void;
}

export function AdminArenaTab({
  section,
  data,
  appConfig,
  isAdmin,
  onRefresh,
  onToast,
}: AdminArenaTabProps) {
  // Tournament form
  const [trnName, setTrnName] = useState('');
  const [trnDesc, setTrnDesc] = useState('');
  const [trnCategory, setTrnCategory] = useState(appConfig.gameTiles[0]?.category || 'BR FULL MAP');
  const [trnMap, setTrnMap] = useState('Bermuda');
  const [trnType, setTrnType] = useState<'Solo' | 'Duo' | 'Squad'>('Solo');
  const [trnFee, setTrnFee] = useState(25);
  const [trnPrize, setTrnPrize] = useState(1000);
  const [trnPerKill, setTrnPerKill] = useState(10);
  const [trnSlots, setTrnSlots] = useState(48);
  const [trnDate, setTrnDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [trnTime, setTrnTime] = useState('20:30 IST');
  const [trnRegStart, setTrnRegStart] = useState('');
  const [trnRegEnd, setTrnRegEnd] = useState('');
  const [trnReq, setTrnReq] = useState('Mobile Only · Free Fire MAX');
  const [trnRulesText, setTrnRulesText] = useState('');
  const [trnRoomId, setTrnRoomId] = useState('');
  const [trnRoomPass, setTrnRoomPass] = useState('');
  const [trnBannerUrl, setTrnBannerUrl] = useState('');
  const [trnPublished, setTrnPublished] = useState(true);
  const [viewParticipantsTrn, setViewParticipantsTrn] = useState<Tournament | null>(null);
  const [editingTrn, setEditingTrn] = useState<(Tournament & { roomId?: string; roomPassword?: string }) | null>(null);

  // Match form
  const [matTournamentId, setMatTournamentId] = useState('');
  const [matTitle, setMatTitle] = useState('');
  const [matCategory, setMatCategory] = useState(appConfig.gameTiles[0]?.category || 'BR FULL MAP');
  const [matDate, setMatDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [matTime, setMatTime] = useState('21:00 IST');
  const [matType, setMatType] = useState<'Solo' | 'Duo' | 'Squad'>('Solo');
  const [matRoomId, setMatRoomId] = useState('');
  const [matRoomPass, setMatRoomPass] = useState('');
  const [matInstructions, setMatInstructions] = useState('Join custom lobby 10 mins prior to start.');
  const [editingMatch, setEditingMatch] = useState<MatchItem | null>(null);

  // Results form
  const [resTrnId, setResTrnId] = useState('');
  const [resUsername, setResUsername] = useState('');
  const [resUid, setResUid] = useState('');
  const [resPos, setResPos] = useState(1);
  const [resKills, setResKills] = useState(0);
  const [resMatchPts, setResMatchPts] = useState(10);
  const [resPlacePts, setResPlacePts] = useState(15);
  const [resWinnerFlag, setResWinnerFlag] = useState(true);
  const [resScreenshot, setResScreenshot] = useState('');
  const [resNotes, setResNotes] = useState('');
  const [disputeModalResult, setDisputeModalResult] = useState<MatchResultRecord | null>(null);
  const [disputeNote, setDisputeNote] = useState('');
  const [disputeStatus, setDisputeStatus] = useState<'Pending' | 'Resolved'>('Resolved');

  // Wallet records & adjustment
  const [txSearch, setTxSearch] = useState('');
  const [txTypeFilter, setTxTypeFilter] = useState('all');
  const [adjUserId, setAdjUserId] = useState('');
  const [adjDirection, setAdjDirection] = useState<'credit' | 'debit'>('credit');
  const [adjAmount, setAdjAmount] = useState(50);
  const [adjReason, setAdjReason] = useState('');

  // Rewards form
  const [rewName, setRewName] = useState('');
  const [rewDesc, setRewDesc] = useState('');
  const [rewPoints, setRewPoints] = useState(100);
  const [rewTrnId, setRewTrnId] = useState('');
  const [rewWinner, setRewWinner] = useState('');
  const [rewFilter, setRewFilter] = useState<'All' | 'Pending' | 'Completed'>('All');

  // Leaderboard form
  const [lbUsername, setLbUsername] = useState('');
  const [lbUid, setLbUid] = useState('');
  const [lbScope, setLbScope] = useState<'Global' | 'Weekly' | 'Monthly' | 'Tournament'>('Global');
  const [lbPoints, setLbPoints] = useState(100);

  // =========================================================================
  // TOURNAMENTS SECTION
  // =========================================================================
  if (section === 'tournaments') {
    const handleCreate = async (e: React.FormEvent) => {
      e.preventDefault();
      try {
        await api.createTournament({
          name: trnName,
          description: trnDesc,
          gameCategory: trnCategory,
          gameMode: trnCategory,
          mapName: trnMap,
          matchType: trnType,
          entryFee: trnFee,
          prizePool: trnPrize,
          perKillReward: trnPerKill,
          totalSlots: trnSlots,
          matchDate: trnDate,
          matchTime: trnTime,
          regStartTime: trnRegStart,
          regEndTime: trnRegEnd,
          entryRequirements: trnReq,
          rulesText: trnRulesText,
          roomId: trnRoomId,
          roomPassword: trnRoomPass,
          bannerUrl: trnBannerUrl.trim() || undefined,
          published: trnPublished,
        });
        setTrnName('');
        setTrnDesc('');
        setTrnBannerUrl('');
        onToast('Tournament saved.');
        await onRefresh();
      } catch (err) {
        onToast(err instanceof Error ? err.message : 'Failed to create tournament.');
      }
    };

    const handleSaveEditTrn = async (e: React.FormEvent) => {
      e.preventDefault();
      if (!editingTrn) return;
      try {
        await api.updateTournamentManage(editingTrn.id, {
          name: editingTrn.name,
          description: editingTrn.description,
          gameCategory: editingTrn.gameCategory,
          mapName: editingTrn.mapName,
          matchType: editingTrn.matchType,
          entryFee: editingTrn.entryFee,
          prizePool: editingTrn.prizePool,
          perKillReward: editingTrn.perKillReward,
          totalSlots: editingTrn.totalSlots,
          matchDate: editingTrn.matchDate,
          matchTime: editingTrn.matchTime,
          matchStatus: editingTrn.matchStatus,
          published: editingTrn.published,
          roomId: editingTrn.roomId,
          roomPassword: editingTrn.roomPassword,
          bannerUrl: editingTrn.bannerUrl,
        });
        setEditingTrn(null);
        onToast('Tournament updated.');
        await onRefresh();
      } catch (err) {
        onToast(err instanceof Error ? err.message : 'Update failed.');
      }
    };

    return (
      <div className="space-y-6">
        <form onSubmit={handleCreate} className="rounded-2xl bg-[#0b1b3a] border border-cyan-400/25 p-5 space-y-3.5 text-xs">
          <h3 className="font-display text-base font-bold text-white inline-flex items-center gap-2">
            <Plus className="w-4 h-4 text-cyan-400" />
            Create New Tournament
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              type="text"
              required
              value={trnName}
              onChange={(e) => setTrnName(e.target.value)}
              placeholder="Tournament Title"
              className="h-10 px-3 rounded-xl bg-[#061024] border border-white/15 text-white"
            />
            <select
              value={trnCategory}
              onChange={(e) => setTrnCategory(e.target.value)}
              className="h-10 px-3 rounded-xl bg-[#061024] border border-white/15 text-white"
            >
              {appConfig.gameTiles.map((g) => (
                <option key={g.category} value={g.category}>
                  {g.category}
                </option>
              ))}
            </select>
            <select
              value={trnType}
              onChange={(e) => setTrnType(e.target.value as 'Solo' | 'Duo' | 'Squad')}
              className="h-10 px-3 rounded-xl bg-[#061024] border border-white/15 text-white"
            >
              <option value="Solo">Solo</option>
              <option value="Duo">Duo</option>
              <option value="Squad">Squad</option>
            </select>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-6 gap-3">
            <input type="text" value={trnMap} onChange={(e) => setTrnMap(e.target.value)} placeholder="Map" className="h-10 px-3 rounded-xl bg-[#061024] border border-white/15 text-white" />
            <input type="number" value={trnFee} onChange={(e) => setTrnFee(Number(e.target.value))} placeholder="Entry ₹" className="h-10 px-3 rounded-xl bg-[#061024] border border-white/15 text-white font-mono" />
            <input type="number" value={trnPrize} onChange={(e) => setTrnPrize(Number(e.target.value))} placeholder="Prize ₹" className="h-10 px-3 rounded-xl bg-[#061024] border border-white/15 text-white font-mono" />
            <input type="number" value={trnPerKill} onChange={(e) => setTrnPerKill(Number(e.target.value))} placeholder="Per Kill ₹" className="h-10 px-3 rounded-xl bg-[#061024] border border-white/15 text-white font-mono" />
            <input type="number" value={trnSlots} onChange={(e) => setTrnSlots(Number(e.target.value))} placeholder="Slots" className="h-10 px-3 rounded-xl bg-[#061024] border border-white/15 text-white font-mono" />
            <input type="text" value={trnDate} onChange={(e) => setTrnDate(e.target.value)} placeholder="YYYY-MM-DD" className="h-10 px-3 rounded-xl bg-[#061024] border border-white/15 text-white font-mono" />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <input type="text" value={trnTime} onChange={(e) => setTrnTime(e.target.value)} placeholder="Match Time" className="h-10 px-3 rounded-xl bg-[#061024] border border-white/15 text-white" />
            <input type="text" value={trnRegStart} onChange={(e) => setTrnRegStart(e.target.value)} placeholder="Reg Start (optional)" className="h-10 px-3 rounded-xl bg-[#061024] border border-white/15 text-white" />
            <input type="text" value={trnRegEnd} onChange={(e) => setTrnRegEnd(e.target.value)} placeholder="Reg End (optional)" className="h-10 px-3 rounded-xl bg-[#061024] border border-white/15 text-white" />
            <input type="text" value={trnReq} onChange={(e) => setTrnReq(e.target.value)} placeholder="Entry Requirements" className="h-10 px-3 rounded-xl bg-[#061024] border border-white/15 text-white" />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input type="text" value={trnRoomId} onChange={(e) => setTrnRoomId(e.target.value)} placeholder="Room ID (optional)" className="h-10 px-3 rounded-xl bg-[#061024] border border-white/15 text-white font-mono" />
            <input type="text" value={trnRoomPass} onChange={(e) => setTrnRoomPass(e.target.value)} placeholder="Room Password (optional)" className="h-10 px-3 rounded-xl bg-[#061024] border border-white/15 text-white font-mono" />
            <input type="text" value={trnBannerUrl} onChange={(e) => setTrnBannerUrl(e.target.value)} placeholder="Banner Image URL (https://...)" className="h-10 px-3 rounded-xl bg-[#061024] border border-white/15 text-white" />
          </div>
          {trnBannerUrl && (
            <img src={trnBannerUrl} alt="Banner preview" referrerPolicy="no-referrer" className="w-44 h-20 rounded-xl object-cover border border-white/15" />
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <textarea rows={2} value={trnDesc} onChange={(e) => setTrnDesc(e.target.value)} placeholder="Tournament Description..." className="p-3 rounded-xl bg-[#061024] border border-white/15 text-white" />
            <textarea rows={2} value={trnRulesText} onChange={(e) => setTrnRulesText(e.target.value)} placeholder="Custom Rules (one per line, optional)..." className="p-3 rounded-xl bg-[#061024] border border-white/15 text-white" />
          </div>
          <div className="flex items-center justify-between gap-3">
            <label className="inline-flex items-center gap-2 text-slate-300 cursor-pointer">
              <input type="checkbox" checked={trnPublished} onChange={(e) => setTrnPublished(e.target.checked)} />
              <span>Publish immediately to User Panel</span>
            </label>
            <button type="submit" className="h-10 px-5 rounded-xl bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-bold">
              Launch Tournament
            </button>
          </div>
        </form>

        {/* Tournaments List */}
        <div className="space-y-3">
          {data.tournaments.length === 0 ? (
            <div className="rounded-2xl bg-[#0b1b3a] border border-cyan-400/20 p-6 text-center text-xs text-slate-400">
              No tournaments yet. Add one above to publish into its game category.
            </div>
          ) : (
            data.tournaments.map((t) => (
              <div key={t.id} className="rounded-2xl bg-[#0b1b3a] border border-cyan-400/25 p-4 space-y-3 text-xs">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <img src={t.bannerUrl} alt={t.name} referrerPolicy="no-referrer" className="w-16 h-12 rounded-lg object-cover border border-white/10 shrink-0" />
                    <div>
                      <p className="font-mono text-cyan-300">
                        #{t.code} · {t.gameCategory} · {t.matchType} · {t.matchStatus} · {t.published !== false ? 'Published' : 'Unpublished'}
                      </p>
                      <h4 className="font-display text-sm font-bold text-white">{t.name}</h4>
                      <p className="text-slate-400">
                        Slots {t.joinedCount}/{t.totalSlots} · Entry ₹{t.entryFee} · Prize ₹{t.prizePool} · Room: {t.roomId || '—'}/{t.roomPassword || '—'}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        api
                          .updateTournamentManage(t.id, { published: t.published === false })
                          .then(() => {
                            onToast(`${t.code} ${t.published === false ? 'published' : 'unpublished'}.`);
                            void onRefresh();
                          })
                      }
                      className="px-3 py-1.5 rounded-lg bg-[#061024] border border-white/15 text-slate-200 inline-flex items-center gap-1"
                    >
                      {t.published !== false ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      <span>{t.published !== false ? 'Unpublish' : 'Publish'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        api
                          .updateTournamentManage(t.id, { roomRevealed: !t.roomRevealed, matchStatus: !t.roomRevealed ? 'Ongoing' : 'Upcoming' })
                          .then(() => {
                            onToast(`Room visibility updated for ${t.code}.`);
                            void onRefresh();
                          })
                      }
                      className={`px-3 py-1.5 rounded-lg font-semibold inline-flex items-center gap-1 ${
                        t.roomRevealed ? 'bg-emerald-500/20 text-emerald-300' : 'bg-cyan-400 text-slate-950'
                      }`}
                    >
                      <KeyRound className="w-3.5 h-3.5" />
                      <span>{t.roomRevealed ? 'Hide Room' : 'Reveal Room'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setViewParticipantsTrn(t)}
                      className="px-3 py-1.5 rounded-lg bg-[#061024] border border-cyan-400/30 text-cyan-200 inline-flex items-center gap-1"
                    >
                      <Users className="w-3.5 h-3.5" />
                      <span>Players ({t.participants.length})</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingTrn(t)}
                      className="px-3 py-1.5 rounded-lg bg-[#061024] border border-white/15 text-white inline-flex items-center gap-1"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>Edit</span>
                    </button>
                    {t.matchStatus !== 'Cancelled' && (
                      <button
                        type="button"
                        onClick={() =>
                          api
                            .updateTournamentManage(t.id, { matchStatus: 'Cancelled' })
                            .then(() => {
                              onToast(`Cancelled ${t.code} & auto-refunded players.`);
                              void onRefresh();
                            })
                        }
                        className="px-3 py-1.5 rounded-lg bg-amber-500/20 text-amber-200"
                      >
                        Cancel &amp; Refund
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        api.deleteTournament(t.id).then(() => {
                          onToast(`Deleted #${t.code}.`);
                          void onRefresh();
                        })
                      }
                      className="px-2.5 py-1.5 rounded-lg bg-rose-500/20 text-rose-200"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Participants Modal + CSV Export */}
        {viewParticipantsTrn && (
          <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
            <div className="w-full max-w-xl rounded-2xl bg-[#0b1b3a] border border-cyan-400/40 p-5 space-y-4 text-xs">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-base font-bold text-white">
                  Participants · #{viewParticipantsTrn.code} ({viewParticipantsTrn.participants.length})
                </h3>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const regs = data.registrations.filter((r) => r.tournamentId === viewParticipantsTrn.id);
                      exportRowsToCsv(
                        `participants-${viewParticipantsTrn.code}.csv`,
                        ['Username', 'Team', 'UID', 'Status', 'Joined At'],
                        regs.map((r) => [r.playerUsername, r.teamName, r.gameUid, r.status, r.joinedAt]),
                      );
                    }}
                    className="px-3 py-1.5 rounded-lg bg-[#10295c] text-cyan-200 inline-flex items-center gap-1"
                  >
                    <Download className="w-3.5 h-3.5" /> Export CSV
                  </button>
                  <button type="button" onClick={() => setViewParticipantsTrn(null)} className="text-slate-300">
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>
              <div className="max-h-72 overflow-y-auto divide-y divide-white/10">
                {viewParticipantsTrn.participants.length === 0 ? (
                  <p className="py-6 text-center text-slate-400">No players joined yet.</p>
                ) : (
                  viewParticipantsTrn.participants.map((p, idx) => (
                    <div key={idx} className="py-2 flex justify-between">
                      <span className="font-semibold text-white">
                        {p.username} · {p.teamName} {p.teamSlot ? `(Slot ${p.teamSlot}-${p.positionSlot})` : ''}
                      </span>
                      <span className="font-mono text-cyan-300">{p.gameUidMasked}</span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}

        {/* Edit Tournament Modal */}
        {editingTrn && (
          <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
            <form onSubmit={handleSaveEditTrn} className="w-full max-w-lg rounded-2xl bg-[#0b1b3a] border border-cyan-400/40 p-5 space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-base font-bold text-white">Edit #{editingTrn.code}</h3>
                <button type="button" onClick={() => setEditingTrn(null)} className="text-slate-300"><X className="w-5 h-5" /></button>
              </div>
              <input type="text" value={editingTrn.name} onChange={(e) => setEditingTrn({ ...editingTrn, name: e.target.value })} className="w-full h-9 px-3 rounded-lg bg-[#061024] border border-white/15 text-white" />
              <div className="grid grid-cols-2 gap-2">
                <input type="text" value={editingTrn.matchDate} onChange={(e) => setEditingTrn({ ...editingTrn, matchDate: e.target.value })} placeholder="Date" className="h-9 px-3 rounded-lg bg-[#061024] border border-white/15 text-white font-mono" />
                <input type="text" value={editingTrn.matchTime} onChange={(e) => setEditingTrn({ ...editingTrn, matchTime: e.target.value })} placeholder="Time" className="h-9 px-3 rounded-lg bg-[#061024] border border-white/15 text-white" />
                <input type="number" value={editingTrn.entryFee} onChange={(e) => setEditingTrn({ ...editingTrn, entryFee: Number(e.target.value) })} placeholder="Entry Fee" className="h-9 px-3 rounded-lg bg-[#061024] border border-white/15 text-white font-mono" />
                <input type="number" value={editingTrn.prizePool} onChange={(e) => setEditingTrn({ ...editingTrn, prizePool: Number(e.target.value) })} placeholder="Prize Pool" className="h-9 px-3 rounded-lg bg-[#061024] border border-white/15 text-white font-mono" />
                <input type="text" value={editingTrn.roomId || ''} onChange={(e) => setEditingTrn({ ...editingTrn, roomId: e.target.value })} placeholder="Room ID" className="h-9 px-3 rounded-lg bg-[#061024] border border-white/15 text-white font-mono" />
                <input type="text" value={editingTrn.roomPassword || ''} onChange={(e) => setEditingTrn({ ...editingTrn, roomPassword: e.target.value })} placeholder="Room Password" className="h-9 px-3 rounded-lg bg-[#061024] border border-white/15 text-white font-mono" />
              </div>
              <input type="text" value={editingTrn.bannerUrl} onChange={(e) => setEditingTrn({ ...editingTrn, bannerUrl: e.target.value })} placeholder="Banner URL" className="w-full h-9 px-3 rounded-lg bg-[#061024] border border-white/15 text-white" />
              <select value={editingTrn.matchStatus} onChange={(e) => setEditingTrn({ ...editingTrn, matchStatus: e.target.value as Tournament['matchStatus'] })} className="w-full h-9 px-3 rounded-lg bg-[#061024] border border-white/15 text-white">
                <option value="Upcoming">Upcoming</option>
                <option value="Ongoing">Ongoing</option>
                <option value="Completed">Completed</option>
                <option value="Cancelled">Cancelled</option>
              </select>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setEditingTrn(null)} className="px-4 py-2 rounded-lg bg-[#061024] text-slate-300">Cancel</button>
                <button type="submit" className="px-4 py-2 rounded-lg bg-cyan-400 text-slate-950 font-bold">Save Changes</button>
              </div>
            </form>
          </div>
        )}
      </div>
    );
  }

  // =========================================================================
  // MATCHES SECTION
  // =========================================================================
  if (section === 'matches') {
    const handleCreateMatch = async (e: React.FormEvent) => {
      e.preventDefault();
      try {
        await api.createMatch({
          tournamentId: matTournamentId || undefined,
          title: matTitle,
          gameCategory: matCategory,
          matchDate: matDate,
          matchTime: matTime,
          matchType: matType,
          roomId: matRoomId,
          roomPassword: matRoomPass,
          instructions: matInstructions,
        });
        setMatTitle('');
        onToast('Match scheduled.');
        await onRefresh();
      } catch (err) {
        onToast(err instanceof Error ? err.message : 'Failed to create match.');
      }
    };

    return (
      <div className="space-y-6 text-xs">
        <form onSubmit={handleCreateMatch} className="rounded-2xl bg-[#0b1b3a] border border-cyan-400/25 p-5 space-y-3">
          <h3 className="font-display text-base font-bold text-white inline-flex items-center gap-2">
            <Plus className="w-4 h-4 text-cyan-400" />
            Schedule Match &amp; Room Credentials
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input type="text" required value={matTitle} onChange={(e) => setMatTitle(e.target.value)} placeholder="Match Title (e.g. Qualifier Lobby 1)" className="h-10 px-3 rounded-xl bg-[#061024] border border-white/15 text-white" />
            <select value={matTournamentId} onChange={(e) => setMatTournamentId(e.target.value)} className="h-10 px-3 rounded-xl bg-[#061024] border border-white/15 text-white">
              <option value="">Standalone Match</option>
              {data.tournaments.map((t) => (
                <option key={t.id} value={t.id}>#{t.code} · {t.name}</option>
              ))}
            </select>
            <select value={matCategory} onChange={(e) => setMatCategory(e.target.value)} className="h-10 px-3 rounded-xl bg-[#061024] border border-white/15 text-white">
              {appConfig.gameTiles.map((g) => (
                <option key={g.category} value={g.category}>{g.category}</option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            <input type="text" value={matDate} onChange={(e) => setMatDate(e.target.value)} placeholder="Date" className="h-10 px-3 rounded-xl bg-[#061024] border border-white/15 text-white font-mono" />
            <input type="text" value={matTime} onChange={(e) => setMatTime(e.target.value)} placeholder="Time" className="h-10 px-3 rounded-xl bg-[#061024] border border-white/15 text-white" />
            <select value={matType} onChange={(e) => setMatType(e.target.value as 'Solo' | 'Duo' | 'Squad')} className="h-10 px-3 rounded-xl bg-[#061024] border border-white/15 text-white">
              <option value="Solo">Solo</option><option value="Duo">Duo</option><option value="Squad">Squad</option>
            </select>
            <input type="text" value={matRoomId} onChange={(e) => setMatRoomId(e.target.value)} placeholder="Room ID" className="h-10 px-3 rounded-xl bg-[#061024] border border-white/15 text-white font-mono" />
            <input type="text" value={matRoomPass} onChange={(e) => setMatRoomPass(e.target.value)} placeholder="Room Password" className="h-10 px-3 rounded-xl bg-[#061024] border border-white/15 text-white font-mono" />
          </div>
          <input type="text" value={matInstructions} onChange={(e) => setMatInstructions(e.target.value)} placeholder="Match Instructions" className="w-full h-10 px-3 rounded-xl bg-[#061024] border border-white/15 text-white" />
          <button type="submit" className="h-10 px-5 rounded-xl bg-cyan-400 text-slate-950 font-bold">
            Create Match
          </button>
        </form>

        <div className="space-y-3">
          {data.matches.length === 0 ? (
            <div className="rounded-2xl bg-[#0b1b3a] border border-cyan-400/20 p-6 text-center text-slate-400">
              No standalone matches created yet. Tournaments can also reveal room credentials directly in Tournaments tab.
            </div>
          ) : (
            data.matches.map((m) => (
              <div key={m.id} className="rounded-2xl bg-[#0b1b3a] border border-cyan-400/25 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div>
                  <p className="font-mono text-cyan-300">{m.code} · {m.gameCategory} · {m.status}</p>
                  <h4 className="font-display text-sm font-bold text-white">{m.title}</h4>
                  <p className="text-slate-400">
                    {m.matchDate} · {m.matchTime} · Room: {m.roomId || '—'}/{m.roomPassword || '—'} ({m.roomRevealed ? 'Visible' : 'Hidden'})
                  </p>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      api
                        .updateMatch(m.id, { notifyStarting: true, status: 'Ongoing', roomRevealed: true })
                        .then(() => {
                          onToast(`Sent Match Starting alert & unlocked room for ${m.code}.`);
                          void onRefresh();
                        })
                    }
                    className="px-3 py-1.5 rounded-lg bg-cyan-400 text-slate-950 font-bold inline-flex items-center gap-1"
                  >
                    <Bell className="w-3.5 h-3.5" />
                    <span>Notify Starting</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingMatch(m)}
                    className="px-3 py-1.5 rounded-lg bg-[#061024] border border-white/15 text-white"
                  >
                    Edit Room
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      api.updateMatch(m.id, { status: 'Completed' }).then(() => {
                        onToast(`Marked ${m.code} Completed.`);
                        void onRefresh();
                      })
                    }
                    className="px-3 py-1.5 rounded-lg bg-emerald-500/20 text-emerald-300"
                  >
                    Complete
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      api.deleteMatch(m.id).then(() => {
                        onToast(`Deleted ${m.code}.`);
                        void onRefresh();
                      })
                    }
                    className="px-2.5 py-1.5 rounded-lg bg-rose-500/20 text-rose-200"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        {editingMatch && (
          <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await api.updateMatch(editingMatch.id, editingMatch as unknown as Record<string, unknown>);
                setEditingMatch(null);
                onToast('Match updated.');
                await onRefresh();
              }}
              className="w-full max-w-md rounded-2xl bg-[#0b1b3a] border border-cyan-400/40 p-5 space-y-3"
            >
              <div className="flex items-center justify-between">
                <h3 className="font-display text-base font-bold text-white">Edit Match {editingMatch.code}</h3>
                <button type="button" onClick={() => setEditingMatch(null)} className="text-slate-300"><X className="w-5 h-5" /></button>
              </div>
              <input type="text" value={editingMatch.roomId} onChange={(e) => setEditingMatch({ ...editingMatch, roomId: e.target.value })} placeholder="Room ID" className="w-full h-9 px-3 rounded-lg bg-[#061024] border border-white/15 text-white font-mono" />
              <input type="text" value={editingMatch.roomPassword} onChange={(e) => setEditingMatch({ ...editingMatch, roomPassword: e.target.value })} placeholder="Room Password" className="w-full h-9 px-3 rounded-lg bg-[#061024] border border-white/15 text-white font-mono" />
              <input type="text" value={editingMatch.instructions} onChange={(e) => setEditingMatch({ ...editingMatch, instructions: e.target.value })} placeholder="Instructions" className="w-full h-9 px-3 rounded-lg bg-[#061024] border border-white/15 text-white" />
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setEditingMatch(null)} className="px-4 py-2 rounded-lg bg-[#061024] text-slate-300">Cancel</button>
                <button type="submit" className="px-4 py-2 rounded-lg bg-cyan-400 text-slate-950 font-bold">Save</button>
              </div>
            </form>
          </div>
        )}
      </div>
    );
  }

  // =========================================================================
  // RESULTS SECTION
  // =========================================================================
  if (section === 'results') {
    const selectedTrn = data.tournaments.find((t) => t.id === resTrnId);
    const autoTotal = resMatchPts + resPlacePts + resKills * 2;

    const submitResult = async (status: 'Draft' | 'Published') => {
      try {
        await api.createMatchResult({
          tournamentId: resTrnId,
          playerUsername: resUsername,
          playerUid: resUid,
          position: resPos,
          kills: resKills,
          matchPoints: resMatchPts,
          placementPoints: resPlacePts,
          winnerFlag: resWinnerFlag,
          screenshotUrl: resScreenshot.trim() || undefined,
          notes: resNotes,
          status,
        });
        setResUsername('');
        setResUid('');
        setResNotes('');
        onToast(`Result saved as ${status} (Total: ${autoTotal} pts).`);
        await onRefresh();
      } catch (err) {
        onToast(err instanceof Error ? err.message : 'Failed to save result.');
      }
    };

    return (
      <div className="space-y-6 text-xs">
        <div className="rounded-2xl bg-[#0b1b3a] border border-cyan-400/25 p-5 space-y-3.5">
          <h3 className="font-display text-base font-bold text-white inline-flex items-center gap-2">
            <Trophy className="w-4 h-4 text-cyan-400" />
            Enter Match Result &amp; Points Calculator
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <select
              value={resTrnId}
              onChange={(e) => setResTrnId(e.target.value)}
              className="h-10 px-3 rounded-xl bg-[#061024] border border-white/15 text-white"
            >
              <option value="">Select Tournament...</option>
              {data.tournaments.map((t) => (
                <option key={t.id} value={t.id}>#{t.code} · {t.name}</option>
              ))}
            </select>
            <input
              type="text"
              value={resUsername}
              onChange={(e) => setResUsername(e.target.value)}
              placeholder="Player Username"
              list="participant-usernames"
              className="h-10 px-3 rounded-xl bg-[#061024] border border-white/15 text-white"
            />
            <datalist id="participant-usernames">
              {selectedTrn?.participants.map((p) => (
                <option key={p.username} value={p.username} />
              ))}
            </datalist>
            <input
              type="text"
              value={resUid}
              onChange={(e) => setResUid(e.target.value)}
              placeholder="Player UID"
              className="h-10 px-3 rounded-xl bg-[#061024] border border-white/15 text-white font-mono"
            />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 items-end">
            <div>
              <label className="block text-slate-400 mb-1">Rank / Position</label>
              <input type="number" min={1} value={resPos} onChange={(e) => setResPos(Number(e.target.value))} className="w-full h-10 px-3 rounded-xl bg-[#061024] border border-white/15 text-white font-mono" />
            </div>
            <div>
              <label className="block text-slate-400 mb-1">Kills (+2 pts ea)</label>
              <input type="number" min={0} value={resKills} onChange={(e) => setResKills(Number(e.target.value))} className="w-full h-10 px-3 rounded-xl bg-[#061024] border border-white/15 text-white font-mono" />
            </div>
            <div>
              <label className="block text-slate-400 mb-1">Match Points</label>
              <input type="number" min={0} value={resMatchPts} onChange={(e) => setResMatchPts(Number(e.target.value))} className="w-full h-10 px-3 rounded-xl bg-[#061024] border border-white/15 text-white font-mono" />
            </div>
            <div>
              <label className="block text-slate-400 mb-1">Placement Points</label>
              <input type="number" min={0} value={resPlacePts} onChange={(e) => setResPlacePts(Number(e.target.value))} className="w-full h-10 px-3 rounded-xl bg-[#061024] border border-white/15 text-white font-mono" />
            </div>
            <div className="h-10 px-3 rounded-xl bg-[#061024] border border-cyan-400/40 flex items-center justify-between">
              <span className="text-slate-400">Total:</span>
              <span className="font-mono font-bold text-cyan-300 text-sm">{autoTotal} pts</span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input type="text" value={resScreenshot} onChange={(e) => setResScreenshot(e.target.value)} placeholder="Proof Screenshot URL (optional)" className="h-10 px-3 rounded-xl bg-[#061024] border border-white/15 text-white" />
            <input type="text" value={resNotes} onChange={(e) => setResNotes(e.target.value)} placeholder="Match referee notes..." className="h-10 px-3 rounded-xl bg-[#061024] border border-white/15 text-white" />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="inline-flex items-center gap-2 text-slate-300 cursor-pointer">
              <input type="checkbox" checked={resWinnerFlag} onChange={(e) => setResWinnerFlag(e.target.checked)} />
              <span>Mark as Tournament Winner (updates tournament summary &amp; wins)</span>
            </label>
            <div className="flex gap-2">
              <button type="button" onClick={() => submitResult('Draft')} className="h-10 px-4 rounded-xl bg-[#10295c] text-cyan-200 font-semibold">
                Save Draft
              </button>
              <button type="button" onClick={() => submitResult('Published')} className="h-10 px-5 rounded-xl bg-cyan-400 text-slate-950 font-bold">
                Publish Final Result
              </button>
            </div>
          </div>
        </div>

        {/* Results Table */}
        <div className="rounded-2xl bg-[#0b1b3a] border border-cyan-400/25 overflow-hidden">
          <div className="px-4 py-3 border-b border-white/10">
            <h4 className="font-display text-sm font-bold text-white">Match Results &amp; Dispute Log ({data.results.length})</h4>
          </div>
          {data.results.length === 0 ? (
            <p className="p-6 text-center text-slate-400">No results entered yet.</p>
          ) : (
            <div className="divide-y divide-white/10">
              {data.results.map((r) => (
                <div key={r.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-white">#{r.position} · {r.playerUsername}</span>
                      <span className="font-mono text-cyan-300">UID: {r.playerUid}</span>
                      <span className="px-2 py-0.5 rounded bg-white/10 text-slate-200">{r.totalPoints} pts ({r.kills} kills)</span>
                      <span className={`px-2 py-0.5 rounded font-semibold ${r.status === 'Published' ? 'bg-emerald-500/20 text-emerald-300' : 'bg-amber-500/20 text-amber-300'}`}>
                        {r.status}
                      </span>
                      {r.disputeStatus !== 'None' && (
                        <span className="px-2 py-0.5 rounded bg-rose-500/20 text-rose-300">Dispute: {r.disputeStatus}</span>
                      )}
                    </div>
                    <p className="text-slate-400">{r.tournamentName} · {r.notes || 'No notes'} · Updated {fmtDate(r.updatedAt)}</p>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {r.status === 'Draft' && (
                      <button
                        type="button"
                        onClick={() =>
                          api.updateMatchResult(r.id, { status: 'Published', auditNote: 'Published from Draft' }).then(() => {
                            onToast('Result published.');
                            void onRefresh();
                          })
                        }
                        className="px-3 py-1.5 rounded-lg bg-cyan-400 text-slate-950 font-bold"
                      >
                        Publish Now
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setDisputeModalResult(r);
                        setDisputeNote(r.disputeNote || '');
                        setDisputeStatus(r.disputeStatus === 'Pending' ? 'Pending' : 'Resolved');
                      }}
                      className="px-3 py-1.5 rounded-lg bg-[#061024] border border-white/15 text-slate-200"
                    >
                      Dispute / Audit
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {disputeModalResult && (
          <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
            <div className="w-full max-w-md rounded-2xl bg-[#0b1b3a] border border-cyan-400/40 p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-base font-bold text-white">Result Dispute &amp; Audit · {disputeModalResult.playerUsername}</h3>
                <button type="button" onClick={() => setDisputeModalResult(null)} className="text-slate-300"><X className="w-5 h-5" /></button>
              </div>
              <div className="max-h-28 overflow-y-auto rounded-lg bg-[#061024] p-2.5 space-y-1 text-[11px] text-slate-300">
                {disputeModalResult.auditTrail.map((a, i) => (
                  <p key={i}>{fmtDate(a.at)} · {a.actor}: {a.note}</p>
                ))}
              </div>
              <select value={disputeStatus} onChange={(e) => setDisputeStatus(e.target.value as 'Pending' | 'Resolved')} className="w-full h-9 px-3 rounded-lg bg-[#061024] border border-white/15 text-white">
                <option value="Pending">Mark Dispute Pending</option>
                <option value="Resolved">Mark Dispute Resolved</option>
              </select>
              <textarea rows={2} value={disputeNote} onChange={(e) => setDisputeNote(e.target.value)} placeholder="Dispute resolution / correction note..." className="w-full p-2.5 rounded-lg bg-[#061024] border border-white/15 text-white" />
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setDisputeModalResult(null)} className="px-4 py-2 rounded-lg bg-[#061024] text-slate-300">Close</button>
                <button
                  type="button"
                  onClick={async () => {
                    await api.updateMatchResult(disputeModalResult.id, { disputeStatus, disputeNote, auditNote: `Dispute -> ${disputeStatus}: ${disputeNote}` });
                    setDisputeModalResult(null);
                    onToast('Dispute status updated.');
                    await onRefresh();
                  }}
                  className="px-4 py-2 rounded-lg bg-cyan-400 text-slate-950 font-bold"
                >
                  Save Decision
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // =========================================================================
  // WALLET RECORDS SECTION
  // =========================================================================
  if (section === 'wallet') {
    const filteredTx = data.transactions.filter((tx) => {
      const owner = data.users.find((u) => u.id === tx.userId);
      const q = txSearch.trim().toLowerCase();
      const matchQ =
        !q ||
        tx.title.toLowerCase().includes(q) ||
        tx.referenceId.toLowerCase().includes(q) ||
        tx.userId.toLowerCase().includes(q) ||
        (owner?.username.toLowerCase().includes(q) ?? false);
      const matchType = txTypeFilter === 'all' || tx.type === txTypeFilter;
      return matchQ && matchType;
    });

    const handleManualAdjust = async (e: React.FormEvent) => {
      e.preventDefault();
      try {
        await api.adjustUserWallet({
          userId: adjUserId,
          direction: adjDirection,
          amount: adjAmount,
          reason: adjReason,
        });
        setAdjReason('');
        onToast('Manual wallet adjustment recorded & audited.');
        await onRefresh();
      } catch (err) {
        onToast(err instanceof Error ? err.message : 'Adjustment failed.');
      }
    };

    return (
      <div className="space-y-6 text-xs">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Pending Withdrawals */}
          <div className="rounded-2xl bg-[#0b1b3a] border border-cyan-400/25 p-4 space-y-3">
            <h3 className="font-display text-sm font-bold text-white inline-flex items-center gap-2">
              <Wallet className="w-4 h-4 text-cyan-400" />
              Pending Withdrawals ({data.pendingWithdrawals.length})
            </h3>
            {data.pendingWithdrawals.length === 0 ? (
              <p className="text-slate-400">No pending withdrawal requests.</p>
            ) : (
              <div className="space-y-2 max-h-60 overflow-y-auto">
                {data.pendingWithdrawals.map((tx) => (
                  <div key={tx.id} className="rounded-xl bg-[#061024] border border-white/10 p-3 flex items-center justify-between gap-2">
                    <div>
                      <p className="font-semibold text-white">{tx.title}</p>
                      <p className="font-mono text-cyan-300">₹{tx.amount} · {tx.referenceId}</p>
                    </div>
                    {isAdmin && (
                      <div className="flex gap-1.5">
                        <button type="button" onClick={() => api.resolveWithdrawal(tx.id, 'approve').then(() => { onToast('Withdrawal approved.'); void onRefresh(); })} className="px-2.5 py-1.5 rounded-lg bg-emerald-500/20 text-emerald-300 font-semibold">Approve</button>
                        <button type="button" onClick={() => api.resolveWithdrawal(tx.id, 'reject').then(() => { onToast('Withdrawal rejected & refunded.'); void onRefresh(); })} className="px-2.5 py-1.5 rounded-lg bg-rose-500/20 text-rose-300 font-semibold">Reject</button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Manual Adjustment (Admin only) */}
          <form onSubmit={handleManualAdjust} className="rounded-2xl bg-[#0b1b3a] border border-cyan-400/25 p-4 space-y-3">
            <h3 className="font-display text-sm font-bold text-white">Manual Wallet Adjustment (Audited)</h3>
            {!isAdmin ? (
              <p className="text-slate-400">View-only for Staff. Only Admin can adjust balances.</p>
            ) : (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <select required value={adjUserId} onChange={(e) => setAdjUserId(e.target.value)} className="h-9 px-2.5 rounded-lg bg-[#061024] border border-white/15 text-white">
                    <option value="">Select Player...</option>
                    {data.users.map((u) => (
                      <option key={u.id} value={u.id}>@{u.username} (₹{u.walletBalance})</option>
                    ))}
                  </select>
                  <select value={adjDirection} onChange={(e) => setAdjDirection(e.target.value as 'credit' | 'debit')} className="h-9 px-2.5 rounded-lg bg-[#061024] border border-white/15 text-white">
                    <option value="credit">Credit (+)</option>
                    <option value="debit">Debit (-)</option>
                  </select>
                  <input type="number" min={1} required value={adjAmount} onChange={(e) => setAdjAmount(Number(e.target.value))} placeholder="Amount" className="h-9 px-3 rounded-lg bg-[#061024] border border-white/15 text-white font-mono" />
                </div>
                <div className="flex gap-2">
                  <input type="text" required minLength={3} value={adjReason} onChange={(e) => setAdjReason(e.target.value)} placeholder="Audit reason (required)" className="flex-1 h-9 px-3 rounded-lg bg-[#061024] border border-white/15 text-white" />
                  <button type="submit" className="px-4 rounded-lg bg-cyan-400 text-slate-950 font-bold">Apply</button>
                </div>
              </>
            )}
          </form>
        </div>

        {/* Payment Gateway Deposit Orders */}
        <div className="rounded-2xl bg-[#0b1b3a] border border-emerald-400/25 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-display text-sm font-bold text-white">
              Payment Gateway Deposit Orders ({(data.paymentOrders || []).length})
            </h3>
            <span className="text-[11px] font-mono text-emerald-300">
              {data.paymentGateway?.enabled && data.paymentGateway?.hasApiToken
                ? `Gateway Active: ${data.paymentGateway.displayName} (${data.paymentGateway.apiTokenMasked})`
                : 'Gateway Inactive (Configure API Token in App Settings)'}
            </span>
          </div>
          {(data.paymentOrders || []).length === 0 ? (
            <p className="text-slate-400">No gateway deposit orders created yet.</p>
          ) : (
            <div className="space-y-2 max-h-64 overflow-y-auto">
              {(data.paymentOrders || []).map((ord) => (
                <div
                  key={ord.id}
                  className="rounded-xl bg-[#061024] border border-white/10 p-3 flex flex-wrap items-center justify-between gap-2"
                >
                  <div>
                    <p className="font-semibold text-white">
                      @{ord.username} · <span className="font-mono text-emerald-300">₹{ord.amount}</span>
                    </p>
                    <p className="font-mono text-[11px] text-slate-400">
                      {ord.id} · Status: <span className={ord.status === 'Completed' ? 'text-emerald-300' : ord.status === 'Pending' ? 'text-amber-300' : 'text-rose-300'}>{ord.status}</span>
                      {ord.gatewayTxnId ? ` · Txn: ${ord.gatewayTxnId}` : ''}
                    </p>
                  </div>
                  {isAdmin && ord.status === 'Pending' && (
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          api.resolvePaymentOrder(ord.id, 'approve').then(() => {
                            onToast(`Order ${ord.id} verified & ₹${ord.amount} credited.`);
                            void onRefresh();
                          })
                        }
                        className="px-2.5 py-1.5 rounded-lg bg-emerald-500/20 text-emerald-300 font-semibold"
                      >
                        Verify &amp; Credit
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          api.resolvePaymentOrder(ord.id, 'reject').then(() => {
                            onToast(`Order ${ord.id} marked Failed (no credit).`);
                            void onRefresh();
                          })
                        }
                        className="px-2.5 py-1.5 rounded-lg bg-rose-500/20 text-rose-300 font-semibold"
                      >
                        Reject
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Filter & Export */}
        <div className="rounded-2xl bg-[#0b1b3a] border border-cyan-400/25 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-1 flex-wrap gap-2">
              <div className="relative flex-1 min-w-[180px]">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input type="text" value={txSearch} onChange={(e) => setTxSearch(e.target.value)} placeholder="Search user, ref ID, or title..." className="w-full h-9 pl-9 pr-3 rounded-lg bg-[#061024] border border-white/15 text-white" />
              </div>
              <select value={txTypeFilter} onChange={(e) => setTxTypeFilter(e.target.value)} className="h-9 px-3 rounded-lg bg-[#061024] border border-white/15 text-white">
                <option value="all">All Types</option>
                <option value="deposit">Deposit</option>
                <option value="withdrawal">Withdrawal</option>
                <option value="entry">Entry</option>
                <option value="refund">Refund</option>
                <option value="prize">Prize</option>
                <option value="bonus">Bonus</option>
                <option value="adjustment">Adjustment</option>
              </select>
            </div>
            <button
              type="button"
              onClick={() =>
                exportRowsToCsv(
                  `wallet-transactions-${new Date().toISOString().slice(0, 10)}.csv`,
                  ['ID', 'User ID', 'Type', 'Direction', 'Amount', 'Title', 'Reference', 'Status', 'Date'],
                  filteredTx.map((t) => [t.id, t.userId, t.type, t.direction, t.amount, t.title, t.referenceId, t.status, t.createdAt]),
                )
              }
              className="h-9 px-3.5 rounded-lg bg-[#10295c] text-cyan-200 font-semibold inline-flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" /> Export CSV
            </button>
          </div>

          <div className="overflow-x-auto max-h-96">
            <table className="w-full text-left">
              <thead className="bg-[#061024] text-slate-300 border-b border-white/10">
                <tr>
                  <th className="py-2.5 px-3">Date</th>
                  <th className="py-2.5 px-3">Player</th>
                  <th className="py-2.5 px-3">Type / Title</th>
                  <th className="py-2.5 px-3">Reference</th>
                  <th className="py-2.5 px-3 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/10">
                {filteredTx.slice(0, 100).map((t) => {
                  const owner = data.users.find((u) => u.id === t.userId);
                  return (
                    <tr key={t.id}>
                      <td className="py-2.5 px-3 font-mono text-slate-400">{fmtDate(t.createdAt)}</td>
                      <td className="py-2.5 px-3 text-white">{owner ? `@${owner.username}` : t.userId}</td>
                      <td className="py-2.5 px-3 text-slate-200">{t.type.toUpperCase()} · {t.title}</td>
                      <td className="py-2.5 px-3 font-mono text-slate-400">{t.referenceId} ({t.status})</td>
                      <td className={`py-2.5 px-3 text-right font-mono font-bold ${t.direction === 'credit' ? 'text-emerald-300' : 'text-rose-300'}`}>
                        {t.direction === 'credit' ? '+' : '-'}₹{t.amount}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // REWARDS SECTION
  // =========================================================================
  if (section === 'rewards') {
    const visibleRewards = data.rewards.filter((r) => rewFilter === 'All' || r.status === rewFilter);
    return (
      <div className="space-y-6 text-xs">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              await api.createReward({
                name: rewName,
                description: rewDesc,
                points: rewPoints,
                tournamentId: rewTrnId,
                winnerUsername: rewWinner,
              });
              setRewName('');
              setRewDesc('');
              setRewWinner('');
              onToast('Reward queued for distribution.');
              await onRefresh();
            } catch (err) {
              onToast(err instanceof Error ? err.message : 'Failed to create reward.');
            }
          }}
          className="rounded-2xl bg-[#0b1b3a] border border-cyan-400/25 p-5 space-y-3"
        >
          <h3 className="font-display text-base font-bold text-white inline-flex items-center gap-2">
            <Award className="w-4 h-4 text-amber-400" />
            Create Winner Reward Distribution
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <input type="text" required value={rewName} onChange={(e) => setRewName(e.target.value)} placeholder="Reward Name (e.g. Booyah MVP)" className="h-10 px-3 rounded-xl bg-[#061024] border border-white/15 text-white" />
            <input type="number" min={1} required value={rewPoints} onChange={(e) => setRewPoints(Number(e.target.value))} placeholder="Points / Coins" className="h-10 px-3 rounded-xl bg-[#061024] border border-white/15 text-white font-mono" />
            <select value={rewTrnId} onChange={(e) => setRewTrnId(e.target.value)} className="h-10 px-3 rounded-xl bg-[#061024] border border-white/15 text-white">
              <option value="">Select Tournament...</option>
              {data.tournaments.map((t) => <option key={t.id} value={t.id}>#{t.code} · {t.name}</option>)}
            </select>
            <input type="text" required value={rewWinner} onChange={(e) => setRewWinner(e.target.value)} placeholder="Winner Username" className="h-10 px-3 rounded-xl bg-[#061024] border border-white/15 text-white" />
          </div>
          <div className="flex gap-3">
            <input type="text" value={rewDesc} onChange={(e) => setRewDesc(e.target.value)} placeholder="Reward description..." className="flex-1 h-10 px-3 rounded-xl bg-[#061024] border border-white/15 text-white" />
            <button type="submit" className="h-10 px-5 rounded-xl bg-cyan-400 text-slate-950 font-bold">Queue Reward</button>
          </div>
        </form>

        <div className="rounded-2xl bg-[#0b1b3a] border border-cyan-400/25 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="font-display text-sm font-bold text-white">Rewards History ({visibleRewards.length})</h4>
            <div className="inline-flex p-1 rounded-lg bg-[#061024] border border-white/10">
              {(['All', 'Pending', 'Completed'] as const).map((f) => (
                <button key={f} type="button" onClick={() => setRewFilter(f)} className={`px-3 py-1 rounded text-xs font-semibold ${rewFilter === f ? 'bg-cyan-400 text-slate-950' : 'text-slate-300'}`}>
                  {f}
                </button>
              ))}
            </div>
          </div>
          {visibleRewards.length === 0 ? (
            <p className="text-slate-400 py-4 text-center">No rewards in this filter.</p>
          ) : (
            <div className="divide-y divide-white/10">
              {visibleRewards.map((r) => (
                <div key={r.id} className="py-3 flex items-center justify-between gap-3">
                  <div>
                    <p className="font-semibold text-white">{r.name} · @{r.winnerUsername} (+₹{r.points})</p>
                    <p className="text-slate-400">{r.tournamentName} · {r.description || 'Verified prize'} · {r.status}</p>
                  </div>
                  {r.status === 'Pending' ? (
                    <button
                      type="button"
                      onClick={() => api.updateReward(r.id, { status: 'Completed' }).then(() => { onToast(`Reward credited to @${r.winnerUsername}.`); void onRefresh(); })}
                      className="px-3 py-1.5 rounded-lg bg-emerald-500/20 text-emerald-300 font-semibold inline-flex items-center gap-1"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" /> Verify &amp; Credit
                    </button>
                  ) : (
                    <span className="font-mono text-emerald-300">Verified {fmtDate(r.verifiedAt)}</span>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  // =========================================================================
  // LEADERBOARD MANAGEMENT SECTION
  // =========================================================================
  return (
    <div className="space-y-6 text-xs">
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          try {
            await api.updateLeaderboardPoints({
              username: lbUsername,
              gameUid: lbUid,
              points: lbPoints,
              scope: lbScope,
            });
            setLbUsername('');
            onToast('Leaderboard updated.');
            await onRefresh();
          } catch (err) {
            onToast(err instanceof Error ? err.message : 'Leaderboard update failed.');
          }
        }}
        className="rounded-2xl bg-[#0b1b3a] border border-cyan-400/25 p-5 space-y-3"
      >
        <h3 className="font-display text-base font-bold text-white">Update Player Leaderboard Points</h3>
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <input type="text" required value={lbUsername} onChange={(e) => setLbUsername(e.target.value)} placeholder="Player Username" className="h-10 px-3 rounded-xl bg-[#061024] border border-white/15 text-white" />
          <input type="text" value={lbUid} onChange={(e) => setLbUid(e.target.value)} placeholder="Game UID (if new seed)" className="h-10 px-3 rounded-xl bg-[#061024] border border-white/15 text-white font-mono" />
          <select value={lbScope} onChange={(e) => setLbScope(e.target.value as 'Global' | 'Weekly' | 'Monthly' | 'Tournament')} className="h-10 px-3 rounded-xl bg-[#061024] border border-white/15 text-white">
            <option value="Global">Global Leaderboard</option>
            <option value="Weekly">Weekly Leaderboard</option>
            <option value="Monthly">Monthly Leaderboard</option>
            <option value="Tournament">Tournament Leaderboard</option>
          </select>
          <input type="number" required value={lbPoints} onChange={(e) => setLbPoints(Number(e.target.value))} placeholder="Points (+/-)" className="h-10 px-3 rounded-xl bg-[#061024] border border-white/15 text-white font-mono" />
        </div>
        <button type="submit" className="h-10 px-5 rounded-xl bg-cyan-400 text-slate-950 font-bold">
          Apply Leaderboard Points
        </button>
      </form>

      <div className="rounded-2xl bg-[#0b1b3a] border border-cyan-400/25 p-4 space-y-3">
        <h4 className="font-display text-sm font-bold text-white">Leaderboard Update History ({data.leaderboardHistory.length})</h4>
        {data.leaderboardHistory.length === 0 ? (
          <p className="text-slate-400">No manual leaderboard adjustments yet.</p>
        ) : (
          <div className="divide-y divide-white/10 max-h-72 overflow-y-auto">
            {data.leaderboardHistory.map((h) => (
              <div key={h.id} className="py-2.5 flex justify-between gap-2">
                <div>
                  <p className="font-semibold text-white">{h.username} · {h.scope} ({h.action})</p>
                  <p className="text-slate-400">By {h.actorEmail}</p>
                </div>
                <span className="font-mono text-slate-400">{fmtDate(h.createdAt)}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
