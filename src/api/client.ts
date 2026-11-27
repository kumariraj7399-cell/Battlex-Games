import type {
  AnnouncementItem,
  AppInteriorConfig,
  BannerSlide,
  LeaderboardEntry,
  NotificationItem,
  ReferralRecord,
  RegistrationRecord,
  RoomDetails,
  SupportTicket,
  Tournament,
  UserProfile,
  UserRole,
  WalletTransaction,
} from '../types';

// Auth token is kept strictly in memory (never localStorage or sessionStorage)
let memoryToken: string | null = null;

export function setAuthToken(token: string | null): void {
  memoryToken = token;
}

export function getAuthToken(): string | null {
  return memoryToken;
}

async function apiFetch<T>(url: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers);
  if (!headers.has('Content-Type') && options.body) {
    headers.set('Content-Type', 'application/json');
  }
  if (memoryToken) {
    headers.set('Authorization', `Bearer ${memoryToken}`);
  }

  const response = await fetch(url, {
    ...options,
    headers,
  });

  const data = (await response.json().catch(() => ({}))) as T & { error?: string };
  if (!response.ok) {
    throw new Error(data.error || `Request failed (${response.status})`);
  }
  return data;
}

export interface BootstrapResponse {
  user: UserProfile | null;
  announcements: AnnouncementItem[];
  banners: BannerSlide[];
  appConfig: AppInteriorConfig;
  tournaments: Tournament[];
  leaderboard: {
    Global: LeaderboardEntry[];
    Weekly: LeaderboardEntry[];
    Monthly: LeaderboardEntry[];
  };
  adminStatus: {
    envConfigured: boolean;
    claimed: boolean;
  };
}

export interface UserSummaryResponse {
  user: UserProfile;
  registrations: RegistrationRecord[];
  transactions: WalletTransaction[];
  notifications: NotificationItem[];
  tickets: SupportTicket[];
  referrals: ReferralRecord[];
}

export const api = {
  bootstrap: () => apiFetch<BootstrapResponse>('/api/bootstrap'),

  register: (payload: {
    fullName: string;
    username: string;
    email: string;
    mobile: string;
    gameUid?: string;
    password: string;
    referralCode?: string;
  }) =>
    apiFetch<{ token: string; user: UserProfile }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  login: (payload: { identifier: string; password: string }) =>
    apiFetch<{ token: string; user: UserProfile }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  googleLogin: (idToken: string) =>
    apiFetch<{ token: string; user: UserProfile; isNewUser?: boolean }>('/api/auth/google', {
      method: 'POST',
      body: JSON.stringify({ idToken }),
    }),

  claimAdminRole: (payload: { passcode: string; role: 'admin' | 'staff' }) =>
    apiFetch<{ token: string; user: UserProfile }>('/api/admin/claim', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getMySummary: () => apiFetch<UserSummaryResponse>('/api/me/summary'),

  updateProfile: (payload: {
    fullName?: string;
    mobile?: string;
    gameName?: string;
    gameUid?: string;
    avatarId?: string;
    importanceNoticeEnabled?: boolean;
  }) =>
    apiFetch<{ user: UserProfile }>('/api/me/profile', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  changePassword: (payload: { currentPassword: string; newPassword: string }) =>
    apiFetch<{ message: string }>('/api/me/change-password', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  joinTournament: (
    tournamentId: string,
    payload: {
      playerUsername: string;
      gameUid: string;
      teamName: string;
      teamSlot?: number;
      positionSlot?: number;
      teamMembers: string[];
    },
  ) =>
    apiFetch<{ registration: RegistrationRecord; tournament: Tournament; user: UserProfile }>(
      `/api/tournaments/${encodeURIComponent(tournamentId)}/join`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
    ),

  leaveTournament: (tournamentId: string) =>
    apiFetch<{ tournament: Tournament; user: UserProfile }>(
      `/api/tournaments/${encodeURIComponent(tournamentId)}/leave`,
      {
        method: 'POST',
      },
    ),

  getRoomDetails: (tournamentId: string) =>
    apiFetch<RoomDetails>(`/api/tournaments/${encodeURIComponent(tournamentId)}/room`),

  depositDemoPoints: (amount: number) =>
    apiFetch<{ transaction: WalletTransaction; user: UserProfile }>('/api/wallet/deposit', {
      method: 'POST',
      body: JSON.stringify({ amount }),
    }),

  requestWithdrawal: (payload: { amount: number; destination: string }) =>
    apiFetch<{ transaction: WalletTransaction; user: UserProfile }>('/api/wallet/withdraw', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  claimDailyLogin: () =>
    apiFetch<{ reward: number; user: UserProfile }>('/api/earn/daily-login', {
      method: 'POST',
    }),

  applyReferral: (code: string) =>
    apiFetch<{ user: UserProfile }>('/api/earn/referral/apply', {
      method: 'POST',
      body: JSON.stringify({ code }),
    }),

  claimAchievement: (key: string) =>
    apiFetch<{ user: UserProfile }>(`/api/earn/achievement/${encodeURIComponent(key)}`, {
      method: 'POST',
    }),

  markNotificationRead: (id: string) =>
    apiFetch<{ notification: NotificationItem }>(`/api/notifications/${encodeURIComponent(id)}/read`, {
      method: 'PATCH',
    }),

  markAllNotificationsRead: () =>
    apiFetch<{ ok: boolean }>('/api/notifications/read-all', {
      method: 'POST',
    }),

  createSupportTicket: (payload: {
    category: string;
    subject: string;
    matchCode: string;
    message: string;
  }) =>
    apiFetch<{ ticket: SupportTicket }>('/api/support/tickets', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  // Admin / Staff RBAC
  getManageOverview: () =>
    apiFetch<{
      tournaments: Array<Tournament & { roomId?: string; roomPassword?: string }>;
      tickets: SupportTicket[];
      pendingWithdrawals: WalletTransaction[];
      users: UserProfile[];
    }>('/api/manage/overview'),

  createTournament: (payload: {
    name: string;
    gameCategory: string;
    gameMode: string;
    mapName: string;
    matchType: 'Solo' | 'Duo' | 'Squad';
    entryFee: number;
    prizePool: number;
    perKillReward?: number;
    totalSlots: number;
    matchDate: string;
    matchTime: string;
    roomId: string;
    roomPassword: string;
    bannerUrl?: string;
  }) =>
    apiFetch<{ tournament: Tournament }>('/api/manage/tournaments', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  deleteTournament: (id: string) =>
    apiFetch<{ ok: boolean }>(`/api/manage/tournaments/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  updateInterior: (payload: Partial<AppInteriorConfig>) =>
    apiFetch<{ appConfig: AppInteriorConfig }>('/api/manage/interior', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  updateTournamentManage: (
    id: string,
    payload: {
      roomId?: string;
      roomPassword?: string;
      roomRevealed?: boolean;
      matchStatus?: string;
      winnerInfo?: string;
    },
  ) =>
    apiFetch<{ tournament: Tournament }>(`/api/manage/tournaments/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  createAnnouncement: (payload: { category: string; title: string; message: string }) =>
    apiFetch<{ announcement: AnnouncementItem }>('/api/manage/announcements', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  replySupportTicket: (id: string, payload: { status: string; reply: string }) =>
    apiFetch<{ ticket: SupportTicket }>(`/api/manage/tickets/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  resolveWithdrawal: (id: string, decision: 'approve' | 'reject') =>
    apiFetch<{ transaction: WalletTransaction }>(`/api/manage/withdrawals/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify({ decision }),
    }),

  updateUserRole: (id: string, role: UserRole) =>
    apiFetch<{ user: UserProfile }>(`/api/manage/users/${encodeURIComponent(id)}/role`, {
      method: 'PATCH',
      body: JSON.stringify({ role }),
    }),
};
