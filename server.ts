import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import {
  adeptStore,
  hashPassword,
  maskGameUid,
  verifyPassword,
  type StoredTournament,
  type StoredUser,
  type UserRole,
} from './server/store.ts';

const PORT = Number(process.env.PORT) || 3000;
const SESSION_SECRET =
  process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16
    ? process.env.SESSION_SECRET
    : crypto.randomBytes(32).toString('hex');

interface TokenPayload {
  sub: string;
  role: UserRole;
  exp: number;
}

interface AuthedRequest extends Request {
  authUser?: StoredUser;
  authPayload?: TokenPayload;
}

function signToken(userId: string, role: UserRole): string {
  const payload: TokenPayload = {
    sub: userId,
    role,
    exp: Date.now() + 1000 * 60 * 60 * 24 * 7,
  };
  const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

function verifyToken(token: string): TokenPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) {
    return null;
  }
  const [encoded, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as TokenPayload;
    if (!parsed.sub || !parsed.exp || parsed.exp < Date.now()) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function sanitizeUser(user: StoredUser) {
  return {
    id: user.id,
    fullName: user.fullName,
    username: user.username,
    email: user.email,
    mobile: user.mobile,
    gameName: user.gameName,
    gameUid: user.gameUid,
    avatarId: user.avatarId,
    registrationDate: user.registrationDate,
    totalMatches: user.totalMatches,
    totalKills: user.totalKills ?? 0,
    totalEarnings: user.totalEarnings ?? 0,
    totalWins: user.totalWins,
    totalLosses: user.totalLosses,
    accountStatus: user.accountStatus,
    role: user.role,
    walletBalance: user.walletBalance,
    rewardPoints: user.rewardPoints,
    referralCode: user.referralCode,
    referredBy: user.referredBy,
    dailyRewardLastClaimed: user.dailyRewardLastClaimed,
    claimedAchievements: user.claimedAchievements,
    importanceNoticeEnabled: user.importanceNoticeEnabled ?? true,
  };
}

function sanitizeTournament(t: StoredTournament, userId?: string) {
  const joined = userId
    ? adeptStore
        .getState()
        .registrations.some((r) => r.tournamentId === t.id && r.userId === userId && r.status === 'Confirmed')
    : false;
  return {
    id: t.id,
    code: t.code,
    name: t.name,
    gameCategory: t.gameCategory,
    gameMode: t.gameMode,
    mapName: t.mapName,
    matchType: t.matchType,
    entryFee: t.entryFee,
    prizePool: t.prizePool,
    perKillReward: t.perKillReward,
    totalSlots: t.totalSlots,
    joinedCount: t.joinedCount,
    matchDate: t.matchDate,
    matchTime: t.matchTime,
    registrationStatus: t.registrationStatus,
    matchStatus: t.matchStatus,
    bannerUrl: t.bannerUrl,
    rules: t.rules,
    prizeDistribution: t.prizeDistribution,
    roomRevealed: t.roomRevealed,
    matchInstructions: t.matchInstructions,
    resultStatus: t.resultStatus,
    winnerInfo: t.winnerInfo,
    participants: t.participants.map((p) => ({
      username: p.username,
      teamName: p.teamName,
      teamSlot: p.teamSlot,
      positionSlot: p.positionSlot,
      gameUidMasked: p.gameUidMasked,
      joinedAt: p.joinedAt,
    })),
    isUserJoined: joined,
  };
}

function extractBearer(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    return null;
  }
  return header.slice(7).trim();
}

function optionalAuth(req: AuthedRequest, _res: Response, next: NextFunction): void {
  const token = extractBearer(req);
  if (token) {
    const payload = verifyToken(token);
    if (payload) {
      const user = adeptStore.getState().users.find((u) => u.id === payload.sub);
      if (user) {
        req.authUser = user;
        req.authPayload = payload;
      }
    }
  }
  next();
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const token = extractBearer(req);
  if (!token) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }
  const payload = verifyToken(token);
  if (!payload) {
    res.status(401).json({ error: 'Session expired or invalid. Please sign in again.' });
    return;
  }
  const user = adeptStore.getState().users.find((u) => u.id === payload.sub);
  if (!user) {
    res.status(401).json({ error: 'Account not found.' });
    return;
  }
  if (user.accountStatus === 'Restricted') {
    res.status(403).json({ error: 'Account is currently restricted by moderation.' });
    return;
  }
  req.authUser = user;
  req.authPayload = payload;
  next();
}

function requireRole(roles: UserRole[]) {
  return (req: AuthedRequest, res: Response, next: NextFunction): void => {
    if (!req.authUser || !roles.includes(req.authUser.role)) {
      res.status(403).json({ error: 'Insufficient permissions for this action.' });
      return;
    }
    next();
  };
}

function verifyPasscodeConstantTime(provided: string, expected: string): boolean {
  const a = crypto.createHash('sha256').update(provided).digest();
  const b = crypto.createHash('sha256').update(expected).digest();
  return crypto.timingSafeEqual(a, b);
}

function buildLeaderboard(scope: 'Global' | 'Weekly' | 'Monthly') {
  const db = adeptStore.getState();
  const combined = [
    ...db.leaderboardSeeds.map((s) => ({
      username: s.username,
      gameUid: s.gameUid,
      points: scope === 'Weekly' ? s.weeklyPoints : scope === 'Monthly' ? s.monthlyPoints : s.globalPoints,
      totalMatches: s.totalMatches,
      totalWins: s.totalWins,
    })),
    ...db.users.map((u) => ({
      username: u.username,
      gameUid: u.gameUid,
      points:
        scope === 'Weekly'
          ? Math.round(u.rewardPoints * 0.4 + u.totalWins * 80)
          : scope === 'Monthly'
            ? Math.round(u.rewardPoints * 0.7 + u.totalWins * 120)
            : u.rewardPoints + u.totalWins * 150,
      totalMatches: u.totalMatches,
      totalWins: u.totalWins,
    })),
  ];

  combined.sort((a, b) => b.points - a.points || b.totalWins - a.totalWins);

  return combined.slice(0, 25).map((entry, idx) => ({
    rank: idx + 1,
    username: entry.username,
    gameUid: maskGameUid(entry.gameUid),
    points: entry.points,
    totalMatches: entry.totalMatches,
    totalWins: entry.totalWins,
    winRate: entry.totalMatches > 0 ? Math.round((entry.totalWins / entry.totalMatches) * 100) : 0,
  }));
}

async function startServer(): Promise<void> {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  // Public bootstrap payload (never exposes sensitive fields or room credentials)
  app.get('/api/bootstrap', optionalAuth, (req: AuthedRequest, res: Response) => {
    const db = adeptStore.getState();
    const userId = req.authUser?.id;

    res.json({
      user: req.authUser ? sanitizeUser(req.authUser) : null,
      announcements: db.announcements,
      banners: db.appConfig.banners,
      appConfig: db.appConfig,
      tournaments: db.tournaments.map((t) => sanitizeTournament(t, userId)),
      leaderboard: {
        Global: buildLeaderboard('Global'),
        Weekly: buildLeaderboard('Weekly'),
        Monthly: buildLeaderboard('Monthly'),
      },
      adminStatus: {
        envConfigured: Boolean(process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim().length > 0),
        claimed: Boolean(db.adminClaimHash),
      },
    });
  });

  // Register new player account
  app.post('/api/auth/register', (req: Request, res: Response) => {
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

    const db = adeptStore.getState();
    if (db.users.some((u) => u.username.toLowerCase() === username.toLowerCase() || u.email === email)) {
      res.status(409).json({ error: 'Username or email is already registered.' });
      return;
    }

    const { hash, salt } = hashPassword(password);
    const userId = `usr-${crypto.randomUUID().slice(0, 8)}`;
    const nowIso = new Date().toISOString();
    const myRefCode = `BG${username.slice(0, 4).toUpperCase()}${crypto.randomInt(100, 999)}`;

    let initialBonus = 250;
    let referredByUser: StoredUser | undefined;
    if (referralInput) {
      referredByUser = db.users.find((u) => u.referralCode === referralInput);
      if (referredByUser) {
        initialBonus += 50;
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
      title: 'Welcome to Battles Game',
      message: 'Your verified player profile is active with 250 demo coins.',
      read: false,
      createdAt: nowIso,
    });

    if (referredByUser) {
      referredByUser.rewardPoints += 50;
      referredByUser.walletBalance += 50;
      db.referrals.unshift({
        id: `ref-${crypto.randomUUID().slice(0, 8)}`,
        referrerUserId: referredByUser.id,
        referredUserId: userId,
        referredUsername: username,
        bonusAwarded: 50,
        createdAt: nowIso,
      });
      db.transactions.unshift({
        id: `tx-${crypto.randomUUID().slice(0, 8)}`,
        userId: referredByUser.id,
        type: 'bonus',
        amount: 50,
        direction: 'credit',
        title: `Referral Bonus (${username})`,
        referenceId: myRefCode,
        status: 'Completed',
        createdAt: nowIso,
      });
      db.transactions.unshift({
        id: `tx-${crypto.randomUUID().slice(0, 8)}`,
        userId,
        type: 'bonus',
        amount: 50,
        direction: 'credit',
        title: `Referral Sign-Up Bonus (${referredByUser.referralCode})`,
        referenceId: referredByUser.referralCode,
        status: 'Completed',
        createdAt: nowIso,
      });
    }

    adeptStore.persist();
    const token = signToken(newUser.id, newUser.role);
    res.status(201).json({ token, user: sanitizeUser(newUser) });
  });

  // Login existing player
  app.post('/api/auth/login', (req: Request, res: Response) => {
    const body = req.body as Record<string, unknown>;
    const identifier = typeof body.identifier === 'string' ? body.identifier.trim().toLowerCase() : '';
    const normalizedPhone = identifier.replace(/^\+\d{1,3}/, '').replace(/\s+/g, '');
    const password = typeof body.password === 'string' ? body.password : '';

    if (!identifier || !password) {
      res.status(400).json({ error: 'Email, mobile number, or username and password are required.' });
      return;
    }

    const db = adeptStore.getState();
    const user = db.users.find(
      (u) =>
        u.email.toLowerCase() === identifier ||
        u.username.toLowerCase() === identifier ||
        (normalizedPhone.length >= 8 && u.mobile === normalizedPhone),
    );

    if (!user || !verifyPassword(password, user.passwordHash, user.passwordSalt)) {
      res.status(401).json({ error: 'Invalid credentials.' });
      return;
    }

    if (user.accountStatus === 'Restricted') {
      res.status(403).json({ error: 'This account has been restricted.' });
      return;
    }

    const token = signToken(user.id, user.role);
    res.json({ token, user: sanitizeUser(user) });
  });

  // Cryptographic Firebase Google ID Token verification (no firebase-admin required)
  let cachedGoogleCerts: { certs: Record<string, string>; expiresAt: number } | null = null;
  async function getFirebasePublicCerts(): Promise<Record<string, string>> {
    if (cachedGoogleCerts && Date.now() < cachedGoogleCerts.expiresAt) {
      return cachedGoogleCerts.certs;
    }
    const certRes = await fetch(
      'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com',
    );
    if (!certRes.ok) {
      throw new Error('Unable to fetch Firebase verification certificates.');
    }
    const cacheControl = certRes.headers.get('cache-control') || '';
    const maxAgeMatch = /max-age=(\d+)/i.exec(cacheControl);
    const maxAgeMs = maxAgeMatch ? Number(maxAgeMatch[1]) * 1000 : 3600 * 1000;
    const certs = (await certRes.json()) as Record<string, string>;
    cachedGoogleCerts = { certs, expiresAt: Date.now() + maxAgeMs };
    return certs;
  }

  async function verifyFirebaseIdToken(idToken: string): Promise<{
    sub: string;
    email: string;
    email_verified: boolean;
    name?: string;
  }> {
    const parts = idToken.split('.');
    if (parts.length !== 3) {
      throw new Error('Malformed Firebase ID token.');
    }
    const [headerB64, payloadB64, sigB64] = parts;
    const header = JSON.parse(Buffer.from(headerB64, 'base64url').toString('utf8')) as {
      alg?: string;
      kid?: string;
    };
    const payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as {
      aud?: string;
      iss?: string;
      sub?: string;
      exp?: number;
      iat?: number;
      email?: string;
      email_verified?: boolean;
      name?: string;
    };

    if (header.alg !== 'RS256' || !header.kid) {
      throw new Error('Unsupported Firebase token signature.');
    }
    const projectId = 'battle-games-1b6f6';
    const nowSec = Math.floor(Date.now() / 1000);
    if (
      payload.aud !== projectId ||
      payload.iss !== `https://securetoken.google.com/${projectId}` ||
      !payload.sub ||
      typeof payload.exp !== 'number' ||
      payload.exp <= nowSec
    ) {
      throw new Error('Firebase token validation failed.');
    }
    if (!payload.email || payload.email_verified !== true) {
      throw new Error('Verified Google email is required.');
    }

    const certs = await getFirebasePublicCerts();
    const pem = certs[header.kid];
    if (!pem) {
      throw new Error('Firebase signing key not found.');
    }
    const verifier = crypto.createVerify('RSA-SHA256');
    verifier.update(`${headerB64}.${payloadB64}`);
    verifier.end();
    const valid = verifier.verify(pem, Buffer.from(sigB64, 'base64url'));
    if (!valid) {
      throw new Error('Invalid Firebase ID token signature.');
    }

    return {
      sub: payload.sub,
      email: payload.email.toLowerCase(),
      email_verified: true,
      name: payload.name,
    };
  }

  app.post('/api/auth/google', async (req: Request, res: Response) => {
    const body = req.body as Record<string, unknown>;
    const idToken = typeof body.idToken === 'string' ? body.idToken.trim() : '';
    if (!idToken) {
      res.status(400).json({ error: 'Firebase ID token is required.' });
      return;
    }

    try {
      const verified = await verifyFirebaseIdToken(idToken);
      const db = adeptStore.getState();
      const isOwnerEmail = verified.email === 'kumariraj7399@gmail.com';
      let user = db.users.find((u) => u.email.toLowerCase() === verified.email);
      let isNewUser = false;

      if (!user) {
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
        const myRefCode = `BG${candidate.slice(0, 4).toUpperCase()}${crypto.randomInt(100, 999)}`;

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
          role: isOwnerEmail ? 'admin' : 'user',
          walletBalance: 250,
          rewardPoints: 50,
          referralCode: myRefCode,
          referredBy: null,
          dailyRewardLastClaimed: null,
          claimedAchievements: [],
          importanceNoticeEnabled: true,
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
          title: 'Welcome to Battles Game',
          message: 'Your Google account is verified with 250 demo coins.',
          read: false,
          createdAt: nowIso,
        });
        adeptStore.persist();
      } else if (isOwnerEmail && user.role !== 'admin') {
        user.role = 'admin';
        adeptStore.persist();
      }

      if (user.accountStatus === 'Restricted') {
        res.status(403).json({ error: 'This account has been restricted.' });
        return;
      }

      const token = signToken(user.id, user.role);
      res.json({ token, user: sanitizeUser(user), isNewUser });
    } catch (err) {
      res.status(401).json({
        error: err instanceof Error ? err.message : 'Google authentication failed.',
      });
    }
  });

  // First-run Admin Claim or Passcode Verification (per security guidelines)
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
      // First-run atomic bootstrap claim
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
    adeptStore.persist();

    const token = signToken(user.id, user.role);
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
    const user = req.authUser!;
    const tournament = db.tournaments.find((t) => t.id === req.params.id);

    if (!tournament) {
      res.status(404).json({ error: 'Tournament not found.' });
      return;
    }

    const isPrivileged = user.role === 'admin' || user.role === 'staff';
    const isRegistered = db.registrations.some(
      (r) => r.tournamentId === tournament.id && r.userId === user.id && r.status === 'Confirmed',
    );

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

  // Wallet: Deposit (minimum ₹10)
  app.post('/api/wallet/deposit', requireAuth, (req: AuthedRequest, res: Response) => {
    const body = req.body as Record<string, unknown>;
    const amount = Number(body.amount);
    if (!Number.isInteger(amount) || amount < 10 || amount > 50000) {
      res.status(400).json({ error: 'Minimum deposit is ₹10 (max ₹50,000).' });
      return;
    }

    const user = req.authUser!;
    const nowIso = new Date().toISOString();
    user.walletBalance += amount;

    const tx = {
      id: `tx-${crypto.randomUUID().slice(0, 8)}`,
      userId: user.id,
      type: 'deposit' as const,
      amount,
      direction: 'credit' as const,
      title: 'Wallet Deposit',
      referenceId: `DEP-${crypto.randomInt(10000, 99999)}`,
      status: 'Completed' as const,
      createdAt: nowIso,
    };

    const db = adeptStore.getState();
    db.transactions.unshift(tx);
    db.notifications.unshift({
      id: `ntf-${crypto.randomUUID().slice(0, 8)}`,
      userId: user.id,
      category: 'Reward',
      title: 'Deposit Credited',
      message: `₹${amount} added to your tournament wallet.`,
      read: false,
      createdAt: nowIso,
    });

    adeptStore.persist();
    res.status(201).json({ transaction: tx, user: sanitizeUser(user) });
  });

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
    if (code === user.referralCode) {
      res.status(400).json({ error: 'You cannot use your own referral code.' });
      return;
    }

    const db = adeptStore.getState();
    const referrer = db.users.find((u) => u.referralCode === code);
    if (!referrer) {
      res.status(404).json({ error: 'Referral code not found.' });
      return;
    }

    const nowIso = new Date().toISOString();
    user.referredBy = referrer.referralCode;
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

  // =========================================================================
  // ROLE-BASED STAFF & ADMIN PANEL ROUTES
  // =========================================================================
  app.get(
    '/api/manage/overview',
    requireAuth,
    requireRole(['admin', 'staff']),
    (_req: AuthedRequest, res: Response) => {
      const db = adeptStore.getState();
      res.json({
        tournaments: db.tournaments,
        tickets: db.tickets,
        pendingWithdrawals: db.transactions.filter((t) => t.type === 'withdrawal' && t.status === 'Pending'),
        users: db.users.map(sanitizeUser),
      });
    },
  );

  const isSafeAssetUrl = (value: string): boolean => {
    if (!value) return true;
    if (value.startsWith('/') && !value.startsWith('//')) return true;
    return /^https?:\/\/[^\s"'<>]+$/i.test(value);
  };

  const isSafeHexColor = (value: string): boolean => /^#[0-9a-fA-F]{6}$/.test(value);

  app.post(
    '/api/manage/tournaments',
    requireAuth,
    requireRole(['admin', 'staff']),
    (req: AuthedRequest, res: Response) => {
      const body = req.body as Record<string, unknown>;
      const name = typeof body.name === 'string' ? body.name.trim() : '';
      const gameCategory = typeof body.gameCategory === 'string' ? body.gameCategory.trim() : 'BR FULL MAP';
      const gameMode = typeof body.gameMode === 'string' ? body.gameMode.trim() : gameCategory;
      const mapName = typeof body.mapName === 'string' ? body.mapName.trim() : 'Bermuda';
      const matchType =
        body.matchType === 'Duo' || body.matchType === 'Squad' ? body.matchType : 'Solo';
      const entryFee = Math.max(0, Math.min(5000, Number(body.entryFee) || 0));
      const prizePool = Math.max(0, Math.min(100000, Number(body.prizePool) || 500));
      const perKillReward = Math.max(0, Math.min(5000, Number(body.perKillReward) || 10));
      const totalSlots = Math.max(2, Math.min(100, Number(body.totalSlots) || 48));
      const matchDate = typeof body.matchDate === 'string' ? body.matchDate.trim() : '2026-11-30';
      const matchTime = typeof body.matchTime === 'string' ? body.matchTime.trim() : '20:00 IST';
      const roomId = typeof body.roomId === 'string' && body.roomId.trim() ? body.roomId.trim() : String(crypto.randomInt(10000000, 99999999));
      const roomPassword = typeof body.roomPassword === 'string' && body.roomPassword.trim() ? body.roomPassword.trim() : `BG${crypto.randomInt(100, 999)}`;
      const rawBannerUrl = typeof body.bannerUrl === 'string' ? body.bannerUrl.trim() : '';

      if (name.length < 4 || name.length > 80) {
        res.status(400).json({ error: 'Tournament name must be 4–80 characters.' });
        return;
      }
      if (!isSafeAssetUrl(rawBannerUrl)) {
        res.status(400).json({ error: 'Banner URL must start with https://, http://, or /.' });
        return;
      }

      const db = adeptStore.getState();
      const newTrn: StoredTournament = {
        id: `trn-${crypto.randomUUID().slice(0, 6)}`,
        code: `BG-${crypto.randomInt(1100, 9999)}`,
        name,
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
        registrationStatus: 'Open',
        matchStatus: 'Upcoming',
        bannerUrl: rawBannerUrl || '/src/assets/images/banner_tournament_promo_1795758301675.jpg',
        rules: [
          'Free Fire MAX mobile devices only; zero emulator or hack files tolerance.',
          'Join custom room 10 minutes prior to launch.',
        ],
        prizeDistribution: [
          { rank: '1st Place', reward: `₹${Math.round(prizePool * 0.6)}` },
          { rank: '2nd Place', reward: `₹${Math.round(prizePool * 0.4)}` },
        ],
        roomId,
        roomPassword,
        roomRevealed: false,
        matchInstructions: 'Wait in assigned slot for match staff countdown.',
        resultStatus: 'Pending',
        winnerInfo: null,
        participants: [],
      };

      db.tournaments.unshift(newTrn);
      adeptStore.persist();
      res.status(201).json({ tournament: newTrn });
    },
  );

  app.delete(
    '/api/manage/tournaments/:id',
    requireAuth,
    requireRole(['admin', 'staff']),
    (req: AuthedRequest, res: Response) => {
      const db = adeptStore.getState();
      const idx = db.tournaments.findIndex((t) => t.id === req.params.id);
      if (idx === -1) {
        res.status(404).json({ error: 'Tournament not found.' });
        return;
      }
      db.tournaments.splice(idx, 1);
      adeptStore.persist();
      res.json({ ok: true });
    },
  );

  app.patch(
    '/api/manage/interior',
    requireAuth,
    requireRole(['admin']),
    (req: AuthedRequest, res: Response) => {
      const body = req.body as Record<string, unknown>;
      const db = adeptStore.getState();
      const cfg = db.appConfig;

      if (typeof body.appName === 'string' && body.appName.trim().length >= 2) {
        cfg.appName = body.appName.trim().slice(0, 48);
      }
      if (typeof body.appLogoUrl === 'string') {
        const url = body.appLogoUrl.trim().slice(0, 400);
        if (!isSafeAssetUrl(url)) {
          res.status(400).json({ error: 'Invalid App Logo URL.' });
          return;
        }
        cfg.appLogoUrl = url;
      }
      if (typeof body.homeBgColor === 'string' && isSafeHexColor(body.homeBgColor.trim())) {
        cfg.homeBgColor = body.homeBgColor.trim();
      }
      if (typeof body.loginBgColor === 'string' && isSafeHexColor(body.loginBgColor.trim())) {
        cfg.loginBgColor = body.loginBgColor.trim();
      }
      if (typeof body.loginAccentColor === 'string' && isSafeHexColor(body.loginAccentColor.trim())) {
        cfg.loginAccentColor = body.loginAccentColor.trim();
      }
      if (typeof body.loginHeadingLine1 === 'string' && body.loginHeadingLine1.trim().length >= 1) {
        cfg.loginHeadingLine1 = body.loginHeadingLine1.trim().slice(0, 48);
      }
      if (typeof body.loginHeadingLine2 === 'string' && body.loginHeadingLine2.trim().length >= 1) {
        cfg.loginHeadingLine2 = body.loginHeadingLine2.trim().slice(0, 48);
      }
      if (typeof body.loginLogoUrl === 'string') {
        const url = body.loginLogoUrl.trim().slice(0, 400);
        if (!isSafeAssetUrl(url)) {
          res.status(400).json({ error: 'Invalid Login Logo URL.' });
          return;
        }
        cfg.loginLogoUrl = url;
      }

      if (Array.isArray(body.banners)) {
        const sanitizedBanners = [];
        for (const item of body.banners.slice(0, 10)) {
          if (!item || typeof item !== 'object') continue;
          const b = item as Record<string, unknown>;
          const img = typeof b.imageUrl === 'string' ? b.imageUrl.trim().slice(0, 400) : '';
          if (!img || !isSafeAssetUrl(img)) {
            res.status(400).json({ error: 'Each banner must have a valid image URL.' });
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
            ...(typeof b.targetTournamentId === 'string' && b.targetTournamentId.trim()
              ? { targetTournamentId: b.targetTournamentId.trim() }
              : {}),
          });
        }
        cfg.banners = sanitizedBanners;
      }

      if (Array.isArray(body.gameTiles)) {
        const sanitizedTiles = [];
        for (const item of body.gameTiles.slice(0, 24)) {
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
          });
        }
        if (sanitizedTiles.length > 0) {
          cfg.gameTiles = sanitizedTiles;
        }
      }

      adeptStore.persist();
      res.json({ appConfig: cfg });
    },
  );

  app.patch(
    '/api/manage/tournaments/:id',
    requireAuth,
    requireRole(['admin', 'staff']),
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

      if (typeof body.roomId === 'string' && body.roomId.trim()) {
        tournament.roomId = body.roomId.trim();
      }
      if (typeof body.roomPassword === 'string' && body.roomPassword.trim()) {
        tournament.roomPassword = body.roomPassword.trim();
      }
      if (typeof body.roomRevealed === 'boolean') {
        tournament.roomRevealed = body.roomRevealed;
      }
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

      // Notify registered participants when room credentials are published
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

      adeptStore.persist();
      res.json({ tournament });
    },
  );

  app.post(
    '/api/manage/announcements',
    requireAuth,
    requireRole(['admin', 'staff']),
    (req: AuthedRequest, res: Response) => {
      const body = req.body as Record<string, unknown>;
      const title = typeof body.title === 'string' ? body.title.trim() : '';
      const message = typeof body.message === 'string' ? body.message.trim() : '';
      const category: 'Running' | 'Rules' | 'Notice' | 'Admin' | 'Update' =
        body.category === 'Rules' ||
        body.category === 'Notice' ||
        body.category === 'Admin' ||
        body.category === 'Update'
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
        createdAt: new Date().toISOString(),
      };
      db.announcements.unshift(item);
      adeptStore.persist();
      res.status(201).json({ announcement: item });
    },
  );

  app.patch(
    '/api/manage/tickets/:id',
    requireAuth,
    requireRole(['admin', 'staff']),
    (req: AuthedRequest, res: Response) => {
      const db = adeptStore.getState();
      const ticket = db.tickets.find((t) => t.id === req.params.id);
      if (!ticket) {
        res.status(404).json({ error: 'Ticket not found.' });
        return;
      }

      const body = req.body as Record<string, unknown>;
      if (body.status === 'Open' || body.status === 'In Review' || body.status === 'Resolved') {
        ticket.status = body.status;
      }
      if (typeof body.reply === 'string') {
        ticket.reply = body.reply.trim() || null;
      }
      ticket.updatedAt = new Date().toISOString();
      adeptStore.persist();
      res.json({ ticket });
    },
  );

  // Admin-only: Approve or reject pending withdrawal & assign staff role
  app.patch(
    '/api/manage/withdrawals/:id',
    requireAuth,
    requireRole(['admin']),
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

      adeptStore.persist();
      res.json({ transaction: tx });
    },
  );

  app.patch(
    '/api/manage/users/:id/role',
    requireAuth,
    requireRole(['admin']),
    (req: AuthedRequest, res: Response) => {
      const db = adeptStore.getState();
      const target = db.users.find((u) => u.id === req.params.id);
      if (!target) {
        res.status(404).json({ error: 'User not found.' });
        return;
      }
      const body = req.body as Record<string, unknown>;
      if (body.role === 'user' || body.role === 'staff' || body.role === 'admin') {
        target.role = body.role;
      }
      adeptStore.persist();
      res.json({ user: sanitizeUser(target) });
    },
  );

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
