import { initializeApp } from 'firebase/app';
import { getAnalytics, isSupported as isAnalyticsSupported } from 'firebase/analytics';
import {
  GoogleAuthProvider,
  getAuth,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User as FirebaseUser,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  getDocFromServer,
  getFirestore,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';
import type {
  AppInteriorConfig,
  NotificationItem,
  RegistrationRecord,
  SupportTicket,
  UserProfile,
  WalletTransaction,
} from './types';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

if (typeof window !== 'undefined' && firebaseConfig.measurementId) {
  isAnalyticsSupported()
    .then((supported) => {
      if (supported) {
        getAnalytics(app);
      }
    })
    .catch(() => {
      // Analytics is optional in restricted iframe environments
    });
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

void testConnection();

export function subscribeFirebaseAuth(
  callback: (user: FirebaseUser | null) => void,
): Unsubscribe {
  return onAuthStateChanged(auth, callback);
}

export async function signInWithGooglePopup(): Promise<FirebaseUser> {
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
}

export async function signOutFirebase(): Promise<void> {
  if (auth.currentUser) {
    await signOut(auth);
  }
}

// --- Blueprint-Synchronized Sanitization Helpers ---
const SAFE_ID_RE = /^[a-zA-Z0-9_-]+$/;
const SAFE_USERNAME_RE = /^[a-zA-Z0-9_.\- ]+$/;
const SAFE_GAME_UID_RE = /^[0-9A-Za-z_-]+$/;
const SAFE_REFERRAL_RE = /^[A-Z0-9_-]+$/;

function sanitizeSafeId(value: string, maxLen = 128, fallback = 'item'): string {
  const cleaned = value.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, maxLen);
  return SAFE_ID_RE.test(cleaned) && cleaned.length >= 1 ? cleaned : fallback;
}

function sanitizeUsername(value: string): string {
  const cleaned = value.replace(/[^a-zA-Z0-9_.\- ]/g, '').trim().slice(0, 32);
  if (cleaned.length >= 2 && SAFE_USERNAME_RE.test(cleaned)) {
    return cleaned;
  }
  return 'Player';
}

function sanitizeGameUid(value: string): string {
  const cleaned = value.replace(/[^0-9A-Za-z_-]/g, '').slice(0, 24);
  if (cleaned.length >= 4 && SAFE_GAME_UID_RE.test(cleaned)) {
    return cleaned;
  }
  return '00000000';
}

function sanitizeReferral(value: string): string {
  const cleaned = value.toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 24);
  if (cleaned.length >= 4 && SAFE_REFERRAL_RE.test(cleaned)) {
    return cleaned;
  }
  return 'BG1000';
}

export async function ensureFirebasePlayerDocs(
  firebaseUser: FirebaseUser,
  profile: UserProfile,
): Promise<void> {
  if (!firebaseUser.emailVerified) return;
  const uid = sanitizeSafeId(firebaseUser.uid, 128);
  const publicRef = doc(db, 'users', uid);
  const privateRef = doc(db, 'users', uid, 'private', 'info');

  try {
    const existingPublic = await getDoc(publicRef);
    const existingPrivate = await getDoc(privateRef);

    const safeUsername = sanitizeUsername(profile.username || firebaseUser.displayName || 'Player');
    const safeAvatarId = sanitizeSafeId(profile.avatarId || 'crest-cyan', 32, 'crest-cyan');
    const safeGameName = (profile.gameName || 'Free Fire MAX').trim().slice(0, 40) || 'Free Fire MAX';
    const safeGameUid = sanitizeGameUid(profile.gameUid || '10000001');
    const safeFullName = (profile.fullName || firebaseUser.displayName || safeUsername).trim().slice(0, 60) || 'Player';
    const safeEmail = (profile.email || firebaseUser.email || 'player@battlesgame.app').trim().slice(0, 120);
    const safeMobile = (profile.mobile || '').trim().slice(0, 20);
    const safeReferral = sanitizeReferral(profile.referralCode || `BG${uid.slice(0, 6)}`);

    if (!existingPublic.exists() || !existingPrivate.exists()) {
      const batch = writeBatch(db);
      if (!existingPublic.exists()) {
        batch.set(publicRef, {
          uid,
          username: safeUsername,
          avatarId: safeAvatarId,
          gameName: safeGameName,
          gameUid: safeGameUid,
          totalMatches: 0,
          totalWins: 0,
          totalLosses: 0,
          totalKills: 0,
          totalEarnings: 0,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      if (!existingPrivate.exists()) {
        batch.set(privateRef, {
          uid,
          fullName: safeFullName,
          email: safeEmail,
          mobile: safeMobile,
          walletBalance: 250,
          rewardPoints: 0,
          referralCode: safeReferral,
          importanceNoticeEnabled: Boolean(profile.importanceNoticeEnabled ?? true),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
      return;
    }

    await updateDoc(publicRef, {
      username: safeUsername,
      avatarId: safeAvatarId,
      gameName: safeGameName,
      gameUid: safeGameUid,
      updatedAt: serverTimestamp(),
    });
    await updateDoc(privateRef, {
      fullName: safeFullName,
      mobile: safeMobile,
      importanceNoticeEnabled: Boolean(profile.importanceNoticeEnabled ?? true),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}`);
  }
}

export async function syncRegistrationToFirestore(reg: RegistrationRecord): Promise<void> {
  const fbUser = auth.currentUser;
  if (!fbUser || !fbUser.emailVerified) return;

  const regId = sanitizeSafeId(reg.id, 128);
  const path = `registrations/${regId}`;
  try {
    const members = (reg.teamMembers || [])
      .map((m) => m.trim().slice(0, 32))
      .filter((m) => m.length >= 1)
      .slice(0, 4);

    await setDoc(doc(db, 'registrations', regId), {
      userId: fbUser.uid,
      tournamentId: sanitizeSafeId(reg.tournamentId, 64),
      tournamentCode: (reg.tournamentCode || 'BG101').trim().slice(0, 32),
      tournamentName: (reg.tournamentName || 'Tournament').trim().slice(0, 100),
      playerUsername: sanitizeUsername(reg.playerUsername),
      gameUid: sanitizeGameUid(reg.gameUid),
      teamName: (reg.teamName || 'Solo Entry').trim().slice(0, 48),
      teamSlot: Math.max(1, Math.min(100, Math.trunc(reg.teamSlot || 1))),
      positionSlot: Math.max(1, Math.min(4, Math.trunc(reg.positionSlot || 1))),
      teamMembers: members,
      status: reg.status === 'Refunded' ? 'Cancelled' : 'Confirmed',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function cancelRegistrationInFirestore(regIdRaw: string): Promise<void> {
  const fbUser = auth.currentUser;
  if (!fbUser || !fbUser.emailVerified) return;

  const regId = sanitizeSafeId(regIdRaw, 128);
  const path = `registrations/${regId}`;
  try {
    const snap = await getDoc(doc(db, 'registrations', regId));
    if (!snap.exists()) return;
    if (snap.data()?.status === 'Cancelled') return;
    await updateDoc(doc(db, 'registrations', regId), {
      status: 'Cancelled',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function syncSupportTicketToFirestore(ticket: SupportTicket): Promise<void> {
  const fbUser = auth.currentUser;
  if (!fbUser || !fbUser.emailVerified) return;

  const ticketId = sanitizeSafeId(ticket.id, 128);
  const path = `supportTickets/${ticketId}`;
  try {
    const subject = ticket.subject.trim().slice(0, 120);
    const message = ticket.message.trim().slice(0, 1000);
    if (subject.length < 3 || message.length < 5) return;

    await setDoc(doc(db, 'supportTickets', ticketId), {
      userId: fbUser.uid,
      subject,
      message,
      status: 'Open',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function syncTransactionToFirestore(tx: WalletTransaction): Promise<void> {
  const fbUser = auth.currentUser;
  if (!fbUser || !fbUser.emailVerified) return;
  if (tx.type !== 'entry' && tx.type !== 'bonus') return;

  const txId = sanitizeSafeId(tx.id, 128);
  const path = `users/${fbUser.uid}/transactions/${txId}`;
  try {
    await setDoc(doc(db, 'users', fbUser.uid, 'transactions', txId), {
      userId: fbUser.uid,
      type: tx.type,
      amount: Number(tx.amount) || 0,
      title: (tx.title || 'Wallet Transaction').trim().slice(0, 120),
      status: 'Completed',
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function syncNotificationReadInFirestore(notification: NotificationItem): Promise<void> {
  const fbUser = auth.currentUser;
  if (!fbUser || !fbUser.emailVerified) return;

  const ntfId = sanitizeSafeId(notification.id, 128);
  const path = `users/${fbUser.uid}/notifications/${ntfId}`;
  try {
    const snap = await getDoc(doc(db, 'users', fbUser.uid, 'notifications', ntfId));
    if (!snap.exists()) return;
    await updateDoc(doc(db, 'users', fbUser.uid, 'notifications', ntfId), {
      read: true,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export function subscribeUserFirestoreData(
  uid: string,
  callbacks: {
    onRegistrationsCount?: (count: number) => void;
    onTicketsCount?: (count: number) => void;
    onError?: (err: Error) => void;
  },
): () => void {
  const safeUid = sanitizeSafeId(uid, 128);
  const regPath = 'registrations';
  const ticketPath = 'supportTickets';

  const unsubRegs = onSnapshot(
    query(collection(db, regPath), where('userId', '==', safeUid)),
    (snapshot) => {
      callbacks.onRegistrationsCount?.(snapshot.size);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, regPath);
      } catch (wrapped) {
        if (wrapped instanceof Error) callbacks.onError?.(wrapped);
      }
    },
  );

  const unsubTickets = onSnapshot(
    query(collection(db, ticketPath), where('userId', '==', safeUid)),
    (snapshot) => {
      callbacks.onTicketsCount?.(snapshot.size);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, ticketPath);
      } catch (wrapped) {
        if (wrapped instanceof Error) callbacks.onError?.(wrapped);
      }
    },
  );

  return () => {
    unsubRegs();
    unsubTickets();
  };
}

export async function syncAppInteriorToFirestore(config: AppInteriorConfig): Promise<void> {
  const fbUser = auth.currentUser;
  if (!fbUser || !fbUser.emailVerified) return;

  const path = 'appConfig/interior';
  try {
    await setDoc(doc(db, 'appConfig', 'interior'), {
      appName: (config.appName || 'Battles Game').trim().slice(0, 48) || 'Battles Game',
      appLogoUrl: (config.appLogoUrl || '').trim().slice(0, 400),
      homeBgColor: /^#[0-9a-fA-F]{3,8}$/.test(config.homeBgColor) ? config.homeBgColor : '#081730',
      loginBgColor: /^#[0-9a-fA-F]{3,8}$/.test(config.loginBgColor) ? config.loginBgColor : '#d4d6dc',
      loginAccentColor: /^#[0-9a-fA-F]{3,8}$/.test(config.loginAccentColor) ? config.loginAccentColor : '#6200ee',
      loginHeadingLine1: (config.loginHeadingLine1 || 'Welcome to,').trim().slice(0, 48) || 'Welcome to,',
      loginHeadingLine2: (config.loginHeadingLine2 || 'Login').trim().slice(0, 48) || 'Login',
      loginLogoUrl: (config.loginLogoUrl || '').trim().slice(0, 400),
      bannersCount: Math.max(0, Math.min(20, config.banners.length)),
      gameTilesCount: Math.max(0, Math.min(30, config.gameTiles.length)),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchAllFirestoreUsersForAdmin(): Promise<Array<Record<string, unknown>>> {
  const fbUser = auth.currentUser;
  if (!fbUser || !fbUser.emailVerified || fbUser.email?.toLowerCase() !== 'kumariraj7399@gmail.com') {
    return [];
  }

  try {
    const snapshot = await getDocs(collection(db, 'users'));
    const results: Array<Record<string, unknown>> = [];
    for (const userDoc of snapshot.docs) {
      const pub = userDoc.data() as Record<string, unknown>;
      let priv: Record<string, unknown> = {};
      try {
        const privSnap = await getDoc(doc(db, 'users', userDoc.id, 'private', 'info'));
        if (privSnap.exists()) {
          priv = privSnap.data() as Record<string, unknown>;
        }
      } catch {
        // Ignore missing or restricted private subdoc
      }

      if (typeof priv.email === 'string' && priv.email.trim()) {
        results.push({
          uid: userDoc.id,
          username: pub.username,
          fullName: priv.fullName,
          email: priv.email,
          mobile: priv.mobile,
          gameName: pub.gameName,
          gameUid: pub.gameUid,
          avatarId: pub.avatarId,
          walletBalance: priv.walletBalance ?? 250,
          rewardPoints: priv.rewardPoints ?? 0,
          totalMatches: pub.totalMatches ?? 0,
          totalWins: pub.totalWins ?? 0,
          totalLosses: pub.totalLosses ?? 0,
          totalKills: pub.totalKills ?? 0,
          totalEarnings: pub.totalEarnings ?? 0,
        });
      }
    }
    return results;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'users');
  }
}
