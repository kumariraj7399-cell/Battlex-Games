export type UserRole = 'user' | 'staff' | 'admin' | 'super_admin';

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

export type GameCategory =
  | 'All Games'
  | 'BR FULL MAP'
  | 'CS 1V1 / 2V2'
  | 'BR SURVIVAL'
  | 'LW 1V1 / 2V2'
  | 'BR SURVIVAL 2'
  | 'CS ONETAP'
  | 'LW LOSE'
  | 'LW 15 ENTRY'
  | 'ONLY UMP'
  | 'FREE MATCH'
  | 'CS 4V4'
  | 'LW HEADSHOT';

export type MatchStatus = 'Upcoming' | 'Ongoing' | 'Completed' | 'Cancelled';
export type MatchType = 'Solo' | 'Duo' | 'Squad';
export type RegistrationStatus = 'Open' | 'Full' | 'Closed';

export interface UserProfile {
  id: string;
  fullName: string;
  username: string;
  email: string;
  mobile: string;
  gameName: string;
  gameUid: string;
  avatarId: string;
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
  permissions?: StaffPermission[];
  staffRoleTitle?: StaffRoleTitle;
}

export interface StaffMember {
  id: string;
  staffCode: string;
  username: string;
  email: string;
  avatarUrl: string;
  roleTitle: StaffRoleTitle;
  permissions: StaffPermission[];
  status: 'Active' | 'Inactive' | 'Blocked';
  twoFactorEnabled: boolean;
  createdAt: string;
  lastLoginAt: string | null;
}

export interface AdminAccount {
  id: string;
  username: string;
  email: string;
  role: 'super_admin' | 'admin';
  avatarUrl: string;
  twoFactorEnabled: boolean;
  createdAt: string;
  lastLoginAt: string | null;
}

export interface PrizeTier {
  rank: string;
  reward: string;
}

export interface PublicParticipant {
  username: string;
  teamName: string;
  teamSlot?: number;
  positionSlot?: number;
  gameUidMasked: string;
  joinedAt: string;
}

export interface Tournament {
  id: string;
  code: string;
  name: string;
  description?: string;
  gameCategory: Exclude<GameCategory, 'All Games'> | string;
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
  prizeDistribution: PrizeTier[];
  roomRevealed: boolean;
  matchInstructions: string;
  resultStatus: 'Pending' | 'In Progress' | 'Published' | 'Cancelled';
  winnerInfo: string | null;
  participants: PublicParticipant[];
  isUserJoined?: boolean;
  createdAt?: string;
}

export interface MatchItem {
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

export interface MatchResultRecord {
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

export interface RewardRecord {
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

export interface RoomDetails {
  tournamentId: string;
  matchName: string;
  matchDate: string;
  matchTime: string;
  roomId: string;
  roomPassword: string;
  matchInstructions: string;
  matchStatus: MatchStatus;
  resultStatus: string;
  winnerInfo: string | null;
  registeredPlayers: PublicParticipant[];
}

export interface RegistrationRecord {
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

export interface WalletTransaction {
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

export type PaymentGatewayProvider = 'upi_gateway' | 'cashfree' | 'razorpay' | 'custom_webhook';

export interface PublicPaymentGatewayInfo {
  enabled: boolean;
  configured: boolean;
  provider: PaymentGatewayProvider;
  displayName: string;
  minDeposit: number;
  maxDeposit: number;
}

export interface AdminPaymentGatewayStatus {
  enabled: boolean;
  provider: PaymentGatewayProvider;
  displayName: string;
  hasApiToken: boolean;
  apiTokenMasked: string;
  hasApiSecret: boolean;
  apiSecretMasked: string;
  envTokenActive: boolean;
  createOrderUrl: string;
  checkStatusUrl: string;
  minDeposit: number;
  maxDeposit: number;
  updatedAt: string | null;
}

export interface PaymentOrderRecord {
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

export interface AnnouncementItem {
  id: string;
  category: 'Running' | 'Rules' | 'Notice' | 'Admin' | 'Update' | 'Important';
  title: string;
  message: string;
  published?: boolean;
  createdAt: string;
}

export interface NotificationItem {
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

export interface SupportTicket {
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

export interface LeaderboardEntry {
  rank: number;
  username: string;
  gameUid: string;
  walletBalance: number;
  points: number;
  totalMatches: number;
  totalWins: number;
  totalLosses: number;
  totalKills: number;
  totalEarnings: number;
  winRate: number;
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

export interface ReferralRecord {
  id: string;
  referrerUserId?: string;
  referredUserId?: string;
  referredUsername: string;
  referrerUsername?: string;
  bonusAwarded: number;
  status?: 'Completed' | 'Pending';
  createdAt: string;
}

export interface ReferralSettings {
  enabled: boolean;
  referrerBonus: number;
  refereeBonus: number;
  rulesText: string;
}

export interface BannerSlide {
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

export interface GameTileConfig {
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
  banners: BannerSlide[];
  gameTiles: GameTileConfig[];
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

export type AppView =
  | 'home'
  | 'contests'
  | 'earn'
  | 'leaderboard'
  | 'menu'
  | 'matches'
  | 'wallet'
  | 'profile'
  | 'notifications'
  | 'support'
  | 'manage';
