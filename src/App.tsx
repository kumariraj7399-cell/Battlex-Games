import { useCallback, useEffect, useRef, useState } from 'react';
import type { User as FirebaseUser } from 'firebase/auth';
import { RefreshCw, Calendar, CheckSquare } from 'lucide-react';
import { api, getAuthToken, setAuthToken } from './api/client';
import {
  cancelRegistrationInFirestore,
  ensureFirebasePlayerDocs,
  fetchAllFirestoreUsersForAdmin,
  signOutFirebase,
  subscribeFirebaseAuth,
  subscribeUserFirestoreData,
  syncRegistrationToFirestore,
  syncSupportTicketToFirestore,
  syncTransactionToFirestore,
} from './firebase';
import type {
  AnnouncementItem,
  AppInteriorConfig,
  AppView,
  BannerSlide,
  LeaderboardEntry,
  NotificationItem,
  PublicPaymentGatewayInfo,
  ReferralRecord,
  RegistrationRecord,
  SupportTicket,
  Tournament,
  UserProfile,
  WalletTransaction,
} from './types';
import { Header } from './components/Header';
import { BottomNav } from './components/BottomNav';
import { AnnouncementBar } from './components/AnnouncementBar';
import { BannerSlider } from './components/BannerSlider';
import { ContestsListView } from './components/ContestsListView';
import { TournamentCard } from './components/TournamentCard';
import { TournamentDetailsModal } from './components/TournamentDetailsModal';
import { JoinTournamentModal } from './components/JoinTournamentModal';
import { MatchRoomModal } from './components/MatchRoomModal';
import { AuthModal, saveAccountHint } from './components/AuthModal';
import { WalletView } from './components/WalletView';
import { ProfileView } from './components/ProfileView';
import { LeaderboardView } from './components/LeaderboardView';
import { EarnView } from './components/EarnView';
import { NotificationsView } from './components/NotificationsView';
import { SupportView } from './components/SupportView';
import { MenuView, type InfoDocType } from './components/MenuView';
import { InfoModal } from './components/InfoModal';
import { ManagePortalView } from './components/ManagePortalView';

const DEFAULT_APP_CONFIG: AppInteriorConfig = {
  appName: 'Battles Game',
  appLogoUrl: '',
  homeBgColor: '#081730',
  loginBgColor: '#d4d6dc',
  loginAccentColor: '#6200ee',
  loginHeadingLine1: 'Welcome to,',
  loginHeadingLine2: 'Login',
  loginLogoUrl: '',
  banners: [],
  gameTiles: [
    {
      category: 'BR FULL MAP',
      posterTitle: 'BR FULL MAP TOURNAMENT',
      bottomLabel: 'BR FULL MAP',
      imageUrl: '/src/assets/images/banner_tournament_promo_1795758301675.jpg',
      gradientClass: 'from-amber-600/80 via-orange-900/50 to-slate-950/90',
    },
    {
      category: 'CS 1V1 / 2V2',
      posterTitle: 'CLASH SQUAD 1V1',
      bottomLabel: 'CS 1V1 / 2V2',
      imageUrl: '/src/assets/images/banner_special_event_1795758301625.jpg',
      gradientClass: 'from-cyan-500/75 via-blue-900/55 to-slate-950/90',
    },
    {
      category: 'BR SURVIVAL',
      posterTitle: 'SOLO SURVIVAL TOURNAMENT',
      bottomLabel: 'BR SURVIVAL',
      imageUrl: '/src/assets/images/game_battle_royale_1795758302992.jpg',
      gradientClass: 'from-orange-500/75 via-amber-900/55 to-slate-950/90',
    },
    {
      category: 'LW 1V1 / 2V2',
      posterTitle: 'LONE WOLF 1V1 TOURNAMENT',
      bottomLabel: 'LW 1V1 / 2V2',
      imageUrl: '/src/assets/images/banner_special_event_1795758301625.jpg',
      gradientClass: 'from-purple-600/75 via-indigo-900/55 to-slate-950/90',
    },
    {
      category: 'BR SURVIVAL 2',
      posterTitle: 'SOLO SURVIVAL 2 TOURNAMENT',
      bottomLabel: 'BR SURVIVAL 2',
      imageUrl: '/src/assets/images/banner_tournament_promo_1795758301675.jpg',
      gradientClass: 'from-sky-600/70 via-slate-900/55 to-slate-950/90',
    },
    {
      category: 'CS ONETAP',
      posterTitle: 'CS ONETAP TOURNAMENT',
      bottomLabel: 'CS ONETAP',
      imageUrl: '/src/assets/images/game_battle_royale_1795758302992.jpg',
      gradientClass: 'from-red-600/80 via-rose-950/55 to-slate-950/90',
    },
    {
      category: 'LW LOSE',
      posterTitle: 'LOSE TO WIN',
      bottomLabel: 'LW LOSE',
      imageUrl: '/src/assets/images/banner_support_vip_1795758302048.jpg',
      gradientClass: 'from-indigo-700/75 via-slate-900/60 to-slate-950/90',
    },
    {
      category: 'LW 15 ENTRY',
      posterTitle: 'LW 15₹ ENTRY TOURNAMENT',
      bottomLabel: 'LW 15 ENTRY',
      imageUrl: '/src/assets/images/banner_special_event_1795758301625.jpg',
      gradientClass: 'from-cyan-700/75 via-slate-900/55 to-slate-950/90',
    },
    {
      category: 'ONLY UMP',
      posterTitle: 'ONLY UMP CHALLENGE MODE',
      bottomLabel: 'ONLY UMP',
      imageUrl: '/src/assets/images/game_battle_royale_1795758302992.jpg',
      gradientClass: 'from-yellow-600/75 via-amber-950/55 to-slate-950/90',
    },
    {
      category: 'FREE MATCH',
      posterTitle: 'FREE GIVEAWAY',
      bottomLabel: 'FREE MATCH',
      imageUrl: '/src/assets/images/banner_support_vip_1795758302048.jpg',
      gradientClass: 'from-emerald-600/75 via-green-950/55 to-slate-950/90',
    },
    {
      category: 'CS 4V4',
      posterTitle: 'CLASH SQUAD 4V4 TOURNAMENT',
      bottomLabel: 'CS 4V4',
      imageUrl: '/src/assets/images/banner_special_event_1795758301625.jpg',
      gradientClass: 'from-blue-600/80 via-indigo-950/55 to-slate-950/90',
    },
    {
      category: 'LW HEADSHOT',
      posterTitle: 'LONE WOLF HEADSHOT MODE',
      bottomLabel: 'LW HEADSHOT',
      imageUrl: '/src/assets/images/banner_tournament_promo_1795758301675.jpg',
      gradientClass: 'from-orange-600/80 via-red-950/55 to-slate-950/90',
    },
  ],
};

type MatchFilter = 'All' | 'Ongoing' | 'Upcoming' | 'Completed' | 'Cancelled' | 'My Joined';

export default function App() {
  const [activeView, setActiveView] = useState<AppView>(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('admin') === '1' || window.location.hash === '#admin') {
      return 'manage';
    }
    if (params.get('view') === 'wallet' || params.get('payment_order')) {
      return 'wallet';
    }
    return 'home';
  });
  const [selectedGameCategory, setSelectedGameCategory] = useState<string>('All Games');
  const [contestsInitialTab, setContestsInitialTab] = useState<'Ongoing' | 'Upcoming' | 'Resulted'>('Upcoming');
  const [user, setUser] = useState<UserProfile | null>(null);
  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>([]);
  const [banners, setBanners] = useState<BannerSlide[]>([]);
  const [appConfig, setAppConfig] = useState<AppInteriorConfig>(DEFAULT_APP_CONFIG);
  const [tournaments, setTournaments] = useState<Tournament[]>([]);
  const [leaderboard, setLeaderboard] = useState<{
    Global: LeaderboardEntry[];
    Weekly: LeaderboardEntry[];
    Monthly: LeaderboardEntry[];
  }>({ Global: [], Weekly: [], Monthly: [] });
  const [paymentGateway, setPaymentGateway] = useState<PublicPaymentGatewayInfo | undefined>(undefined);

  // Authenticated user collections
  const [registrations, setRegistrations] = useState<RegistrationRecord[]>([]);
  const [transactions, setTransactions] = useState<WalletTransaction[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [referrals, setReferrals] = useState<ReferralRecord[]>([]);

  const [matchFilter, setMatchFilter] = useState<MatchFilter>('All');
  const [loading, setLoading] = useState(true);
  const [bannerToast, setBannerToast] = useState('');
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [firebaseAuthReady, setFirebaseAuthReady] = useState(false);

  const explicitLogoutRef = useRef(false);
  const firebaseSyncDoneRef = useRef(false);

  // Modals
  const [authOpen, setAuthOpen] = useState(false);
  const [detailsTournament, setDetailsTournament] = useState<Tournament | null>(null);
  const [joinTournament, setJoinTournament] = useState<Tournament | null>(null);
  const [roomTournament, setRoomTournament] = useState<Tournament | null>(null);
  const [infoDoc, setInfoDoc] = useState<InfoDocType | null>(null);

  const loadUserSummary = useCallback(async (force = false) => {
    if (!force && !getAuthToken()) return;
    try {
      const summary = await api.getMySummary();
      setUser(summary.user);
      setRegistrations(summary.registrations);
      setTransactions(summary.transactions);
      setNotifications(summary.notifications);
      setTickets(summary.tickets);
      setReferrals(summary.referrals);
    } catch {
      // Ignore if session expired
    }
  }, []);

  const loadBootstrap = useCallback(async () => {
    try {
      const data = await api.bootstrap();
      setAnnouncements(data.announcements);
      setBanners(data.banners);
      if (data.appConfig) {
        setAppConfig(data.appConfig);
      }
      setTournaments(data.tournaments);
      setLeaderboard(data.leaderboard);
      setPaymentGateway(data.paymentGateway);
      if (data.user) {
        setUser(data.user);
        void loadUserSummary(true);
      }
    } finally {
      setLoading(false);
    }
  }, [loadUserSummary]);

  useEffect(() => {
    loadBootstrap();
  }, [loadBootstrap]);

  useEffect(() => {
    if (activeView === 'leaderboard') {
      void loadBootstrap();
    }
  }, [activeView, loadBootstrap]);

  useEffect(() => {
    const unsub = subscribeFirebaseAuth((fbUser) => {
      setFirebaseUser(fbUser);
      setFirebaseAuthReady(true);
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    if (!firebaseAuthReady || !firebaseUser) return;
    const unsub = subscribeUserFirestoreData(firebaseUser.uid, {
      onError: (err) => {
        console.error('Firestore listener error:', err.message);
      },
    });
    return () => unsub();
  }, [firebaseAuthReady, firebaseUser]);

  const handleAuthenticated = useCallback(
    async (authedUser: UserProfile) => {
      explicitLogoutRef.current = false;
      setUser(authedUser);
      if (activeView !== 'manage' && activeView !== 'wallet') {
        setActiveView('home');
      }
      await Promise.all([loadBootstrap(), loadUserSummary(true)]);
    },
    [activeView, loadBootstrap, loadUserSummary],
  );

  // Restore Google Firebase session seamlessly if backend cookie wasn't present
  useEffect(() => {
    if (loading || user || !firebaseAuthReady || !firebaseUser || explicitLogoutRef.current) {
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const idToken = await firebaseUser.getIdToken();
        const res = await api.googleLogin(idToken);
        if (cancelled) return;
        setAuthToken(res.token);
        saveAccountHint(res.user, 'google');
        await ensureFirebasePlayerDocs(firebaseUser, res.user);
        await handleAuthenticated(res.user);
      } catch {
        // User remains on full-screen Login/Register gate
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [loading, user, firebaseAuthReady, firebaseUser, handleAuthenticated]);

  // Sync verified Firebase player accounts into backend leaderboard when super admin signs in
  useEffect(() => {
    if (
      !user ||
      user.email.toLowerCase() !== 'kumariraj7399@gmail.com' ||
      !firebaseAuthReady ||
      !firebaseUser?.emailVerified ||
      firebaseSyncDoneRef.current
    ) {
      return;
    }
    firebaseSyncDoneRef.current = true;
    (async () => {
      try {
        const players = await fetchAllFirestoreUsersForAdmin();
        if (players.length > 0) {
          const synced = await api.syncFirebaseUsers(players);
          if (synced.importedCount > 0) {
            await loadBootstrap();
          }
        }
      } catch {
        // Ignore non-fatal sync failures
      }
    })();
  }, [user, firebaseAuthReady, firebaseUser, loadBootstrap]);

  const handleLogout = async () => {
    explicitLogoutRef.current = true;
    await api.logout().catch(() => undefined);
    await signOutFirebase().catch(() => undefined);
    setAuthToken(null);
    setUser(null);
    setRegistrations([]);
    setTransactions([]);
    setNotifications([]);
    setTickets([]);
    setReferrals([]);
    setActiveView('home');
    void loadBootstrap();
  };

  const handleBannerAction = (slide: BannerSlide) => {
    if (slide.actionType === 'support') {
      setActiveView('support');
      return;
    }
    if (slide.actionType === 'earn') {
      setActiveView('earn');
      return;
    }
    if (slide.targetTournamentId) {
      const found = tournaments.find((t) => t.id === slide.targetTournamentId);
      if (found) {
        setDetailsTournament(found);
      }
    }
  };

  const handleJoinSuccess = async (
    updatedTournament: Tournament,
    updatedUser: UserProfile,
    reg: RegistrationRecord,
  ) => {
    setTournaments((prev) =>
      prev.map((t) => (t.id === updatedTournament.id ? updatedTournament : t)),
    );
    setUser(updatedUser);
    setRegistrations((prev) => [reg, ...prev]);
    if (firebaseUser?.emailVerified) {
      void syncRegistrationToFirestore(reg);
    }
    await loadUserSummary();
    await loadBootstrap();
  };

  const handleLeaveAndRefund = async (tournament: Tournament) => {
    try {
      const existingReg = registrations.find(
        (r) => r.tournamentId === tournament.id && r.status === 'Confirmed',
      );
      const res = await api.leaveTournament(tournament.id);
      setTournaments((prev) =>
        prev.map((t) => (t.id === res.tournament.id ? res.tournament : t)),
      );
      setDetailsTournament(res.tournament);
      setUser(res.user);
      if (existingReg && firebaseUser?.emailVerified) {
        void cancelRegistrationInFirestore(existingReg.id);
      }
      setBannerToast(`Refunded ₹${tournament.entryFee} for #${tournament.code}.`);
      window.setTimeout(() => setBannerToast(''), 3500);
      await loadUserSummary();
    } catch (err) {
      setBannerToast(err instanceof Error ? err.message : 'Unable to cancel entry.');
      window.setTimeout(() => setBannerToast(''), 3500);
    }
  };

  const handleOpenRoom = (tournament: Tournament) => {
    if (!user) {
      setAuthOpen(true);
      return;
    }
    setDetailsTournament(null);
    setRoomTournament(tournament);
  };

  const openGameCategory = (cat: string) => {
    setSelectedGameCategory(cat);
    setContestsInitialTab('Upcoming');
    setActiveView('contests');
  };

  const openMyMatchesTab = (tab: 'Ongoing' | 'Upcoming' | 'Resulted') => {
    setSelectedGameCategory('All Games');
    setContestsInitialTab(tab);
    setActiveView('contests');
  };

  const unreadNotifications = notifications.filter((n) => !n.read).length;

  const contestsForCategory =
    selectedGameCategory === 'All Games'
      ? tournaments
      : tournaments.filter((t) => t.gameCategory === selectedGameCategory);

  const filteredMatches = tournaments.filter((t) => {
    if (matchFilter === 'All') return true;
    if (matchFilter === 'My Joined') return Boolean(t.isUserJoined);
    return t.matchStatus === matchFilter;
  });

  const showFullScreenAuthGate = !loading && !user && activeView !== 'manage';

  if (loading && !user && activeView !== 'manage') {
    return (
      <div
        className="min-h-screen flex flex-col items-center justify-center text-white gap-3"
        style={{ backgroundColor: appConfig.homeBgColor || '#081730' }}
      >
        <div className="w-10 h-10 rounded-full border-4 border-cyan-400/30 border-t-cyan-400 animate-spin" />
        <p className="text-sm font-medium text-slate-300">Loading {appConfig.appName || 'Battles Game'}...</p>
      </div>
    );
  }

  if (activeView === 'manage') {
    return (
      <ManagePortalView
        user={user}
        appConfig={appConfig}
        onDataChanged={loadBootstrap}
        onInteriorUpdated={(cfg) => {
          setAppConfig(cfg);
          setBanners(cfg.banners);
        }}
        onExitToApp={() => setActiveView('home')}
        onUserLoggedOut={handleLogout}
      />
    );
  }

  return (
    <div
      className="min-h-screen text-slate-100 pb-24 transition-colors duration-300"
      style={{ backgroundColor: appConfig.homeBgColor || '#081730' }}
    >
      <Header
        user={user}
        unreadCount={unreadNotifications}
        activeView={activeView}
        appName={appConfig.appName}
        appLogoUrl={appConfig.appLogoUrl}
        subTitle={
          activeView === 'contests'
            ? selectedGameCategory === 'All Games'
              ? 'All Contests'
              : `${selectedGameCategory} Contests`
            : undefined
        }
        onBack={() => setActiveView('home')}
        onNavigate={(view) => setActiveView(view)}
        onOpenAuth={() => setAuthOpen(true)}
      />

      {appConfig.maintenanceMode && (
        <div className="max-w-7xl mx-auto px-3 sm:px-6 pt-3">
          <div className="rounded-xl bg-amber-500/20 border border-amber-400/50 px-4 py-2.5 text-xs sm:text-sm text-amber-100 font-medium">
            Maintenance Mode is active. New tournament entries are temporarily paused while admins update matches.
          </div>
        </div>
      )}

      {bannerToast && (
        <div className="max-w-7xl mx-auto px-3 sm:px-6 pt-3">
          <div className="rounded-xl bg-[#489cf2]/20 border border-[#489cf2]/50 px-4 py-2.5 text-xs sm:text-sm text-sky-100">
            {bannerToast}
          </div>
        </div>
      )}

      <main className="max-w-7xl mx-auto px-3 sm:px-6 py-4 sm:py-6 space-y-6">
        {activeView === 'home' && (
          <>
            {/* Announcement Bar */}
            <AnnouncementBar
              announcements={announcements}
              onReadRules={() => setActiveView('notifications')}
            />

            {/* Promotion Banner Slider */}
            <BannerSlider slides={banners} onBannerAction={handleBannerAction} />

            {/* My Matches 3 White Square Cards */}
            <section aria-label="My Matches" className="space-y-3">
              <h2 className="font-display text-xl sm:text-2xl font-bold text-white text-center">
                My Matches
              </h2>
              <div className="grid grid-cols-3 gap-3 sm:gap-4 max-w-2xl mx-auto">
                <button
                  type="button"
                  onClick={() => openMyMatchesTab('Ongoing')}
                  className="rounded-2xl bg-white hover:bg-slate-50 text-slate-900 py-4 px-2 flex flex-col items-center justify-center gap-2.5 shadow-md transition-transform active:scale-[0.98]"
                >
                  <span className="w-12 h-12 rounded-xl bg-[#27d16c] flex items-center justify-center shadow-sm">
                    <RefreshCw className="w-6 h-6 text-white" />
                  </span>
                  <span className="text-xs sm:text-sm font-semibold text-slate-800">Ongoing</span>
                </button>

                <button
                  type="button"
                  onClick={() => openMyMatchesTab('Upcoming')}
                  className="rounded-2xl bg-white hover:bg-slate-50 text-slate-900 py-4 px-2 flex flex-col items-center justify-center gap-2.5 shadow-md transition-transform active:scale-[0.98]"
                >
                  <span className="w-12 h-12 rounded-xl bg-[#22c3f3] flex items-center justify-center shadow-sm">
                    <Calendar className="w-6 h-6 text-white" />
                  </span>
                  <span className="text-xs sm:text-sm font-semibold text-slate-800">Upcoming</span>
                </button>

                <button
                  type="button"
                  onClick={() => openMyMatchesTab('Resulted')}
                  className="rounded-2xl bg-white hover:bg-slate-50 text-slate-900 py-4 px-2 flex flex-col items-center justify-center gap-2.5 shadow-md transition-transform active:scale-[0.98]"
                >
                  <span className="w-12 h-12 rounded-xl bg-[#1fd655] flex items-center justify-center shadow-sm">
                    <CheckSquare className="w-6 h-6 text-white" />
                  </span>
                  <span className="text-xs sm:text-sm font-semibold text-slate-800">Completed</span>
                </button>
              </div>
            </section>

            {/* Esports Games 2-Column Mobile / 3-4 Column Desktop Grid */}
            <section aria-label="Esports Games" className="space-y-3">
              <h2 className="font-display text-lg sm:text-xl font-bold text-white">
                Esports Games
              </h2>

              {loading ? (
                <div className="py-10 text-center text-sm text-slate-300">
                  Loading game modes...
                </div>
              ) : (
                <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4">
                  {appConfig.gameTiles.map((tile) => {
                    const liveMatches = tournaments.filter(
                      (t) => t.gameCategory === tile.category,
                    );
                    const matchCount = liveMatches.length;

                    return (
                      <button
                        key={tile.category}
                        type="button"
                        onClick={() => openGameCategory(tile.category)}
                        className="group rounded-xl overflow-hidden bg-[#1b2d4b] border border-white/15 hover:border-sky-400/70 shadow-md text-left flex flex-col transition-transform duration-200 hover:-translate-y-0.5"
                      >
                        <div className="relative aspect-[16/10] w-full overflow-hidden bg-slate-900">
                          <img
                            src={tile.imageUrl}
                            alt={tile.posterTitle}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                          />
                          <div
                            className={`absolute inset-0 bg-gradient-to-br ${tile.gradientClass}`}
                          />
                          <div className="absolute top-1.5 right-2 text-[9px] font-bold tracking-wider text-white/90 uppercase">
                            FREE FIRE MAX
                          </div>
                          <div className="absolute inset-0 p-2.5 flex items-end">
                            <p className="font-display text-xs sm:text-sm font-extrabold text-amber-300 leading-tight uppercase drop-shadow-[0_2px_4px_rgba(0,0,0,0.9)]">
                              {tile.posterTitle}
                            </p>
                          </div>
                        </div>

                        <div className="px-2.5 py-2 bg-[#233859] flex items-center justify-between gap-2 text-[11px] sm:text-xs font-semibold">
                          <span className="text-white truncate">{tile.bottomLabel}</span>
                          <span
                            className={`inline-flex items-center gap-1 font-mono tabular-nums shrink-0 ${
                              matchCount > 0 ? 'text-[#29d86c]' : 'text-slate-300'
                            }`}
                          >
                            <span
                              className={`w-2 h-2 rounded-full ${
                                matchCount > 0 ? 'bg-[#29d86c]' : 'bg-slate-400'
                              }`}
                            />
                            {matchCount}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </section>
          </>
        )}

        {activeView === 'contests' && (
          <ContestsListView
            categoryTitle={selectedGameCategory}
            tournaments={contestsForCategory}
            initialTab={contestsInitialTab}
            onOpenDetails={(t) => setDetailsTournament(t)}
            onJoinClick={(t) => {
              if (!user) {
                setAuthOpen(true);
              } else {
                setJoinTournament(t);
              }
            }}
            onOpenRoom={handleOpenRoom}
          />
        )}

        {activeView === 'matches' && (
          <section className="space-y-4">
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
              {(
                ['All', 'My Joined', 'Ongoing', 'Upcoming', 'Completed', 'Cancelled'] as const
              ).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setMatchFilter(tab)}
                  className={`min-h-[38px] px-3.5 rounded-xl text-xs font-semibold whitespace-nowrap ${
                    matchFilter === tab
                      ? 'bg-[#489cf2] text-white'
                      : 'bg-[#102240] text-slate-300 border border-white/15'
                  }`}
                >
                  {tab}
                </button>
              ))}
            </div>

            {filteredMatches.length === 0 ? (
              <div className="rounded-2xl bg-[#102240] border border-white/15 p-8 text-center text-sm text-slate-300">
                No matches added yet in {matchFilter}. Matches appear once published from the Admin Panel.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {filteredMatches.map((trn) => (
                  <TournamentCard
                    key={trn.id}
                    tournament={trn}
                    onOpenDetails={(t) => setDetailsTournament(t)}
                    onJoinClick={(t) => (user ? setJoinTournament(t) : setAuthOpen(true))}
                    onOpenRoom={handleOpenRoom}
                  />
                ))}
              </div>
            )}
          </section>
        )}

        {activeView === 'earn' && (
          <EarnView
            user={user}
            referrals={referrals}
            transactions={transactions}
            onUserUpdate={(u) => {
              setUser(u);
              void loadBootstrap();
            }}
            onRefreshSummary={loadUserSummary}
            onOpenAuth={() => setAuthOpen(true)}
          />
        )}

        {activeView === 'leaderboard' && (
          <LeaderboardView leaderboard={leaderboard} currentUsername={user?.username} />
        )}

        {activeView === 'wallet' && (
          <WalletView
            user={user}
            transactions={transactions}
            paymentGateway={paymentGateway}
            onUserUpdate={(u, tx) => {
              setUser(u);
              if (tx) {
                setTransactions((prev) => {
                  const exists = prev.some((item) => item.id === tx.id);
                  return exists ? prev.map((item) => (item.id === tx.id ? tx : item)) : [tx, ...prev];
                });
                if (firebaseUser?.emailVerified && tx.status === 'Completed') {
                  void syncTransactionToFirestore(tx);
                }
              }
              void loadUserSummary(true);
              void loadBootstrap();
            }}
            onRefreshSummary={() => loadUserSummary(true)}
            onOpenAuth={() => setAuthOpen(true)}
          />
        )}

        {activeView === 'profile' && (
          <ProfileView
            user={user}
            onUserUpdate={(u) => {
              setUser(u);
              if (firebaseUser?.emailVerified) {
                void ensureFirebasePlayerDocs(firebaseUser, u);
              }
            }}
            onLogout={handleLogout}
            onOpenAuth={() => setAuthOpen(true)}
          />
        )}

        {activeView === 'notifications' && (
          <NotificationsView
            user={user}
            notifications={notifications}
            onRefreshSummary={loadUserSummary}
            onOpenAuth={() => setAuthOpen(true)}
          />
        )}

        {activeView === 'support' && (
          <SupportView
            user={user}
            tickets={tickets}
            appConfig={appConfig}
            onTicketCreated={(ticket) => {
              setTickets((prev) => [ticket, ...prev]);
              if (firebaseUser?.emailVerified) {
                void syncSupportTicketToFirestore(ticket);
              }
              loadUserSummary();
            }}
            onOpenAuth={() => setAuthOpen(true)}
          />
        )}

        {activeView === 'menu' && (
          <MenuView
            user={user}
            onNavigate={(view) => setActiveView(view)}
            onOpenInfo={(doc) => setInfoDoc(doc)}
            onUserUpdate={(u) => {
              setUser(u);
              if (firebaseUser?.emailVerified) {
                void ensureFirebasePlayerDocs(firebaseUser, u);
              }
            }}
            onLogout={handleLogout}
            onOpenAuth={() => setAuthOpen(true)}
          />
        )}
      </main>

      {/* Fixed 4-Button Bottom Navigation Bar */}
      <BottomNav activeView={activeView} onNavigate={(v) => setActiveView(v)} />

      {/* Full-Screen Login / Register Gate or Auth Modal */}
      <AuthModal
        isOpen={authOpen || showFullScreenAuthGate}
        fullScreenGate={showFullScreenAuthGate}
        appConfig={appConfig}
        onClose={() => setAuthOpen(false)}
        onAuthenticated={handleAuthenticated}
        onOpenInfo={(doc) => setInfoDoc(doc)}
        onOpenAdmin={() => {
          setAuthOpen(false);
          setActiveView('manage');
        }}
      />

      <TournamentDetailsModal
        tournament={detailsTournament}
        onClose={() => setDetailsTournament(null)}
        onJoin={(t) => {
          setDetailsTournament(null);
          if (!user) {
            setAuthOpen(true);
          } else {
            setJoinTournament(t);
          }
        }}
        onOpenRoom={handleOpenRoom}
        onLeaveAndRefund={handleLeaveAndRefund}
      />

      <JoinTournamentModal
        tournament={joinTournament}
        allTournaments={tournaments}
        user={user}
        registrations={registrations}
        onClose={() => setJoinTournament(null)}
        onSuccess={handleJoinSuccess}
        onOpenAuth={() => setAuthOpen(true)}
      />

      <MatchRoomModal
        tournament={roomTournament}
        onClose={() => setRoomTournament(null)}
      />

      <InfoModal doc={infoDoc} appConfig={appConfig} onClose={() => setInfoDoc(null)} />
    </div>
  );
}
