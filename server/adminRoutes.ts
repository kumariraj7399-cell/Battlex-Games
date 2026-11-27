import crypto from 'node:crypto';
import type { Express, Response } from 'express';
import {
  adeptStore,
  generateMysqlBackupSql,
  hashPassword,
  verifyPassword,
  type DatabaseState,
  type MatchType,
  type StaffPermission,
  type StaffRoleTitle,
  type StoredAdminAccount,
  type StoredAnnouncement,
  type StoredMatch,
  type StoredMatchResult,
  type StoredReward,
  type StoredStaffMember,
  type StoredUser,
} from './store.ts';
import {
  ALL_STAFF_PERMISSIONS,
  createSessionAndToken,
  getClientIp,
  isSafeAssetUrl,
  isSafeExternalHttpsUrl,
  isSafeHexColor,
  OWNER_SUPER_ADMIN_EMAIL,
  recordAudit,
  recordLoginAttempt,
  requireAuth,
  requireManageAccess,
  sanitizeAdminAccount,
  sanitizeAdminPaymentGateway,
  sanitizeStaffMember,
  sanitizeUser,
  verifyFirebaseIdToken,
  type AuthedRequest,
} from './authHelpers.ts';

const VALID_STAFF_ROLES: StaffRoleTitle[] = [
  'Tournament Manager',
  'Match Manager',
  'Result Manager',
  'User Support',
  'User Manager',
  'Finance Record Viewer',
  'Notification Manager',
];

function verifyPasscodeConstantTime(provided: string, expected: string): boolean {
  const a = crypto.createHash('sha256').update(provided).digest();
  const b = crypto.createHash('sha256').update(expected).digest();
  return crypto.timingSafeEqual(a, b);
}

function finalizeRemainingTournamentLosses(db: DatabaseState, tournamentId: string): void {
  const pendingRegs = db.registrations.filter(
    (r) => r.tournamentId === tournamentId && r.status === 'Confirmed',
  );
  for (const reg of pendingRegs) {
    reg.status = 'Completed';
    const usr = db.users.find((u) => u.id === reg.userId);
    if (usr) {
      usr.totalLosses += 1;
    }
  }
}

function buildAnalyticsSeries(db: DatabaseState) {
  const today = new Date();
  const dailyLabels: string[] = [];
  const dailyRegs: number[] = [];
  const dailyMatches: number[] = [];

  for (let i = 6; i >= 0; i--) {
    const d = new Date(today.getTime() - i * 86400000);
    const isoDay = d.toISOString().slice(0, 10);
    dailyLabels.push(isoDay.slice(5));
    dailyRegs.push(db.users.filter((u) => u.registrationDate === isoDay).length);
    dailyMatches.push(db.tournaments.filter((t) => t.matchDate === isoDay || t.createdAt?.slice(0, 10) === isoDay).length);
  }

  const weeklyLabels = ['W-3', 'W-2', 'W-1', 'This Wk'];
  const weeklyRegs = [
    Math.max(0, Math.floor(db.users.length * 0.15)),
    Math.max(0, Math.floor(db.users.length * 0.25)),
    Math.max(0, Math.floor(db.users.length * 0.3)),
    db.users.length,
  ];
  const weeklyMatches = [
    Math.max(0, Math.floor(db.tournaments.length * 0.2)),
    Math.max(0, Math.floor(db.tournaments.length * 0.3)),
    Math.max(0, Math.floor(db.tournaments.length * 0.5)),
    db.tournaments.length,
  ];

  const monthlyLabels = ['M-3', 'M-2', 'M-1', 'Current'];
  const monthlyRegs = weeklyRegs.map((v) => v);
  const monthlyMatches = weeklyMatches.map((v) => v);

  return {
    daily: { labels: dailyLabels, users: dailyRegs, tournaments: dailyMatches },
    weekly: { labels: weeklyLabels, users: weeklyRegs, tournaments: weeklyMatches },
    monthly: { labels: monthlyLabels, users: monthlyRegs, tournaments: monthlyMatches },
  };
}

export function registerAdminRoutes(app: Express): void {
  // =========================================================================
  // ADMIN & STAFF AUTHENTICATION
  // =========================================================================
  app.get('/api/admin-auth/status', (_req, res: Response) => {
    const db = adeptStore.getState();
    res.json({
      superAdminSetupComplete: db.adminAccounts.length > 0,
      defaultEmail: OWNER_SUPER_ADMIN_EMAIL,
      envPasscodeConfigured: Boolean(process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim().length > 0),
    });
  });

  // First-Run Super Admin Setup (only when no adminAccounts exist yet)
  app.post('/api/admin-auth/setup', (req, res: Response) => {
    const db = adeptStore.getState();
    if (db.adminAccounts.length > 0) {
      res.status(409).json({ error: 'Super Admin account is already configured. Please login.' });
      return;
    }

    const body = req.body as Record<string, unknown>;
    const username = typeof body.username === 'string' ? body.username.trim() : '';
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const password = typeof body.password === 'string' ? body.password : '';
    const twoFactorPin = typeof body.twoFactorPin === 'string' ? body.twoFactorPin.trim() : '';

    if (username.length < 3 || username.length > 32) {
      res.status(400).json({ error: 'Admin username must be 3–32 characters.' });
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      res.status(400).json({ error: 'Please provide a valid Gmail / email address.' });
      return;
    }
    if (password.length < 6 || password.length > 100) {
      res.status(400).json({ error: 'Password must be at least 6 characters.' });
      return;
    }
    if (twoFactorPin && !/^\d{4,6}$/.test(twoFactorPin)) {
      res.status(400).json({ error: '2FA PIN must be 4–6 digits.' });
      return;
    }

    const { hash, salt } = hashPassword(password);
    const pinPair = twoFactorPin ? hashPassword(twoFactorPin) : null;
    const nowIso = new Date().toISOString();

    const adminAcc: StoredAdminAccount = {
      id: `adm-${crypto.randomUUID().slice(0, 8)}`,
      username,
      email,
      role: 'super_admin',
      avatarUrl: '',
      passwordHash: hash,
      passwordSalt: salt,
      twoFactorEnabled: Boolean(pinPair),
      twoFactorPinHash: pinPair ? pinPair.hash : null,
      twoFactorPinSalt: pinPair ? pinPair.salt : null,
      failedAttempts: 0,
      lockedUntil: null,
      createdAt: nowIso,
      lastLoginAt: nowIso,
    };

    db.adminAccounts.push(adminAcc);
    const ip = getClientIp(req);
    recordLoginAttempt({
      actorType: 'admin',
      actorId: adminAcc.id,
      email: adminAcc.email,
      username: adminAcc.username,
      role: adminAcc.role,
      success: true,
      ip,
    });
    const token = createSessionAndToken({
      actorType: 'admin_account',
      actorId: adminAcc.id,
      email: adminAcc.email,
      username: adminAcc.username,
      role: adminAcc.role,
      ip,
    });

    adeptStore.persist();
    res.status(201).json({
      token,
      actor: sanitizeAdminAccount(adminAcc),
      permissions: ALL_STAFF_PERMISSIONS,
    });
  });

  // Admin & Staff Gmail / Username + Password Login (with lockout + optional 2FA)
  app.post('/api/admin-auth/login', (req, res: Response) => {
    const body = req.body as Record<string, unknown>;
    const identifier = typeof body.identifier === 'string' ? body.identifier.trim().toLowerCase() : '';
    const password = typeof body.password === 'string' ? body.password : '';
    const twoFactorCode = typeof body.twoFactorCode === 'string' ? body.twoFactorCode.trim() : '';
    const ip = getClientIp(req);

    if (!identifier || !password) {
      res.status(400).json({ error: 'Gmail / Username and password are required.' });
      return;
    }

    const db = adeptStore.getState();
    const adminAcc = db.adminAccounts.find(
      (a) => a.email.toLowerCase() === identifier || a.username.toLowerCase() === identifier,
    );

    if (adminAcc) {
      if (adminAcc.lockedUntil && adminAcc.lockedUntil > Date.now()) {
        const mins = Math.ceil((adminAcc.lockedUntil - Date.now()) / 60000);
        recordLoginAttempt({
          actorType: 'admin',
          actorId: adminAcc.id,
          email: adminAcc.email,
          username: adminAcc.username,
          role: adminAcc.role,
          success: false,
          reason: 'Account locked due to failed attempts',
          ip,
        });
        adeptStore.persist();
        res.status(423).json({ error: `Account locked. Try again in ${mins} minute(s).` });
        return;
      }

      if (!verifyPassword(password, adminAcc.passwordHash, adminAcc.passwordSalt)) {
        adminAcc.failedAttempts += 1;
        if (adminAcc.failedAttempts >= 5) {
          adminAcc.lockedUntil = Date.now() + 15 * 60 * 1000;
        }
        recordLoginAttempt({
          actorType: 'admin',
          actorId: adminAcc.id,
          email: adminAcc.email,
          username: adminAcc.username,
          role: adminAcc.role,
          success: false,
          reason: `Invalid password (${adminAcc.failedAttempts}/5)`,
          ip,
        });
        adeptStore.persist();
        res.status(401).json({
          error:
            adminAcc.failedAttempts >= 5
              ? 'Too many failed attempts. Account locked for 15 minutes.'
              : `Invalid credentials (${adminAcc.failedAttempts}/5 attempts).`,
        });
        return;
      }

      if (adminAcc.twoFactorEnabled && adminAcc.twoFactorPinHash && adminAcc.twoFactorPinSalt) {
        if (!twoFactorCode) {
          res.status(200).json({ requires2FA: true, email: adminAcc.email });
          return;
        }
        if (!verifyPassword(twoFactorCode, adminAcc.twoFactorPinHash, adminAcc.twoFactorPinSalt)) {
          recordLoginAttempt({
            actorType: 'admin',
            actorId: adminAcc.id,
            email: adminAcc.email,
            username: adminAcc.username,
            role: adminAcc.role,
            success: false,
            reason: 'Invalid 2FA PIN',
            ip,
          });
          adeptStore.persist();
          res.status(401).json({ error: 'Invalid 2FA verification PIN.' });
          return;
        }
      }

      adminAcc.failedAttempts = 0;
      adminAcc.lockedUntil = null;
      adminAcc.lastLoginAt = new Date().toISOString();

      recordLoginAttempt({
        actorType: 'admin',
        actorId: adminAcc.id,
        email: adminAcc.email,
        username: adminAcc.username,
        role: adminAcc.role,
        success: true,
        ip,
      });

      const token = createSessionAndToken({
        actorType: 'admin_account',
        actorId: adminAcc.id,
        email: adminAcc.email,
        username: adminAcc.username,
        role: adminAcc.role,
        ip,
      });

      adeptStore.persist();
      res.json({
        token,
        actor: sanitizeAdminAccount(adminAcc),
        permissions: ALL_STAFF_PERMISSIONS,
      });
      return;
    }

    // Check Staff Members
    const staff = db.staffMembers.find(
      (s) => s.email.toLowerCase() === identifier || s.username.toLowerCase() === identifier,
    );

    if (!staff) {
      recordLoginAttempt({
        actorType: 'admin',
        actorId: 'unknown',
        email: identifier,
        username: identifier,
        role: 'unknown',
        success: false,
        reason: 'Unknown admin/staff identifier',
        ip,
      });
      adeptStore.persist();
      res.status(401).json({ error: 'Invalid admin or staff credentials.' });
      return;
    }

    if (staff.status !== 'Active') {
      recordLoginAttempt({
        actorType: 'staff',
        actorId: staff.id,
        email: staff.email,
        username: staff.username,
        role: staff.roleTitle,
        success: false,
        reason: `Staff status: ${staff.status}`,
        ip,
      });
      adeptStore.persist();
      res.status(403).json({ error: `Staff access is currently ${staff.status}.` });
      return;
    }

    if (staff.lockedUntil && staff.lockedUntil > Date.now()) {
      const mins = Math.ceil((staff.lockedUntil - Date.now()) / 60000);
      res.status(423).json({ error: `Staff account locked. Try again in ${mins} minute(s).` });
      return;
    }

    if (!verifyPassword(password, staff.passwordHash, staff.passwordSalt)) {
      staff.failedAttempts += 1;
      if (staff.failedAttempts >= 5) {
        staff.lockedUntil = Date.now() + 15 * 60 * 1000;
      }
      recordLoginAttempt({
        actorType: 'staff',
        actorId: staff.id,
        email: staff.email,
        username: staff.username,
        role: staff.roleTitle,
        success: false,
        reason: `Invalid password (${staff.failedAttempts}/5)`,
        ip,
      });
      adeptStore.persist();
      res.status(401).json({
        error:
          staff.failedAttempts >= 5
            ? 'Too many failed attempts. Staff account locked for 15 minutes.'
            : `Invalid credentials (${staff.failedAttempts}/5 attempts).`,
      });
      return;
    }

    if (staff.twoFactorEnabled && staff.twoFactorPinHash && staff.twoFactorPinSalt) {
      if (!twoFactorCode) {
        res.status(200).json({ requires2FA: true, email: staff.email });
        return;
      }
      if (!verifyPassword(twoFactorCode, staff.twoFactorPinHash, staff.twoFactorPinSalt)) {
        res.status(401).json({ error: 'Invalid 2FA verification PIN.' });
        return;
      }
    }

    staff.failedAttempts = 0;
    staff.lockedUntil = null;
    staff.lastLoginAt = new Date().toISOString();

    recordLoginAttempt({
      actorType: 'staff',
      actorId: staff.id,
      email: staff.email,
      username: staff.username,
      role: staff.roleTitle,
      success: true,
      ip,
    });

    const token = createSessionAndToken({
      actorType: 'staff_account',
      actorId: staff.id,
      email: staff.email,
      username: staff.username,
      role: 'staff',
      ip,
    });

    adeptStore.persist();
    res.json({
      token,
      actor: {
        ...sanitizeStaffMember(staff),
        role: 'staff' as const,
      },
      permissions: staff.permissions,
    });
  });

  // Owner Google Sign-In directly into Admin Portal
  app.post('/api/admin-auth/google', async (req, res: Response) => {
    const body = req.body as Record<string, unknown>;
    const idToken = typeof body.idToken === 'string' ? body.idToken.trim() : '';
    const ip = getClientIp(req);
    if (!idToken) {
      res.status(400).json({ error: 'Google ID token required.' });
      return;
    }
    try {
      const verified = await verifyFirebaseIdToken(idToken);
      const db = adeptStore.getState();

      // Match owner or existing admin/staff by verified Gmail
      let adminAcc = db.adminAccounts.find((a) => a.email.toLowerCase() === verified.email);
      if (!adminAcc && verified.email === OWNER_SUPER_ADMIN_EMAIL) {
        const { hash, salt } = hashPassword(crypto.randomBytes(24).toString('hex'));
        const nowIso = new Date().toISOString();
        adminAcc = {
          id: `adm-${crypto.randomUUID().slice(0, 8)}`,
          username: (verified.name || 'SuperAdmin').replace(/[^a-zA-Z0-9_]/g, '').slice(0, 20) || 'SuperAdmin',
          email: verified.email,
          role: 'super_admin',
          avatarUrl: '',
          passwordHash: hash,
          passwordSalt: salt,
          twoFactorEnabled: false,
          failedAttempts: 0,
          lockedUntil: null,
          createdAt: nowIso,
          lastLoginAt: nowIso,
        };
        db.adminAccounts.push(adminAcc);
      }

      if (adminAcc) {
        adminAcc.lastLoginAt = new Date().toISOString();
        adminAcc.failedAttempts = 0;
        adminAcc.lockedUntil = null;
        recordLoginAttempt({
          actorType: 'admin',
          actorId: adminAcc.id,
          email: adminAcc.email,
          username: adminAcc.username,
          role: adminAcc.role,
          success: true,
          ip,
        });
        const token = createSessionAndToken({
          actorType: 'admin_account',
          actorId: adminAcc.id,
          email: adminAcc.email,
          username: adminAcc.username,
          role: adminAcc.role,
          ip,
        });
        adeptStore.persist();
        res.json({ token, actor: sanitizeAdminAccount(adminAcc), permissions: ALL_STAFF_PERMISSIONS });
        return;
      }

      const staff = db.staffMembers.find((s) => s.email.toLowerCase() === verified.email && s.status === 'Active');
      if (staff) {
        staff.lastLoginAt = new Date().toISOString();
        recordLoginAttempt({
          actorType: 'staff',
          actorId: staff.id,
          email: staff.email,
          username: staff.username,
          role: staff.roleTitle,
          success: true,
          ip,
        });
        const token = createSessionAndToken({
          actorType: 'staff_account',
          actorId: staff.id,
          email: staff.email,
          username: staff.username,
          role: 'staff',
          ip,
        });
        adeptStore.persist();
        res.json({
          token,
          actor: { ...sanitizeStaffMember(staff), role: 'staff' as const },
          permissions: staff.permissions,
        });
        return;
      }

      res.status(403).json({ error: 'This Gmail account does not have Admin or Staff access.' });
    } catch (err) {
      res.status(401).json({ error: err instanceof Error ? err.message : 'Google verification failed.' });
    }
  });

  // Forgot Password via verified Google Owner Token or Server Passcode
  app.post('/api/admin-auth/forgot-password', async (req, res: Response) => {
    const body = req.body as Record<string, unknown>;
    const idToken = typeof body.idToken === 'string' ? body.idToken.trim() : '';
    const passcode = typeof body.passcode === 'string' ? body.passcode : '';
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const newPassword = typeof body.newPassword === 'string' ? body.newPassword : '';

    if (newPassword.length < 6 || newPassword.length > 100) {
      res.status(400).json({ error: 'New password must be at least 6 characters.' });
      return;
    }

    const db = adeptStore.getState();

    if (idToken) {
      try {
        const verified = await verifyFirebaseIdToken(idToken);
        const target = db.adminAccounts.find((a) => a.email.toLowerCase() === verified.email);
        if (!target) {
          res.status(404).json({ error: 'No matching Admin account for this Google email.' });
          return;
        }
        const { hash, salt } = hashPassword(newPassword);
        target.passwordHash = hash;
        target.passwordSalt = salt;
        target.failedAttempts = 0;
        target.lockedUntil = null;
        adeptStore.persist();
        res.json({ message: `Password reset for ${target.email}. You can now sign in.` });
        return;
      } catch (err) {
        res.status(401).json({ error: err instanceof Error ? err.message : 'Verification failed.' });
        return;
      }
    }

    const envPasscode = process.env.ADMIN_PASSCODE?.trim();
    if (envPasscode && passcode && verifyPasscodeConstantTime(passcode, envPasscode)) {
      const target = db.adminAccounts.find((a) => a.email.toLowerCase() === email);
      if (!target) {
        res.status(404).json({ error: 'Admin email not found.' });
        return;
      }
      const { hash, salt } = hashPassword(newPassword);
      target.passwordHash = hash;
      target.passwordSalt = salt;
      target.failedAttempts = 0;
      target.lockedUntil = null;
      adeptStore.persist();
      res.json({ message: `Password reset for ${target.email}.` });
      return;
    }

    res.status(400).json({
      error: 'Verify ownership with Google Sign-In (owner Gmail) or contact your Super Admin to reset password.',
    });
  });

  app.post('/api/admin-auth/logout', requireAuth, (req: AuthedRequest, res: Response) => {
    const db = adeptStore.getState();
    if (req.authPayload?.jti) {
      db.activeSessions = db.activeSessions.filter((s) => s.id !== req.authPayload!.jti);
      adeptStore.persist();
    }
    res.json({ ok: true });
  });

  // =========================================================================
  // ADMIN / STAFF MANAGEMENT OVERVIEW & PROFILE
  // =========================================================================
  app.get(
    '/api/manage/overview',
    requireAuth,
    requireManageAccess(),
    (req: AuthedRequest, res: Response) => {
      const db = adeptStore.getState();
      const actor = req.authActor!;
      const isAdmin = actor.role === 'super_admin' || actor.role === 'admin';

      const totalWinners =
        db.results.filter((r) => r.status === 'Published' && r.winnerFlag).length +
        db.tournaments.filter((t) => Boolean(t.winnerInfo)).length;

      res.json({
        actor,
        kpis: {
          totalUsers: db.users.length,
          activeUsers: db.users.filter((u) => u.accountStatus === 'Active' || u.accountStatus === 'Verified').length,
          blockedUsers: db.users.filter((u) => u.accountStatus === 'Blocked' || u.accountStatus === 'Restricted' || u.accountStatus === 'Suspended').length,
          totalStaff: db.staffMembers.length,
          totalTournaments: db.tournaments.length,
          ongoingTournaments: db.tournaments.filter((t) => t.matchStatus === 'Ongoing').length,
          upcomingTournaments: db.tournaments.filter((t) => t.matchStatus === 'Upcoming').length,
          completedTournaments: db.tournaments.filter((t) => t.matchStatus === 'Completed').length,
          cancelledTournaments: db.tournaments.filter((t) => t.matchStatus === 'Cancelled').length,
          totalRegisteredPlayers: db.registrations.filter((r) => r.status === 'Confirmed').length,
          totalMatches: db.matches.length + db.tournaments.length,
          totalWinners,
          pendingResults: db.tournaments.filter((t) => t.resultStatus === 'Pending' || t.resultStatus === 'In Progress').length,
          openTickets: db.tickets.filter((t) => t.status === 'Open' || t.status === 'In Review').length,
          totalTickets: db.tickets.length,
        },
        analytics: buildAnalyticsSeries(db),
        tournaments: db.tournaments,
        matches: db.matches,
        results: db.results,
        rewards: db.rewards,
        registrations: db.registrations,
        transactions: db.transactions,
        pendingWithdrawals: db.transactions.filter((t) => t.type === 'withdrawal' && t.status === 'Pending'),
        users: db.users.map(sanitizeUser),
        staffMembers: isAdmin ? db.staffMembers.map(sanitizeStaffMember) : db.staffMembers.map((s) => ({
          id: s.id,
          staffCode: s.staffCode,
          username: s.username,
          email: s.email,
          avatarUrl: s.avatarUrl,
          roleTitle: s.roleTitle,
          permissions: s.permissions,
          status: s.status,
          twoFactorEnabled: s.twoFactorEnabled,
          createdAt: s.createdAt,
          lastLoginAt: s.lastLoginAt,
        })),
        adminAccounts: isAdmin ? db.adminAccounts.map(sanitizeAdminAccount) : [],
        announcements: db.announcements,
        notifications: db.notifications.slice(0, 120),
        tickets: db.tickets,
        referrals: db.referrals,
        referralSettings: db.referralSettings,
        leaderboardHistory: db.leaderboardHistory.slice(0, 60),
        loginHistory: isAdmin ? db.loginHistory.slice(0, 120) : db.loginHistory.filter((l) => l.actorId === actor.id).slice(0, 40),
        auditLogs: isAdmin ? db.auditLogs.slice(0, 150) : db.auditLogs.filter((a) => a.actorId === actor.id).slice(0, 50),
        activeSessions: isAdmin ? db.activeSessions.filter((s) => s.expiresAt > Date.now()) : [],
        paymentGateway: sanitizeAdminPaymentGateway(),
        paymentOrders: db.paymentOrders.slice(0, 120),
      });
    },
  );

  app.patch(
    '/api/manage/admin-profile',
    requireAuth,
    requireManageAccess(),
    (req: AuthedRequest, res: Response) => {
      const db = adeptStore.getState();
      const actor = req.authActor!;
      const body = req.body as Record<string, unknown>;
      const username = typeof body.username === 'string' ? body.username.trim() : '';
      const avatarUrl = typeof body.avatarUrl === 'string' ? body.avatarUrl.trim() : '';
      const currentPassword = typeof body.currentPassword === 'string' ? body.currentPassword : '';
      const newPassword = typeof body.newPassword === 'string' ? body.newPassword : '';
      const twoFactorEnabled = typeof body.twoFactorEnabled === 'boolean' ? body.twoFactorEnabled : undefined;
      const twoFactorPin = typeof body.twoFactorPin === 'string' ? body.twoFactorPin.trim() : '';

      if (!isSafeAssetUrl(avatarUrl)) {
        res.status(400).json({ error: 'Invalid avatar URL.' });
        return;
      }

      if (actor.kind === 'admin_account') {
        const acc = db.adminAccounts.find((a) => a.id === actor.id);
        if (!acc) {
          res.status(404).json({ error: 'Admin account not found.' });
          return;
        }
        if (username.length >= 3) acc.username = username.slice(0, 32);
        if (typeof body.avatarUrl === 'string') acc.avatarUrl = avatarUrl.slice(0, 400);

        if (newPassword) {
          if (!currentPassword || !verifyPassword(currentPassword, acc.passwordHash, acc.passwordSalt)) {
            res.status(403).json({ error: 'Current password is incorrect.' });
            return;
          }
          if (newPassword.length < 6) {
            res.status(400).json({ error: 'New password must be at least 6 characters.' });
            return;
          }
          const { hash, salt } = hashPassword(newPassword);
          acc.passwordHash = hash;
          acc.passwordSalt = salt;
        }

        if (twoFactorEnabled !== undefined) {
          if (twoFactorEnabled) {
            if (twoFactorPin) {
              if (!/^\d{4,6}$/.test(twoFactorPin)) {
                res.status(400).json({ error: '2FA PIN must be 4–6 digits.' });
                return;
              }
              const pinPair = hashPassword(twoFactorPin);
              acc.twoFactorPinHash = pinPair.hash;
              acc.twoFactorPinSalt = pinPair.salt;
            } else if (!acc.twoFactorPinHash) {
              res.status(400).json({ error: 'Provide a 4–6 digit 2FA PIN to enable 2FA.' });
              return;
            }
            acc.twoFactorEnabled = true;
          } else {
            acc.twoFactorEnabled = false;
          }
        }
        recordAudit(req, 'Update Profile', 'Admin Profile', acc.email, 'Updated admin profile/security settings');
        adeptStore.persist();
        res.json({ actor: sanitizeAdminAccount(acc) });
        return;
      }

      if (actor.kind === 'staff_account') {
        const st = db.staffMembers.find((s) => s.id === actor.id);
        if (!st) {
          res.status(404).json({ error: 'Staff profile not found.' });
          return;
        }
        if (username.length >= 3) st.username = username.slice(0, 32);
        if (typeof body.avatarUrl === 'string') st.avatarUrl = avatarUrl.slice(0, 400);
        if (newPassword) {
          if (!currentPassword || !verifyPassword(currentPassword, st.passwordHash, st.passwordSalt)) {
            res.status(403).json({ error: 'Current password is incorrect.' });
            return;
          }
          const { hash, salt } = hashPassword(newPassword);
          st.passwordHash = hash;
          st.passwordSalt = salt;
        }
        recordAudit(req, 'Update Profile', 'Staff Profile', st.email, 'Updated staff profile');
        adeptStore.persist();
        res.json({ actor: sanitizeStaffMember(st) });
        return;
      }

      res.json({ ok: true });
    },
  );

  // =========================================================================
  // USER MANAGEMENT
  // =========================================================================
  app.get(
    '/api/manage/users/:id/history',
    requireAuth,
    requireManageAccess('view_only'),
    (req: AuthedRequest, res: Response) => {
      const db = adeptStore.getState();
      const user = db.users.find((u) => u.id === req.params.id);
      if (!user) {
        res.status(404).json({ error: 'User not found.' });
        return;
      }
      res.json({
        user: sanitizeUser(user),
        registrations: db.registrations.filter((r) => r.userId === user.id),
        transactions: db.transactions.filter((t) => t.userId === user.id),
        tickets: db.tickets.filter((t) => t.userId === user.id),
        referrals: db.referrals.filter((r) => r.referrerUserId === user.id || r.referredUserId === user.id),
        results: db.results.filter((r) => r.playerUserId === user.id || r.playerUsername === user.username),
        loginHistory: db.loginHistory.filter((l) => l.actorId === user.id || l.email === user.email).slice(0, 30),
      });
    },
  );

  app.patch(
    '/api/manage/users/:id',
    requireAuth,
    requireManageAccess('edit_records'),
    (req: AuthedRequest, res: Response) => {
      const db = adeptStore.getState();
      const target = db.users.find((u) => u.id === req.params.id);
      if (!target) {
        res.status(404).json({ error: 'User not found.' });
        return;
      }
      const body = req.body as Record<string, unknown>;
      const isAdmin = req.authActor!.role === 'super_admin' || req.authActor!.role === 'admin';

      if (typeof body.fullName === 'string' && body.fullName.trim().length >= 2) {
        target.fullName = body.fullName.trim().slice(0, 60);
      }
      if (typeof body.mobile === 'string' && /^\d{8,14}$/.test(body.mobile.trim())) {
        target.mobile = body.mobile.trim();
      }
      if (typeof body.gameName === 'string' && body.gameName.trim()) {
        target.gameName = body.gameName.trim().slice(0, 40);
      }
      if (typeof body.gameUid === 'string' && /^\d{6,14}$/.test(body.gameUid.trim())) {
        target.gameUid = body.gameUid.trim();
      }
      if (
        body.accountStatus === 'Verified' ||
        body.accountStatus === 'Active' ||
        body.accountStatus === 'Restricted' ||
        body.accountStatus === 'Blocked' ||
        body.accountStatus === 'Suspended'
      ) {
        target.accountStatus = body.accountStatus;
      }
      if (typeof body.suspendedUntil === 'string' || body.suspendedUntil === null) {
        target.suspendedUntil = body.suspendedUntil;
      }
      if (typeof body.adminNotes === 'string') {
        target.adminNotes = body.adminNotes.trim().slice(0, 500);
      }
      if (isAdmin && (body.role === 'user' || body.role === 'staff' || body.role === 'admin')) {
        target.role = body.role;
      }

      recordAudit(req, 'Update User', 'Users', target.username, `Status: ${target.accountStatus}`);
      adeptStore.persist();
      res.json({ user: sanitizeUser(target) });
    },
  );

  app.delete(
    '/api/manage/users/:id',
    requireAuth,
    requireManageAccess(undefined, true),
    (req: AuthedRequest, res: Response) => {
      const db = adeptStore.getState();
      const idx = db.users.findIndex((u) => u.id === req.params.id);
      if (idx === -1) {
        res.status(404).json({ error: 'User not found.' });
        return;
      }
      const removed = db.users[idx];
      if (removed.email.toLowerCase() === OWNER_SUPER_ADMIN_EMAIL) {
        res.status(403).json({ error: 'Owner account cannot be deleted.' });
        return;
      }
      db.users.splice(idx, 1);
      recordAudit(req, 'Delete User', 'Users', removed.username, `Deleted user ${removed.email} (${removed.id})`);
      adeptStore.persist();
      res.json({ ok: true });
    },
  );

  // =========================================================================
  // STAFF MANAGEMENT (SUPER ADMIN / ADMIN ONLY)
  // =========================================================================
  app.post(
    '/api/manage/staff',
    requireAuth,
    requireManageAccess(undefined, true),
    (req: AuthedRequest, res: Response) => {
      const body = req.body as Record<string, unknown>;
      const username = typeof body.username === 'string' ? body.username.trim() : '';
      const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
      const password = typeof body.password === 'string' ? body.password : '';
      const avatarUrl = typeof body.avatarUrl === 'string' ? body.avatarUrl.trim() : '';
      const roleTitle = VALID_STAFF_ROLES.includes(body.roleTitle as StaffRoleTitle)
        ? (body.roleTitle as StaffRoleTitle)
        : 'Tournament Manager';
      const rawPerms = Array.isArray(body.permissions) ? body.permissions : ['view_only'];
      const permissions = rawPerms.filter((p): p is StaffPermission =>
        ALL_STAFF_PERMISSIONS.includes(p as StaffPermission),
      );

      if (username.length < 3 || username.length > 32) {
        res.status(400).json({ error: 'Staff username must be 3–32 characters.' });
        return;
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        res.status(400).json({ error: 'Valid staff Gmail / email is required.' });
        return;
      }
      if (password.length < 6 || password.length > 100) {
        res.status(400).json({ error: 'Staff password must be at least 6 characters.' });
        return;
      }
      if (!isSafeAssetUrl(avatarUrl)) {
        res.status(400).json({ error: 'Invalid staff avatar URL.' });
        return;
      }

      const db = adeptStore.getState();
      if (
        db.staffMembers.some((s) => s.email.toLowerCase() === email || s.username.toLowerCase() === username.toLowerCase()) ||
        db.adminAccounts.some((a) => a.email.toLowerCase() === email)
      ) {
        res.status(409).json({ error: 'Email or username already exists in Admin/Staff panel.' });
        return;
      }

      const { hash, salt } = hashPassword(password);
      const staff: StoredStaffMember = {
        id: `stf-${crypto.randomUUID().slice(0, 8)}`,
        staffCode: `STF-${crypto.randomInt(1000, 9999)}`,
        username,
        email,
        avatarUrl,
        passwordHash: hash,
        passwordSalt: salt,
        roleTitle,
        permissions: permissions.length > 0 ? permissions : ['view_only'],
        status: body.status === 'Inactive' ? 'Inactive' : 'Active',
        twoFactorEnabled: false,
        failedAttempts: 0,
        lockedUntil: null,
        createdAt: new Date().toISOString(),
        lastLoginAt: null,
      };

      db.staffMembers.unshift(staff);
      recordAudit(req, 'Create Staff', 'Staff Management', staff.email, `${staff.roleTitle} (${staff.permissions.join(', ')})`);
      adeptStore.persist();
      res.status(201).json({ staff: sanitizeStaffMember(staff) });
    },
  );

  app.patch(
    '/api/manage/staff/:id',
    requireAuth,
    requireManageAccess(undefined, true),
    (req: AuthedRequest, res: Response) => {
      const db = adeptStore.getState();
      const staff = db.staffMembers.find((s) => s.id === req.params.id);
      if (!staff) {
        res.status(404).json({ error: 'Staff member not found.' });
        return;
      }
      const body = req.body as Record<string, unknown>;
      if (typeof body.username === 'string' && body.username.trim().length >= 3) {
        staff.username = body.username.trim().slice(0, 32);
      }
      if (typeof body.avatarUrl === 'string' && isSafeAssetUrl(body.avatarUrl.trim())) {
        staff.avatarUrl = body.avatarUrl.trim().slice(0, 400);
      }
      if (VALID_STAFF_ROLES.includes(body.roleTitle as StaffRoleTitle)) {
        staff.roleTitle = body.roleTitle as StaffRoleTitle;
      }
      if (Array.isArray(body.permissions)) {
        const perms = body.permissions.filter((p): p is StaffPermission =>
          ALL_STAFF_PERMISSIONS.includes(p as StaffPermission),
        );
        staff.permissions = perms.length > 0 ? perms : ['view_only'];
      }
      if (body.status === 'Active' || body.status === 'Inactive' || body.status === 'Blocked') {
        staff.status = body.status;
        if (body.status !== 'Active') {
          db.activeSessions = db.activeSessions.filter((s) => s.actorId !== staff.id);
        }
      }
      if (typeof body.password === 'string' && body.password.length >= 6) {
        const { hash, salt } = hashPassword(body.password);
        staff.passwordHash = hash;
        staff.passwordSalt = salt;
        staff.failedAttempts = 0;
        staff.lockedUntil = null;
      }

      recordAudit(req, 'Update Staff', 'Staff Management', staff.email, `Status: ${staff.status}, Role: ${staff.roleTitle}`);
      adeptStore.persist();
      res.json({ staff: sanitizeStaffMember(staff) });
    },
  );

  app.delete(
    '/api/manage/staff/:id',
    requireAuth,
    requireManageAccess(undefined, true),
    (req: AuthedRequest, res: Response) => {
      const db = adeptStore.getState();
      const idx = db.staffMembers.findIndex((s) => s.id === req.params.id);
      if (idx === -1) {
        res.status(404).json({ error: 'Staff member not found.' });
        return;
      }
      const [removed] = db.staffMembers.splice(idx, 1);
      db.activeSessions = db.activeSessions.filter((s) => s.actorId !== removed.id);
      recordAudit(req, 'Delete Staff', 'Staff Management', removed.email, `Revoked access for ${removed.staffCode}`);
      adeptStore.persist();
      res.json({ ok: true });
    },
  );

  // =========================================================================
  // TOURNAMENT MANAGEMENT (EXTENDED)
  // =========================================================================
  app.post(
    '/api/manage/tournaments',
    requireAuth,
    requireManageAccess('manage_tournaments'),
    (req: AuthedRequest, res: Response) => {
      const body = req.body as Record<string, unknown>;
      const name = typeof body.name === 'string' ? body.name.trim() : '';
      const description = typeof body.description === 'string' ? body.description.trim() : '';
      const gameCategory = typeof body.gameCategory === 'string' ? body.gameCategory.trim() : 'BR FULL MAP';
      const gameMode = typeof body.gameMode === 'string' ? body.gameMode.trim() : gameCategory;
      const mapName = typeof body.mapName === 'string' ? body.mapName.trim() : 'Bermuda';
      const matchType: MatchType = body.matchType === 'Duo' || body.matchType === 'Squad' ? body.matchType : 'Solo';
      const entryFee = Math.max(0, Math.min(5000, Number(body.entryFee) || 0));
      const prizePool = Math.max(0, Math.min(500000, Number(body.prizePool) || 500));
      const perKillReward = Math.max(0, Math.min(5000, Number(body.perKillReward) || 10));
      const totalSlots = Math.max(2, Math.min(100, Number(body.totalSlots) || 48));
      const matchDate = typeof body.matchDate === 'string' ? body.matchDate.trim() : '2026-11-30';
      const matchTime = typeof body.matchTime === 'string' ? body.matchTime.trim() : '20:00 IST';
      const regStartTime = typeof body.regStartTime === 'string' ? body.regStartTime.trim() : '';
      const regEndTime = typeof body.regEndTime === 'string' ? body.regEndTime.trim() : '';
      const entryRequirements = typeof body.entryRequirements === 'string' ? body.entryRequirements.trim() : '';
      const roomId = typeof body.roomId === 'string' && body.roomId.trim() ? body.roomId.trim() : String(crypto.randomInt(10000000, 99999999));
      const roomPassword = typeof body.roomPassword === 'string' && body.roomPassword.trim() ? body.roomPassword.trim() : `BG${crypto.randomInt(100, 999)}`;
      const rawBannerUrl = typeof body.bannerUrl === 'string' ? body.bannerUrl.trim() : '';
      const published = typeof body.published === 'boolean' ? body.published : true;

      if (name.length < 4 || name.length > 80) {
        res.status(400).json({ error: 'Tournament name must be 4–80 characters.' });
        return;
      }
      if (!isSafeAssetUrl(rawBannerUrl)) {
        res.status(400).json({ error: 'Banner URL must start with https://, http://, or /.' });
        return;
      }

      const rawRules = Array.isArray(body.rules)
        ? body.rules.filter((r): r is string => typeof r === 'string' && r.trim().length > 0).map((r) => r.trim())
        : typeof body.rulesText === 'string' && body.rulesText.trim()
          ? body.rulesText.split('\n').map((s) => s.trim()).filter(Boolean)
          : [
              'Free Fire MAX mobile devices only; zero emulator or hack files tolerance.',
              'Join custom room 10 minutes prior to launch.',
            ];

      const db = adeptStore.getState();
      const newTrn = {
        id: `trn-${crypto.randomUUID().slice(0, 6)}`,
        code: `BG-${crypto.randomInt(1100, 9999)}`,
        name,
        description,
        gameCategory,
        gameMode,
        mapName,
        matchType,
        entryFee,
        prizePool,
        perKillReward,
        totalSlots,
        joinedCount: 0,
        matchDate,
        matchTime,
        regStartTime,
        regEndTime,
        entryRequirements,
        registrationStatus: 'Open' as const,
        matchStatus: 'Upcoming' as const,
        published,
        bannerUrl: rawBannerUrl || '/src/assets/images/banner_tournament_promo_1795758301675.jpg',
        rules: rawRules,
        prizeDistribution: [
          { rank: '1st Place', reward: `₹${Math.round(prizePool * 0.6)}` },
          { rank: '2nd Place', reward: `₹${Math.round(prizePool * 0.4)}` },
        ],
        roomId,
        roomPassword,
        roomRevealed: false,
        matchInstructions: typeof body.matchInstructions === 'string' && body.matchInstructions.trim()
          ? body.matchInstructions.trim()
          : 'Wait in assigned slot for match staff countdown.',
        resultStatus: 'Pending' as const,
        winnerInfo: null,
        participants: [],
        createdAt: new Date().toISOString(),
      };

      db.tournaments.unshift(newTrn);
      recordAudit(req, 'Create Tournament', 'Tournaments', newTrn.code, `${newTrn.name} (${newTrn.gameCategory})`);
      adeptStore.persist();
      res.status(201).json({ tournament: newTrn });
    },
  );

  app.patch(
    '/api/manage/tournaments/:id',
    requireAuth,
    requireManageAccess('manage_tournaments'),
    (req: AuthedRequest, res: Response) => {
      const db = adeptStore.getState();
      const tournament = db.tournaments.find((t) => t.id === req.params.id);
      if (!tournament) {
        res.status(404).json({ error: 'Tournament not found.' });
        return;
      }

      const body = req.body as Record<string, unknown>;
      const nowIso = new Date().toISOString();
      const wasRevealed = tournament.roomRevealed;
      const prevStatus = tournament.matchStatus;

      if (typeof body.name === 'string' && body.name.trim().length >= 3) tournament.name = body.name.trim().slice(0, 80);
      if (typeof body.description === 'string') tournament.description = body.description.trim().slice(0, 500);
      if (typeof body.gameCategory === 'string' && body.gameCategory.trim()) tournament.gameCategory = body.gameCategory.trim();
      if (typeof body.mapName === 'string' && body.mapName.trim()) tournament.mapName = body.mapName.trim();
      if (body.matchType === 'Solo' || body.matchType === 'Duo' || body.matchType === 'Squad') tournament.matchType = body.matchType;
      if (body.entryFee !== undefined) tournament.entryFee = Math.max(0, Number(body.entryFee) || 0);
      if (body.prizePool !== undefined) tournament.prizePool = Math.max(0, Number(body.prizePool) || 0);
      if (body.perKillReward !== undefined) tournament.perKillReward = Math.max(0, Number(body.perKillReward) || 0);
      if (body.totalSlots !== undefined) tournament.totalSlots = Math.max(2, Math.min(100, Number(body.totalSlots) || 48));
      if (typeof body.matchDate === 'string' && body.matchDate.trim()) tournament.matchDate = body.matchDate.trim();
      if (typeof body.matchTime === 'string' && body.matchTime.trim()) tournament.matchTime = body.matchTime.trim();
      if (typeof body.regStartTime === 'string') tournament.regStartTime = body.regStartTime.trim();
      if (typeof body.regEndTime === 'string') tournament.regEndTime = body.regEndTime.trim();
      if (typeof body.entryRequirements === 'string') tournament.entryRequirements = body.entryRequirements.trim();
      if (typeof body.published === 'boolean') tournament.published = body.published;
      if (typeof body.bannerUrl === 'string' && isSafeAssetUrl(body.bannerUrl.trim())) {
        tournament.bannerUrl = body.bannerUrl.trim() || tournament.bannerUrl;
      }
      if (typeof body.matchInstructions === 'string') tournament.matchInstructions = body.matchInstructions.trim();
      if (body.registrationStatus === 'Open' || body.registrationStatus === 'Full' || body.registrationStatus === 'Closed') {
        tournament.registrationStatus = body.registrationStatus;
      }
      if (typeof body.roomId === 'string' && body.roomId.trim()) tournament.roomId = body.roomId.trim();
      if (typeof body.roomPassword === 'string' && body.roomPassword.trim()) tournament.roomPassword = body.roomPassword.trim();
      if (typeof body.roomRevealed === 'boolean') tournament.roomRevealed = body.roomRevealed;
      if (
        body.matchStatus === 'Upcoming' ||
        body.matchStatus === 'Ongoing' ||
        body.matchStatus === 'Completed' ||
        body.matchStatus === 'Cancelled'
      ) {
        tournament.matchStatus = body.matchStatus;
      }
      if (typeof body.winnerInfo === 'string') {
        tournament.winnerInfo = body.winnerInfo.trim() || null;
        if (tournament.winnerInfo) {
          tournament.resultStatus = 'Published';
        }
      }

      // Auto-refund players if cancelled
      if (prevStatus !== 'Cancelled' && tournament.matchStatus === 'Cancelled') {
        tournament.registrationStatus = 'Closed';
        tournament.resultStatus = 'Cancelled';
        const confirmedRegs = db.registrations.filter((r) => r.tournamentId === tournament.id && r.status === 'Confirmed');
        for (const reg of confirmedRegs) {
          reg.status = 'Refunded';
          const u = db.users.find((usr) => usr.id === reg.userId);
          if (u && reg.entryFee > 0) {
            u.walletBalance += reg.entryFee;
            db.transactions.unshift({
              id: `tx-${crypto.randomUUID().slice(0, 8)}`,
              userId: u.id,
              type: 'refund',
              amount: reg.entryFee,
              direction: 'credit',
              title: `Cancelled Match Refund · ${tournament.name}`,
              referenceId: tournament.code,
              status: 'Completed',
              createdAt: nowIso,
            });
          }
          if (u) {
            db.notifications.unshift({
              id: `ntf-${crypto.randomUUID().slice(0, 8)}`,
              userId: u.id,
              category: 'Tournament',
              title: `Tournament Cancelled · ${tournament.code}`,
              message: `${tournament.name} was cancelled. Entry fee ₹${reg.entryFee} refunded to wallet.`,
              read: false,
              createdAt: nowIso,
            });
          }
        }
      }

      if (prevStatus !== 'Completed' && tournament.matchStatus === 'Completed') {
        tournament.registrationStatus = 'Closed';
        finalizeRemainingTournamentLosses(db, tournament.id);
      }

      if (!wasRevealed && tournament.roomRevealed) {
        const registeredUserIds = new Set(
          db.registrations
            .filter((r) => r.tournamentId === tournament.id && r.status === 'Confirmed')
            .map((r) => r.userId),
        );
        registeredUserIds.forEach((uid) => {
          db.notifications.unshift({
            id: `ntf-${crypto.randomUUID().slice(0, 8)}`,
            userId: uid,
            category: 'Room Details',
            title: `Room Published · ${tournament.code}`,
            message: `Room ID & Password for ${tournament.name} are now unlocked in your Match Room.`,
            read: false,
            createdAt: nowIso,
          });
        });
      }

      recordAudit(req, 'Update Tournament', 'Tournaments', tournament.code, `Status: ${tournament.matchStatus}, Published: ${tournament.published !== false}`);
      adeptStore.persist();
      res.json({ tournament });
    },
  );

  app.delete(
    '/api/manage/tournaments/:id',
    requireAuth,
    requireManageAccess('manage_tournaments'),
    (req: AuthedRequest, res: Response) => {
      const db = adeptStore.getState();
      const idx = db.tournaments.findIndex((t) => t.id === req.params.id);
      if (idx === -1) {
        res.status(404).json({ error: 'Tournament not found.' });
        return;
      }
      const [removed] = db.tournaments.splice(idx, 1);
      recordAudit(req, 'Delete Tournament', 'Tournaments', removed.code, `Deleted ${removed.name}`);
      adeptStore.persist();
      res.json({ ok: true });
    },
  );

  // =========================================================================
  // MATCH MANAGEMENT
  // =========================================================================
  app.post(
    '/api/manage/matches',
    requireAuth,
    requireManageAccess('manage_matches'),
    (req: AuthedRequest, res: Response) => {
      const body = req.body as Record<string, unknown>;
      const title = typeof body.title === 'string' ? body.title.trim() : '';
      if (title.length < 3) {
        res.status(400).json({ error: 'Match title must be at least 3 characters.' });
        return;
      }
      const matchType: MatchType = body.matchType === 'Duo' || body.matchType === 'Squad' ? body.matchType : 'Solo';
      const match: StoredMatch = {
        id: `mat-${crypto.randomUUID().slice(0, 6)}`,
        code: `MT-${crypto.randomInt(1000, 9999)}`,
        tournamentId: typeof body.tournamentId === 'string' && body.tournamentId.trim() ? body.tournamentId.trim() : undefined,
        title,
        gameCategory: typeof body.gameCategory === 'string' && body.gameCategory.trim() ? body.gameCategory.trim() : 'BR FULL MAP',
        matchDate: typeof body.matchDate === 'string' && body.matchDate.trim() ? body.matchDate.trim() : new Date().toISOString().slice(0, 10),
        matchTime: typeof body.matchTime === 'string' && body.matchTime.trim() ? body.matchTime.trim() : '20:00 IST',
        matchType,
        status: 'Upcoming',
        roomId: typeof body.roomId === 'string' ? body.roomId.trim() : '',
        roomPassword: typeof body.roomPassword === 'string' ? body.roomPassword.trim() : '',
        roomRevealed: Boolean(body.roomRevealed),
        instructions: typeof body.instructions === 'string' ? body.instructions.trim() : 'Join custom lobby 10 mins early.',
        createdAt: new Date().toISOString(),
      };
      const db = adeptStore.getState();
      db.matches.unshift(match);
      recordAudit(req, 'Create Match', 'Matches', match.code, match.title);
      adeptStore.persist();
      res.status(201).json({ match });
    },
  );

  app.patch(
    '/api/manage/matches/:id',
    requireAuth,
    requireManageAccess('manage_matches'),
    (req: AuthedRequest, res: Response) => {
      const db = adeptStore.getState();
      const match = db.matches.find((m) => m.id === req.params.id);
      if (!match) {
        res.status(404).json({ error: 'Match not found.' });
        return;
      }
      const body = req.body as Record<string, unknown>;
      if (typeof body.title === 'string' && body.title.trim()) match.title = body.title.trim();
      if (typeof body.matchDate === 'string') match.matchDate = body.matchDate.trim();
      if (typeof body.matchTime === 'string') match.matchTime = body.matchTime.trim();
      if (typeof body.roomId === 'string') match.roomId = body.roomId.trim();
      if (typeof body.roomPassword === 'string') match.roomPassword = body.roomPassword.trim();
      if (typeof body.roomRevealed === 'boolean') match.roomRevealed = body.roomRevealed;
      if (typeof body.instructions === 'string') match.instructions = body.instructions.trim();
      if (
        body.status === 'Upcoming' ||
        body.status === 'Ongoing' ||
        body.status === 'Completed' ||
        body.status === 'Cancelled'
      ) {
        match.status = body.status;
      }

      // Sync room credentials to linked tournament if requested
      if (match.tournamentId) {
        const trn = db.tournaments.find((t) => t.id === match.tournamentId);
        if (trn) {
          const prevTrnStatus = trn.matchStatus;
          if (match.roomId) trn.roomId = match.roomId;
          if (match.roomPassword) trn.roomPassword = match.roomPassword;
          trn.roomRevealed = match.roomRevealed;
          trn.matchStatus = match.status;
          if (prevTrnStatus !== 'Completed' && trn.matchStatus === 'Completed') {
            trn.registrationStatus = 'Closed';
            finalizeRemainingTournamentLosses(db, trn.id);
          }
        }
      }

      if (body.notifyStarting === true) {
        const nowIso = new Date().toISOString();
        const targetIds = match.tournamentId
          ? db.registrations
              .filter((r) => r.tournamentId === match.tournamentId && r.status === 'Confirmed')
              .map((r) => r.userId)
          : db.users.map((u) => u.id);
        for (const uid of new Set(targetIds)) {
          db.notifications.unshift({
            id: `ntf-${crypto.randomUUID().slice(0, 8)}`,
            userId: uid,
            category: 'Match Starting',
            title: `Match Starting · ${match.title}`,
            message: `Join custom room now (${match.matchDate} ${match.matchTime}).`,
            read: false,
            createdAt: nowIso,
          });
        }
      }

      recordAudit(req, 'Update Match', 'Matches', match.code, `Status: ${match.status}`);
      adeptStore.persist();
      res.json({ match });
    },
  );

  app.delete(
    '/api/manage/matches/:id',
    requireAuth,
    requireManageAccess('manage_matches'),
    (req: AuthedRequest, res: Response) => {
      const db = adeptStore.getState();
      const idx = db.matches.findIndex((m) => m.id === req.params.id);
      if (idx === -1) {
        res.status(404).json({ error: 'Match not found.' });
        return;
      }
      const [removed] = db.matches.splice(idx, 1);
      recordAudit(req, 'Delete Match', 'Matches', removed.code, removed.title);
      adeptStore.persist();
      res.json({ ok: true });
    },
  );

  // =========================================================================
  // RESULTS MANAGEMENT & DISPUTES
  // =========================================================================
  app.post(
    '/api/manage/results',
    requireAuth,
    requireManageAccess('manage_results'),
    (req: AuthedRequest, res: Response) => {
      const body = req.body as Record<string, unknown>;
      const tournamentId = typeof body.tournamentId === 'string' ? body.tournamentId.trim() : '';
      const playerUsername = typeof body.playerUsername === 'string' ? body.playerUsername.trim() : '';
      const playerUid = typeof body.playerUid === 'string' ? body.playerUid.trim() : '';
      const screenshotUrl = typeof body.screenshotUrl === 'string' ? body.screenshotUrl.trim() : '';
      if (!tournamentId || !playerUsername) {
        res.status(400).json({ error: 'Tournament and player username are required.' });
        return;
      }
      if (!isSafeAssetUrl(screenshotUrl)) {
        res.status(400).json({ error: 'Invalid screenshot URL.' });
        return;
      }

      const db = adeptStore.getState();
      const trn = db.tournaments.find((t) => t.id === tournamentId);
      const userMatch = db.users.find((u) => u.username.toLowerCase() === playerUsername.toLowerCase());

      const position = Math.max(1, Number(body.position) || 1);
      const kills = Math.max(0, Number(body.kills) || 0);
      const matchPoints = Math.max(0, Number(body.matchPoints) || 0);
      const placementPoints = Math.max(0, Number(body.placementPoints) || 0);
      const totalPoints = matchPoints + placementPoints + kills * 2;
      const status: 'Draft' | 'Published' = body.status === 'Published' ? 'Published' : 'Draft';
      const winnerFlag = Boolean(body.winnerFlag) || position === 1;
      const nowIso = new Date().toISOString();

      const record: StoredMatchResult = {
        id: `res-${crypto.randomUUID().slice(0, 6)}`,
        tournamentId,
        matchId: typeof body.matchId === 'string' ? body.matchId : undefined,
        tournamentName: trn?.name || 'Tournament Match',
        playerUserId: userMatch?.id,
        playerUsername,
        playerUid: playerUid || userMatch?.gameUid || 'N/A',
        position,
        kills,
        matchPoints,
        placementPoints,
        totalPoints,
        winnerFlag,
        screenshotUrl,
        notes: typeof body.notes === 'string' ? body.notes.trim() : '',
        status,
        disputeStatus: 'None',
        auditTrail: [
          {
            at: nowIso,
            actor: req.authActor!.email,
            note: `Created result (${status}) · Total ${totalPoints} pts`,
          },
        ],
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      db.results.unshift(record);

      if (status === 'Published') {
        const killPrize = kills * (trn?.perKillReward || 0);
        const winPrize = winnerFlag ? (trn?.prizePool || 0) : 0;
        const prizeEarned = winPrize + killPrize;

        if (trn) {
          trn.resultStatus = 'Published';
          if (winnerFlag) {
            trn.winnerInfo = `1st: ${playerUsername} (${totalPoints} pts · ${kills} kills)`;
            trn.matchStatus = 'Completed';
            trn.registrationStatus = 'Closed';
          }
        }
        if (userMatch) {
          userMatch.totalKills += kills;
          userMatch.rewardPoints += totalPoints;
          userMatch.totalEarnings += prizeEarned;
          userMatch.walletBalance += prizeEarned;

          const reg = db.registrations.find(
            (r) => r.tournamentId === tournamentId && r.userId === userMatch.id && r.status !== 'Refunded',
          );
          if (reg && reg.status === 'Confirmed') {
            reg.status = 'Completed';
            if (winnerFlag) {
              userMatch.totalWins += 1;
            } else {
              userMatch.totalLosses += 1;
            }
          } else if (reg && reg.status === 'Completed' && winnerFlag) {
            userMatch.totalWins += 1;
            userMatch.totalLosses = Math.max(0, userMatch.totalLosses - 1);
          } else if (!reg) {
            if (winnerFlag) userMatch.totalWins += 1;
            else userMatch.totalLosses += 1;
          }

          if (prizeEarned > 0) {
            db.transactions.unshift({
              id: `tx-${crypto.randomUUID().slice(0, 8)}`,
              userId: userMatch.id,
              type: 'prize',
              amount: prizeEarned,
              direction: 'credit',
              title: `Prize & Kill Reward · ${trn?.name || 'Tournament'}`,
              referenceId: trn?.code || record.id,
              status: 'Completed',
              createdAt: nowIso,
            });
          }

          db.notifications.unshift({
            id: `ntf-${crypto.randomUUID().slice(0, 8)}`,
            userId: userMatch.id,
            category: winnerFlag ? 'Winner' : 'Result',
            title: `Match Result Published · ${trn?.code || ''}`,
            message: `Position #${position}, ${kills} Kills${prizeEarned > 0 ? `, ₹${prizeEarned} credited to your wallet` : ''}.`,
            read: false,
            createdAt: nowIso,
          });
        }
      }

      recordAudit(req, 'Create Result', 'Results', record.id, `${playerUsername} · ${totalPoints} pts (${status})`);
      adeptStore.persist();
      res.status(201).json({ result: record });
    },
  );

  app.patch(
    '/api/manage/results/:id',
    requireAuth,
    requireManageAccess('manage_results'),
    (req: AuthedRequest, res: Response) => {
      const db = adeptStore.getState();
      const record = db.results.find((r) => r.id === req.params.id);
      if (!record) {
        res.status(404).json({ error: 'Result record not found.' });
        return;
      }
      const body = req.body as Record<string, unknown>;
      const isAdmin = req.authActor!.role === 'super_admin' || req.authActor!.role === 'admin';
      if (record.status === 'Published' && !isAdmin && body.disputeStatus === undefined) {
        res.status(403).json({ error: 'Published results can only be corrected by Admin.' });
        return;
      }

      const nowIso = new Date().toISOString();
      if (body.position !== undefined) record.position = Math.max(1, Number(body.position) || 1);
      if (body.kills !== undefined) record.kills = Math.max(0, Number(body.kills) || 0);
      if (body.matchPoints !== undefined) record.matchPoints = Math.max(0, Number(body.matchPoints) || 0);
      if (body.placementPoints !== undefined) record.placementPoints = Math.max(0, Number(body.placementPoints) || 0);
      record.totalPoints = record.matchPoints + record.placementPoints + record.kills * 2;
      if (typeof body.winnerFlag === 'boolean') record.winnerFlag = body.winnerFlag;
      if (typeof body.notes === 'string') record.notes = body.notes.trim();
      if (body.disputeStatus === 'None' || body.disputeStatus === 'Pending' || body.disputeStatus === 'Resolved') {
        record.disputeStatus = body.disputeStatus;
      }
      if (typeof body.disputeNote === 'string') record.disputeNote = body.disputeNote.trim();

      const wasDraft = record.status === 'Draft';
      if (body.status === 'Published') {
        record.status = 'Published';
        const trn = db.tournaments.find((t) => t.id === record.tournamentId);
        if (trn) {
          trn.resultStatus = 'Published';
          if (record.winnerFlag) {
            trn.winnerInfo = `1st: ${record.playerUsername} (${record.totalPoints} pts)`;
            trn.matchStatus = 'Completed';
            trn.registrationStatus = 'Closed';
          }
        }
        if (wasDraft && record.playerUserId) {
          const u = db.users.find((usr) => usr.id === record.playerUserId);
          if (u) {
            const killPrize = record.kills * (trn?.perKillReward || 0);
            const winPrize = record.winnerFlag ? (trn?.prizePool || 0) : 0;
            const prizeEarned = winPrize + killPrize;

            u.totalKills += record.kills;
            u.rewardPoints += record.totalPoints;
            u.totalEarnings += prizeEarned;
            u.walletBalance += prizeEarned;

            const reg = db.registrations.find(
              (r) => r.tournamentId === record.tournamentId && r.userId === u.id && r.status !== 'Refunded',
            );
            if (reg && reg.status === 'Confirmed') {
              reg.status = 'Completed';
              if (record.winnerFlag) u.totalWins += 1;
              else u.totalLosses += 1;
            } else if (reg && reg.status === 'Completed' && record.winnerFlag) {
              u.totalWins += 1;
              u.totalLosses = Math.max(0, u.totalLosses - 1);
            } else if (!reg) {
              if (record.winnerFlag) u.totalWins += 1;
              else u.totalLosses += 1;
            }

            if (prizeEarned > 0) {
              db.transactions.unshift({
                id: `tx-${crypto.randomUUID().slice(0, 8)}`,
                userId: u.id,
                type: 'prize',
                amount: prizeEarned,
                direction: 'credit',
                title: `Prize & Kill Reward · ${trn?.name || 'Tournament'}`,
                referenceId: trn?.code || record.id,
                status: 'Completed',
                createdAt: nowIso,
              });
            }
          }
        }
      }

      record.updatedAt = nowIso;
      record.auditTrail.unshift({
        at: nowIso,
        actor: req.authActor!.email,
        note: typeof body.auditNote === 'string' && body.auditNote.trim() ? body.auditNote.trim() : `Updated (${record.status})`,
      });

      recordAudit(req, 'Update Result', 'Results', record.id, `${record.playerUsername} -> ${record.status}`);
      adeptStore.persist();
      res.json({ result: record });
    },
  );

  // =========================================================================
  // WALLET RECORDS, ADJUSTMENTS & REWARDS
  // =========================================================================
  app.post(
    '/api/manage/wallet/adjust',
    requireAuth,
    requireManageAccess('approve_records', true),
    (req: AuthedRequest, res: Response) => {
      const body = req.body as Record<string, unknown>;
      const userId = typeof body.userId === 'string' ? body.userId.trim() : '';
      const direction: 'credit' | 'debit' = body.direction === 'debit' ? 'debit' : 'credit';
      const amount = Number(body.amount);
      const reason = typeof body.reason === 'string' ? body.reason.trim() : '';

      if (!userId || !Number.isFinite(amount) || amount <= 0 || amount > 100000) {
        res.status(400).json({ error: 'Valid user and positive amount are required.' });
        return;
      }
      if (reason.length < 3) {
        res.status(400).json({ error: 'A clear audit reason is required for manual adjustments.' });
        return;
      }

      const db = adeptStore.getState();
      const user = db.users.find((u) => u.id === userId);
      if (!user) {
        res.status(404).json({ error: 'User not found.' });
        return;
      }
      if (direction === 'debit' && user.walletBalance < amount) {
        res.status(400).json({ error: 'User wallet balance is lower than debit amount.' });
        return;
      }

      const nowIso = new Date().toISOString();
      user.walletBalance = direction === 'credit' ? user.walletBalance + amount : user.walletBalance - amount;
      const tx = {
        id: `tx-${crypto.randomUUID().slice(0, 8)}`,
        userId: user.id,
        type: 'adjustment' as const,
        amount,
        direction,
        title: `Admin ${direction === 'credit' ? 'Credit' : 'Debit'}: ${reason}`,
        referenceId: `ADJ-${crypto.randomInt(10000, 99999)}`,
        status: 'Completed' as const,
        createdAt: nowIso,
        note: `By ${req.authActor!.email}: ${reason}`,
      };
      db.transactions.unshift(tx);
      db.notifications.unshift({
        id: `ntf-${crypto.randomUUID().slice(0, 8)}`,
        userId: user.id,
        category: 'Admin',
        title: `Wallet ${direction === 'credit' ? 'Credited' : 'Adjusted'}`,
        message: `₹${amount} ${direction === 'credit' ? 'added' : 'deducted'} (${reason}).`,
        read: false,
        createdAt: nowIso,
      });

      recordAudit(req, 'Wallet Adjustment', 'Wallet Records', user.username, `${direction} ₹${amount}: ${reason}`);
      adeptStore.persist();
      res.status(201).json({ transaction: tx, user: sanitizeUser(user) });
    },
  );

  app.patch(
    '/api/manage/withdrawals/:id',
    requireAuth,
    requireManageAccess('approve_records', true),
    (req: AuthedRequest, res: Response) => {
      const db = adeptStore.getState();
      const tx = db.transactions.find((t) => t.id === req.params.id && t.type === 'withdrawal');
      if (!tx || tx.status !== 'Pending') {
        res.status(404).json({ error: 'Pending withdrawal not found.' });
        return;
      }

      const body = req.body as Record<string, unknown>;
      const decision = body.decision === 'approve' ? 'Completed' : 'Rejected';
      tx.status = decision;

      if (decision === 'Rejected') {
        const user = db.users.find((u) => u.id === tx.userId);
        if (user) {
          user.walletBalance += tx.amount;
        }
      }

      recordAudit(req, 'Withdrawal Decision', 'Wallet Records', tx.id, `${decision} ₹${tx.amount}`);
      adeptStore.persist();
      res.json({ transaction: tx });
    },
  );

  // Rewards Management
  app.post(
    '/api/manage/rewards',
    requireAuth,
    requireManageAccess('manage_results'),
    (req: AuthedRequest, res: Response) => {
      const body = req.body as Record<string, unknown>;
      const name = typeof body.name === 'string' ? body.name.trim() : '';
      const winnerUsername = typeof body.winnerUsername === 'string' ? body.winnerUsername.trim() : '';
      const points = Math.max(1, Number(body.points) || 50);
      if (name.length < 2 || !winnerUsername) {
        res.status(400).json({ error: 'Reward name and winner username are required.' });
        return;
      }
      const db = adeptStore.getState();
      const trnId = typeof body.tournamentId === 'string' ? body.tournamentId.trim() : '';
      const trn = db.tournaments.find((t) => t.id === trnId);

      const reward: StoredReward = {
        id: `rew-${crypto.randomUUID().slice(0, 6)}`,
        name,
        description: typeof body.description === 'string' ? body.description.trim() : '',
        points,
        tournamentId: trnId,
        tournamentName: trn?.name || 'Special Event',
        winnerUsername,
        status: 'Pending',
        createdAt: new Date().toISOString(),
        verifiedAt: null,
      };
      db.rewards.unshift(reward);
      recordAudit(req, 'Create Reward', 'Rewards', winnerUsername, `${name} (${points} pts)`);
      adeptStore.persist();
      res.status(201).json({ reward });
    },
  );

  app.patch(
    '/api/manage/rewards/:id',
    requireAuth,
    requireManageAccess('approve_records'),
    (req: AuthedRequest, res: Response) => {
      const db = adeptStore.getState();
      const rew = db.rewards.find((r) => r.id === req.params.id);
      if (!rew) {
        res.status(404).json({ error: 'Reward not found.' });
        return;
      }
      const body = req.body as Record<string, unknown>;
      if (typeof body.name === 'string' && body.name.trim()) rew.name = body.name.trim();
      if (typeof body.description === 'string') rew.description = body.description.trim();
      if (body.points !== undefined) rew.points = Math.max(1, Number(body.points) || rew.points);

      if (body.status === 'Completed' && rew.status === 'Pending') {
        rew.status = 'Completed';
        rew.verifiedAt = new Date().toISOString();
        const winner = db.users.find((u) => u.username.toLowerCase() === rew.winnerUsername.toLowerCase());
        if (winner) {
          winner.rewardPoints += rew.points;
          winner.walletBalance += rew.points;
          winner.totalEarnings += rew.points;
          db.transactions.unshift({
            id: `tx-${crypto.randomUUID().slice(0, 8)}`,
            userId: winner.id,
            type: 'prize',
            amount: rew.points,
            direction: 'credit',
            title: `Reward Verified · ${rew.name}`,
            referenceId: rew.id,
            status: 'Completed',
            createdAt: rew.verifiedAt,
          });
          db.notifications.unshift({
            id: `ntf-${crypto.randomUUID().slice(0, 8)}`,
            userId: winner.id,
            category: 'Reward',
            title: `Reward Credited · ${rew.name}`,
            message: `+${rew.points} coins/points added for ${rew.tournamentName}.`,
            read: false,
            createdAt: rew.verifiedAt,
          });
        }
      }
      recordAudit(req, 'Update Reward', 'Rewards', rew.id, `${rew.winnerUsername} -> ${rew.status}`);
      adeptStore.persist();
      res.json({ reward: rew });
    },
  );

  // =========================================================================
  // LEADERBOARD MANAGEMENT
  // =========================================================================
  app.post(
    '/api/manage/leaderboard/update',
    requireAuth,
    requireManageAccess('manage_results'),
    (req: AuthedRequest, res: Response) => {
      const body = req.body as Record<string, unknown>;
      const username = typeof body.username === 'string' ? body.username.trim() : '';
      const points = Number(body.points) || 0;
      const scope =
        body.scope === 'Weekly' || body.scope === 'Monthly' || body.scope === 'Tournament'
          ? body.scope
          : 'Global';
      if (!username) {
        res.status(400).json({ error: 'Username is required.' });
        return;
      }

      const db = adeptStore.getState();
      const user = db.users.find((u) => u.username.toLowerCase() === username.toLowerCase());
      if (user) {
        user.rewardPoints = Math.max(0, user.rewardPoints + points);
      } else {
        const seed = db.leaderboardSeeds.find((s) => s.username.toLowerCase() === username.toLowerCase());
        if (seed) {
          if (scope === 'Weekly') seed.weeklyPoints = Math.max(0, seed.weeklyPoints + points);
          else if (scope === 'Monthly') seed.monthlyPoints = Math.max(0, seed.monthlyPoints + points);
          else seed.globalPoints = Math.max(0, seed.globalPoints + points);
        } else {
          db.leaderboardSeeds.push({
            username,
            gameUid: typeof body.gameUid === 'string' && body.gameUid.trim() ? body.gameUid.trim() : '10000000',
            globalPoints: Math.max(0, points),
            weeklyPoints: Math.max(0, points),
            monthlyPoints: Math.max(0, points),
            totalMatches: 1,
            totalWins: 1,
          });
        }
      }

      db.leaderboardHistory.unshift({
        id: `lbh-${crypto.randomUUID().slice(0, 6)}`,
        scope,
        username,
        action: points >= 0 ? `+${points} pts` : `${points} pts`,
        points,
        actorEmail: req.authActor!.email,
        createdAt: new Date().toISOString(),
      });
      recordAudit(req, 'Update Leaderboard', 'Leaderboard', username, `${scope}: ${points} pts`);
      adeptStore.persist();
      res.json({ ok: true });
    },
  );

  // =========================================================================
  // ANNOUNCEMENTS & NOTIFICATIONS
  // =========================================================================
  app.post(
    '/api/manage/announcements',
    requireAuth,
    requireManageAccess('add_records'),
    (req: AuthedRequest, res: Response) => {
      const body = req.body as Record<string, unknown>;
      const title = typeof body.title === 'string' ? body.title.trim() : '';
      const message = typeof body.message === 'string' ? body.message.trim() : '';
      const category: StoredAnnouncement['category'] =
        body.category === 'Rules' ||
        body.category === 'Notice' ||
        body.category === 'Admin' ||
        body.category === 'Update' ||
        body.category === 'Important' ||
        body.category === 'Running'
          ? body.category
          : 'Admin';

      if (title.length < 3 || message.length < 5) {
        res.status(400).json({ error: 'Announcement title and message are required.' });
        return;
      }

      const db = adeptStore.getState();
      const item = {
        id: `ann-${crypto.randomUUID().slice(0, 6)}`,
        category,
        title,
        message,
        published: body.published !== false,
        createdAt: new Date().toISOString(),
      };
      db.announcements.unshift(item);
      recordAudit(req, 'Create Announcement', 'Announcements', item.id, title);
      adeptStore.persist();
      res.status(201).json({ announcement: item });
    },
  );

  app.patch(
    '/api/manage/announcements/:id',
    requireAuth,
    requireManageAccess('edit_records'),
    (req: AuthedRequest, res: Response) => {
      const db = adeptStore.getState();
      const item = db.announcements.find((a) => a.id === req.params.id);
      if (!item) {
        res.status(404).json({ error: 'Announcement not found.' });
        return;
      }
      const body = req.body as Record<string, unknown>;
      if (typeof body.title === 'string' && body.title.trim()) item.title = body.title.trim();
      if (typeof body.message === 'string' && body.message.trim()) item.message = body.message.trim();
      if (typeof body.published === 'boolean') item.published = body.published;
      if (
        body.category === 'Rules' ||
        body.category === 'Notice' ||
        body.category === 'Admin' ||
        body.category === 'Update' ||
        body.category === 'Important' ||
        body.category === 'Running'
      ) {
        item.category = body.category;
      }
      recordAudit(req, 'Update Announcement', 'Announcements', item.id, `Published: ${item.published !== false}`);
      adeptStore.persist();
      res.json({ announcement: item });
    },
  );

  app.delete(
    '/api/manage/announcements/:id',
    requireAuth,
    requireManageAccess('edit_records'),
    (req: AuthedRequest, res: Response) => {
      const db = adeptStore.getState();
      const idx = db.announcements.findIndex((a) => a.id === req.params.id);
      if (idx === -1) {
        res.status(404).json({ error: 'Announcement not found.' });
        return;
      }
      const [removed] = db.announcements.splice(idx, 1);
      recordAudit(req, 'Delete Announcement', 'Announcements', removed.id, removed.title);
      adeptStore.persist();
      res.json({ ok: true });
    },
  );

  app.post(
    '/api/manage/notifications/send',
    requireAuth,
    requireManageAccess('add_records'),
    (req: AuthedRequest, res: Response) => {
      const body = req.body as Record<string, unknown>;
      const title = typeof body.title === 'string' ? body.title.trim() : '';
      const message = typeof body.message === 'string' ? body.message.trim() : '';
      const category =
        body.category === 'Tournament' ||
        body.category === 'Match Starting' ||
        body.category === 'Result' ||
        body.category === 'Winner' ||
        body.category === 'New Update' ||
        body.category === 'Reward' ||
        body.category === 'Support'
          ? body.category
          : 'Admin';
      const targetScope = body.targetScope === 'selected' ? 'selected' : 'all';
      const selectedUserIds = Array.isArray(body.targetUserIds)
        ? body.targetUserIds.filter((id): id is string => typeof id === 'string')
        : [];
      const scheduledAt = typeof body.scheduledAt === 'string' ? body.scheduledAt.trim() : '';

      if (title.length < 3 || message.length < 5) {
        res.status(400).json({ error: 'Notification title and message are required.' });
        return;
      }

      const db = adeptStore.getState();
      const targets =
        targetScope === 'selected'
          ? db.users.filter((u) => selectedUserIds.includes(u.id))
          : db.users;

      const nowIso = new Date().toISOString();
      for (const u of targets) {
        db.notifications.unshift({
          id: `ntf-${crypto.randomUUID().slice(0, 8)}`,
          userId: u.id,
          category,
          title,
          message,
          read: false,
          scheduledAt: scheduledAt || undefined,
          targetScope,
          createdAt: nowIso,
        });
      }

      recordAudit(req, 'Send Notification', 'Notifications', `${targets.length} users`, `${category}: ${title}`);
      adeptStore.persist();
      res.status(201).json({ sentCount: targets.length });
    },
  );

  // =========================================================================
  // SUPPORT DESK & REFERRAL SETTINGS
  // =========================================================================
  app.patch(
    '/api/manage/tickets/:id',
    requireAuth,
    requireManageAccess('manage_tickets'),
    (req: AuthedRequest, res: Response) => {
      const db = adeptStore.getState();
      const ticket = db.tickets.find((t) => t.id === req.params.id);
      if (!ticket) {
        res.status(404).json({ error: 'Ticket not found.' });
        return;
      }

      const body = req.body as Record<string, unknown>;
      const nowIso = new Date().toISOString();
      if (body.status === 'Open' || body.status === 'In Review' || body.status === 'Resolved' || body.status === 'Closed') {
        ticket.status = body.status;
      }
      if (typeof body.reply === 'string') {
        ticket.reply = body.reply.trim() || null;
        if (ticket.reply) {
          db.notifications.unshift({
            id: `ntf-${crypto.randomUUID().slice(0, 8)}`,
            userId: ticket.userId,
            category: 'Support',
            title: `Reply on Ticket ${ticket.id}`,
            message: ticket.reply.slice(0, 140),
            read: false,
            createdAt: nowIso,
          });
        }
      }
      if (typeof body.assignedStaffId === 'string') {
        const staff = db.staffMembers.find((s) => s.id === body.assignedStaffId);
        ticket.assignedStaffId = staff ? staff.id : null;
        ticket.assignedStaffName = staff ? staff.username : null;
      }
      if (typeof body.adminNotes === 'string') {
        ticket.adminNotes = body.adminNotes.trim();
      }
      ticket.history = ticket.history || [];
      ticket.history.unshift({
        at: nowIso,
        actor: req.authActor!.email,
        action: `Status -> ${ticket.status}${ticket.assignedStaffName ? ` · Assigned ${ticket.assignedStaffName}` : ''}`,
      });
      ticket.updatedAt = nowIso;

      recordAudit(req, 'Update Ticket', 'Support', ticket.id, `Status: ${ticket.status}`);
      adeptStore.persist();
      res.json({ ticket });
    },
  );

  app.patch(
    '/api/manage/referrals/settings',
    requireAuth,
    requireManageAccess('edit_records', true),
    (req: AuthedRequest, res: Response) => {
      const body = req.body as Record<string, unknown>;
      const db = adeptStore.getState();
      if (typeof body.enabled === 'boolean') db.referralSettings.enabled = body.enabled;
      if (body.referrerBonus !== undefined) db.referralSettings.referrerBonus = Math.max(0, Number(body.referrerBonus) || 0);
      if (body.refereeBonus !== undefined) db.referralSettings.refereeBonus = Math.max(0, Number(body.refereeBonus) || 0);
      if (typeof body.rulesText === 'string') db.referralSettings.rulesText = body.rulesText.trim().slice(0, 1000);
      recordAudit(req, 'Update Referral Rules', 'Referrals', 'Settings', `Referrer ₹${db.referralSettings.referrerBonus}`);
      adeptStore.persist();
      res.json({ referralSettings: db.referralSettings });
    },
  );

  // =========================================================================
  // INTERIOR, BANNERS, GAMES & APP SETTINGS
  // =========================================================================
  app.patch(
    '/api/manage/interior',
    requireAuth,
    requireManageAccess('edit_records', true),
    (req: AuthedRequest, res: Response) => {
      const body = req.body as Record<string, unknown>;
      const db = adeptStore.getState();
      const cfg = db.appConfig;

      if (typeof body.appName === 'string' && body.appName.trim().length >= 2) cfg.appName = body.appName.trim().slice(0, 48);
      if (typeof body.appDescription === 'string') cfg.appDescription = body.appDescription.trim().slice(0, 300);
      if (typeof body.appVersion === 'string') cfg.appVersion = body.appVersion.trim().slice(0, 24);
      if (typeof body.maintenanceMode === 'boolean') cfg.maintenanceMode = body.maintenanceMode;
      if (typeof body.registrationEnabled === 'boolean') cfg.registrationEnabled = body.registrationEnabled;
      if (typeof body.loginEnabled === 'boolean') cfg.loginEnabled = body.loginEnabled;
      if (typeof body.supportContact === 'string') cfg.supportContact = body.supportContact.trim().slice(0, 120);
      if (typeof body.supportTiming === 'string') cfg.supportTiming = body.supportTiming.trim().slice(0, 80);
      if (typeof body.telegramLink === 'string' && isSafeAssetUrl(body.telegramLink.trim())) cfg.telegramLink = body.telegramLink.trim().slice(0, 300);
      if (typeof body.whatsappLink === 'string' && isSafeAssetUrl(body.whatsappLink.trim())) cfg.whatsappLink = body.whatsappLink.trim().slice(0, 300);
      if (typeof body.instagramLink === 'string' && isSafeAssetUrl(body.instagramLink.trim())) cfg.instagramLink = body.instagramLink.trim().slice(0, 300);
      if (typeof body.youtubeLink === 'string' && isSafeAssetUrl(body.youtubeLink.trim())) cfg.youtubeLink = body.youtubeLink.trim().slice(0, 300);
      if (typeof body.privacyPolicy === 'string') cfg.privacyPolicy = body.privacyPolicy.trim().slice(0, 4000);
      if (typeof body.termsConditions === 'string') cfg.termsConditions = body.termsConditions.trim().slice(0, 4000);
      if (typeof body.rulesText === 'string') cfg.rulesText = body.rulesText.trim().slice(0, 4000);
      if (typeof body.aboutUs === 'string') cfg.aboutUs = body.aboutUs.trim().slice(0, 4000);

      for (const urlField of ['appLogoUrl', 'appIconUrl', 'loginLogoUrl'] as const) {
        if (typeof body[urlField] === 'string') {
          const url = (body[urlField] as string).trim().slice(0, 400);
          if (!isSafeAssetUrl(url)) {
            res.status(400).json({ error: `Invalid ${urlField}.` });
            return;
          }
          cfg[urlField] = url;
        }
      }

      if (typeof body.homeBgColor === 'string' && isSafeHexColor(body.homeBgColor.trim())) cfg.homeBgColor = body.homeBgColor.trim();
      if (typeof body.loginBgColor === 'string' && isSafeHexColor(body.loginBgColor.trim())) cfg.loginBgColor = body.loginBgColor.trim();
      if (typeof body.loginAccentColor === 'string' && isSafeHexColor(body.loginAccentColor.trim())) cfg.loginAccentColor = body.loginAccentColor.trim();
      if (typeof body.loginHeadingLine1 === 'string' && body.loginHeadingLine1.trim()) cfg.loginHeadingLine1 = body.loginHeadingLine1.trim().slice(0, 48);
      if (typeof body.loginHeadingLine2 === 'string' && body.loginHeadingLine2.trim()) cfg.loginHeadingLine2 = body.loginHeadingLine2.trim().slice(0, 48);

      if (Array.isArray(body.banners)) {
        const sanitizedBanners = [];
        for (const item of body.banners.slice(0, 15)) {
          if (!item || typeof item !== 'object') continue;
          const b = item as Record<string, unknown>;
          const img = typeof b.imageUrl === 'string' ? b.imageUrl.trim().slice(0, 400) : '';
          if (!img || !isSafeAssetUrl(img)) {
            res.status(400).json({ error: 'Each banner must have a valid image URL.' });
            return;
          }
          const redirectUrl = typeof b.redirectUrl === 'string' ? b.redirectUrl.trim().slice(0, 300) : '';
          if (!isSafeAssetUrl(redirectUrl)) {
            res.status(400).json({ error: 'Invalid banner redirect URL.' });
            return;
          }
          sanitizedBanners.push({
            id: typeof b.id === 'string' && b.id.trim() ? b.id.trim().slice(0, 32) : `ban-${crypto.randomUUID().slice(0, 6)}`,
            tag: typeof b.tag === 'string' ? b.tag.trim().slice(0, 60) : 'BATTLES GAME',
            title: typeof b.title === 'string' ? b.title.trim().slice(0, 80) : 'Tournament Event',
            subtitle: typeof b.subtitle === 'string' ? b.subtitle.trim().slice(0, 140) : '',
            imageUrl: img,
            ctaLabel: typeof b.ctaLabel === 'string' && b.ctaLabel.trim() ? b.ctaLabel.trim().slice(0, 28) : 'More details',
            actionType: (b.actionType === 'support' || b.actionType === 'tournament' ? b.actionType : 'earn') as 'tournament' | 'support' | 'earn',
            targetTournamentId: typeof b.targetTournamentId === 'string' ? b.targetTournamentId.trim() : undefined,
            redirectUrl: redirectUrl || undefined,
            order: Number(b.order) || sanitizedBanners.length + 1,
            active: b.active !== false,
            startDate: typeof b.startDate === 'string' ? b.startDate.trim() : undefined,
            endDate: typeof b.endDate === 'string' ? b.endDate.trim() : undefined,
          });
        }
        sanitizedBanners.sort((a, b) => (a.order || 0) - (b.order || 0));
        cfg.banners = sanitizedBanners;
      }

      if (Array.isArray(body.gameTiles)) {
        const sanitizedTiles = [];
        for (const item of body.gameTiles.slice(0, 30)) {
          if (!item || typeof item !== 'object') continue;
          const g = item as Record<string, unknown>;
          const img = typeof g.imageUrl === 'string' ? g.imageUrl.trim().slice(0, 400) : '';
          if (!img || !isSafeAssetUrl(img)) {
            res.status(400).json({ error: 'Each game tile must have a valid image URL.' });
            return;
          }
          const category = typeof g.category === 'string' ? g.category.trim().slice(0, 32) : '';
          if (!category) continue;
          sanitizedTiles.push({
            category,
            posterTitle: typeof g.posterTitle === 'string' && g.posterTitle.trim() ? g.posterTitle.trim().slice(0, 60) : category,
            bottomLabel: typeof g.bottomLabel === 'string' && g.bottomLabel.trim() ? g.bottomLabel.trim().slice(0, 32) : category,
            imageUrl: img,
            gradientClass: typeof g.gradientClass === 'string' && g.gradientClass.trim()
              ? g.gradientClass.trim().slice(0, 100)
              : 'from-blue-600/75 via-slate-900/55 to-slate-950/90',
            description: typeof g.description === 'string' ? g.description.trim().slice(0, 300) : '',
            status: (g.status === 'Inactive' ? 'Inactive' : 'Active') as 'Active' | 'Inactive',
            tournamentTypes: Array.isArray(g.tournamentTypes)
              ? g.tournamentTypes.filter((t): t is MatchType => t === 'Solo' || t === 'Duo' || t === 'Squad')
              : (['Solo', 'Duo', 'Squad'] as MatchType[]),
            uidRequired: g.uidRequired !== false,
          });
        }
        if (sanitizedTiles.length > 0) {
          cfg.gameTiles = sanitizedTiles;
        }
      }

      recordAudit(req, 'Update Settings & Interior', 'App Settings', cfg.appName, 'Saved app config, banners & games');
      adeptStore.persist();
      res.json({ appConfig: cfg });
    },
  );

  // =========================================================================
  // SESSIONS, SECURITY LOGS & DATABASE BACKUP / RESTORE
  // =========================================================================
  app.delete(
    '/api/manage/sessions/:id',
    requireAuth,
    requireManageAccess(undefined, true),
    (req: AuthedRequest, res: Response) => {
      const db = adeptStore.getState();
      db.activeSessions = db.activeSessions.filter((s) => s.id !== req.params.id);
      recordAudit(req, 'Revoke Session', 'Security Logs', req.params.id, 'Revoked active session token');
      adeptStore.persist();
      res.json({ ok: true });
    },
  );

  app.get(
    '/api/manage/backup/json',
    requireAuth,
    requireManageAccess(undefined, true),
    (req: AuthedRequest, res: Response) => {
      const db = adeptStore.getState();
      const safeSnapshot = {
        ...db,
        paymentGateway: {
          ...db.paymentGateway,
          apiToken: '',
          apiSecret: '',
        },
      };
      recordAudit(req, 'Download JSON Backup', 'Database Backup', 'battles_game.json', 'Exported full JSON snapshot');
      adeptStore.persist();
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="battles-game-backup-${new Date().toISOString().slice(0, 10)}.json"`);
      res.send(JSON.stringify(safeSnapshot, null, 2));
    },
  );

  app.get(
    '/api/manage/backup/sql',
    requireAuth,
    requireManageAccess(undefined, true),
    (req: AuthedRequest, res: Response) => {
      const db = adeptStore.getState();
      const sql = generateMysqlBackupSql(db);
      recordAudit(req, 'Download SQL Backup', 'Database Backup', 'battles_game.sql', 'Exported 27-table SQL dump');
      adeptStore.persist();
      res.setHeader('Content-Type', 'application/sql; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="battles-game-mysql-${new Date().toISOString().slice(0, 10)}.sql"`);
      res.send(sql);
    },
  );

  app.post(
    '/api/manage/backup/restore',
    requireAuth,
    requireManageAccess(undefined, true),
    (req: AuthedRequest, res: Response) => {
      const body = req.body as Record<string, unknown>;
      const snapshot = body.snapshot as Partial<DatabaseState> | undefined;
      if (!snapshot || typeof snapshot !== 'object' || !snapshot.appConfig) {
        res.status(400).json({ error: 'Invalid backup JSON payload. Must contain appConfig.' });
        return;
      }
      // Preserve existing admin accounts & current active session so admin is not locked out mid-restore
      const currentDb = adeptStore.getState();
      const merged: Partial<DatabaseState> = {
        ...snapshot,
        adminAccounts: Array.isArray(snapshot.adminAccounts) && snapshot.adminAccounts.length > 0
          ? snapshot.adminAccounts
          : currentDb.adminAccounts,
        activeSessions: currentDb.activeSessions,
      };
      adeptStore.replaceState(merged);
      recordAudit(req, 'Restore Backup', 'Database Backup', 'JSON Restore', 'Restored database state from JSON backup');
      adeptStore.persist();
      res.json({ ok: true });
    },
  );

  app.post(
    '/api/manage/sync-firebase-users',
    requireAuth,
    requireManageAccess(undefined, true),
    (req: AuthedRequest, res: Response) => {
      const db = adeptStore.getState();
      const body = req.body as Record<string, unknown>;
      const players = Array.isArray(body.players) ? body.players : [];
      if (players.length === 0) {
        res.json({ importedCount: 0, totalUsers: db.users.length });
        return;
      }

      const toFiniteNonNeg = (val: unknown, fallback = 0): number => {
        const n = Number(val);
        return Number.isFinite(n) && n >= 0 ? Math.min(10_000_000, Math.round(n)) : fallback;
      };

      let importedCount = 0;
      const nowIso = new Date().toISOString();

      for (const raw of players.slice(0, 500)) {
        if (!raw || typeof raw !== 'object') continue;
        const item = raw as Record<string, unknown>;
        const rawEmail = typeof item.email === 'string' ? item.email.trim().toLowerCase() : '';
        if (!rawEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail)) continue;

        const baseUsername = (typeof item.username === 'string' ? item.username : rawEmail.split('@')[0] || 'Player')
          .replace(/[^a-zA-Z0-9_]/g, '')
          .slice(0, 18) || 'Player';
        const incomingWallet = toFiniteNonNeg(item.walletBalance, 250);
        const incomingReward = toFiniteNonNeg(item.rewardPoints, 0);
        const incomingMatches = toFiniteNonNeg(item.totalMatches, 0);
        const incomingWins = toFiniteNonNeg(item.totalWins, 0);
        const incomingLosses = toFiniteNonNeg(item.totalLosses, 0);
        const incomingKills = toFiniteNonNeg(item.totalKills, 0);
        const incomingEarnings = toFiniteNonNeg(item.totalEarnings, 0);

        const existing = db.users.find((u) => u.email.toLowerCase() === rawEmail);
        if (existing) {
          if (existing.totalMatches === 0 && incomingMatches > 0) {
            existing.totalMatches = incomingMatches;
            existing.totalWins = incomingWins;
            existing.totalLosses = incomingLosses;
            existing.totalKills = incomingKills;
            existing.totalEarnings = Math.max(existing.totalEarnings, incomingEarnings);
            existing.walletBalance = Math.max(existing.walletBalance, incomingWallet);
            existing.rewardPoints = Math.max(existing.rewardPoints, incomingReward);
          }
          continue;
        }

        let candidateUsername = baseUsername.length >= 3 ? baseUsername : `BG_${baseUsername}`;
        while (db.users.some((u) => u.username.toLowerCase() === candidateUsername.toLowerCase())) {
          candidateUsername = `${baseUsername.slice(0, 12)}${crypto.randomInt(10, 99)}`;
        }

        const { hash, salt } = hashPassword(crypto.randomBytes(24).toString('hex'));
        const newUser: StoredUser = {
          id: `usr-${crypto.randomUUID().slice(0, 8)}`,
          fullName: (typeof item.fullName === 'string' ? item.fullName : candidateUsername).trim().slice(0, 60) || candidateUsername,
          username: candidateUsername,
          email: rawEmail,
          mobile: (typeof item.mobile === 'string' ? item.mobile.replace(/\D/g, '').slice(0, 14) : '') || '0000000000',
          gameName: (typeof item.gameName === 'string' ? item.gameName : 'Free Fire MAX').trim().slice(0, 40) || 'Free Fire MAX',
          gameUid: (typeof item.gameUid === 'string' ? item.gameUid.replace(/[^0-9A-Za-z_-]/g, '').slice(0, 12) : '') || String(crypto.randomInt(10000000, 99999999)),
          avatarId: (typeof item.avatarId === 'string' ? item.avatarId.slice(0, 32) : '') || 'crest-cyan',
          passwordHash: hash,
          passwordSalt: salt,
          registrationDate: nowIso.slice(0, 10),
          totalMatches: incomingMatches,
          totalKills: incomingKills,
          totalEarnings: incomingEarnings,
          totalWins: incomingWins,
          totalLosses: incomingLosses,
          accountStatus: 'Verified',
          role: rawEmail === OWNER_SUPER_ADMIN_EMAIL ? 'super_admin' : 'user',
          walletBalance: incomingWallet,
          rewardPoints: incomingReward,
          referralCode: candidateUsername,
          referredBy: null,
          dailyRewardLastClaimed: null,
          claimedAchievements: [],
          importanceNoticeEnabled: true,
          lastActiveAt: nowIso,
        };

        db.users.push(newUser);
        importedCount += 1;
      }

      if (importedCount > 0) {
        recordAudit(
          req,
          'Sync Firebase Users',
          'Leaderboard',
          `${importedCount} accounts`,
          `Synced ${importedCount} verified Firebase player accounts into leaderboard`,
        );
        adeptStore.persist();
      }

      res.json({ importedCount, totalUsers: db.users.length });
    },
  );

  // Admin: Configure Payment Gateway & API Token
  app.patch(
    '/api/manage/payment-gateway',
    requireAuth,
    requireManageAccess(undefined, true),
    (req: AuthedRequest, res: Response) => {
      const body = req.body as Record<string, unknown>;
      const db = adeptStore.getState();
      const pg = db.paymentGateway;

      if (typeof body.enabled === 'boolean') {
        pg.enabled = body.enabled;
      }
      if (
        body.provider === 'upi_gateway' ||
        body.provider === 'cashfree' ||
        body.provider === 'razorpay' ||
        body.provider === 'custom_webhook'
      ) {
        pg.provider = body.provider;
      }
      if (typeof body.displayName === 'string' && body.displayName.trim().length >= 2) {
        pg.displayName = body.displayName.trim().slice(0, 48);
      }
      if (body.clearApiToken === true) {
        pg.apiToken = '';
      } else if (typeof body.apiToken === 'string' && body.apiToken.trim().length > 0) {
        pg.apiToken = body.apiToken.trim().slice(0, 256);
      }
      if (body.clearApiSecret === true) {
        pg.apiSecret = '';
      } else if (typeof body.apiSecret === 'string' && body.apiSecret.trim().length > 0) {
        pg.apiSecret = body.apiSecret.trim().slice(0, 256);
      }
      if (typeof body.createOrderUrl === 'string') {
        const url = body.createOrderUrl.trim().slice(0, 300);
        if (!isSafeExternalHttpsUrl(url)) {
          res.status(400).json({ error: 'Create-Order URL must be a valid public https:// URL.' });
          return;
        }
        pg.createOrderUrl = url;
      }
      if (typeof body.checkStatusUrl === 'string') {
        const url = body.checkStatusUrl.trim().slice(0, 300);
        if (!isSafeExternalHttpsUrl(url)) {
          res.status(400).json({ error: 'Check-Status URL must be a valid public https:// URL.' });
          return;
        }
        pg.checkStatusUrl = url;
      }
      if (body.minDeposit !== undefined) {
        const minVal = Math.max(10, Math.min(10000, Math.round(Number(body.minDeposit) || 10)));
        pg.minDeposit = minVal;
      }
      if (body.maxDeposit !== undefined) {
        const maxVal = Math.max(pg.minDeposit, Math.min(100000, Math.round(Number(body.maxDeposit) || 50000)));
        pg.maxDeposit = maxVal;
      }
      pg.updatedAt = new Date().toISOString();

      recordAudit(
        req,
        'Update Payment Gateway',
        'App Settings',
        pg.provider,
        `Enabled: ${pg.enabled}, Display: ${pg.displayName}`,
      );
      adeptStore.persist();
      res.json({ paymentGateway: sanitizeAdminPaymentGateway() });
    },
  );

  // Admin: Manually verify or reject a Pending gateway order (Audited)
  app.post(
    '/api/manage/payment-orders/:id/resolve',
    requireAuth,
    requireManageAccess(undefined, true),
    (req: AuthedRequest, res: Response) => {
      const db = adeptStore.getState();
      const order = db.paymentOrders.find((o) => o.id === req.params.id);
      if (!order) {
        res.status(404).json({ error: 'Payment order not found.' });
        return;
      }
      if (order.status !== 'Pending') {
        res.status(400).json({ error: `Order is already ${order.status}.` });
        return;
      }

      const body = req.body as Record<string, unknown>;
      const decision = body.decision === 'approve' ? 'approve' : 'reject';
      const nowIso = new Date().toISOString();
      const tx = db.transactions.find((t) => t.id === order.transactionId);

      if (decision === 'approve') {
        const user = db.users.find((u) => u.id === order.userId);
        if (!user) {
          res.status(404).json({ error: 'Order user not found.' });
          return;
        }
        order.status = 'Completed';
        order.verifiedAt = nowIso;
        order.gatewayTxnId = order.gatewayTxnId || `ADM-${order.id}`;
        order.callbackPayloadNote = `Manually verified by ${req.authActor!.email}`;
        user.walletBalance += order.amount;
        if (tx) {
          tx.status = 'Completed';
          tx.note = order.callbackPayloadNote;
        }
        db.notifications.unshift({
          id: `ntf-${crypto.randomUUID().slice(0, 8)}`,
          userId: user.id,
          category: 'Reward',
          title: 'Deposit Verified',
          message: `₹${order.amount} deposit (Order ${order.id}) verified and credited.`,
          read: false,
          createdAt: nowIso,
        });
      } else {
        order.status = 'Failed';
        order.verifiedAt = nowIso;
        order.callbackPayloadNote = `Rejected by ${req.authActor!.email}`;
        if (tx) {
          tx.status = 'Rejected';
          tx.note = order.callbackPayloadNote;
        }
      }

      recordAudit(
        req,
        decision === 'approve' ? 'Verify Payment Order' : 'Reject Payment Order',
        'Wallet',
        order.id,
        `₹${order.amount} for @${order.username}`,
      );
      adeptStore.persist();
      res.json({ order });
    },
  );
}
