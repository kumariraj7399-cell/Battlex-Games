import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import {
  adeptStore,
  type StaffPermission,
  type StaffRoleTitle,
  type StoredAdminAccount,
  type StoredStaffMember,
  type StoredTournament,
  type StoredUser,
  type UserRole,
} from './store.ts';

export const OWNER_SUPER_ADMIN_EMAIL = 'kumariraj7399@gmail.com';

export const ALL_STAFF_PERMISSIONS: StaffPermission[] = [
  'view_only',
  'add_records',
  'edit_records',
  'approve_records',
  'manage_tournaments',
  'manage_matches',
  'manage_results',
  'manage_tickets',
];

const SESSION_SECRET =
  process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16
    ? process.env.SESSION_SECRET
    : crypto.randomBytes(32).toString('hex');

export type ActorKind = 'user' | 'admin_account' | 'staff_account';

export interface TokenPayload {
  sub: string;
  role: UserRole;
  actorType: ActorKind;
  jti: string;
  exp: number;
}

export interface AuthedActor {
  kind: ActorKind;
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

export interface AuthedRequest extends Request {
  authUser?: StoredUser;
  authActor?: AuthedActor;
  authPayload?: TokenPayload;
}

export function getClientIp(req: Request): string {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.trim()) {
    return fwd.split(',')[0].trim().slice(0, 64);
  }
  return (req.socket?.remoteAddress || '127.0.0.1').slice(0, 64);
}

export function createSessionAndToken(params: {
  actorType: ActorKind;
  actorId: string;
  email: string;
  username: string;
  role: UserRole;
  ip: string;
}): string {
  const jti = `ses-${crypto.randomUUID().slice(0, 12)}`;
  const exp = Date.now() + 1000 * 60 * 60 * 24 * 7;
  const nowIso = new Date().toISOString();

  const db = adeptStore.getState();
  db.activeSessions = db.activeSessions
    .filter((s) => s.expiresAt > Date.now())
    .slice(0, 100);
  db.activeSessions.unshift({
    id: jti,
    actorType: params.actorType === 'admin_account' ? 'admin' : params.actorType === 'staff_account' ? 'staff' : 'user',
    actorId: params.actorId,
    email: params.email,
    username: params.username,
    role: params.role,
    ip: params.ip,
    createdAt: nowIso,
    lastSeenAt: nowIso,
    expiresAt: exp,
  });
  adeptStore.persist();

  const payload: TokenPayload = {
    sub: params.actorId,
    role: params.role,
    actorType: params.actorType,
    jti,
    exp,
  };
  const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifyToken(token: string): TokenPayload | null {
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
    if (!parsed.sub || !parsed.exp || parsed.exp < Date.now() || !parsed.jti) {
      return null;
    }
    const db = adeptStore.getState();
    const session = db.activeSessions.find((s) => s.id === parsed.jti);
    if (!session || session.expiresAt < Date.now()) {
      return null;
    }
    session.lastSeenAt = new Date().toISOString();
    return parsed;
  } catch {
    return null;
  }
}

export function parseCookies(req: Request): Record<string, string> {
  const header = req.headers.cookie;
  if (!header) return {};
  const result: Record<string, string> = {};
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) {
      try {
        result[key] = decodeURIComponent(val);
      } catch {
        result[key] = val;
      }
    }
  }
  return result;
}

function isHttpsRequest(req: Request): boolean {
  const proto = req.headers['x-forwarded-proto'];
  if (typeof proto === 'string' && proto.split(',')[0].trim().toLowerCase() === 'https') {
    return true;
  }
  return Boolean(req.secure);
}

export function setSessionCookie(req: Request, res: Response, token: string): void {
  const maxAgeSec = 60 * 60 * 24 * 7;
  const attrs = [
    `bg_session=${encodeURIComponent(token)}`,
    'Path=/',
    `Max-Age=${maxAgeSec}`,
    'HttpOnly',
  ];
  if (isHttpsRequest(req)) {
    attrs.push('SameSite=None', 'Secure', 'Partitioned');
  } else {
    attrs.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', attrs.join('; '));
}

export function clearSessionCookie(req: Request, res: Response): void {
  const attrs = ['bg_session=', 'Path=/', 'Max-Age=0', 'HttpOnly'];
  if (isHttpsRequest(req)) {
    attrs.push('SameSite=None', 'Secure', 'Partitioned');
  } else {
    attrs.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', attrs.join('; '));
}

export function revokeSessionByToken(token: string | null): void {
  if (!token) return;
  const payload = verifyToken(token);
  if (!payload) return;
  const db = adeptStore.getState();
  db.activeSessions = db.activeSessions.filter((s) => s.id !== payload.jti);
  adeptStore.persist();
}

export function extractBearer(req: Request): string | null {
  const header = req.headers.authorization;
  if (header && header.startsWith('Bearer ')) {
    return header.slice(7).trim();
  }
  const cookies = parseCookies(req);
  return cookies.bg_session || null;
}

export function sanitizeUser(user: StoredUser) {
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
    adminNotes: user.adminNotes || '',
    suspendedUntil: user.suspendedUntil || null,
    lastActiveAt: user.lastActiveAt || null,
  };
}

export function sanitizeAdminAccount(adm: StoredAdminAccount) {
  return {
    id: adm.id,
    username: adm.username,
    email: adm.email,
    role: adm.role,
    avatarUrl: adm.avatarUrl,
    twoFactorEnabled: adm.twoFactorEnabled,
    createdAt: adm.createdAt,
    lastLoginAt: adm.lastLoginAt,
  };
}

export function sanitizeStaffMember(st: StoredStaffMember) {
  return {
    id: st.id,
    staffCode: st.staffCode,
    username: st.username,
    email: st.email,
    avatarUrl: st.avatarUrl,
    roleTitle: st.roleTitle,
    permissions: st.permissions,
    status: st.status,
    twoFactorEnabled: st.twoFactorEnabled,
    createdAt: st.createdAt,
    lastLoginAt: st.lastLoginAt,
  };
}

export function sanitizeTournament(t: StoredTournament, userId?: string) {
  const joined = userId
    ? adeptStore
        .getState()
        .registrations.some((r) => r.tournamentId === t.id && r.userId === userId && r.status === 'Confirmed')
    : false;
  return {
    id: t.id,
    code: t.code,
    name: t.name,
    description: t.description || '',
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
    regStartTime: t.regStartTime || '',
    regEndTime: t.regEndTime || '',
    entryRequirements: t.entryRequirements || '',
    registrationStatus: t.registrationStatus,
    matchStatus: t.matchStatus,
    published: t.published !== false,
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
    createdAt: t.createdAt,
  };
}

function resolveActorFromPayload(payload: TokenPayload): { user?: StoredUser; actor?: AuthedActor } | null {
  const db = adeptStore.getState();
  const kind = payload.actorType || 'user';

  if (kind === 'admin_account') {
    const adm = db.adminAccounts.find((a) => a.id === payload.sub);
    if (!adm) return null;
    return {
      actor: {
        kind: 'admin_account',
        id: adm.id,
        email: adm.email,
        username: adm.username,
        role: adm.role,
        permissions: ALL_STAFF_PERMISSIONS,
        avatarUrl: adm.avatarUrl,
        twoFactorEnabled: adm.twoFactorEnabled,
        lastLoginAt: adm.lastLoginAt,
      },
    };
  }

  if (kind === 'staff_account') {
    const st = db.staffMembers.find((s) => s.id === payload.sub);
    if (!st || st.status !== 'Active') return null;
    return {
      actor: {
        kind: 'staff_account',
        id: st.id,
        email: st.email,
        username: st.username,
        role: 'staff',
        roleTitle: st.roleTitle,
        permissions: st.permissions,
        avatarUrl: st.avatarUrl,
        twoFactorEnabled: st.twoFactorEnabled,
        lastLoginAt: st.lastLoginAt,
      },
    };
  }

  const user = db.users.find((u) => u.id === payload.sub);
  if (!user) return null;
  if (user.accountStatus === 'Restricted' || user.accountStatus === 'Blocked' || user.accountStatus === 'Suspended') {
    return null;
  }
  const actor: AuthedActor | undefined =
    user.role === 'super_admin' || user.role === 'admin' || user.role === 'staff'
      ? {
          kind: 'user',
          id: user.id,
          email: user.email,
          username: user.username,
          role: user.role,
          permissions: user.role === 'staff' ? ['view_only', 'manage_tournaments', 'manage_matches', 'manage_tickets'] : ALL_STAFF_PERMISSIONS,
          avatarUrl: '',
          twoFactorEnabled: false,
          lastLoginAt: user.lastActiveAt || null,
        }
      : undefined;
  return { user, actor };
}

export function optionalAuth(req: AuthedRequest, _res: Response, next: NextFunction): void {
  const token = extractBearer(req);
  if (token) {
    const payload = verifyToken(token);
    if (payload) {
      const resolved = resolveActorFromPayload(payload);
      if (resolved) {
        req.authUser = resolved.user;
        req.authActor = resolved.actor;
        req.authPayload = payload;
      }
    }
  }
  next();
}

export function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const headerAuth = req.headers.authorization;
  const usedCookie = !(typeof headerAuth === 'string' && headerAuth.startsWith('Bearer '));
  if (usedCookie && req.method !== 'GET' && req.method !== 'HEAD' && req.method !== 'OPTIONS') {
    const originHeader = typeof req.headers.origin === 'string' ? req.headers.origin : '';
    const requestedWith = typeof req.headers['x-requested-with'] === 'string' ? req.headers['x-requested-with'] : '';
    const expectedHost =
      (typeof req.headers['x-forwarded-host'] === 'string'
        ? req.headers['x-forwarded-host'].split(',')[0].trim()
        : '') ||
      req.headers.host ||
      '';
    let sameOrigin = false;
    if (originHeader && expectedHost) {
      try {
        sameOrigin = new URL(originHeader).host === expectedHost;
      } catch {
        sameOrigin = false;
      }
    }
    if (!sameOrigin && !requestedWith) {
      res.status(403).json({ error: 'Cross-origin cookie request rejected.' });
      return;
    }
  }

  const token = extractBearer(req);
  if (!token) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }
  const payload = verifyToken(token);
  if (!payload) {
    res.status(401).json({ error: 'Session expired or revoked. Please sign in again.' });
    return;
  }
  const resolved = resolveActorFromPayload(payload);
  if (!resolved) {
    res.status(401).json({ error: 'Account unavailable or blocked.' });
    return;
  }
  req.authUser = resolved.user;
  req.authActor = resolved.actor;
  req.authPayload = payload;
  next();
}

export function requireManageAccess(requiredPerm?: StaffPermission, adminOnly = false) {
  return (req: AuthedRequest, res: Response, next: NextFunction): void => {
    const actor = req.authActor;
    if (!actor) {
      res.status(403).json({ error: 'Admin or Staff authorization required.' });
      return;
    }
    const isAdmin = actor.role === 'super_admin' || actor.role === 'admin';
    if (adminOnly && !isAdmin) {
      res.status(403).json({ error: 'This action requires Super Admin or Admin privileges.' });
      return;
    }
    if (!isAdmin && requiredPerm) {
      if (
        actor.permissions.includes('view_only') &&
        req.method !== 'GET' &&
        !actor.permissions.includes(requiredPerm)
      ) {
        res.status(403).json({ error: `Staff permission '${requiredPerm}' is required.` });
        return;
      }
      if (!actor.permissions.includes(requiredPerm)) {
        res.status(403).json({ error: `Staff permission '${requiredPerm}' is required.` });
        return;
      }
    }
    next();
  };
}

export function recordAudit(
  req: AuthedRequest,
  action: string,
  module: string,
  target: string,
  details: string,
): void {
  const db = adeptStore.getState();
  const actor = req.authActor;
  if (!actor) return;
  db.auditLogs.unshift({
    id: `aud-${crypto.randomUUID().slice(0, 8)}`,
    actorType: actor.role === 'super_admin' ? 'super_admin' : actor.role === 'admin' ? 'admin' : 'staff',
    actorId: actor.id,
    actorEmail: actor.email,
    actorUsername: actor.username,
    action,
    module,
    target,
    details,
    createdAt: new Date().toISOString(),
  });
  if (db.auditLogs.length > 500) {
    db.auditLogs = db.auditLogs.slice(0, 500);
  }
}

export function recordLoginAttempt(params: {
  actorType: 'admin' | 'staff' | 'user';
  actorId: string;
  email: string;
  username: string;
  role: string;
  success: boolean;
  reason?: string;
  ip: string;
}): void {
  const db = adeptStore.getState();
  db.loginHistory.unshift({
    id: `lgn-${crypto.randomUUID().slice(0, 8)}`,
    ...params,
    createdAt: new Date().toISOString(),
  });
  if (db.loginHistory.length > 500) {
    db.loginHistory = db.loginHistory.slice(0, 500);
  }
}

export function isSafeAssetUrl(value: string): boolean {
  if (!value) return true;
  if (value.startsWith('/') && !value.startsWith('//')) return true;
  return /^https?:\/\/[^\s"'<>]+$/i.test(value);
}

export function isSafeHexColor(value: string): boolean {
  return /^#[0-9a-fA-F]{6}$/.test(value);
}

export function isSafeExternalHttpsUrl(rawUrl: string): boolean {
  if (!rawUrl) return true;
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    if (
      !host ||
      host === 'localhost' ||
      host === '::1' ||
      host === '0.0.0.0' ||
      host.endsWith('.local') ||
      host.endsWith('.internal') ||
      host.startsWith('127.') ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      host.startsWith('169.254.') ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export function constantTimeEqualString(provided: string, expected: string): boolean {
  if (!provided || !expected) return false;
  const a = crypto.createHash('sha256').update(provided).digest();
  const b = crypto.createHash('sha256').update(expected).digest();
  return crypto.timingSafeEqual(a, b);
}

export function maskSecretToken(token: string): string {
  const clean = token.trim();
  if (!clean) return '';
  if (clean.length <= 4) return '••••';
  return `••••${clean.slice(-4)}`;
}

export function getEffectivePaymentGatewaySecrets() {
  const db = adeptStore.getState();
  const pg = db.paymentGateway;
  const envToken = process.env.PAYMENT_GATEWAY_API_TOKEN?.trim() || '';
  const envSecret = process.env.PAYMENT_GATEWAY_SECRET?.trim() || '';
  return {
    config: pg,
    effectiveToken: envToken || pg.apiToken.trim(),
    effectiveSecret: envSecret || pg.apiSecret.trim(),
    envTokenActive: Boolean(envToken),
  };
}

export function sanitizePublicPaymentGateway() {
  const { config, effectiveToken } = getEffectivePaymentGatewaySecrets();
  return {
    enabled: Boolean(config.enabled),
    configured: Boolean(config.enabled && effectiveToken),
    provider: config.provider,
    displayName: config.displayName || 'UPI Payment Gateway',
    minDeposit: Math.max(10, Number(config.minDeposit) || 10),
    maxDeposit: Math.max(100, Number(config.maxDeposit) || 50000),
  };
}

export function sanitizeAdminPaymentGateway() {
  const { config, effectiveToken, effectiveSecret, envTokenActive } = getEffectivePaymentGatewaySecrets();
  return {
    enabled: Boolean(config.enabled),
    provider: config.provider,
    displayName: config.displayName || 'UPI Payment Gateway',
    hasApiToken: Boolean(effectiveToken),
    apiTokenMasked: maskSecretToken(effectiveToken),
    hasApiSecret: Boolean(effectiveSecret),
    apiSecretMasked: maskSecretToken(effectiveSecret),
    envTokenActive,
    createOrderUrl: config.createOrderUrl || '',
    checkStatusUrl: config.checkStatusUrl || '',
    minDeposit: Math.max(10, Number(config.minDeposit) || 10),
    maxDeposit: Math.max(100, Number(config.maxDeposit) || 50000),
    updatedAt: config.updatedAt,
  };
}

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

export async function verifyFirebaseIdToken(idToken: string): Promise<{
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
