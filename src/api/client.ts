import type {
  ActiveSessionEntry,
  AdminAccount,
  AdminPaymentGatewayStatus,
  AnnouncementItem,
  AppInteriorConfig,
  AuditLogEntry,
  BannerSlide,
  LeaderboardEntry,
  LeaderboardHistoryEntry,
  LoginHistoryEntry,
  MatchItem,
  MatchResultRecord,
  NotificationItem,
  PaymentGatewayProvider,
  PaymentOrderRecord,
  PublicPaymentGatewayInfo,
  ReferralRecord,
  ReferralSettings,
  RegistrationRecord,
  RewardRecord,
  RoomDetails,
  StaffMember,
  StaffPermission,
  StaffRoleTitle,
  SupportTicket,
  Tournament,
  UserProfile,
  UserRole,
  WalletTransaction,
} from '../types';

// Auth token is kept strictly in memory (never localStorage or sessionStorage)
let memoryToken: string | null = null;
const API_BASE = ((import.meta as unknown as { env?: Record<string, string> }).env?.VITE_API_BASE_URL || '').replace(/\/+$/, '');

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
  if (!headers.has('X-Requested-With')) {
    headers.set('X-Requested-With', 'XMLHttpRequest');
  }
  if (memoryToken) {
    headers.set('Authorization', `Bearer ${memoryToken}`);
  }

  const targetUrl = API_BASE && url.startsWith('/') ? `${API_BASE}${url}` : url;
  const response = await fetch(targetUrl, {
    ...options,
    credentials: API_BASE ? 'include' : 'same-origin',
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
  paymentGateway?: PublicPaymentGatewayInfo;
}

export interface UserSummaryResponse {
  user: UserProfile;
  registrations: RegistrationRecord[];
  transactions: WalletTransaction[];
  notifications: NotificationItem[];
  tickets: SupportTicket[];
  referrals: ReferralRecord[];
}

export interface ManageActor {
  kind: 'user' | 'admin_account' | 'staff_account';
  id: string;
  email: string;
  username: string;
  role: UserRole;
  roleTitle?: StaffRoleTitle;
  permissions: StaffPermission[];
  avatarUrl: string;
  twoFactorEnabled: boolean;
  lastLoginAt: string | null;
}

export interface ManageOverviewResponse {
  actor: ManageActor;
  kpis: {
    totalUsers: number;
    activeUsers: number;
    blockedUsers: number;
    totalStaff: number;
    totalTournaments: number;
    ongoingTournaments: number;
    upcomingTournaments: number;
    completedTournaments: number;
    cancelledTournaments: number;
    totalRegisteredPlayers: number;
    totalMatches: number;
    totalWinners: number;
    pendingResults: number;
    openTickets: number;
    totalTickets: number;
  };
  analytics: {
    daily: { labels: string[]; users: number[]; tournaments: number[] };
    weekly: { labels: string[]; users: number[]; tournaments: number[] };
    monthly: { labels: string[]; users: number[]; tournaments: number[] };
  };
  tournaments: Array<Tournament & { roomId?: string; roomPassword?: string }>;
  matches: MatchItem[];
  results: MatchResultRecord[];
  rewards: RewardRecord[];
  registrations: RegistrationRecord[];
  transactions: WalletTransaction[];
  pendingWithdrawals: WalletTransaction[];
  users: UserProfile[];
  staffMembers: StaffMember[];
  adminAccounts: AdminAccount[];
  announcements: AnnouncementItem[];
  notifications: NotificationItem[];
  tickets: SupportTicket[];
  referrals: ReferralRecord[];
  referralSettings: ReferralSettings;
  leaderboardHistory: LeaderboardHistoryEntry[];
  loginHistory: LoginHistoryEntry[];
  auditLogs: AuditLogEntry[];
  activeSessions: ActiveSessionEntry[];
  paymentGateway?: AdminPaymentGatewayStatus;
  paymentOrders?: PaymentOrderRecord[];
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

  logout: () =>
    apiFetch<{ ok: boolean }>('/api/auth/logout', {
      method: 'POST',
    }),

  claimAdminRole: (payload: { passcode: string; role: 'admin' | 'staff' }) =>
    apiFetch<{ token: string; user: UserProfile }>('/api/admin/claim', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  // Admin & Staff Standalone Auth
  getAdminAuthStatus: () =>
    apiFetch<{ superAdminSetupComplete: boolean; defaultEmail: string; envPasscodeConfigured: boolean }>(
      '/api/admin-auth/status',
    ),

  setupSuperAdmin: (payload: {
    username: string;
    email: string;
    password: string;
    twoFactorPin?: string;
  }) =>
    apiFetch<{ token: string; actor: AdminAccount; permissions: StaffPermission[] }>('/api/admin-auth/setup', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  adminLogin: (payload: { identifier: string; password: string; twoFactorCode?: string }) =>
    apiFetch<{
      token?: string;
      requires2FA?: boolean;
      email?: string;
      actor?: (AdminAccount | (StaffMember & { role: 'staff' }));
      permissions?: StaffPermission[];
    }>('/api/admin-auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  adminGoogleLogin: (idToken: string) =>
    apiFetch<{
      token: string;
      actor: AdminAccount | (StaffMember & { role: 'staff' });
      permissions: StaffPermission[];
    }>('/api/admin-auth/google', {
      method: 'POST',
      body: JSON.stringify({ idToken }),
    }),

  adminForgotPassword: (payload: {
    idToken?: string;
    passcode?: string;
    email?: string;
    newPassword: string;
  }) =>
    apiFetch<{ message: string }>('/api/admin-auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  adminLogout: () =>
    apiFetch<{ ok: boolean }>('/api/admin-auth/logout', {
      method: 'POST',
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

  initiateDeposit: (amount: number) =>
    apiFetch<{ order: PaymentOrderRecord; transaction: WalletTransaction; user: UserProfile }>(
      '/api/wallet/deposit/initiate',
      {
        method: 'POST',
        body: JSON.stringify({ amount }),
      },
    ),

  getDepositOrderStatus: (orderId: string) =>
    apiFetch<{ order: PaymentOrderRecord; transaction?: WalletTransaction; user: UserProfile }>(
      `/api/wallet/deposit/status/${encodeURIComponent(orderId)}`,
    ),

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

  // Admin / Staff RBAC Portal Endpoints
  getManageOverview: () => apiFetch<ManageOverviewResponse>('/api/manage/overview'),

  updateAdminProfile: (payload: {
    username?: string;
    avatarUrl?: string;
    currentPassword?: string;
    newPassword?: string;
    twoFactorEnabled?: boolean;
    twoFactorPin?: string;
  }) =>
    apiFetch<{ actor?: AdminAccount | StaffMember }>('/api/manage/admin-profile', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  getUserFullHistory: (id: string) =>
    apiFetch<{
      user: UserProfile;
      registrations: RegistrationRecord[];
      transactions: WalletTransaction[];
      tickets: SupportTicket[];
      referrals: ReferralRecord[];
      results: MatchResultRecord[];
      loginHistory: LoginHistoryEntry[];
    }>(`/api/manage/users/${encodeURIComponent(id)}/history`),

  updateManageUser: (
    id: string,
    payload: {
      fullName?: string;
      mobile?: string;
      gameName?: string;
      gameUid?: string;
      accountStatus?: UserProfile['accountStatus'];
      suspendedUntil?: string | null;
      adminNotes?: string;
      role?: UserRole;
    },
  ) =>
    apiFetch<{ user: UserProfile }>(`/api/manage/users/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  deleteManageUser: (id: string) =>
    apiFetch<{ ok: boolean }>(`/api/manage/users/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  createStaffMember: (payload: {
    username: string;
    email: string;
    password: string;
    avatarUrl?: string;
    roleTitle: StaffRoleTitle;
    permissions: StaffPermission[];
    status?: 'Active' | 'Inactive';
  }) =>
    apiFetch<{ staff: StaffMember }>('/api/manage/staff', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateStaffMember: (
    id: string,
    payload: {
      username?: string;
      avatarUrl?: string;
      roleTitle?: StaffRoleTitle;
      permissions?: StaffPermission[];
      status?: 'Active' | 'Inactive' | 'Blocked';
      password?: string;
    },
  ) =>
    apiFetch<{ staff: StaffMember }>(`/api/manage/staff/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  deleteStaffMember: (id: string) =>
    apiFetch<{ ok: boolean }>(`/api/manage/staff/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  createTournament: (payload: {
    name: string;
    description?: string;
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
    regStartTime?: string;
    regEndTime?: string;
    entryRequirements?: string;
    roomId: string;
    roomPassword: string;
    bannerUrl?: string;
    rulesText?: string;
    published?: boolean;
  }) =>
    apiFetch<{ tournament: Tournament }>('/api/manage/tournaments', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateTournamentManage: (id: string, payload: Record<string, unknown>) =>
    apiFetch<{ tournament: Tournament }>(`/api/manage/tournaments/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  deleteTournament: (id: string) =>
    apiFetch<{ ok: boolean }>(`/api/manage/tournaments/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  createMatch: (payload: {
    tournamentId?: string;
    title: string;
    gameCategory: string;
    matchDate: string;
    matchTime: string;
    matchType: 'Solo' | 'Duo' | 'Squad';
    roomId?: string;
    roomPassword?: string;
    roomRevealed?: boolean;
    instructions?: string;
  }) =>
    apiFetch<{ match: MatchItem }>('/api/manage/matches', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateMatch: (id: string, payload: Record<string, unknown>) =>
    apiFetch<{ match: MatchItem }>(`/api/manage/matches/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  deleteMatch: (id: string) =>
    apiFetch<{ ok: boolean }>(`/api/manage/matches/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  createMatchResult: (payload: {
    tournamentId: string;
    matchId?: string;
    playerUsername: string;
    playerUid: string;
    position: number;
    kills: number;
    matchPoints: number;
    placementPoints: number;
    winnerFlag?: boolean;
    screenshotUrl?: string;
    notes?: string;
    status: 'Draft' | 'Published';
  }) =>
    apiFetch<{ result: MatchResultRecord }>('/api/manage/results', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateMatchResult: (id: string, payload: Record<string, unknown>) =>
    apiFetch<{ result: MatchResultRecord }>(`/api/manage/results/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  adjustUserWallet: (payload: {
    userId: string;
    direction: 'credit' | 'debit';
    amount: number;
    reason: string;
  }) =>
    apiFetch<{ transaction: WalletTransaction; user: UserProfile }>('/api/manage/wallet/adjust', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  resolveWithdrawal: (id: string, decision: 'approve' | 'reject') =>
    apiFetch<{ transaction: WalletTransaction }>(`/api/manage/withdrawals/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify({ decision }),
    }),

  createReward: (payload: {
    name: string;
    description: string;
    points: number;
    tournamentId: string;
    winnerUsername: string;
  }) =>
    apiFetch<{ reward: RewardRecord }>('/api/manage/rewards', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateReward: (id: string, payload: { name?: string; description?: string; points?: number; status?: 'Pending' | 'Completed' }) =>
    apiFetch<{ reward: RewardRecord }>(`/api/manage/rewards/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  updateLeaderboardPoints: (payload: {
    username: string;
    gameUid?: string;
    points: number;
    scope: 'Global' | 'Weekly' | 'Monthly' | 'Tournament';
  }) =>
    apiFetch<{ ok: boolean }>('/api/manage/leaderboard/update', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateInterior: (payload: Partial<AppInteriorConfig>) =>
    apiFetch<{ appConfig: AppInteriorConfig }>('/api/manage/interior', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  createAnnouncement: (payload: { category: string; title: string; message: string; published?: boolean }) =>
    apiFetch<{ announcement: AnnouncementItem }>('/api/manage/announcements', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateAnnouncement: (id: string, payload: { category?: string; title?: string; message?: string; published?: boolean }) =>
    apiFetch<{ announcement: AnnouncementItem }>(`/api/manage/announcements/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  deleteAnnouncement: (id: string) =>
    apiFetch<{ ok: boolean }>(`/api/manage/announcements/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  sendNotification: (payload: {
    category: string;
    title: string;
    message: string;
    targetScope: 'all' | 'selected';
    targetUserIds?: string[];
    scheduledAt?: string;
  }) =>
    apiFetch<{ sentCount: number }>('/api/manage/notifications/send', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  replySupportTicket: (
    id: string,
    payload: { status: string; reply: string; assignedStaffId?: string; adminNotes?: string },
  ) =>
    apiFetch<{ ticket: SupportTicket }>(`/api/manage/tickets/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  updateReferralSettings: (payload: Partial<ReferralSettings>) =>
    apiFetch<{ referralSettings: ReferralSettings }>('/api/manage/referrals/settings', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  revokeSession: (id: string) =>
    apiFetch<{ ok: boolean }>(`/api/manage/sessions/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  syncFirebaseUsers: (players: Array<Record<string, unknown>>) =>
    apiFetch<{ importedCount: number; totalUsers: number }>('/api/manage/sync-firebase-users', {
      method: 'POST',
      body: JSON.stringify({ players }),
    }),

  updatePaymentGateway: (payload: {
    enabled?: boolean;
    provider?: PaymentGatewayProvider;
    displayName?: string;
    apiToken?: string;
    clearApiToken?: boolean;
    apiSecret?: string;
    clearApiSecret?: boolean;
    createOrderUrl?: string;
    checkStatusUrl?: string;
    minDeposit?: number;
    maxDeposit?: number;
  }) =>
    apiFetch<{ paymentGateway: AdminPaymentGatewayStatus }>('/api/manage/payment-gateway', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  resolvePaymentOrder: (id: string, decision: 'approve' | 'reject') =>
    apiFetch<{ order: PaymentOrderRecord }>(`/api/manage/payment-orders/${encodeURIComponent(id)}/resolve`, {
      method: 'POST',
      body: JSON.stringify({ decision }),
    }),

  downloadBackup: async (format: 'json' | 'sql'): Promise<void> => {
    const headers = new Headers();
    if (memoryToken) headers.set('Authorization', `Bearer ${memoryToken}`);
    const backupUrl = `${API_BASE}/api/manage/backup/${format}`;
    const res = await fetch(backupUrl, { headers, credentials: API_BASE ? 'include' : 'same-origin' });
    if (!res.ok) {
      throw new Error('Failed to generate backup file.');
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download =
      format === 'sql'
        ? `battles-game-mysql-${new Date().toISOString().slice(0, 10)}.sql`
        : `battles-game-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  },

  restoreBackupJson: (snapshot: unknown) =>
    apiFetch<{ ok: boolean }>('/api/manage/backup/restore', {
      method: 'POST',
      body: JSON.stringify({ snapshot }),
    }),
};
