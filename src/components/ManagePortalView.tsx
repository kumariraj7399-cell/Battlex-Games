import {
  ShieldAlert,
  Lock,
  Plus,
  KeyRound,
  Megaphone,
  MessageSquare,
  Users,
  Wallet,
  Palette,
  Trash2,
  Image as ImageIcon,
  Save,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { api, setAuthToken } from '../api/client';
import { syncAppInteriorToFirestore } from '../firebase';
import type {
  AppInteriorConfig,
  BannerSlide,
  SupportTicket,
  Tournament,
  UserProfile,
  UserRole,
  WalletTransaction,
} from '../types';

interface ManagePortalViewProps {
  user: UserProfile | null;
  adminStatus: { envConfigured: boolean; claimed: boolean };
  appConfig: AppInteriorConfig;
  onUserUpdate: (user: UserProfile) => void;
  onDataChanged: () => Promise<void>;
  onInteriorUpdated?: (cfg: AppInteriorConfig) => void;
  onOpenAuth: () => void;
}

export function ManagePortalView({
  user,
  adminStatus,
  appConfig,
  onUserUpdate,
  onDataChanged,
  onInteriorUpdated,
  onOpenAuth,
}: ManagePortalViewProps) {
  const [passcode, setPasscode] = useState('');
  const [claimRole, setClaimRole] = useState<'admin' | 'staff'>('admin');
  const [claimError, setClaimError] = useState('');
  const [claiming, setClaiming] = useState(false);

  const [tab, setTab] = useState<'tournaments' | 'interior' | 'announcements' | 'tickets' | 'admin'>('tournaments');
  const [tournaments, setTournaments] = useState<
    Array<Tournament & { roomId?: string; roomPassword?: string }>
  >([]);
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [pendingWithdrawals, setPendingWithdrawals] = useState<WalletTransaction[]>([]);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState('');

  // Create tournament form
  const [trnName, setTrnName] = useState('');
  const [trnCategory, setTrnCategory] = useState('BR FULL MAP');
  const [trnMap, setTrnMap] = useState('Bermuda');
  const [trnType, setTrnType] = useState<'Solo' | 'Duo' | 'Squad'>('Solo');
  const [trnFee, setTrnFee] = useState(25);
  const [trnPrize, setTrnPrize] = useState(1000);
  const [trnPerKill, setTrnPerKill] = useState(10);
  const [trnSlots, setTrnSlots] = useState(48);
  const [trnDate, setTrnDate] = useState('2026-11-30');
  const [trnTime, setTrnTime] = useState('20:30 IST');
  const [trnRoomId, setTrnRoomId] = useState('');
  const [trnRoomPass, setTrnRoomPass] = useState('');
  const [trnBannerUrl, setTrnBannerUrl] = useState('');

  // Interior & Logos draft state
  const [draftConfig, setDraftConfig] = useState<AppInteriorConfig>(appConfig);
  const [savingInterior, setSavingInterior] = useState(false);

  // Announcement form
  const [annCategory, setAnnCategory] = useState('Admin');
  const [annTitle, setAnnTitle] = useState('');
  const [annMessage, setAnnMessage] = useState('');

  // Ticket reply state
  const [replyMap, setReplyMap] = useState<Record<string, string>>({});
  const [winnerMap, setWinnerMap] = useState<Record<string, string>>({});

  const isPrivileged = user && (user.role === 'admin' || user.role === 'staff');

  useEffect(() => {
    setDraftConfig(appConfig);
  }, [appConfig]);

  const loadOverview = async () => {
    if (!isPrivileged) return;
    setLoading(true);
    try {
      const data = await api.getManageOverview();
      setTournaments(data.tournaments);
      setTickets(data.tickets);
      setPendingWithdrawals(data.pendingWithdrawals);
      setUsers(data.users);
    } catch {
      // handled cleanly
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadOverview();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.role]);

  if (!user) {
    return (
      <div className="rounded-2xl bg-[#0b1b3a] border border-cyan-400/40 p-8 text-center space-y-3">
        <Lock className="w-10 h-10 text-cyan-400 mx-auto" />
        <h2 className="font-display text-xl font-bold text-white">Admin Control Portal</h2>
        <p className="text-sm text-slate-300 max-w-md mx-auto">
          Sign in with your account first, then verify or claim Admin authorization.
        </p>
        <button
          type="button"
          onClick={onOpenAuth}
          className="min-h-[44px] px-5 py-2.5 rounded-xl bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-bold text-sm"
        >
          Sign In / Register
        </button>
      </div>
    );
  }

  if (!isPrivileged) {
    const handleClaim = async (e: React.FormEvent) => {
      e.preventDefault();
      setClaimError('');
      setClaiming(true);
      try {
        const res = await api.claimAdminRole({ passcode, role: claimRole });
        setAuthToken(res.token);
        onUserUpdate(res.user);
        setPasscode('');
      } catch (err) {
        setClaimError(err instanceof Error ? err.message : 'Verification failed.');
      } finally {
        setClaiming(false);
      }
    };

    return (
      <div className="max-w-md mx-auto rounded-2xl bg-[#0b1b3a] border border-cyan-400/50 p-6 space-y-4">
        <div className="flex items-center gap-2.5">
          <ShieldAlert className="w-6 h-6 text-cyan-400" />
          <div>
            <h2 className="font-display text-lg font-bold text-white">
              {adminStatus.envConfigured || adminStatus.claimed
                ? 'Verify Admin Access'
                : 'Claim Initial Admin Passcode'}
            </h2>
            <p className="text-xs text-slate-300">
              {adminStatus.envConfigured || adminStatus.claimed
                ? 'Enter the server admin passcode to unlock management permissions.'
                : 'First-run setup: choose an Admin passcode (min 6 characters) to lock this portal.'}
            </p>
          </div>
        </div>

        {claimError && (
          <div className="rounded-xl bg-rose-500/15 border border-rose-400/40 px-3.5 py-2.5 text-xs text-rose-200">
            {claimError}
          </div>
        )}

        <form onSubmit={handleClaim} className="space-y-3">
          <div>
            <label className="block text-xs text-slate-300 mb-1">Portal Role</label>
            <select
              value={claimRole}
              onChange={(e) => setClaimRole(e.target.value as 'admin' | 'staff')}
              className="w-full h-11 px-3 rounded-xl bg-[#061024] border border-cyan-400/30 text-sm text-white"
            >
              <option value="admin">Admin Panel (Full Access)</option>
              <option value="staff">Staff Panel (Matches, Rooms & Support)</option>
            </select>
          </div>
          <div>
            <label className="block text-xs text-slate-300 mb-1">
              {adminStatus.envConfigured || adminStatus.claimed ? 'Admin Passcode' : 'Set Admin Passcode'}
            </label>
            <input
              type="password"
              required
              minLength={6}
              value={passcode}
              onChange={(e) => setPasscode(e.target.value)}
              placeholder="Minimum 6 characters"
              className="w-full h-11 px-3.5 rounded-xl bg-[#061024] border border-cyan-400/30 text-sm text-white focus:outline-none focus:border-cyan-400"
            />
          </div>
          <button
            type="submit"
            disabled={claiming}
            className="w-full min-h-[46px] rounded-xl bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-bold text-sm"
          >
            {claiming ? 'Verifying...' : 'Unlock Management Panel'}
          </button>
        </form>
      </div>
    );
  }

  const handleCreateTournament = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback('');
    try {
      await api.createTournament({
        name: trnName,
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
        roomId: trnRoomId,
        roomPassword: trnRoomPass,
        bannerUrl: trnBannerUrl.trim() || undefined,
      });
      setTrnName('');
      setTrnBannerUrl('');
      setFeedback('Tournament created and published.');
      await loadOverview();
      await onDataChanged();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Failed to create tournament.');
    }
  };

  const handleDeleteTournament = async (id: string, code: string) => {
    setFeedback('');
    try {
      await api.deleteTournament(id);
      setFeedback(`Deleted tournament #${code}.`);
      await loadOverview();
      await onDataChanged();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Failed to delete tournament.');
    }
  };

  const toggleRoomPublish = async (t: Tournament) => {
    await api.updateTournamentManage(t.id, {
      roomRevealed: !t.roomRevealed,
      matchStatus: !t.roomRevealed ? 'Ongoing' : 'Upcoming',
    });
    setFeedback(`Updated room visibility for ${t.code}.`);
    await loadOverview();
    await onDataChanged();
  };

  const publishWinner = async (t: Tournament) => {
    const info = winnerMap[t.id]?.trim();
    if (!info) return;
    await api.updateTournamentManage(t.id, {
      matchStatus: 'Completed',
      winnerInfo: info,
    });
    setFeedback(`Published results for ${t.code}.`);
    await loadOverview();
    await onDataChanged();
  };

  const handleSaveInterior = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback('');
    setSavingInterior(true);
    try {
      const res = await api.updateInterior(draftConfig);
      onInteriorUpdated?.(res.appConfig);
      void syncAppInteriorToFirestore(res.appConfig);
      await onDataChanged();
      setFeedback('App interior, logos, banners & game category images updated live!');
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Failed to update interior settings.');
    } finally {
      setSavingInterior(false);
    }
  };

  const updateBannerField = (index: number, patch: Partial<BannerSlide>) => {
    setDraftConfig((prev) => ({
      ...prev,
      banners: prev.banners.map((b, i) => (i === index ? { ...b, ...patch } : b)),
    }));
  };

  const addBannerSlide = () => {
    setDraftConfig((prev) => ({
      ...prev,
      banners: [
        ...prev.banners,
        {
          id: `ban-${Date.now().toString().slice(-5)}`,
          tag: 'NEW EVENT',
          title: 'Special Tournament Banner',
          subtitle: 'Join now from Battles Game Arena',
          imageUrl: '/src/assets/images/banner_tournament_promo_1795758301675.jpg',
          ctaLabel: 'More details',
          actionType: 'earn',
        },
      ],
    }));
  };

  const removeBannerSlide = (index: number) => {
    setDraftConfig((prev) => ({
      ...prev,
      banners: prev.banners.filter((_, i) => i !== index),
    }));
  };

  const updateGameTile = (
    index: number,
    patch: Partial<AppInteriorConfig['gameTiles'][number]>,
  ) => {
    setDraftConfig((prev) => ({
      ...prev,
      gameTiles: prev.gameTiles.map((g, i) => (i === index ? { ...g, ...patch } : g)),
    }));
  };

  const handlePostAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    await api.createAnnouncement({
      category: annCategory,
      title: annTitle,
      message: annMessage,
    });
    setAnnTitle('');
    setAnnMessage('');
    setFeedback('Announcement published to User Panel.');
    await onDataChanged();
  };

  const handleReplyTicket = async (ticketId: string, status: string) => {
    await api.replySupportTicket(ticketId, {
      status,
      reply: replyMap[ticketId] || 'Reviewed by Battles Game match staff.',
    });
    setFeedback(`Updated ticket ${ticketId}.`);
    await loadOverview();
  };

  const handleWithdrawal = async (txId: string, decision: 'approve' | 'reject') => {
    await api.resolveWithdrawal(txId, decision);
    setFeedback(`Withdrawal ${decision}d.`);
    await loadOverview();
    await onDataChanged();
  };

  const handleRoleChange = async (uid: string, role: UserRole) => {
    await api.updateUserRole(uid, role);
    setFeedback('User role updated.');
    await loadOverview();
  };

  return (
    <div className="space-y-6">
      <div className="rounded-2xl bg-gradient-to-r from-[#0e2d66] to-[#081938] border border-cyan-400/50 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <p className="text-xs font-mono text-cyan-300 font-semibold">
            ROLE: {user.role.toUpperCase()} PANEL
          </p>
          <h2 className="font-display text-2xl font-bold text-white">
            {user.role === 'admin' ? 'Admin Control Center' : 'Staff Match Operations'}
          </h2>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              { id: 'tournaments', label: 'Tournaments & Rooms' },
              ...(user.role === 'admin' ? [{ id: 'interior', label: 'Interior & Logos' }] : []),
              { id: 'announcements', label: 'Announcements' },
              { id: 'tickets', label: 'Support Desk' },
              ...(user.role === 'admin' ? [{ id: 'admin', label: 'RBAC & Payouts' }] : []),
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id as typeof tab)}
              className={`min-h-[38px] px-3 rounded-lg text-xs font-semibold transition-colors ${
                tab === item.id ? 'bg-cyan-400 text-slate-950' : 'bg-[#061024] text-slate-300 hover:text-white'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {feedback && (
        <div className="rounded-xl bg-emerald-500/15 border border-emerald-400/40 px-4 py-2.5 text-xs text-emerald-200">
          {feedback}
        </div>
      )}

      {loading && <p className="text-xs text-slate-400">Loading management records...</p>}

      {tab === 'tournaments' && (
        <div className="space-y-6">
          <form
            onSubmit={handleCreateTournament}
            className="rounded-2xl bg-[#0b1b3a] border border-cyan-400/35 p-5 space-y-3.5"
          >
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
                placeholder="Tournament Name"
                className="h-10 px-3 rounded-xl bg-[#061024] border border-cyan-400/30 text-sm text-white"
              />
              <select
                value={trnCategory}
                onChange={(e) => setTrnCategory(e.target.value)}
                className="h-10 px-3 rounded-xl bg-[#061024] border border-cyan-400/30 text-sm text-white"
              >
                {draftConfig.gameTiles.map((tile) => (
                  <option key={tile.category} value={tile.category}>
                    {tile.category}
                  </option>
                ))}
              </select>
              <select
                value={trnType}
                onChange={(e) => setTrnType(e.target.value as 'Solo' | 'Duo' | 'Squad')}
                className="h-10 px-3 rounded-xl bg-[#061024] border border-cyan-400/30 text-sm text-white"
              >
                <option value="Solo">Solo</option>
                <option value="Duo">Duo</option>
                <option value="Squad">Squad</option>
              </select>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-6 gap-3">
              <input
                type="text"
                value={trnMap}
                onChange={(e) => setTrnMap(e.target.value)}
                placeholder="Map"
                className="h-10 px-3 rounded-xl bg-[#061024] border border-cyan-400/30 text-sm text-white"
              />
              <input
                type="number"
                value={trnFee}
                onChange={(e) => setTrnFee(Number(e.target.value))}
                placeholder="Entry Fee"
                className="h-10 px-3 rounded-xl bg-[#061024] border border-cyan-400/30 text-sm text-white font-mono"
              />
              <input
                type="number"
                value={trnPrize}
                onChange={(e) => setTrnPrize(Number(e.target.value))}
                placeholder="Prize Pool"
                className="h-10 px-3 rounded-xl bg-[#061024] border border-cyan-400/30 text-sm text-white font-mono"
              />
              <input
                type="number"
                value={trnPerKill}
                onChange={(e) => setTrnPerKill(Number(e.target.value))}
                placeholder="Per Kill ₹"
                className="h-10 px-3 rounded-xl bg-[#061024] border border-cyan-400/30 text-sm text-white font-mono"
              />
              <input
                type="number"
                value={trnSlots}
                onChange={(e) => setTrnSlots(Number(e.target.value))}
                placeholder="Slots"
                className="h-10 px-3 rounded-xl bg-[#061024] border border-cyan-400/30 text-sm text-white font-mono"
              />
              <input
                type="text"
                value={trnDate}
                onChange={(e) => setTrnDate(e.target.value)}
                placeholder="YYYY-MM-DD"
                className="h-10 px-3 rounded-xl bg-[#061024] border border-cyan-400/30 text-sm text-white font-mono"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input
                type="text"
                value={trnTime}
                onChange={(e) => setTrnTime(e.target.value)}
                placeholder="20:30 IST"
                className="h-10 px-3 rounded-xl bg-[#061024] border border-cyan-400/30 text-sm text-white"
              />
              <input
                type="text"
                value={trnRoomId}
                onChange={(e) => setTrnRoomId(e.target.value)}
                placeholder="Room ID (optional)"
                className="h-10 px-3 rounded-xl bg-[#061024] border border-cyan-400/30 text-sm text-white font-mono"
              />
              <input
                type="text"
                value={trnRoomPass}
                onChange={(e) => setTrnRoomPass(e.target.value)}
                placeholder="Room Password (optional)"
                className="h-10 px-3 rounded-xl bg-[#061024] border border-cyan-400/30 text-sm text-white font-mono"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-300 mb-1">
                Match Banner Image URL (https://... or /...)
              </label>
              <input
                type="text"
                value={trnBannerUrl}
                onChange={(e) => setTrnBannerUrl(e.target.value)}
                placeholder="https://example.com/match-banner.jpg (optional)"
                className="w-full h-10 px-3 rounded-xl bg-[#061024] border border-cyan-400/30 text-sm text-white"
              />
            </div>
            <button
              type="submit"
              className="min-h-[44px] px-5 rounded-xl bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-bold text-sm"
            >
              Launch Tournament
            </button>
          </form>

          <div className="space-y-3">
            {tournaments.length === 0 ? (
              <div className="rounded-2xl bg-[#0b1b3a] border border-cyan-400/25 p-6 text-center text-xs sm:text-sm text-slate-300">
                No active tournaments yet. Create a match above and it will appear inside its game category.
              </div>
            ) : (
              tournaments.map((t) => (
                <div
                  key={t.id}
                  className="rounded-2xl bg-[#0b1b3a] border border-cyan-400/30 p-4 space-y-3"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <p className="text-xs font-mono text-cyan-300">
                        #{t.code} · {t.gameCategory} · {t.matchStatus} · Room {t.roomId}/{t.roomPassword}
                      </p>
                      <h4 className="font-display font-bold text-white">{t.name}</h4>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => toggleRoomPublish(t)}
                        className={`min-h-[38px] px-3.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 ${
                          t.roomRevealed
                            ? 'bg-emerald-500/20 border border-emerald-400/40 text-emerald-200'
                            : 'bg-cyan-400 text-slate-950'
                        }`}
                      >
                        <KeyRound className="w-3.5 h-3.5" />
                        <span>{t.roomRevealed ? 'Room Published (Hide)' : 'Publish Room Now'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteTournament(t.id, t.code)}
                        aria-label={`Delete ${t.name}`}
                        className="min-h-[38px] px-3 rounded-xl bg-rose-500/15 hover:bg-rose-500/30 border border-rose-400/40 text-rose-200 text-xs font-semibold inline-flex items-center gap-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Delete</span>
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={winnerMap[t.id] || ''}
                      onChange={(e) => setWinnerMap((p) => ({ ...p, [t.id]: e.target.value }))}
                      placeholder="Enter winner summary (e.g. 1st: PlayerX)"
                      className="flex-1 h-10 px-3 rounded-xl bg-[#061024] border border-cyan-400/25 text-xs text-white"
                    />
                    <button
                      type="button"
                      onClick={() => publishWinner(t)}
                      className="min-h-[40px] px-4 rounded-xl bg-[#10295c] hover:bg-[#153575] border border-cyan-400/40 text-cyan-200 text-xs font-semibold"
                    >
                      Publish Result
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {tab === 'interior' && user.role === 'admin' && (
        <form onSubmit={handleSaveInterior} className="space-y-6">
          {/* App Branding & Home BG */}
          <div className="rounded-2xl bg-[#0b1b3a] border border-cyan-400/35 p-5 space-y-4">
            <h3 className="font-display text-base font-bold text-white inline-flex items-center gap-2">
              <Palette className="w-4 h-4 text-cyan-400" />
              App Branding &amp; Home Interior
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs text-slate-300 mb-1">App Name</label>
                <input
                  type="text"
                  value={draftConfig.appName}
                  onChange={(e) => setDraftConfig((p) => ({ ...p, appName: e.target.value }))}
                  className="w-full h-10 px-3 rounded-xl bg-[#061024] border border-cyan-400/30 text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-300 mb-1">App Logo URL</label>
                <div className="flex items-center gap-2">
                  {draftConfig.appLogoUrl && (
                    <img
                      src={draftConfig.appLogoUrl}
                      alt="App logo preview"
                      referrerPolicy="no-referrer"
                      className="w-10 h-10 rounded-full object-cover border border-cyan-400/40 shrink-0"
                    />
                  )}
                  <input
                    type="text"
                    value={draftConfig.appLogoUrl}
                    onChange={(e) => setDraftConfig((p) => ({ ...p, appLogoUrl: e.target.value }))}
                    placeholder="https://.../logo.png"
                    className="flex-1 h-10 px-3 rounded-xl bg-[#061024] border border-cyan-400/30 text-sm text-white"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs text-slate-300 mb-1">Home Background Color</label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={draftConfig.homeBgColor}
                    onChange={(e) => setDraftConfig((p) => ({ ...p, homeBgColor: e.target.value }))}
                    className="w-11 h-10 rounded-lg bg-transparent border border-cyan-400/30 cursor-pointer"
                  />
                  <input
                    type="text"
                    value={draftConfig.homeBgColor}
                    onChange={(e) => setDraftConfig((p) => ({ ...p, homeBgColor: e.target.value }))}
                    className="flex-1 h-10 px-3 rounded-xl bg-[#061024] border border-cyan-400/30 text-sm text-white font-mono"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Login / Register Interior */}
          <div className="rounded-2xl bg-[#0b1b3a] border border-cyan-400/35 p-5 space-y-4">
            <h3 className="font-display text-base font-bold text-white inline-flex items-center gap-2">
              <Palette className="w-4 h-4 text-cyan-400" />
              Login &amp; Register Interior
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs text-slate-300 mb-1">Login Screen Background</label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={draftConfig.loginBgColor}
                    onChange={(e) => setDraftConfig((p) => ({ ...p, loginBgColor: e.target.value }))}
                    className="w-11 h-10 rounded-lg bg-transparent border border-cyan-400/30 cursor-pointer"
                  />
                  <input
                    type="text"
                    value={draftConfig.loginBgColor}
                    onChange={(e) => setDraftConfig((p) => ({ ...p, loginBgColor: e.target.value }))}
                    className="flex-1 h-10 px-3 rounded-xl bg-[#061024] border border-cyan-400/30 text-sm text-white font-mono"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs text-slate-300 mb-1">Login Button &amp; Heading Accent</label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={draftConfig.loginAccentColor}
                    onChange={(e) => setDraftConfig((p) => ({ ...p, loginAccentColor: e.target.value }))}
                    className="w-11 h-10 rounded-lg bg-transparent border border-cyan-400/30 cursor-pointer"
                  />
                  <input
                    type="text"
                    value={draftConfig.loginAccentColor}
                    onChange={(e) => setDraftConfig((p) => ({ ...p, loginAccentColor: e.target.value }))}
                    className="flex-1 h-10 px-3 rounded-xl bg-[#061024] border border-cyan-400/30 text-sm text-white font-mono"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs text-slate-300 mb-1">Login Screen Logo URL</label>
                <input
                  type="text"
                  value={draftConfig.loginLogoUrl}
                  onChange={(e) => setDraftConfig((p) => ({ ...p, loginLogoUrl: e.target.value }))}
                  placeholder="https://.../login-logo.png"
                  className="w-full h-10 px-3 rounded-xl bg-[#061024] border border-cyan-400/30 text-sm text-white"
                />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs text-slate-300 mb-1">Login Heading Line 1</label>
                <input
                  type="text"
                  value={draftConfig.loginHeadingLine1}
                  onChange={(e) => setDraftConfig((p) => ({ ...p, loginHeadingLine1: e.target.value }))}
                  className="w-full h-10 px-3 rounded-xl bg-[#061024] border border-cyan-400/30 text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-300 mb-1">Login Heading Line 2</label>
                <input
                  type="text"
                  value={draftConfig.loginHeadingLine2}
                  onChange={(e) => setDraftConfig((p) => ({ ...p, loginHeadingLine2: e.target.value }))}
                  className="w-full h-10 px-3 rounded-xl bg-[#061024] border border-cyan-400/30 text-sm text-white"
                />
              </div>
            </div>
          </div>

          {/* Home Promotion Banners */}
          <div className="rounded-2xl bg-[#0b1b3a] border border-cyan-400/35 p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-base font-bold text-white inline-flex items-center gap-2">
                <ImageIcon className="w-4 h-4 text-cyan-400" />
                Home Slider Banners ({draftConfig.banners.length})
              </h3>
              <button
                type="button"
                onClick={addBannerSlide}
                className="min-h-[34px] px-3 rounded-lg bg-cyan-400 text-slate-950 font-bold text-xs inline-flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Banner
              </button>
            </div>
            <div className="space-y-3">
              {draftConfig.banners.map((ban, idx) => (
                <div
                  key={ban.id}
                  className="rounded-xl bg-[#061024] border border-cyan-400/20 p-3.5 space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-mono text-cyan-300">Banner #{idx + 1}</span>
                    <button
                      type="button"
                      onClick={() => removeBannerSlide(idx)}
                      className="text-xs text-rose-300 hover:text-rose-200 inline-flex items-center gap-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Remove
                    </button>
                  </div>
                  <div className="flex flex-col sm:flex-row gap-3">
                    <img
                      src={ban.imageUrl}
                      alt={ban.title}
                      referrerPolicy="no-referrer"
                      className="w-full sm:w-32 h-20 rounded-lg object-cover border border-white/10 shrink-0"
                    />
                    <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <input
                        type="text"
                        value={ban.imageUrl}
                        onChange={(e) => updateBannerField(idx, { imageUrl: e.target.value })}
                        placeholder="Banner Image URL"
                        className="sm:col-span-2 h-9 px-3 rounded-lg bg-[#0b1b3a] border border-cyan-400/25 text-xs text-white"
                      />
                      <input
                        type="text"
                        value={ban.title}
                        onChange={(e) => updateBannerField(idx, { title: e.target.value })}
                        placeholder="Title"
                        className="h-9 px-3 rounded-lg bg-[#0b1b3a] border border-cyan-400/25 text-xs text-white"
                      />
                      <input
                        type="text"
                        value={ban.tag}
                        onChange={(e) => updateBannerField(idx, { tag: e.target.value })}
                        placeholder="Tag"
                        className="h-9 px-3 rounded-lg bg-[#0b1b3a] border border-cyan-400/25 text-xs text-white"
                      />
                      <input
                        type="text"
                        value={ban.subtitle}
                        onChange={(e) => updateBannerField(idx, { subtitle: e.target.value })}
                        placeholder="Subtitle"
                        className="h-9 px-3 rounded-lg bg-[#0b1b3a] border border-cyan-400/25 text-xs text-white"
                      />
                      <select
                        value={ban.actionType}
                        onChange={(e) =>
                          updateBannerField(idx, {
                            actionType: e.target.value as 'tournament' | 'support' | 'earn',
                          })
                        }
                        className="h-9 px-3 rounded-lg bg-[#0b1b3a] border border-cyan-400/25 text-xs text-white"
                      >
                        <option value="earn">Open Earn Tab</option>
                        <option value="support">Open Customer Support</option>
                        <option value="tournament">Open Featured Match</option>
                      </select>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* All 12 Game Category Logos & URLs */}
          <div className="rounded-2xl bg-[#0b1b3a] border border-cyan-400/35 p-5 space-y-4">
            <h3 className="font-display text-base font-bold text-white inline-flex items-center gap-2">
              <ImageIcon className="w-4 h-4 text-cyan-400" />
              Esports Game Category Logos &amp; Poster URLs ({draftConfig.gameTiles.length})
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {draftConfig.gameTiles.map((tile, idx) => (
                <div
                  key={tile.category}
                  className="rounded-xl bg-[#061024] border border-cyan-400/20 p-3 flex items-start gap-3"
                >
                  <img
                    src={tile.imageUrl}
                    alt={tile.posterTitle}
                    referrerPolicy="no-referrer"
                    className="w-20 h-14 rounded-lg object-cover border border-white/15 shrink-0 bg-slate-900"
                  />
                  <div className="flex-1 min-w-0 space-y-1.5">
                    <p className="text-[11px] font-mono text-cyan-300 font-bold">
                      {tile.category}
                    </p>
                    <input
                      type="text"
                      value={tile.imageUrl}
                      onChange={(e) => updateGameTile(idx, { imageUrl: e.target.value })}
                      placeholder="Image URL (https://... or /...)"
                      className="w-full h-8 px-2.5 rounded-lg bg-[#0b1b3a] border border-cyan-400/25 text-xs text-white"
                    />
                    <div className="grid grid-cols-2 gap-1.5">
                      <input
                        type="text"
                        value={tile.posterTitle}
                        onChange={(e) => updateGameTile(idx, { posterTitle: e.target.value })}
                        placeholder="Poster Title"
                        className="h-8 px-2.5 rounded-lg bg-[#0b1b3a] border border-cyan-400/25 text-xs text-white"
                      />
                      <input
                        type="text"
                        value={tile.bottomLabel}
                        onChange={(e) => updateGameTile(idx, { bottomLabel: e.target.value })}
                        placeholder="Bottom Label"
                        className="h-8 px-2.5 rounded-lg bg-[#0b1b3a] border border-cyan-400/25 text-xs text-white"
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <button
            type="submit"
            disabled={savingInterior}
            className="w-full sm:w-auto min-h-[48px] px-6 rounded-xl bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-bold text-sm inline-flex items-center justify-center gap-2 disabled:opacity-60"
          >
            <Save className="w-4 h-4" />
            <span>{savingInterior ? 'Saving Changes...' : 'Save All Interior & Logos'}</span>
          </button>
        </form>
      )}

      {tab === 'announcements' && (
        <form
          onSubmit={handlePostAnnouncement}
          className="rounded-2xl bg-[#0b1b3a] border border-cyan-400/35 p-5 space-y-3.5"
        >
          <h3 className="font-display text-base font-bold text-white inline-flex items-center gap-2">
            <Megaphone className="w-4 h-4 text-cyan-400" />
            Post Live Announcement
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <select
              value={annCategory}
              onChange={(e) => setAnnCategory(e.target.value)}
              className="h-11 px-3 rounded-xl bg-[#061024] border border-cyan-400/30 text-sm text-white"
            >
              <option value="Admin">Admin</option>
              <option value="Notice">Notice</option>
              <option value="Rules">Rules</option>
              <option value="Update">Update</option>
            </select>
            <input
              type="text"
              required
              value={annTitle}
              onChange={(e) => setAnnTitle(e.target.value)}
              placeholder="Announcement Title"
              className="sm:col-span-2 h-11 px-3.5 rounded-xl bg-[#061024] border border-cyan-400/30 text-sm text-white"
            />
          </div>
          <textarea
            required
            rows={3}
            value={annMessage}
            onChange={(e) => setAnnMessage(e.target.value)}
            placeholder="Message shown in ticker and notices..."
            className="w-full p-3.5 rounded-xl bg-[#061024] border border-cyan-400/30 text-sm text-white"
          />
          <button
            type="submit"
            className="min-h-[44px] px-5 rounded-xl bg-cyan-400 text-slate-950 font-bold text-sm"
          >
            Publish Notice
          </button>
        </form>
      )}

      {tab === 'tickets' && (
        <div className="space-y-3">
          <h3 className="font-display text-base font-bold text-white inline-flex items-center gap-2">
            <MessageSquare className="w-4 h-4 text-cyan-400" />
            Player Support Queue ({tickets.length})
          </h3>
          {tickets.length === 0 ? (
            <p className="text-sm text-slate-400">No support tickets submitted yet.</p>
          ) : (
            tickets.map((t) => (
              <div
                key={t.id}
                className="rounded-2xl bg-[#0b1b3a] border border-cyan-400/30 p-4 space-y-2.5"
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="font-mono text-cyan-300">
                    {t.id} · @{t.username} · {t.category}
                  </span>
                  <span className="font-semibold text-white">{t.status}</span>
                </div>
                <p className="font-semibold text-white text-sm">{t.subject}</p>
                <p className="text-xs text-slate-300">{t.message}</p>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={replyMap[t.id] ?? t.reply ?? ''}
                    onChange={(e) => setReplyMap((p) => ({ ...p, [t.id]: e.target.value }))}
                    placeholder="Write official reply..."
                    className="flex-1 h-10 px-3 rounded-xl bg-[#061024] border border-cyan-400/25 text-xs text-white"
                  />
                  <button
                    type="button"
                    onClick={() => handleReplyTicket(t.id, 'Resolved')}
                    className="min-h-[40px] px-4 rounded-xl bg-cyan-400 text-slate-950 text-xs font-bold"
                  >
                    Resolve &amp; Reply
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'admin' && user.role === 'admin' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="rounded-2xl bg-[#0b1b3a] border border-cyan-400/35 p-5 space-y-3">
            <h3 className="font-display text-base font-bold text-white inline-flex items-center gap-2">
              <Wallet className="w-4 h-4 text-cyan-400" />
              Pending Withdrawals ({pendingWithdrawals.length})
            </h3>
            {pendingWithdrawals.length === 0 ? (
              <p className="text-xs text-slate-400">No pending withdrawal requests.</p>
            ) : (
              pendingWithdrawals.map((tx) => (
                <div
                  key={tx.id}
                  className="rounded-xl bg-[#061024] border border-cyan-400/20 p-3 flex items-center justify-between gap-2 text-xs"
                >
                  <div>
                    <p className="font-semibold text-white">{tx.title}</p>
                    <p className="font-mono text-cyan-300">₹{tx.amount}</p>
                  </div>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleWithdrawal(tx.id, 'approve')}
                      className="px-2.5 py-1.5 rounded-lg bg-emerald-500/20 text-emerald-200 font-semibold"
                    >
                      Approve
                    </button>
                    <button
                      type="button"
                      onClick={() => handleWithdrawal(tx.id, 'reject')}
                      className="px-2.5 py-1.5 rounded-lg bg-rose-500/20 text-rose-200 font-semibold"
                    >
                      Reject
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="rounded-2xl bg-[#0b1b3a] border border-cyan-400/35 p-5 space-y-3">
            <h3 className="font-display text-base font-bold text-white inline-flex items-center gap-2">
              <Users className="w-4 h-4 text-cyan-400" />
              Role-Based Access Control ({users.length} Users)
            </h3>
            <div className="space-y-2 max-h-72 overflow-y-auto">
              {users.map((u) => (
                <div
                  key={u.id}
                  className="rounded-xl bg-[#061024] border border-cyan-400/20 p-3 flex items-center justify-between gap-2 text-xs"
                >
                  <div>
                    <p className="font-semibold text-white">@{u.username}</p>
                    <p className="text-slate-400 font-mono">{u.gameUid}</p>
                  </div>
                  <select
                    value={u.role}
                    onChange={(e) => handleRoleChange(u.id, e.target.value as UserRole)}
                    className="h-9 px-2.5 rounded-lg bg-[#0b1b3a] border border-cyan-400/30 text-white text-xs"
                  >
                    <option value="user">user</option>
                    <option value="staff">staff</option>
                    <option value="admin">admin</option>
                  </select>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
