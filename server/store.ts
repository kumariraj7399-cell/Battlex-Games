import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export type UserRole = 'user' | 'staff' | 'admin' | 'super_admin';
export type MatchStatus = 'Upcoming' | 'Ongoing' | 'Completed' | 'Cancelled';
export type MatchType = 'Solo' | 'Duo' | 'Squad';
export type RegistrationStatus = 'Open' | 'Full' | 'Closed';

export type StaffRoleTitle =
  | 'Tournament Manager'
  | 'Match Manager'
  | 'Result Manager'
  | 'User Support'
  | 'User Manager'
  | 'Finance Record Viewer'
  | 'Notification Manager';

export type StaffPermission =
  | 'view_only'
  | 'add_records'
  | 'edit_records'
  | 'approve_records'
  | 'manage_tournaments'
  | 'manage_matches'
  | 'manage_results'
  | 'manage_tickets';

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
  accountStatus: 'Verified' | 'Active' | 'Restricted' | 'Blocked' | 'Suspended';
  role: UserRole;
  walletBalance: number;
  rewardPoints: number;
  referralCode: string;
  referredBy: string | null;
  dailyRewardLastClaimed: string | null;
  claimedAchievements: string[];
  importanceNoticeEnabled: boolean;
  adminNotes?: string;
  suspendedUntil?: string | null;
  lastActiveAt?: string | null;
}

export interface StoredAdminAccount {
  id: string;
  username: string;
  email: string;
  role: 'super_admin' | 'admin';
  avatarUrl: string;
  passwordHash: string;
  passwordSalt: string;
  twoFactorEnabled: boolean;
  twoFactorPinHash?: string | null;
  twoFactorPinSalt?: string | null;
  failedAttempts: number;
  lockedUntil: number | null;
  createdAt: string;
  lastLoginAt: string | null;
}

export interface StoredStaffMember {
  id: string;
  staffCode: string;
  username: string;
  email: string;
  avatarUrl: string;
  passwordHash: string;
  passwordSalt: string;
  roleTitle: StaffRoleTitle;
  permissions: StaffPermission[];
  status: 'Active' | 'Inactive' | 'Blocked';
  twoFactorEnabled: boolean;
  twoFactorPinHash?: string | null;
  twoFactorPinSalt?: string | null;
  failedAttempts: number;
  lockedUntil: number | null;
  createdAt: string;
  lastLoginAt: string | null;
}

export interface StoredTournament {
  id: string;
  code: string;
  name: string;
  description?: string;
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
  regStartTime?: string;
  regEndTime?: string;
  entryRequirements?: string;
  registrationStatus: RegistrationStatus;
  matchStatus: MatchStatus;
  published?: boolean;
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
  createdAt?: string;
}

export interface StoredMatch {
  id: string;
  code: string;
  tournamentId?: string;
  title: string;
  gameCategory: string;
  matchDate: string;
  matchTime: string;
  matchType: MatchType;
  status: MatchStatus;
  roomId: string;
  roomPassword: string;
  roomRevealed: boolean;
  instructions: string;
  createdAt: string;
}

export interface StoredMatchResult {
  id: string;
  tournamentId: string;
  matchId?: string;
  tournamentName: string;
  playerUserId?: string;
  playerUsername: string;
  playerUid: string;
  position: number;
  kills: number;
  matchPoints: number;
  placementPoints: number;
  totalPoints: number;
  winnerFlag: boolean;
  screenshotUrl: string;
  notes: string;
  status: 'Draft' | 'Published';
  disputeStatus: 'None' | 'Pending' | 'Resolved';
  disputeNote?: string;
  auditTrail: Array<{ at: string; actor: string; note: string }>;
  createdAt: string;
  updatedAt: string;
}

export interface StoredReward {
  id: string;
  name: string;
  description: string;
  points: number;
  tournamentId: string;
  tournamentName: string;
  winnerUsername: string;
  status: 'Pending' | 'Completed';
  createdAt: string;
  verifiedAt: string | null;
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
  type: 'entry' | 'refund' | 'bonus' | 'deposit' | 'withdrawal' | 'prize' | 'adjustment';
  amount: number;
  direction: 'credit' | 'debit';
  title: string;
  referenceId: string;
  status: 'Completed' | 'Pending' | 'Rejected';
  createdAt: string;
  note?: string;
}

export interface StoredAnnouncement {
  id: string;
  category: 'Running' | 'Rules' | 'Notice' | 'Admin' | 'Update' | 'Important';
  title: string;
  message: string;
  published?: boolean;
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
    | 'Winner'
    | 'New Update'
    | 'Reward'
    | 'Support'
    | 'Admin'
    | 'System';
  title: string;
  message: string;
  read: boolean;
  scheduledAt?: string;
  targetScope?: 'all' | 'selected' | 'user';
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
  status: 'Open' | 'In Review' | 'Resolved' | 'Closed';
  reply: string | null;
  assignedStaffId?: string | null;
  assignedStaffName?: string | null;
  adminNotes?: string;
  history?: Array<{ at: string; actor: string; action: string }>;
  createdAt: string;
  updatedAt: string;
}

export interface StoredReferral {
  id: string;
  referrerUserId: string;
  referredUserId: string;
  referredUsername: string;
  referrerUsername?: string;
  bonusAwarded: number;
  status?: 'Completed' | 'Pending';
  createdAt: string;
}

export interface StoredReferralSettings {
  enabled: boolean;
  referrerBonus: number;
  refereeBonus: number;
  rulesText: string;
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

export interface LeaderboardHistoryEntry {
  id: string;
  scope: 'Global' | 'Weekly' | 'Monthly' | 'Tournament';
  username: string;
  action: string;
  points: number;
  actorEmail: string;
  createdAt: string;
}

export interface GameCategoryConfig {
  category: string;
  posterTitle: string;
  bottomLabel: string;
  imageUrl: string;
  gradientClass: string;
  description?: string;
  status?: 'Active' | 'Inactive';
  tournamentTypes?: MatchType[];
  uidRequired?: boolean;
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
  redirectUrl?: string;
  order?: number;
  active?: boolean;
  startDate?: string;
  endDate?: string;
}

export interface AppInteriorConfig {
  appName: string;
  appLogoUrl: string;
  appIconUrl?: string;
  appDescription?: string;
  appVersion?: string;
  maintenanceMode?: boolean;
  registrationEnabled?: boolean;
  loginEnabled?: boolean;
  supportContact?: string;
  supportTiming?: string;
  telegramLink?: string;
  whatsappLink?: string;
  instagramLink?: string;
  youtubeLink?: string;
  privacyPolicy?: string;
  termsConditions?: string;
  rulesText?: string;
  aboutUs?: string;
  homeBgColor: string;
  loginBgColor: string;
  loginAccentColor: string;
  loginHeadingLine1: string;
  loginHeadingLine2: string;
  loginLogoUrl: string;
  banners: BannerSlideConfig[];
  gameTiles: GameCategoryConfig[];
}

export interface LoginHistoryEntry {
  id: string;
  actorType: 'admin' | 'staff' | 'user';
  actorId: string;
  email: string;
  username: string;
  role: string;
  success: boolean;
  reason?: string;
  ip: string;
  createdAt: string;
}

export interface AuditLogEntry {
  id: string;
  actorType: 'super_admin' | 'admin' | 'staff';
  actorId: string;
  actorEmail: string;
  actorUsername: string;
  action: string;
  module: string;
  target: string;
  details: string;
  createdAt: string;
}

export interface ActiveSessionEntry {
  id: string;
  actorType: 'admin' | 'staff' | 'user';
  actorId: string;
  email: string;
  username: string;
  role: string;
  ip: string;
  createdAt: string;
  lastSeenAt: string;
  expiresAt: number;
}

export type PaymentGatewayProvider = 'upi_gateway' | 'cashfree' | 'razorpay' | 'custom_webhook';

export interface StoredPaymentGatewayConfig {
  enabled: boolean;
  provider: PaymentGatewayProvider;
  displayName: string;
  apiToken: string;
  apiSecret: string;
  createOrderUrl: string;
  checkStatusUrl: string;
  minDeposit: number;
  maxDeposit: number;
  updatedAt: string | null;
}

export interface StoredPaymentOrder {
  id: string;
  userId: string;
  username: string;
  transactionId: string;
  amount: number;
  provider: PaymentGatewayProvider;
  status: 'Pending' | 'Completed' | 'Failed' | 'Expired';
  gatewayOrderId: string | null;
  gatewayPaymentUrl: string | null;
  gatewayTxnId: string | null;
  callbackPayloadNote?: string;
  createdAt: string;
  verifiedAt: string | null;
}

export interface DatabaseState {
  adminClaimHash: string | null;
  adminClaimSalt: string | null;
  adminAccounts: StoredAdminAccount[];
  staffMembers: StoredStaffMember[];
  appConfig: AppInteriorConfig;
  paymentGateway: StoredPaymentGatewayConfig;
  paymentOrders: StoredPaymentOrder[];
  referralSettings: StoredReferralSettings;
  users: StoredUser[];
  tournaments: StoredTournament[];
  matches: StoredMatch[];
  results: StoredMatchResult[];
  rewards: StoredReward[];
  registrations: StoredRegistration[];
  transactions: StoredTransaction[];
  announcements: StoredAnnouncement[];
  notifications: StoredNotification[];
  tickets: StoredTicket[];
  referrals: StoredReferral[];
  leaderboardSeeds: LeaderboardSeed[];
  leaderboardHistory: LeaderboardHistoryEntry[];
  loginHistory: LoginHistoryEntry[];
  auditLogs: AuditLogEntry[];
  activeSessions: ActiveSessionEntry[];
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
    appIconUrl: '',
    appDescription: 'Competitive Mobile Esports Tournament Platform for Free Fire MAX',
    appVersion: '2.0.0',
    maintenanceMode: false,
    registrationEnabled: true,
    loginEnabled: true,
    supportContact: 'support@battlesgame.example',
    supportTiming: '10:00 AM – 10:00 PM IST',
    telegramLink: 'https://t.me/battlesgame_support',
    whatsappLink: 'https://wa.me/910000000000',
    instagramLink: '',
    youtubeLink: '',
    privacyPolicy:
      'Battles Game collects only your player profile details (full name, username, email, mobile number, and Game UID) necessary to verify tournament participation and prevent duplicate entries.',
    termsConditions:
      'Tournament referees and administrators retain final authority on match disputes, POV checks, and prize distribution.',
    rulesText:
      'All matches must be played on mobile devices using Free Fire MAX. Every player must keep POV screen recording for 24 hours. Room credentials unlock 5-15 minutes prior to match start.',
    aboutUs:
      'Battles Game is built for competitive mobile gamers seeking structured Battle Royale, Clash Squad, and Lone Wolf tournaments with transparent slot tracking, protected room access, and verified leaderboards.',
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
        order: 1,
        active: true,
      },
      {
        id: 'ban-2',
        tag: 'BATTLES GAME ARENA',
        title: 'Daily Free Fire MAX Tournaments',
        subtitle: 'Add custom matches, banners & room credentials from the Admin Panel',
        imageUrl: '/src/assets/images/banner_tournament_promo_1795758301675.jpg',
        ctaLabel: 'More details',
        actionType: 'earn',
        order: 2,
        active: true,
      },
      {
        id: 'ban-3',
        tag: 'REFER & EARN COINS',
        title: 'Invite Your Squad & Earn Bonuses',
        subtitle: 'Share your referral code and claim daily check-in rewards',
        imageUrl: '/src/assets/images/banner_special_event_1795758301625.jpg',
        ctaLabel: 'More details',
        actionType: 'earn',
        order: 3,
        active: true,
      },
    ],
    gameTiles: [
      {
        category: 'BR FULL MAP',
        posterTitle: 'BR FULL MAP TOURNAMENT',
        bottomLabel: 'BR FULL MAP',
        imageUrl: '/src/assets/images/banner_tournament_promo_1795758301675.jpg',
        gradientClass: 'from-amber-600/80 via-orange-900/50 to-slate-950/90',
        description: 'Classic Battle Royale full map lobby on Bermuda, Purgatory, or Kalahari.',
        status: 'Active',
        tournamentTypes: ['Solo', 'Duo', 'Squad'],
        uidRequired: true,
      },
      {
        category: 'CS 1V1 / 2V2',
        posterTitle: 'CLASH SQUAD 1V1',
        bottomLabel: 'CS 1V1 / 2V2',
        imageUrl: '/src/assets/images/banner_special_event_1795758301625.jpg',
        gradientClass: 'from-cyan-500/75 via-blue-900/55 to-slate-950/90',
        description: 'Fast-paced 1v1 and 2v2 Clash Squad custom room duels.',
        status: 'Active',
        tournamentTypes: ['Solo', 'Duo'],
        uidRequired: true,
      },
      {
        category: 'BR SURVIVAL',
        posterTitle: 'SOLO SURVIVAL TOURNAMENT',
        bottomLabel: 'BR SURVIVAL',
        imageUrl: '/src/assets/images/game_battle_royale_1795758302992.jpg',
        gradientClass: 'from-orange-500/75 via-amber-900/55 to-slate-950/90',
        description: 'Survival placement focused BR mode with high Booyah payouts.',
        status: 'Active',
        tournamentTypes: ['Solo', 'Duo'],
        uidRequired: true,
      },
      {
        category: 'LW 1V1 / 2V2',
        posterTitle: 'LONE WOLF 1V1 TOURNAMENT',
        bottomLabel: 'LW 1V1 / 2V2',
        imageUrl: '/src/assets/images/banner_special_event_1795758301625.jpg',
        gradientClass: 'from-purple-600/75 via-indigo-900/55 to-slate-950/90',
        description: 'Iron Cage Lone Wolf 1v1 and 2v2 skill showdown.',
        status: 'Active',
        tournamentTypes: ['Solo', 'Duo'],
        uidRequired: true,
      },
      {
        category: 'BR SURVIVAL 2',
        posterTitle: 'SOLO SURVIVAL 2 TOURNAMENT',
        bottomLabel: 'BR SURVIVAL 2',
        imageUrl: '/src/assets/images/banner_tournament_promo_1795758301675.jpg',
        gradientClass: 'from-sky-600/70 via-slate-900/55 to-slate-950/90',
        description: 'Secondary Solo Survival bracket with fast matchmaking.',
        status: 'Active',
        tournamentTypes: ['Solo'],
        uidRequired: true,
      },
      {
        category: 'CS ONETAP',
        posterTitle: 'CS ONETAP TOURNAMENT',
        bottomLabel: 'CS ONETAP',
        imageUrl: '/src/assets/images/game_battle_royale_1795758302992.jpg',
        gradientClass: 'from-red-600/80 via-rose-950/55 to-slate-950/90',
        description: 'One-tap Desert Eagle & M1887 Clash Squad challenge.',
        status: 'Active',
        tournamentTypes: ['Solo', 'Duo', 'Squad'],
        uidRequired: true,
      },
      {
        category: 'LW LOSE',
        posterTitle: 'LOSE TO WIN',
        bottomLabel: 'LW LOSE',
        imageUrl: '/src/assets/images/banner_support_vip_1795758302048.jpg',
        gradientClass: 'from-indigo-700/75 via-slate-900/60 to-slate-950/90',
        description: 'Special Lone Wolf challenge format.',
        status: 'Active',
        tournamentTypes: ['Solo', 'Duo'],
        uidRequired: true,
      },
      {
        category: 'LW 15 ENTRY',
        posterTitle: 'LW 15₹ ENTRY TOURNAMENT',
        bottomLabel: 'LW 15 ENTRY',
        imageUrl: '/src/assets/images/banner_special_event_1795758301625.jpg',
        gradientClass: 'from-cyan-700/75 via-slate-900/55 to-slate-950/90',
        description: 'Micro-entry Lone Wolf bracket.',
        status: 'Active',
        tournamentTypes: ['Solo', 'Duo'],
        uidRequired: true,
      },
      {
        category: 'ONLY UMP',
        posterTitle: 'ONLY UMP CHALLENGE MODE',
        bottomLabel: 'ONLY UMP',
        imageUrl: '/src/assets/images/game_battle_royale_1795758302992.jpg',
        gradientClass: 'from-yellow-600/75 via-amber-950/55 to-slate-950/90',
        description: 'UMP-only restricted weapon tournament.',
        status: 'Active',
        tournamentTypes: ['Solo', 'Duo', 'Squad'],
        uidRequired: true,
      },
      {
        category: 'FREE MATCH',
        posterTitle: 'FREE GIVEAWAY',
        bottomLabel: 'FREE MATCH',
        imageUrl: '/src/assets/images/banner_support_vip_1795758302048.jpg',
        gradientClass: 'from-emerald-600/75 via-green-950/55 to-slate-950/90',
        description: 'Zero-entry community giveaway lobby.',
        status: 'Active',
        tournamentTypes: ['Solo', 'Squad'],
        uidRequired: true,
      },
      {
        category: 'CS 4V4',
        posterTitle: 'CLASH SQUAD 4V4 TOURNAMENT',
        bottomLabel: 'CS 4V4',
        imageUrl: '/src/assets/images/banner_special_event_1795758301625.jpg',
        gradientClass: 'from-blue-600/80 via-indigo-950/55 to-slate-950/90',
        description: 'Full 4v4 squad Clash Squad elimination match.',
        status: 'Active',
        tournamentTypes: ['Squad'],
        uidRequired: true,
      },
      {
        category: 'LW HEADSHOT',
        posterTitle: 'LONE WOLF HEADSHOT MODE',
        bottomLabel: 'LW HEADSHOT',
        imageUrl: '/src/assets/images/banner_tournament_promo_1795758301675.jpg',
        gradientClass: 'from-orange-600/80 via-red-950/55 to-slate-950/90',
        description: 'Headshot-only Lone Wolf arena rules.',
        status: 'Active',
        tournamentTypes: ['Solo', 'Duo'],
        uidRequired: true,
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
      published: true,
      createdAt: nowIso,
    },
    {
      id: 'ann-2',
      category: 'Notice',
      title: 'Room Credentials Security',
      message: 'Room ID & Password unlock 5–15 min before match time strictly for confirmed participants.',
      published: true,
      createdAt: nowIso,
    },
    {
      id: 'ann-3',
      category: 'Rules',
      title: 'Free Fire MAX Only Policy',
      message: 'Sirf Free Fire MAX se khelna hai; emulator or unfair files result in instant ban.',
      published: true,
      createdAt: nowIso,
    },
  ];

  const leaderboardSeeds: LeaderboardSeed[] = [];

  return {
    adminClaimHash: null,
    adminClaimSalt: null,
    adminAccounts: [],
    staffMembers: [],
    appConfig: createDefaultAppConfig(),
    paymentGateway: {
      enabled: false,
      provider: 'upi_gateway',
      displayName: 'UPI Payment Gateway',
      apiToken: '',
      apiSecret: '',
      createOrderUrl: '',
      checkStatusUrl: '',
      minDeposit: 10,
      maxDeposit: 50000,
      updatedAt: null,
    },
    paymentOrders: [],
    referralSettings: {
      enabled: true,
      referrerBonus: 50,
      refereeBonus: 50,
      rulesText: 'Share your referral code with friends. Both referrer and new player receive bonus coins upon verified signup.',
    },
    users: [],
    tournaments,
    matches: [],
    results: [],
    rewards: [],
    registrations: [],
    transactions: [],
    announcements,
    notifications: [],
    tickets: [],
    referrals: [],
    leaderboardSeeds,
    leaderboardHistory: [],
    loginHistory: [],
    auditLogs: [],
    activeSessions: [],
  };
}

function sqlEsc(val: string | number | boolean | null | undefined): string {
  if (val === null || val === undefined) return 'NULL';
  if (typeof val === 'number') return String(val);
  if (typeof val === 'boolean') return val ? '1' : '0';
  return `'${String(val).replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
}

export function generateMysqlBackupSql(db: DatabaseState): string {
  const lines: string[] = [
    `-- ADEPT PLAY / BATTLES GAME MYSQL BACKUP`,
    `-- Generated At: ${new Date().toISOString()}`,
    `SET NAMES utf8mb4;`,
    ``,
    `CREATE TABLE IF NOT EXISTS admins (id VARCHAR(64) PRIMARY KEY, username VARCHAR(64), email VARCHAR(120), role VARCHAR(32), status VARCHAR(32), created_at DATETIME);`,
    `CREATE TABLE IF NOT EXISTS staff (id VARCHAR(64) PRIMARY KEY, staff_code VARCHAR(32), username VARCHAR(64), email VARCHAR(120), role_title VARCHAR(64), status VARCHAR(32), created_at DATETIME);`,
    `CREATE TABLE IF NOT EXISTS staff_permissions (id INT AUTO_INCREMENT PRIMARY KEY, staff_id VARCHAR(64), permission_key VARCHAR(64));`,
    `CREATE TABLE IF NOT EXISTS users (id VARCHAR(64) PRIMARY KEY, username VARCHAR(64), email VARCHAR(120), mobile VARCHAR(32), game_uid VARCHAR(32), wallet_balance DECIMAL(10,2), reward_points INT, status VARCHAR(32), registration_date DATE);`,
    `CREATE TABLE IF NOT EXISTS games (id INT AUTO_INCREMENT PRIMARY KEY, category VARCHAR(64), poster_title VARCHAR(120), image_url TEXT, status VARCHAR(32));`,
    `CREATE TABLE IF NOT EXISTS tournaments (id VARCHAR(64) PRIMARY KEY, code VARCHAR(32), name VARCHAR(120), game_category VARCHAR(64), match_type VARCHAR(24), entry_fee INT, prize_pool INT, total_slots INT, match_date VARCHAR(32), match_time VARCHAR(32), status VARCHAR(32));`,
    `CREATE TABLE IF NOT EXISTS tournament_participants (id VARCHAR(64) PRIMARY KEY, tournament_id VARCHAR(64), user_id VARCHAR(64), username VARCHAR(64), game_uid VARCHAR(32), team_name VARCHAR(64), status VARCHAR(32), joined_at DATETIME);`,
    `CREATE TABLE IF NOT EXISTS matches (id VARCHAR(64) PRIMARY KEY, code VARCHAR(32), tournament_id VARCHAR(64), title VARCHAR(120), match_date VARCHAR(32), match_time VARCHAR(32), status VARCHAR(32), room_id VARCHAR(64));`,
    `CREATE TABLE IF NOT EXISTS match_rooms (id INT AUTO_INCREMENT PRIMARY KEY, match_id VARCHAR(64), room_id VARCHAR(64), room_revealed TINYINT(1));`,
    `CREATE TABLE IF NOT EXISTS results (id VARCHAR(64) PRIMARY KEY, tournament_id VARCHAR(64), player_username VARCHAR(64), player_uid VARCHAR(32), position INT, kills INT, total_points INT, status VARCHAR(32));`,
    `CREATE TABLE IF NOT EXISTS wallets (user_id VARCHAR(64) PRIMARY KEY, balance DECIMAL(10,2), reward_points INT);`,
    `CREATE TABLE IF NOT EXISTS transactions (id VARCHAR(64) PRIMARY KEY, user_id VARCHAR(64), type VARCHAR(32), direction VARCHAR(16), amount DECIMAL(10,2), title VARCHAR(160), reference_id VARCHAR(64), status VARCHAR(32), created_at DATETIME);`,
    `CREATE TABLE IF NOT EXISTS rewards (id VARCHAR(64) PRIMARY KEY, name VARCHAR(120), points INT, tournament_id VARCHAR(64), winner_username VARCHAR(64), status VARCHAR(32), created_at DATETIME);`,
    `CREATE TABLE IF NOT EXISTS leaderboard (username VARCHAR(64) PRIMARY KEY, game_uid VARCHAR(32), global_points INT, weekly_points INT, monthly_points INT, total_wins INT);`,
    `CREATE TABLE IF NOT EXISTS banners (id VARCHAR(64) PRIMARY KEY, tag VARCHAR(64), title VARCHAR(120), image_url TEXT, active TINYINT(1), display_order INT);`,
    `CREATE TABLE IF NOT EXISTS announcements (id VARCHAR(64) PRIMARY KEY, category VARCHAR(32), title VARCHAR(120), message TEXT, published TINYINT(1), created_at DATETIME);`,
    `CREATE TABLE IF NOT EXISTS notifications (id VARCHAR(64) PRIMARY KEY, user_id VARCHAR(64), category VARCHAR(32), title VARCHAR(120), message TEXT, is_read TINYINT(1), created_at DATETIME);`,
    `CREATE TABLE IF NOT EXISTS support_tickets (id VARCHAR(64) PRIMARY KEY, user_id VARCHAR(64), username VARCHAR(64), category VARCHAR(64), subject VARCHAR(120), status VARCHAR(32), assigned_staff_id VARCHAR(64), created_at DATETIME);`,
    `CREATE TABLE IF NOT EXISTS support_replies (id INT AUTO_INCREMENT PRIMARY KEY, ticket_id VARCHAR(64), reply TEXT, updated_at DATETIME);`,
    `CREATE TABLE IF NOT EXISTS referrals (id VARCHAR(64) PRIMARY KEY, referrer_user_id VARCHAR(64), referred_user_id VARCHAR(64), referred_username VARCHAR(64), bonus_awarded INT, created_at DATETIME);`,
    `CREATE TABLE IF NOT EXISTS app_settings (setting_key VARCHAR(64) PRIMARY KEY, setting_value TEXT);`,
    `CREATE TABLE IF NOT EXISTS rules_pages (page_key VARCHAR(64) PRIMARY KEY, content TEXT);`,
    `CREATE TABLE IF NOT EXISTS activity_logs (id VARCHAR(64) PRIMARY KEY, actor_type VARCHAR(32), actor_email VARCHAR(120), action VARCHAR(64), module VARCHAR(64), target VARCHAR(120), created_at DATETIME);`,
    `CREATE TABLE IF NOT EXISTS login_history (id VARCHAR(64) PRIMARY KEY, actor_type VARCHAR(32), email VARCHAR(120), role VARCHAR(32), success TINYINT(1), ip VARCHAR(64), created_at DATETIME);`,
    `CREATE TABLE IF NOT EXISTS staff_activity_logs (id VARCHAR(64) PRIMARY KEY, staff_email VARCHAR(120), action VARCHAR(64), module VARCHAR(64), created_at DATETIME);`,
    `CREATE TABLE IF NOT EXISTS admin_sessions (id VARCHAR(64) PRIMARY KEY, actor_type VARCHAR(32), email VARCHAR(120), role VARCHAR(32), ip VARCHAR(64), created_at DATETIME);`,
    `CREATE TABLE IF NOT EXISTS system_backups (id VARCHAR(64) PRIMARY KEY, generated_at DATETIME);`,
    ``,
  ];

  for (const adm of db.adminAccounts) {
    lines.push(
      `INSERT INTO admins (id, username, email, role, status, created_at) VALUES (${sqlEsc(adm.id)}, ${sqlEsc(adm.username)}, ${sqlEsc(adm.email)}, ${sqlEsc(adm.role)}, 'Active', ${sqlEsc(adm.createdAt)});`,
    );
  }
  for (const st of db.staffMembers) {
    lines.push(
      `INSERT INTO staff (id, staff_code, username, email, role_title, status, created_at) VALUES (${sqlEsc(st.id)}, ${sqlEsc(st.staffCode)}, ${sqlEsc(st.username)}, ${sqlEsc(st.email)}, ${sqlEsc(st.roleTitle)}, ${sqlEsc(st.status)}, ${sqlEsc(st.createdAt)});`,
    );
    for (const perm of st.permissions) {
      lines.push(`INSERT INTO staff_permissions (staff_id, permission_key) VALUES (${sqlEsc(st.id)}, ${sqlEsc(perm)});`);
    }
  }
  for (const u of db.users) {
    lines.push(
      `INSERT INTO users (id, username, email, mobile, game_uid, wallet_balance, reward_points, status, registration_date) VALUES (${sqlEsc(u.id)}, ${sqlEsc(u.username)}, ${sqlEsc(u.email)}, ${sqlEsc(u.mobile)}, ${sqlEsc(u.gameUid)}, ${u.walletBalance}, ${u.rewardPoints}, ${sqlEsc(u.accountStatus)}, ${sqlEsc(u.registrationDate)});`,
    );
  }
  for (const t of db.tournaments) {
    lines.push(
      `INSERT INTO tournaments (id, code, name, game_category, match_type, entry_fee, prize_pool, total_slots, match_date, match_time, status) VALUES (${sqlEsc(t.id)}, ${sqlEsc(t.code)}, ${sqlEsc(t.name)}, ${sqlEsc(t.gameCategory)}, ${sqlEsc(t.matchType)}, ${t.entryFee}, ${t.prizePool}, ${t.totalSlots}, ${sqlEsc(t.matchDate)}, ${sqlEsc(t.matchTime)}, ${sqlEsc(t.matchStatus)});`,
    );
  }
  for (const tx of db.transactions) {
    lines.push(
      `INSERT INTO transactions (id, user_id, type, direction, amount, title, reference_id, status, created_at) VALUES (${sqlEsc(tx.id)}, ${sqlEsc(tx.userId)}, ${sqlEsc(tx.type)}, ${sqlEsc(tx.direction)}, ${tx.amount}, ${sqlEsc(tx.title)}, ${sqlEsc(tx.referenceId)}, ${sqlEsc(tx.status)}, ${sqlEsc(tx.createdAt)});`,
    );
  }
  lines.push(`INSERT INTO app_settings (setting_key, setting_value) VALUES ('app_name', ${sqlEsc(db.appConfig.appName)});`);
  lines.push(`INSERT INTO app_settings (setting_key, setting_value) VALUES ('app_version', ${sqlEsc(db.appConfig.appVersion || '2.0.0')});`);
  lines.push(`INSERT INTO rules_pages (page_key, content) VALUES ('privacy_policy', ${sqlEsc(db.appConfig.privacyPolicy || '')});`);
  lines.push(`INSERT INTO rules_pages (page_key, content) VALUES ('terms_conditions', ${sqlEsc(db.appConfig.termsConditions || '')});`);
  return lines.join('\n');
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
        this.state = this.hydrateState(JSON.parse(raw) as Partial<DatabaseState>);
      } catch {
        this.state = createInitialState();
        this.persist();
      }
    } else {
      this.state = createInitialState();
      this.persist();
    }
  }

  public hydrateState(raw: Partial<DatabaseState>): DatabaseState {
    const defaults = createInitialState();
    const mergedAppConfig: AppInteriorConfig = {
      ...defaults.appConfig,
      ...(raw.appConfig || {}),
      banners: Array.isArray(raw.appConfig?.banners) ? raw.appConfig.banners : defaults.appConfig.banners,
      gameTiles: Array.isArray(raw.appConfig?.gameTiles) ? raw.appConfig.gameTiles : defaults.appConfig.gameTiles,
    };
    const next: DatabaseState = {
      adminClaimHash: raw.adminClaimHash ?? null,
      adminClaimSalt: raw.adminClaimSalt ?? null,
      adminAccounts: Array.isArray(raw.adminAccounts) ? raw.adminAccounts : [],
      staffMembers: Array.isArray(raw.staffMembers) ? raw.staffMembers : [],
      appConfig: mergedAppConfig,
      paymentGateway: {
        ...defaults.paymentGateway,
        ...(raw.paymentGateway || {}),
        minDeposit: Math.max(10, Number(raw.paymentGateway?.minDeposit) || 10),
        maxDeposit: Math.max(100, Number(raw.paymentGateway?.maxDeposit) || 50000),
      },
      paymentOrders: Array.isArray(raw.paymentOrders) ? raw.paymentOrders : [],
      referralSettings: raw.referralSettings || defaults.referralSettings,
      users: Array.isArray(raw.users)
        ? raw.users.map((u) => ({
            ...u,
            referralCode: u.username,
          }))
        : [],
      tournaments: Array.isArray(raw.tournaments) ? raw.tournaments : [],
      matches: Array.isArray(raw.matches) ? raw.matches : [],
      results: Array.isArray(raw.results) ? raw.results : [],
      rewards: Array.isArray(raw.rewards) ? raw.rewards : [],
      registrations: Array.isArray(raw.registrations) ? raw.registrations : [],
      transactions: Array.isArray(raw.transactions) ? raw.transactions : [],
      announcements: Array.isArray(raw.announcements) ? raw.announcements : defaults.announcements,
      notifications: Array.isArray(raw.notifications) ? raw.notifications : [],
      tickets: Array.isArray(raw.tickets) ? raw.tickets : [],
      referrals: Array.isArray(raw.referrals) ? raw.referrals : [],
      leaderboardSeeds: [],
      leaderboardHistory: Array.isArray(raw.leaderboardHistory) ? raw.leaderboardHistory : [],
      loginHistory: Array.isArray(raw.loginHistory) ? raw.loginHistory : [],
      auditLogs: Array.isArray(raw.auditLogs) ? raw.auditLogs : [],
      activeSessions: Array.isArray(raw.activeSessions) ? raw.activeSessions : [],
    };
    return next;
  }

  public getState(): DatabaseState {
    return this.state;
  }

  public replaceState(next: Partial<DatabaseState>): void {
    this.state = this.hydrateState(next);
    this.persist();
  }

  public persist(): void {
    const tmpFile = `${DATA_FILE}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(this.state, null, 2), 'utf8');
    fs.renameSync(tmpFile, DATA_FILE);
  }
}

export const adeptStore = new BattlesStore();
