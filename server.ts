import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import type { Request, Response } from 'express';
import {
  adeptStore,
  hashPassword,
  maskGameUid,
  verifyPassword,
  type StoredUser,
} from './server/store.ts';
import {
  clearSessionCookie,
  createSessionAndToken,
  extractBearer,
  getClientIp,
  optionalAuth,
  OWNER_SUPER_ADMIN_EMAIL,
  recordLoginAttempt,
  requireAuth,
  revokeSessionByToken,
  sanitizePublicPaymentGateway,
  sanitizeTournament,
  sanitizeUser,
  setSessionCookie,
  verifyFirebaseIdToken,
  type AuthedRequest,
} from './server/authHelpers.ts';
import {
  initiateGatewayOrder,
  pollOrderStatus,
  processGatewayCallback,
} from './server/paymentGateway.ts';
import { registerAdminRoutes } from './server/adminRoutes.ts';

const PORT = Number(process.env.PORT) || 3000;

function verifyPasscodeConstantTime(provided: string, expected: string): boolean {
  const a = crypto.createHash('sha256').update(provided).digest();
  const b = crypto.createHash('sha256').update(expected).digest();
  return crypto.timingSafeEqual(a, b);
}

function buildLeaderboard(scope: 'Global' | 'Weekly' | 'Monthly') {
  const db = adeptStore.getState();
  const activeUsers = db.users.filter((u) => u.accountStatus !== 'Blocked');

  const combined = activeUsers.map((u) => {
    const scale = scope === 'Weekly' ? 0.5 : scope === 'Monthly' ? 0.8 : 1;
    const displayEarnings = scope === 'Global' ? u.totalEarnings : Math.round(u.totalEarnings * scale);
    return {
      username: u.username,
      gameUid: u.gameUid,
      walletBalance: u.walletBalance,
      points: u.rewardPoints + u.totalWins * 150,
      totalMatches: u.totalMatches,
      totalWins: u.totalWins,
      totalLosses: u.totalLosses,
      totalKills: u.totalKills,
      totalEarnings: displayEarnings,
    };
  });

  combined.sort(
    (a, b) =>
      b.walletBalance - a.walletBalance ||
      b.totalEarnings - a.totalEarnings ||
      b.totalWins - a.totalWins ||
      b.totalKills - a.totalKills ||
      b.totalMatches - a.totalMatches ||
      b.points - a.points,
  );

  return combined.map((entry, idx) => ({
    rank: idx + 1,
    username: entry.username,
    gameUid: maskGameUid(entry.gameUid),
    walletBalance: entry.walletBalance,
    points: entry.points,
    totalMatches: entry.totalMatches,
    totalWins: entry.totalWins,
    totalLosses: entry.totalLosses,
    totalKills: entry.totalKills,
    totalEarnings: entry.totalEarnings,
    winRate: entry.totalMatches > 0 ? Math.round((entry.totalWins / entry.totalMatches) * 100) : 0,
  }));
}

async function startServer(): Promise<void> {
  const app = express();
  app.use(
    express.json({
      limit: '5mb',
      verify: (req, _res, buf) => {
        (req as Request & { rawBodyString?: string }).rawBodyString = buf.toString('utf8');
      },
    }),
  );
  app.use(
    express.urlencoded({
      extended: false,
      limit: '1mb',
      verify: (req, _res, buf) => {
        (req as Request & { rawBodyString?: string }).rawBodyString = buf.toString('utf8');
      },
    }),
  );

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  // Public bootstrap payload (never exposes sensitive fields or room credentials)
  app.get('/api/bootstrap', optionalAuth, (req: AuthedRequest, res: Response) => {
    const db = adeptStore.getState();
    const userId = req.authUser?.id;
    const todayIso = new Date().toISOString().slice(0, 10);

    const activeBanners = db.appConfig.banners
      .filter((b) => {
        if (b.active === false) return false;
        if (b.startDate && b.startDate > todayIso) return false;
        if (b.endDate && b.endDate < todayIso) return false;
        return true;
      })
      .sort((a, b) => (a.order || 0) - (b.order || 0));

    const publishedAnnouncements = db.announcements.filter((a) => a.published !== false);
    const publishedTournaments = db.tournaments.filter((t) => t.published !== false);
    const activeTiles = db.appConfig.gameTiles.filter((g) => g.status !== 'Inactive');

    res.json({
      user: req.authUser ? sanitizeUser(req.authUser) : null,
      announcements: publishedAnnouncements,
      banners: activeBanners,
      appConfig: {
        ...db.appConfig,
        gameTiles: activeTiles,
        banners: activeBanners,
      },
      tournaments: publishedTournaments.map((t) => sanitizeTournament(t, userId)),
      leaderboard: {
        Global: buildLeaderboard('Global'),
        Weekly: buildLeaderboard('Weekly'),
        Monthly: buildLeaderboard('Monthly'),
      },
      adminStatus: {
        envConfigured: Boolean(process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim().length > 0),
        claimed: Boolean(db.adminClaimHash) || db.adminAccounts.length > 0,
      },
      paymentGateway: sanitizePublicPaymentGateway(),
    });
  });

  // Register new player account
  app.post('/api/auth/register', (req: Request, res: Response) => {
    const db = adeptStore.getState();
    if (db.appConfig.maintenanceMode) {
      res.status(503).json({ error: 'Platform is currently in maintenance mode. Try again shortly.' });
      return;
    }
    if (db.appConfig.registrationEnabled === false) {
      res.status(403).json({ error: 'New player registrations are temporarily disabled by Admin.' });
      return;
    }

    const body = req.body as Record<string, unknown>;
    const fullName = typeof body.fullName === 'string' ? body.fullName.trim() : '';
    const username = typeof body.username === 'string' ? body.username.trim() : '';
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const mobile = typeof body.mobile === 'string' ? body.mobile.replace(/^\+\d{1,3}/, '').replace(/\s+/g, '').trim() : '';
    const rawGameUid = typeof body.gameUid === 'string' ? body.gameUid.trim() : '';
    const gameUid = rawGameUid || String(crypto.randomInt(10000000, 99999999));
    const password = typeof body.password === 'string' ? body.password : '';
    const referralInput = typeof body.referralCode === 'string' ? body.referralCode.trim().toUpperCase() : '';

    if (fullName.length < 2 || fullName.length > 60) {
      res.status(400).json({ error: 'Full name must be between 2 and 60 characters.' });
      return;
    }
    if (!/^[a-zA-Z0-9_]{3,20}$/.test(username)) {
      res.status(400).json({ error: 'Username must be 3–20 alphanumeric or underscore characters.' });
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      res.status(400).json({ error: 'Please provide a valid email address.' });
      return;
    }
    if (!/^\d{8,14}$/.test(mobile)) {
      res.status(400).json({ error: 'Mobile number must be 8–14 digits.' });
      return;
    }
    if (rawGameUid && !/^\d{8,12}$/.test(rawGameUid)) {
      res.status(400).json({ error: 'Free Fire UID must be 8–12 digits.' });
      return;
    }
    if (password.length < 6 || password.length > 100) {
      res.status(400).json({ error: 'Password must be at least 6 characters.' });
      return;
    }

    if (db.users.some((u) => u.username.toLowerCase() === username.toLowerCase() || u.email === email)) {
      res.status(409).json({ error: 'Username or email is already registered.' });
      return;
    }

    const { hash, salt } = hashPassword(password);
    const userId = `usr-${crypto.randomUUID().slice(0, 8)}`;
    const nowIso = new Date().toISOString();
    const myRefCode = username;

    let initialBonus = 250;
    let referredByUser: StoredUser | undefined;
    const refBonus = db.referralSettings.enabled ? db.referralSettings.refereeBonus : 0;
    const referrerBonus = db.referralSettings.enabled ? db.referralSettings.referrerBonus : 0;
    if (referralInput && db.referralSettings.enabled) {
      referredByUser = db.users.find(
        (u) =>
          u.username.toUpperCase() === referralInput ||
          u.referralCode.toUpperCase() === referralInput,
      );
      if (referredByUser) {
        initialBonus += refBonus;
      }
    }

    const newUser: StoredUser = {
      id: userId,
      fullName,
      username,
      email,
      mobile,
      gameName: 'Free Fire MAX',
      gameUid,
      avatarId: 'crest-cyan',
      passwordHash: hash,
      passwordSalt: salt,
      registrationDate: nowIso.slice(0, 10),
      totalMatches: 0,
      totalKills: 0,
      totalEarnings: 0,
      totalWins: 0,
      totalLosses: 0,
      accountStatus: 'Verified',
      role: 'user',
      walletBalance: initialBonus,
      rewardPoints: 50,
      referralCode: myRefCode,
      referredBy: referredByUser ? referredByUser.referralCode : null,
      dailyRewardLastClaimed: null,
      claimedAchievements: [],
      importanceNoticeEnabled: true,
      lastActiveAt: nowIso,
    };

    db.users.push(newUser);

    db.transactions.unshift({
      id: `tx-${crypto.randomUUID().slice(0, 8)}`,
      userId,
      type: 'bonus',
      amount: 250,
      direction: 'credit',
      title: 'Welcome Demo Coins Bonus',
      referenceId: 'WELCOME-250',
      status: 'Completed',
      createdAt: nowIso,
    });

    db.notifications.unshift({
      id: `ntf-${crypto.randomUUID().slice(0, 8)}`,
      userId,
      category: 'System',
      title: `Welcome to ${db.appConfig.appName}`,
      message: 'Your verified player profile is active with 250 demo coins.',
      read: false,
      createdAt: nowIso,
    });

    if (referredByUser && referrerBonus > 0) {
      referredByUser.rewardPoints += referrerBonus;
      referredByUser.walletBalance += referrerBonus;
      db.referrals.unshift({
        id: `ref-${crypto.randomUUID().slice(0, 8)}`,
        referrerUserId: referredByUser.id,
        referredUserId: userId,
        referredUsername: username,
        referrerUsername: referredByUser.username,
        bonusAwarded: referrerBonus,
        status: 'Completed',
        createdAt: nowIso,
      });
      db.transactions.unshift({
        id: `tx-${crypto.randomUUID().slice(0, 8)}`,
        userId: referredByUser.id,
        type: 'bonus',
        amount: referrerBonus,
        direction: 'credit',
        title: `Referral Bonus (${username})`,
        referenceId: myRefCode,
        status: 'Completed',
        createdAt: nowIso,
      });
      if (refBonus > 0) {
        db.transactions.unshift({
          id: `tx-${crypto.randomUUID().slice(0, 8)}`,
          userId,
          type: 'bonus',
          amount: refBonus,
          direction: 'credit',
          title: `Referral Sign-Up Bonus (${referredByUser.referralCode})`,
          referenceId: referredByUser.referralCode,
          status: 'Completed',
          createdAt: nowIso,
        });
      }
    }

    const ip = getClientIp(req);
    recordLoginAttempt({
      actorType: 'user',
      actorId: newUser.id,
      email: newUser.email,
      username: newUser.username,
      role: 'user',
      success: true,
      ip,
    });
    const token = createSessionAndToken({
      actorType: 'user',
      actorId: newUser.id,
      email: newUser.email,
      username: newUser.username,
      role: newUser.role,
      ip,
    });
    setSessionCookie(req, res, token);
    adeptStore.persist();
    res.status(201).json({ token, user: sanitizeUser(newUser) });
  });

  // Login existing player
  app.post('/api/auth/login', (req: Request, res: Response) => {
    const db = adeptStore.getState();
    if (db.appConfig.maintenanceMode) {
      res.status(503).json({ error: 'App is currently in maintenance mode.' });
      return;
    }
    if (db.appConfig.loginEnabled === false) {
      res.status(403).json({ error: 'Player logins are temporarily disabled by Admin.' });
      return;
    }

    const body = req.body as Record<string, unknown>;
    const identifier = typeof body.identifier === 'string' ? body.identifier.trim().toLowerCase() : '';
    const normalizedPhone = identifier.replace(/^\+\d{1,3}/, '').replace(/\s+/g, '');
    const password = typeof body.password === 'string' ? body.password : '';

    if (!identifier || !password) {
      res.status(400).json({ error: 'Email, mobile number, or username and password are required.' });
      return;
    }

    const user = db.users.find(
      (u) =>
        u.email.toLowerCase() === identifier ||
        u.username.toLowerCase() === identifier ||
        (normalizedPhone.length >= 8 && u.mobile === normalizedPhone),
    );
    const ip = getClientIp(req);

    if (!user || !verifyPassword(password, user.passwordHash, user.passwordSalt)) {
      recordLoginAttempt({
        actorType: 'user',
        actorId: user?.id || 'unknown',
        email: identifier,
        username: user?.username || identifier,
        role: 'user',
        success: false,
        reason: 'Invalid credentials',
        ip,
      });
      adeptStore.persist();
      res.status(401).json({ error: 'Invalid credentials.' });
      return;
    }

    if (user.accountStatus === 'Restricted' || user.accountStatus === 'Blocked' || user.accountStatus === 'Suspended') {
      res.status(403).json({ error: `This account is currently ${user.accountStatus.toLowerCase()}.` });
      return;
    }

    user.lastActiveAt = new Date().toISOString();
    recordLoginAttempt({
      actorType: 'user',
      actorId: user.id,
      email: user.email,
      username: user.username,
      role: user.role,
      success: true,
      ip,
    });
    const token = createSessionAndToken({
      actorType: 'user',
      actorId: user.id,
      email: user.email,
      username: user.username,
      role: user.role,
      ip,
    });
    setSessionCookie(req, res, token);
    adeptStore.persist();
    res.json({ token, user: sanitizeUser(user) });
  });

  app.post('/api/auth/google', async (req: Request, res: Response) => {
    const db = adeptStore.getState();
    const body = req.body as Record<string, unknown>;
    const idToken = typeof body.idToken === 'string' ? body.idToken.trim() : '';
    if (!idToken) {
      res.status(400).json({ error: 'Firebase ID token is required.' });
      return;
    }

    try {
      const verified = await verifyFirebaseIdToken(idToken);
      const isOwnerEmail = verified.email === OWNER_SUPER_ADMIN_EMAIL;
      if (db.appConfig.maintenanceMode && !isOwnerEmail) {
        res.status(503).json({ error: 'App is currently in maintenance mode.' });
        return;
      }

      let user = db.users.find((u) => u.email.toLowerCase() === verified.email);
      let isNewUser = false;

      if (!user) {
        if (db.appConfig.registrationEnabled === false && !isOwnerEmail) {
          res.status(403).json({ error: 'New registrations are currently closed.' });
          return;
        }
        isNewUser = true;
        const baseName = (verified.name || verified.email.split('@')[0] || 'Player')
          .replace(/[^a-zA-Z0-9_]/g, '')
          .slice(0, 14) || 'Player';
        let candidate = baseName.length >= 3 ? baseName : `BG_${baseName}`;
        while (db.users.some((u) => u.username.toLowerCase() === candidate.toLowerCase())) {
          candidate = `${baseName.slice(0, 12)}${crypto.randomInt(10, 99)}`;
        }
        const { hash, salt } = hashPassword(crypto.randomBytes(24).toString('hex'));
        const userId = `usr-${crypto.randomUUID().slice(0, 8)}`;
        const nowIso = new Date().toISOString();
        const myRefCode = candidate;

        user = {
          id: userId,
          fullName: (verified.name || candidate).slice(0, 60),
          username: candidate,
          email: verified.email,
          mobile: '0000000000',
          gameName: 'Free Fire MAX',
          gameUid: String(crypto.randomInt(10000000, 99999999)),
          avatarId: 'crest-cyan',
          passwordHash: hash,
          passwordSalt: salt,
          registrationDate: nowIso.slice(0, 10),
          totalMatches: 0,
          totalKills: 0,
          totalEarnings: 0,
          totalWins: 0,
          totalLosses: 0,
          accountStatus: 'Verified',
          role: isOwnerEmail ? 'super_admin' : 'user',
          walletBalance: 250,
          rewardPoints: 50,
          referralCode: myRefCode,
          referredBy: null,
          dailyRewardLastClaimed: null,
          claimedAchievements: [],
          importanceNoticeEnabled: true,
          lastActiveAt: nowIso,
        };

        db.users.push(user);
        db.transactions.unshift({
          id: `tx-${crypto.randomUUID().slice(0, 8)}`,
          userId,
          type: 'bonus',
          amount: 250,
          direction: 'credit',
          title: 'Welcome Demo Coins Bonus',
          referenceId: 'WELCOME-250',
          status: 'Completed',
          createdAt: nowIso,
        });
        db.notifications.unshift({
          id: `ntf-${crypto.randomUUID().slice(0, 8)}`,
          userId,
          category: 'System',
          title: `Welcome to ${db.appConfig.appName}`,
          message: 'Your Google account is verified with 250 demo coins.',
          read: false,
          createdAt: nowIso,
        });
      } else if (isOwnerEmail && user.role !== 'super_admin') {
        user.role = 'super_admin';
      }

      if (user.accountStatus === 'Restricted' || user.accountStatus === 'Blocked' || user.accountStatus === 'Suspended') {
        res.status(403).json({ error: `This account is currently ${user.accountStatus.toLowerCase()}.` });
        return;
      }

      const ip = getClientIp(req);
      user.lastActiveAt = new Date().toISOString();
      recordLoginAttempt({
        actorType: isOwnerEmail ? 'admin' : 'user',
        actorId: user.id,
        email: user.email,
        username: user.username,
        role: user.role,
        success: true,
        ip,
      });
      const token = createSessionAndToken({
        actorType: 'user',
        actorId: user.id,
        email: user.email,
        username: user.username,
        role: user.role,
        ip,
      });
      setSessionCookie(req, res, token);
      adeptStore.persist();
      res.json({ token, user: sanitizeUser(user), isNewUser });
    } catch (err) {
      res.status(401).json({
        error: err instanceof Error ? err.message : 'Google authentication failed.',
      });
    }
  });

  // Logout player (revokes session and clears persistent cookie, keeps saved data intact)
  app.post('/api/auth/logout', (req: Request, res: Response) => {
    const token = extractBearer(req);
    revokeSessionByToken(token);
    clearSessionCookie(req, res);
    res.json({ ok: true });
  });

  // First-run Admin Claim or Passcode Verification
  app.post('/api/admin/claim', requireAuth, (req: AuthedRequest, res: Response) => {
    const body = req.body as Record<string, unknown>;
    const passcode = typeof body.passcode === 'string' ? body.passcode : '';
    const requestedRole = body.role === 'staff' ? 'staff' : 'admin';

    if (passcode.length < 6 || passcode.length > 100) {
      res.status(400).json({ error: 'Passcode must be at least 6 characters.' });
      return;
    }

    const db = adeptStore.getState();
    const envPasscode = process.env.ADMIN_PASSCODE?.trim();

    if (envPasscode && envPasscode.length > 0) {
      if (!verifyPasscodeConstantTime(passcode, envPasscode)) {
        res.status(403).json({ error: 'Invalid server passcode.' });
        return;
      }
    } else if (!db.adminClaimHash || !db.adminClaimSalt) {
      const { hash, salt } = hashPassword(passcode);
      db.adminClaimHash = hash;
      db.adminClaimSalt = salt;
    } else {
      if (!verifyPassword(passcode, db.adminClaimHash, db.adminClaimSalt)) {
        res.status(403).json({ error: 'Invalid admin passcode.' });
        return;
      }
    }

    const user = req.authUser!;
    user.role = requestedRole;
    const token = createSessionAndToken({
      actorType: 'user',
      actorId: user.id,
      email: user.email,
      username: user.username,
      role: user.role,
      ip: getClientIp(req),
    });
    setSessionCookie(req, res, token);
    adeptStore.persist();
    res.json({ token, user: sanitizeUser(user) });
  });

  // User dashboard state (transactions, registrations, notifications, tickets, referrals)
  app.get('/api/me/summary', requireAuth, (req: AuthedRequest, res: Response) => {
    const db = adeptStore.getState();
    const user = req.authUser!;
    res.json({
      user: sanitizeUser(user),
      registrations: db.registrations.filter((r) => r.userId === user.id),
      transactions: db.transactions.filter((t) => t.userId === user.id),
      notifications: db.notifications.filter((n) => n.userId === user.id),
      tickets: db.tickets.filter((t) => t.userId === user.id),
      referrals: db.referrals.filter((r) => r.referrerUserId === user.id),
    });
  });

  // Update User Profile
  app.patch('/api/me/profile', requireAuth, (req: AuthedRequest, res: Response) => {
    const body = req.body as Record<string, unknown>;
    const user = req.authUser!;

    const fullName = typeof body.fullName === 'string' ? body.fullName.trim() : user.fullName;
    const mobile = typeof body.mobile === 'string' ? body.mobile.trim() : user.mobile;
    const gameName = typeof body.gameName === 'string' ? body.gameName.trim() : user.gameName;
    const gameUid = typeof body.gameUid === 'string' ? body.gameUid.trim() : user.gameUid;
    const avatarId = typeof body.avatarId === 'string' ? body.avatarId.trim() : user.avatarId;
    const importanceNoticeEnabled =
      typeof body.importanceNoticeEnabled === 'boolean'
        ? body.importanceNoticeEnabled
        : user.importanceNoticeEnabled;

    if (fullName.length < 2 || fullName.length > 60) {
      res.status(400).json({ error: 'Full name must be 2–60 characters.' });
      return;
    }
    if (!/^\d{8,14}$/.test(mobile)) {
      res.status(400).json({ error: 'Mobile number must be 8–14 digits.' });
      return;
    }
    if (!/^\d{8,12}$/.test(gameUid)) {
      res.status(400).json({ error: 'Game UID must be 8–12 digits.' });
      return;
    }

    user.fullName = fullName;
    user.mobile = mobile;
    user.gameName = gameName || 'Free Fire MAX';
    user.gameUid = gameUid;
    user.avatarId = avatarId || 'crest-cyan';
    user.importanceNoticeEnabled = importanceNoticeEnabled;
    adeptStore.persist();

    res.json({ user: sanitizeUser(user) });
  });

  // Change Password
  app.post('/api/me/change-password', requireAuth, (req: AuthedRequest, res: Response) => {
    const body = req.body as Record<string, unknown>;
    const currentPassword = typeof body.currentPassword === 'string' ? body.currentPassword : '';
    const newPassword = typeof body.newPassword === 'string' ? body.newPassword : '';
    const user = req.authUser!;

    if (!verifyPassword(currentPassword, user.passwordHash, user.passwordSalt)) {
      res.status(403).json({ error: 'Current password is incorrect.' });
      return;
    }
    if (newPassword.length < 6 || newPassword.length > 100) {
      res.status(400).json({ error: 'New password must be at least 6 characters.' });
      return;
    }

    const { hash, salt } = hashPassword(newPassword);
    user.passwordHash = hash;
    user.passwordSalt = salt;
    adeptStore.persist();
    res.json({ message: 'Password updated successfully.' });
  });

  // Join Tournament (atomic slot & demo wallet transaction)
  app.post('/api/tournaments/:id/join', requireAuth, (req: AuthedRequest, res: Response) => {
    const db = adeptStore.getState();
    const user = req.authUser!;
    const tournament = db.tournaments.find((t) => t.id === req.params.id);

    if (!tournament) {
      res.status(404).json({ error: 'Tournament not found.' });
      return;
    }
    if (tournament.matchStatus === 'Completed' || tournament.matchStatus === 'Cancelled') {
      res.status(400).json({ error: 'This tournament is no longer accepting entries.' });
      return;
    }
    if (tournament.registrationStatus !== 'Open' || tournament.joinedCount >= tournament.totalSlots) {
      res.status(400).json({ error: 'Tournament slots are full or closed.' });
      return;
    }

    const alreadyJoined = db.registrations.some(
      (r) => r.tournamentId === tournament.id && r.userId === user.id && r.status === 'Confirmed',
    );
    if (alreadyJoined) {
      res.status(409).json({ error: 'You are already registered for this tournament.' });
      return;
    }

    const body = req.body as Record<string, unknown>;
    const playerUsername =
      typeof body.playerUsername === 'string' && body.playerUsername.trim().length >= 2
        ? body.playerUsername.trim()
        : user.username;
    const gameUid =
      typeof body.gameUid === 'string' && /^\d{8,12}$/.test(body.gameUid.trim())
        ? body.gameUid.trim()
        : user.gameUid;
    const teamSlot =
      typeof body.teamSlot === 'number' && Number.isInteger(body.teamSlot) && body.teamSlot >= 1
        ? body.teamSlot
        : undefined;
    const positionSlot =
      typeof body.positionSlot === 'number' && Number.isInteger(body.positionSlot) && body.positionSlot >= 1
        ? body.positionSlot
        : undefined;
    const teamName =
      typeof body.teamName === 'string' && body.teamName.trim().length > 0
        ? body.teamName.trim()
        : teamSlot
          ? `Team ${teamSlot}`
          : tournament.matchType === 'Solo'
            ? 'Solo'
            : `${playerUsername} Squad`;

    if (teamSlot && positionSlot) {
      const slotTaken = tournament.participants.some(
        (p) => p.teamSlot === teamSlot && p.positionSlot === positionSlot,
      );
      if (slotTaken) {
        res.status(409).json({ error: `Team ${teamSlot} Position ${positionSlot} is already occupied.` });
        return;
      }
    }

    const rawMembers = Array.isArray(body.teamMembers) ? body.teamMembers : [];
    const teamMembers = rawMembers
      .filter((m): m is string => typeof m === 'string' && m.trim().length > 0)
      .map((m) => m.trim())
      .slice(0, 4);

    if (user.walletBalance < tournament.entryFee) {
      res.status(400).json({ error: `Insufficient demo coins. Need ${tournament.entryFee} Coins.` });
      return;
    }

    const nowIso = new Date().toISOString();
    user.walletBalance -= tournament.entryFee;
    user.totalMatches += 1;

    tournament.joinedCount += 1;
    if (tournament.joinedCount >= tournament.totalSlots) {
      tournament.registrationStatus = 'Full';
    }
    tournament.participants.push({
      userId: user.id,
      username: playerUsername,
      teamName,
      teamSlot,
      positionSlot,
      gameUidMasked: maskGameUid(gameUid),
      joinedAt: nowIso,
    });

    const regId = `reg-${crypto.randomUUID().slice(0, 8)}`;
    const registration = {
      id: regId,
      tournamentId: tournament.id,
      tournamentName: tournament.name,
      tournamentCode: tournament.code,
      userId: user.id,
      playerUsername,
      gameUid,
      teamName,
      teamSlot,
      positionSlot,
      teamMembers,
      entryFee: tournament.entryFee,
      status: 'Confirmed' as const,
      joinedAt: nowIso,
    };
    db.registrations.unshift(registration);

    if (tournament.entryFee > 0) {
      db.transactions.unshift({
        id: `tx-${crypto.randomUUID().slice(0, 8)}`,
        userId: user.id,
        type: 'entry',
        amount: tournament.entryFee,
        direction: 'debit',
        title: `Entry Fee · ${tournament.name}`,
        referenceId: tournament.code,
        status: 'Completed',
        createdAt: nowIso,
      });
    }

    db.notifications.unshift({
      id: `ntf-${crypto.randomUUID().slice(0, 8)}`,
      userId: user.id,
      category: 'Tournament',
      title: `Joined ${tournament.code}`,
      message: `Your slot in ${tournament.name} (${tournament.matchDate} · ${tournament.matchTime}) is confirmed.`,
      read: false,
      createdAt: nowIso,
    });

    adeptStore.persist();
    res.status(201).json({
      registration,
      tournament: sanitizeTournament(tournament, user.id),
      user: sanitizeUser(user),
    });
  });

  // Leave Tournament before room release with automatic demo points refund
  app.post('/api/tournaments/:id/leave', requireAuth, (req: AuthedRequest, res: Response) => {
    const db = adeptStore.getState();
    const user = req.authUser!;
    const tournament = db.tournaments.find((t) => t.id === req.params.id);

    if (!tournament) {
      res.status(404).json({ error: 'Tournament not found.' });
      return;
    }
    if (tournament.roomRevealed || tournament.matchStatus !== 'Upcoming') {
      res.status(400).json({ error: 'Entries are locked once room credentials are released or match starts.' });
      return;
    }

    const reg = db.registrations.find(
      (r) => r.tournamentId === tournament.id && r.userId === user.id && r.status === 'Confirmed',
    );
    if (!reg) {
      res.status(404).json({ error: 'Active registration not found.' });
      return;
    }

    const nowIso = new Date().toISOString();
    reg.status = 'Refunded';
    tournament.joinedCount = Math.max(0, tournament.joinedCount - 1);
    if (tournament.registrationStatus === 'Full') {
      tournament.registrationStatus = 'Open';
    }
    tournament.participants = tournament.participants.filter((p) => p.userId !== user.id);

    user.walletBalance += reg.entryFee;
    user.totalMatches = Math.max(0, user.totalMatches - 1);

    if (reg.entryFee > 0) {
      db.transactions.unshift({
        id: `tx-${crypto.randomUUID().slice(0, 8)}`,
        userId: user.id,
        type: 'refund',
        amount: reg.entryFee,
        direction: 'credit',
        title: `Entry Refund · ${tournament.name}`,
        referenceId: tournament.code,
        status: 'Completed',
        createdAt: nowIso,
      });
    }

    db.notifications.unshift({
      id: `ntf-${crypto.randomUUID().slice(0, 8)}`,
      userId: user.id,
      category: 'Tournament',
      title: `Refund Issued · ${tournament.code}`,
      message: `${reg.entryFee} AP returned to your wallet after cancelling entry for ${tournament.name}.`,
      read: false,
      createdAt: nowIso,
    });

    adeptStore.persist();
    res.json({
      tournament: sanitizeTournament(tournament, user.id),
      user: sanitizeUser(user),
    });
  });

  // STRICT AUTHORIZED ROOM DETAILS ENDPOINT
  // Only registered participants (when roomRevealed/Ongoing) or Staff/Admin can read Room ID & Password
  app.get('/api/tournaments/:id/room', requireAuth, (req: AuthedRequest, res: Response) => {
    const db = adeptStore.getState();
    const user = req.authUser;
    const tournament = db.tournaments.find((t) => t.id === req.params.id);

    if (!tournament) {
      res.status(404).json({ error: 'Tournament not found.' });
      return;
    }

    const isPrivileged =
      Boolean(req.authActor) ||
      (user ? user.role === 'super_admin' || user.role === 'admin' || user.role === 'staff' : false);
    const isRegistered = user
      ? db.registrations.some(
          (r) => r.tournamentId === tournament.id && r.userId === user.id && r.status === 'Confirmed',
        )
      : false;

    if (!isPrivileged && !isRegistered) {
      res.status(403).json({
        error: 'Access denied. Only registered participants for this tournament can view room credentials.',
      });
      return;
    }

    if (!isPrivileged && !tournament.roomRevealed && tournament.matchStatus === 'Upcoming') {
      res.status(403).json({
        error: 'Room ID and Password are locked until 15 minutes before match start.',
      });
      return;
    }

    res.json({
      tournamentId: tournament.id,
      matchName: tournament.name,
      matchDate: tournament.matchDate,
      matchTime: tournament.matchTime,
      roomId: tournament.roomId,
      roomPassword: tournament.roomPassword,
      matchInstructions: tournament.matchInstructions,
      matchStatus: tournament.matchStatus,
      resultStatus: tournament.resultStatus,
      winnerInfo: tournament.winnerInfo,
      registeredPlayers: tournament.participants.map((p) => ({
        username: p.username,
        teamName: p.teamName,
        gameUidMasked: p.gameUidMasked,
        joinedAt: p.joinedAt,
      })),
    });
  });

  // Wallet: Unverified instant deposit endpoint disabled — requires gateway return verification
  app.post('/api/wallet/deposit', requireAuth, (_req: AuthedRequest, res: Response) => {
    res.status(400).json({
      error: 'Direct unverified deposits are disabled. Initiate payment through the Payment Gateway.',
    });
  });

  // Wallet: Initiate Payment Gateway Deposit (stays Pending until gateway return call verifies payment)
  app.post('/api/wallet/deposit/initiate', requireAuth, async (req: AuthedRequest, res: Response) => {
    const body = req.body as Record<string, unknown>;
    const amount = Number(body.amount);
    const user = req.authUser!;
    const proto =
      (typeof req.headers['x-forwarded-proto'] === 'string'
        ? req.headers['x-forwarded-proto'].split(',')[0].trim()
        : '') || req.protocol;
    const host =
      (typeof req.headers['x-forwarded-host'] === 'string'
        ? req.headers['x-forwarded-host'].split(',')[0].trim()
        : '') ||
      req.headers.host ||
      `localhost:${PORT}`;
    const baseUrl = `${proto}://${host}`;

    try {
      const result = await initiateGatewayOrder({ user, amount, baseUrl });
      res.status(201).json({
        order: result.order,
        transaction: result.transaction,
        user: sanitizeUser(user),
      });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Could not initiate payment gateway order.',
      });
    }
  });

  // Wallet: Poll Order Status (checks gateway server-side if configured; never credits without confirmation)
  app.get('/api/wallet/deposit/status/:orderId', requireAuth, async (req: AuthedRequest, res: Response) => {
    const db = adeptStore.getState();
    const user = req.authUser!;
    const order = db.paymentOrders.find(
      (o) => o.id === req.params.orderId && o.userId === user.id,
    );
    if (!order) {
      res.status(404).json({ error: 'Payment order not found.' });
      return;
    }

    const result = await pollOrderStatus(order, user);
    res.json(result);
  });

  // Wallet: Authoritative Payment Gateway Webhook / Server-to-Server Return Callback
  app.post('/api/wallet/gateway/webhook', async (req: Request, res: Response) => {
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const dataObj =
      body.data && typeof body.data === 'object' ? (body.data as Record<string, unknown>) : undefined;
    const orderNested =
      dataObj?.order && typeof dataObj.order === 'object'
        ? (dataObj.order as Record<string, unknown>)
        : undefined;
    const orderId =
      (typeof body.order_id === 'string' && body.order_id.trim()) ||
      (typeof body.client_txn_id === 'string' && body.client_txn_id.trim()) ||
      (typeof body.orderId === 'string' && body.orderId.trim()) ||
      (typeof dataObj?.order_id === 'string' && dataObj.order_id.trim()) ||
      (typeof orderNested?.order_id === 'string' && orderNested.order_id.trim()) ||
      (typeof req.query.order_id === 'string' && req.query.order_id.trim()) ||
      '';

    if (!orderId) {
      res.status(400).json({ ok: false, error: 'Missing order_id in payment gateway callback.' });
      return;
    }

    const rawBodyString = (req as Request & { rawBodyString?: string }).rawBodyString || JSON.stringify(body);
    const outcome = await processGatewayCallback({
      orderId,
      body,
      rawBodyString,
      headers: req.headers,
    });

    res.status(outcome.statusCode).json({
      ok: outcome.ok,
      message: outcome.message,
      orderStatus: outcome.order?.status || null,
      alreadyProcessed: Boolean(outcome.alreadyProcessed),
    });
  });

  // Wallet: Browser Return Redirect Endpoint from Payment Gateway
  const handleGatewayReturn = async (req: Request, res: Response) => {
    const queryObj = req.query as Record<string, unknown>;
    const bodyObj = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const combined: Record<string, unknown> = { ...queryObj, ...bodyObj };
    const orderId =
      (typeof combined.order_id === 'string' && combined.order_id.trim()) ||
      (typeof combined.client_txn_id === 'string' && combined.client_txn_id.trim()) ||
      (typeof combined.orderId === 'string' && combined.orderId.trim()) ||
      '';

    if (orderId) {
      const rawBodyString = (req as Request & { rawBodyString?: string }).rawBodyString || '';
      await processGatewayCallback({
        orderId,
        body: combined,
        rawBodyString,
        headers: req.headers,
      }).catch(() => undefined);
    }

    const safeRedirect = orderId
      ? `/?view=wallet&payment_order=${encodeURIComponent(orderId)}`
      : '/?view=wallet';
    res.redirect(302, safeRedirect);
  };

  app.get('/api/wallet/gateway/return', handleGatewayReturn);
  app.post('/api/wallet/gateway/return', handleGatewayReturn);

  // Wallet: Winning Withdrawal Request (minimum ₹50)
  app.post('/api/wallet/withdraw', requireAuth, (req: AuthedRequest, res: Response) => {
    const body = req.body as Record<string, unknown>;
    const amount = Number(body.amount);
    const destination = typeof body.destination === 'string' ? body.destination.trim() : '';

    if (!Number.isInteger(amount) || amount < 50 || amount > 50000) {
      res.status(400).json({ error: 'Minimum winning withdrawal amount is ₹50.' });
      return;
    }
    if (destination.length < 4 || destination.length > 60) {
      res.status(400).json({ error: 'Provide a valid payout handle or verification ID.' });
      return;
    }

    const user = req.authUser!;
    if (user.walletBalance < amount) {
      res.status(400).json({ error: 'Insufficient available balance.' });
      return;
    }

    const nowIso = new Date().toISOString();
    user.walletBalance -= amount;

    const tx = {
      id: `tx-${crypto.randomUUID().slice(0, 8)}`,
      userId: user.id,
      type: 'withdrawal' as const,
      amount,
      direction: 'debit' as const,
      title: `Withdrawal Review (${destination})`,
      referenceId: `WDR-${crypto.randomInt(10000, 99999)}`,
      status: 'Pending' as const,
      createdAt: nowIso,
    };

    const db = adeptStore.getState();
    db.transactions.unshift(tx);
    db.notifications.unshift({
      id: `ntf-${crypto.randomUUID().slice(0, 8)}`,
      userId: user.id,
      category: 'System',
      title: 'Withdrawal Request Queued',
      message: `Your ${amount} AP request (${destination}) is pending compliance verification.`,
      read: false,
      createdAt: nowIso,
    });

    adeptStore.persist();
    res.status(201).json({ transaction: tx, user: sanitizeUser(user) });
  });

  // Earn: Claim Daily Login Reward
  app.post('/api/earn/daily-login', requireAuth, (req: AuthedRequest, res: Response) => {
    const user = req.authUser!;
    const today = new Date().toISOString().slice(0, 10);

    if (user.dailyRewardLastClaimed === today) {
      res.status(400).json({ error: 'Daily login bonus already claimed today. Come back tomorrow!' });
      return;
    }

    const nowIso = new Date().toISOString();
    const reward = 25;
    user.dailyRewardLastClaimed = today;
    user.rewardPoints += reward;
    user.walletBalance += reward;

    const db = adeptStore.getState();
    db.transactions.unshift({
      id: `tx-${crypto.randomUUID().slice(0, 8)}`,
      userId: user.id,
      type: 'bonus',
      amount: reward,
      direction: 'credit',
      title: 'Daily Login Check-In Reward',
      referenceId: `DAILY-${today}`,
      status: 'Completed',
      createdAt: nowIso,
    });

    db.notifications.unshift({
      id: `ntf-${crypto.randomUUID().slice(0, 8)}`,
      userId: user.id,
      category: 'Reward',
      title: '+25 AP Daily Reward Claimed',
      message: 'Your daily check-in bonus has been credited to your wallet.',
      read: false,
      createdAt: nowIso,
    });

    adeptStore.persist();
    res.json({ reward, user: sanitizeUser(user) });
  });

  // Earn: Apply Referral Code
  app.post('/api/earn/referral/apply', requireAuth, (req: AuthedRequest, res: Response) => {
    const body = req.body as Record<string, unknown>;
    const code = typeof body.code === 'string' ? body.code.trim().toUpperCase() : '';
    const user = req.authUser!;

    if (!code) {
      res.status(400).json({ error: 'Referral code is required.' });
      return;
    }
    if (user.referredBy) {
      res.status(400).json({ error: 'You have already redeemed a referral code.' });
      return;
    }
    if (code === user.username.toUpperCase() || code === user.referralCode.toUpperCase()) {
      res.status(400).json({ error: 'You cannot use your own referral code.' });
      return;
    }

    const db = adeptStore.getState();
    const referrer = db.users.find(
      (u) => u.username.toUpperCase() === code || u.referralCode.toUpperCase() === code,
    );
    if (!referrer) {
      res.status(404).json({ error: 'Referral code not found.' });
      return;
    }

    const nowIso = new Date().toISOString();
    user.referredBy = referrer.username;
    user.rewardPoints += 50;
    user.walletBalance += 50;

    referrer.rewardPoints += 50;
    referrer.walletBalance += 50;

    db.referrals.unshift({
      id: `ref-${crypto.randomUUID().slice(0, 8)}`,
      referrerUserId: referrer.id,
      referredUserId: user.id,
      referredUsername: user.username,
      bonusAwarded: 50,
      createdAt: nowIso,
    });

    db.transactions.unshift(
      {
        id: `tx-${crypto.randomUUID().slice(0, 8)}`,
        userId: user.id,
        type: 'bonus',
        amount: 50,
        direction: 'credit',
        title: `Referral Redemption (${referrer.referralCode})`,
        referenceId: referrer.referralCode,
        status: 'Completed',
        createdAt: nowIso,
      },
      {
        id: `tx-${crypto.randomUUID().slice(0, 8)}`,
        userId: referrer.id,
        type: 'bonus',
        amount: 50,
        direction: 'credit',
        title: `Referral Bonus (${user.username})`,
        referenceId: referrer.referralCode,
        status: 'Completed',
        createdAt: nowIso,
      },
    );

    adeptStore.persist();
    res.json({ user: sanitizeUser(user) });
  });

  // Earn: Claim Achievement Reward
  app.post('/api/earn/achievement/:key', requireAuth, (req: AuthedRequest, res: Response) => {
    const user = req.authUser!;
    const key = req.params.key;

    const definitions: Record<string, { title: string; reward: number; check: () => boolean }> = {
      first_match: { title: 'First Arena Entry', reward: 30, check: () => user.totalMatches >= 1 },
      three_matches: { title: 'Active Contender (3 Matches)', reward: 60, check: () => user.totalMatches >= 3 },
      first_win: { title: 'First Victory', reward: 100, check: () => user.totalWins >= 1 },
    };

    const def = definitions[key];
    if (!def) {
      res.status(404).json({ error: 'Achievement not found.' });
      return;
    }
    if (user.claimedAchievements.includes(key)) {
      res.status(400).json({ error: 'Achievement already claimed.' });
      return;
    }
    if (!def.check()) {
      res.status(400).json({ error: 'Milestone requirement not yet reached.' });
      return;
    }

    const nowIso = new Date().toISOString();
    user.claimedAchievements.push(key);
    user.rewardPoints += def.reward;
    user.walletBalance += def.reward;

    const db = adeptStore.getState();
    db.transactions.unshift({
      id: `tx-${crypto.randomUUID().slice(0, 8)}`,
      userId: user.id,
      type: 'bonus',
      amount: def.reward,
      direction: 'credit',
      title: `Achievement · ${def.title}`,
      referenceId: `ACH-${key.toUpperCase()}`,
      status: 'Completed',
      createdAt: nowIso,
    });

    adeptStore.persist();
    res.json({ user: sanitizeUser(user) });
  });

  // Notifications: Mark read / mark all read
  app.patch('/api/notifications/:id/read', requireAuth, (req: AuthedRequest, res: Response) => {
    const db = adeptStore.getState();
    const ntf = db.notifications.find((n) => n.id === req.params.id && n.userId === req.authUser!.id);
    if (!ntf) {
      res.status(404).json({ error: 'Notification not found.' });
      return;
    }
    ntf.read = true;
    adeptStore.persist();
    res.json({ notification: ntf });
  });

  app.post('/api/notifications/read-all', requireAuth, (req: AuthedRequest, res: Response) => {
    const db = adeptStore.getState();
    db.notifications.forEach((n) => {
      if (n.userId === req.authUser!.id) {
        n.read = true;
      }
    });
    adeptStore.persist();
    res.json({ ok: true });
  });

  // Customer Support: Create Ticket
  app.post('/api/support/tickets', requireAuth, (req: AuthedRequest, res: Response) => {
    const body = req.body as Record<string, unknown>;
    const category = typeof body.category === 'string' ? body.category.trim() : 'General';
    const subject = typeof body.subject === 'string' ? body.subject.trim() : '';
    const matchCode = typeof body.matchCode === 'string' ? body.matchCode.trim() : '';
    const message = typeof body.message === 'string' ? body.message.trim() : '';

    if (subject.length < 3 || subject.length > 100) {
      res.status(400).json({ error: 'Subject must be 3–100 characters.' });
      return;
    }
    if (message.length < 10 || message.length > 1200) {
      res.status(400).json({ error: 'Please describe your issue in 10–1,200 characters.' });
      return;
    }

    const user = req.authUser!;
    const nowIso = new Date().toISOString();
    const ticket = {
      id: `TKT-${crypto.randomInt(1000, 9999)}`,
      userId: user.id,
      username: user.username,
      category,
      subject,
      matchCode,
      message,
      status: 'Open' as const,
      reply: null,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const db = adeptStore.getState();
    db.tickets.unshift(ticket);
    db.notifications.unshift({
      id: `ntf-${crypto.randomUUID().slice(0, 8)}`,
      userId: user.id,
      category: 'System',
      title: `Support Ticket ${ticket.id} Opened`,
      message: `We received "${subject}". Staff will respond during support hours.`,
      read: false,
      createdAt: nowIso,
    });

    adeptStore.persist();
    res.status(201).json({ ticket });
  });

  // Mount complete Admin + Staff Auth & 21-Section Management API
  registerAdminRoutes(app);

  // Frontend serving (Vite dev middleware in dev, static dist in prod)
  if (process.env.NODE_ENV !== 'production') {
    const { createServer } = await import('vite');
    const vite = await createServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build not found');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Adept Play server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Adept Play server:', err);
  process.exit(1);
});
