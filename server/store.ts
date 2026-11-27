import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export type UserRole = 'user' | 'staff' | 'admin';
export type MatchStatus = 'Upcoming' | 'Ongoing' | 'Completed' | 'Cancelled';
export type MatchType = 'Solo' | 'Duo' | 'Squad';
export type RegistrationStatus = 'Open' | 'Full' | 'Closed';

export interface StoredUser {
  id: string;
  fullName: string;
  username: string;
  email: string;
  mobile: string;
  gameName: string;
  gameUid: string;
  avatarId: string;
  passwordHash: string;
  passwordSalt: string;
  registrationDate: string;
  totalMatches: number;
  totalKills: number;
  totalEarnings: number;
  totalWins: number;
  totalLosses: number;
  accountStatus: 'Verified' | 'Active' | 'Restricted';
  role: UserRole;
  walletBalance: number;
  rewardPoints: number;
  referralCode: string;
  referredBy: string | null;
  dailyRewardLastClaimed: string | null;
  claimedAchievements: string[];
  importanceNoticeEnabled: boolean;
}

export interface StoredTournament {
  id: string;
  code: string;
  name: string;
  gameCategory: string;
  gameMode: string;
  mapName: string;
  matchType: MatchType;
  entryFee: number;
  prizePool: number;
  perKillReward: number;
  totalSlots: number;
  joinedCount: number;
  matchDate: string;
  matchTime: string;
  registrationStatus: RegistrationStatus;
  matchStatus: MatchStatus;
  bannerUrl: string;
  rules: string[];
  prizeDistribution: Array<{ rank: string; reward: string }>;
  roomId: string;
  roomPassword: string;
  roomRevealed: boolean;
  matchInstructions: string;
  resultStatus: 'Pending' | 'In Progress' | 'Published' | 'Cancelled';
  winnerInfo: string | null;
  participants: Array<{
    userId: string;
    username: string;
    teamName: string;
    teamSlot?: number;
    positionSlot?: number;
    gameUidMasked: string;
    joinedAt: string;
  }>;
}

export interface StoredRegistration {
  id: string;
  tournamentId: string;
  tournamentName: string;
  tournamentCode: string;
  userId: string;
  playerUsername: string;
  gameUid: string;
  teamName: string;
  teamSlot?: number;
  positionSlot?: number;
  teamMembers: string[];
  entryFee: number;
  status: 'Confirmed' | 'Refunded' | 'Completed';
  joinedAt: string;
}

export interface StoredTransaction {
  id: string;
  userId: string;
  type: 'entry' | 'refund' | 'bonus' | 'deposit' | 'withdrawal' | 'prize';
  amount: number;
  direction: 'credit' | 'debit';
  title: string;
  referenceId: string;
  status: 'Completed' | 'Pending' | 'Rejected';
  createdAt: string;
}

export interface StoredAnnouncement {
  id: string;
  category: 'Running' | 'Rules' | 'Notice' | 'Admin' | 'Update';
  title: string;
  message: string;
  createdAt: string;
}

export interface StoredNotification {
  id: string;
  userId: string;
  category:
    | 'Tournament'
    | 'Match Starting'
    | 'Room Details'
    | 'Result'
    | 'Reward'
    | 'Admin'
    | 'System';
  title: string;
  message: string;
  read: boolean;
  createdAt: string;
}

export interface StoredTicket {
  id: string;
  userId: string;
  username: string;
  category: string;
  subject: string;
  matchCode: string;
  message: string;
  status: 'Open' | 'In Review' | 'Resolved';
  reply: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface StoredReferral {
  id: string;
  referrerUserId: string;
  referredUserId: string;
  referredUsername: string;
  bonusAwarded: number;
  createdAt: string;
}

export interface LeaderboardSeed {
  username: string;
  gameUid: string;
  globalPoints: number;
  weeklyPoints: number;
  monthlyPoints: number;
  totalMatches: number;
  totalWins: number;
}

export interface GameCategoryConfig {
  category: string;
  posterTitle: string;
  bottomLabel: string;
  imageUrl: string;
  gradientClass: string;
}

export interface BannerSlideConfig {
  id: string;
  tag: string;
  title: string;
  subtitle: string;
  imageUrl: string;
  ctaLabel: string;
  actionType: 'tournament' | 'support' | 'earn';
  targetTournamentId?: string;
}

export interface AppInteriorConfig {
  appName: string;
  appLogoUrl: string;
  homeBgColor: string;
  loginBgColor: string;
  loginAccentColor: string;
  loginHeadingLine1: string;
  loginHeadingLine2: string;
  loginLogoUrl: string;
  banners: BannerSlideConfig[];
  gameTiles: GameCategoryConfig[];
}

export interface DatabaseState {
  adminClaimHash: string | null;
  adminClaimSalt: string | null;
  appConfig: AppInteriorConfig;
  users: StoredUser[];
  tournaments: StoredTournament[];
  registrations: StoredRegistration[];
  transactions: StoredTransaction[];
  announcements: StoredAnnouncement[];
  notifications: StoredNotification[];
  tickets: StoredTicket[];
  referrals: StoredReferral[];
  leaderboardSeeds: LeaderboardSeed[];
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DATA_FILE = path.join(DATA_DIR, 'battles_game.json');

export function hashPassword(password: string, existingSalt?: string): { hash: string; salt: string } {
  const salt = existingSalt || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return { hash: derived, salt };
}

export function verifyPassword(password: string, expectedHash: string, salt: string): boolean {
  const actual = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHash, 'hex');
  if (actual.length !== expected.length) {
    return false;
  }
  return crypto.timingSafeEqual(actual, expected);
}

export function maskGameUid(uid: string): string {
  if (uid.length <= 4) {
    return '****';
  }
  return `${uid.slice(0, 2)}****${uid.slice(-2)}`;
}

export function createDefaultAppConfig(): AppInteriorConfig {
  return {
    appName: 'Battles Game',
    appLogoUrl: '',
    homeBgColor: '#081730',
    loginBgColor: '#d4d6dc',
    loginAccentColor: '#6200ee',
    loginHeadingLine1: 'Welcome to,',
    loginHeadingLine2: 'Login',
    loginLogoUrl: '',
    banners: [
      {
        id: 'ban-1',
        tag: 'CUSTOMER SUPPORT · 10 AM TO 10 PM',
        title: 'Battles Game Customer Support',
        subtitle: 'Rapid ticket response, match dispute help, and verified lobby desk',
        imageUrl: '/src/assets/images/banner_support_vip_1795758302048.jpg',
        ctaLabel: 'More details',
        actionType: 'support',
      },
      {
        id: 'ban-2',
        tag: 'BATTLES GAME ARENA',
        title: 'Daily Free Fire MAX Tournaments',
        subtitle: 'Add custom matches, banners & room credentials from the Admin Panel',
        imageUrl: '/src/assets/images/banner_tournament_promo_1795758301675.jpg',
        ctaLabel: 'More details',
        actionType: 'earn',
      },
      {
        id: 'ban-3',
        tag: 'REFER & EARN COINS',
        title: 'Invite Your Squad & Earn Bonuses',
        subtitle: 'Share your referral code and claim daily check-in rewards',
        imageUrl: '/src/assets/images/banner_special_event_1795758301625.jpg',
        ctaLabel: 'More details',
        actionType: 'earn',
      },
    ],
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
}

function createInitialState(): DatabaseState {
  const nowIso = new Date().toISOString();

  // All matches start empty until added by Admin from the Admin Panel
  const tournaments: StoredTournament[] = [];

  const announcements: StoredAnnouncement[] = [
    {
      id: 'ann-1',
      category: 'Running',
      title: 'HACKERS & POV RULES UPDATE',
      message: 'CLICK HERE TO READ RULES !! Every Player of Free Fire MAX must keep POV screen recording for 24 hours.',
      createdAt: nowIso,
    },
    {
      id: 'ann-2',
      category: 'Notice',
      title: 'Room Credentials Security',
      message: 'Room ID & Password unlock 5–15 min before match time strictly for confirmed participants.',
      createdAt: nowIso,
    },
    {
      id: 'ann-3',
      category: 'Rules',
      title: 'Free Fire MAX Only Policy',
      message: 'Sirf Free Fire MAX se khelna hai; emulator or unfair files result in instant ban.',
      createdAt: nowIso,
    },
  ];

  const leaderboardSeeds: LeaderboardSeed[] = [
    { username: 'VortexX99', gameUid: '1049281799', globalPoints: 4820, weeklyPoints: 940, monthlyPoints: 2380, totalMatches: 64, totalWins: 24 },
    { username: 'BlazeKira', gameUid: '2194837288', globalPoints: 4310, weeklyPoints: 870, monthlyPoints: 2110, totalMatches: 58, totalWins: 19 },
    { username: 'NovaStrike', gameUid: '4920184712', globalPoints: 3980, weeklyPoints: 790, monthlyPoints: 1840, totalMatches: 52, totalWins: 17 },
    { username: 'ShadowVex', gameUid: '8471920405', globalPoints: 3560, weeklyPoints: 710, monthlyPoints: 1620, totalMatches: 49, totalWins: 14 },
    { username: 'AegisCapt', gameUid: '9103847273', globalPoints: 3290, weeklyPoints: 640, monthlyPoints: 1490, totalMatches: 44, totalWins: 12 },
    { username: 'SniperDrift', gameUid: '6748291019', globalPoints: 2940, weeklyPoints: 580, monthlyPoints: 1320, totalMatches: 39, totalWins: 11 },
    { username: 'KryptonGG', gameUid: '3392018441', globalPoints: 2610, weeklyPoints: 490, monthlyPoints: 1180, totalMatches: 35, totalWins: 9 },
  ];

  return {
    adminClaimHash: null,
    adminClaimSalt: null,
    appConfig: createDefaultAppConfig(),
    users: [],
    tournaments,
    registrations: [],
    transactions: [],
    announcements,
    notifications: [],
    tickets: [],
    referrals: [],
    leaderboardSeeds,
  };
}

class BattlesStore {
  private state: DatabaseState;

  constructor() {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (fs.existsSync(DATA_FILE)) {
      try {
        const raw = fs.readFileSync(DATA_FILE, 'utf8');
        this.state = JSON.parse(raw) as DatabaseState;
        if (!this.state.appConfig) {
          this.state.appConfig = createDefaultAppConfig();
          this.persist();
        }
      } catch {
        this.state = createInitialState();
        this.persist();
      }
    } else {
      this.state = createInitialState();
      this.persist();
    }
  }

  public getState(): DatabaseState {
    return this.state;
  }

  public persist(): void {
    const tmpFile = `${DATA_FILE}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(this.state, null, 2), 'utf8');
    fs.renameSync(tmpFile, DATA_FILE);
  }
}

export const adeptStore = new BattlesStore();
