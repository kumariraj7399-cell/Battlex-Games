export type UserRole = 'user' | 'staff' | 'admin';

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
  gameCategory: Exclude<GameCategory, 'All Games'>;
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
  prizeDistribution: PrizeTier[];
  roomRevealed: boolean;
  matchInstructions: string;
  resultStatus: 'Pending' | 'In Progress' | 'Published' | 'Cancelled';
  winnerInfo: string | null;
  participants: PublicParticipant[];
  isUserJoined?: boolean;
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
  type: 'entry' | 'refund' | 'bonus' | 'deposit' | 'withdrawal' | 'prize';
  amount: number;
  direction: 'credit' | 'debit';
  title: string;
  referenceId: string;
  status: 'Completed' | 'Pending' | 'Rejected';
  createdAt: string;
}

export interface AnnouncementItem {
  id: string;
  category: 'Running' | 'Rules' | 'Notice' | 'Admin' | 'Update';
  title: string;
  message: string;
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
    | 'Reward'
    | 'Admin'
    | 'System';
  title: string;
  message: string;
  read: boolean;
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
  status: 'Open' | 'In Review' | 'Resolved';
  reply: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface LeaderboardEntry {
  rank: number;
  username: string;
  gameUid: string;
  points: number;
  totalMatches: number;
  totalWins: number;
  winRate: number;
}

export interface ReferralRecord {
  id: string;
  referredUsername: string;
  bonusAwarded: number;
  createdAt: string;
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
}

export interface GameTileConfig {
  category: Exclude<GameCategory, 'All Games'>;
  posterTitle: string;
  bottomLabel: string;
  imageUrl: string;
  gradientClass: string;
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
  banners: BannerSlide[];
  gameTiles: GameTileConfig[];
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
