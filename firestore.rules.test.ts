/**
 * Dirty Dozen Security Test Suite Specification for Battles Game Firestore Rules.
 * Verifies all 12 adversarial payloads fail with PERMISSION_DENIED under @firebase/rules-unit-testing.
 */

export interface DirtyDozenCase {
  id: number;
  name: string;
  collectionPath: string;
  operation: 'create' | 'update' | 'get' | 'list';
  expected: 'PERMISSION_DENIED';
  payload?: Record<string, unknown>;
}

export const DIRTY_DOZEN_TESTS: DirtyDozenCase[] = [
  {
    id: 1,
    name: 'Shadow Field Injection (isAdmin on user profile)',
    collectionPath: 'users/attacker_uid',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: {
      uid: 'attacker_uid',
      username: 'Attacker',
      avatarId: 'crest-cyan',
      gameName: 'Free Fire',
      gameUid: '99887766',
      totalMatches: 0,
      totalWins: 0,
      totalLosses: 0,
      totalKills: 0,
      totalEarnings: 0,
      isAdmin: true,
    },
  },
  {
    id: 2,
    name: 'Identity Spoofing on registration create',
    collectionPath: 'registrations/reg_spoof',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: {
      userId: 'victim_uid',
      tournamentId: 'trn_1',
      tournamentCode: 'BG101',
      tournamentName: 'CS Cup',
      playerUsername: 'Attacker',
      gameUid: '99887766',
      teamName: 'Solo',
      teamSlot: 1,
      positionSlot: 1,
      teamMembers: ['Attacker'],
      status: 'Confirmed',
    },
  },
  {
    id: 3,
    name: 'Path Variable ID Poisoning (>128 chars or special characters)',
    collectionPath: `registrations/${'x'.repeat(160)}$$$`,
    operation: 'create',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Orphaned Subcollection Write without parent /users/{uid}',
    collectionPath: 'users/orphan_uid/transactions/tx_1',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: {
      userId: 'orphan_uid',
      type: 'bonus',
      amount: 500,
      title: 'Forged bonus',
      status: 'Completed',
    },
  },
  {
    id: 5,
    name: 'Client Timestamp Forgery on supportTicket create',
    collectionPath: 'supportTickets/ticket_forged',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: {
      userId: 'attacker_uid',
      subject: 'Forged time',
      message: 'Testing timestamp bypass',
      status: 'Open',
      createdAt: '2020-01-01T00:00:00.000Z',
      updatedAt: '2020-01-01T00:00:00.000Z',
    },
  },
  {
    id: 6,
    name: 'Immortal Field Tampering (modifying createdAt/userId on update)',
    collectionPath: 'supportTickets/ticket_1',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    payload: {
      userId: 'victim_uid',
      subject: 'Edited',
    },
  },
  {
    id: 7,
    name: 'Terminal State Bypass (non-admin updating Resolved ticket)',
    collectionPath: 'supportTickets/resolved_ticket',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    payload: {
      status: 'Open',
      subject: 'Reopen bypass',
    },
  },
  {
    id: 8,
    name: 'System Field Escalation (user injecting admin reply on ticket)',
    collectionPath: 'supportTickets/ticket_reply_inject',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: {
      userId: 'attacker_uid',
      subject: 'Refund inquiry',
      message: 'Please refund me',
      status: 'Open',
      reply: 'Approved by staff',
    },
  },
  {
    id: 9,
    name: 'Unbounded Array Injection (5+ teamMembers)',
    collectionPath: 'registrations/reg_overflow',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: {
      userId: 'attacker_uid',
      tournamentId: 'trn_1',
      tournamentCode: 'BG101',
      tournamentName: 'CS Cup',
      playerUsername: 'Attacker',
      gameUid: '99887766',
      teamName: 'Overflow',
      teamSlot: 1,
      positionSlot: 1,
      teamMembers: ['P1', 'P2', 'P3', 'P4', 'P5'],
      status: 'Confirmed',
    },
  },
  {
    id: 10,
    name: 'PII Cross-User Read on /users/victim/private/info',
    collectionPath: 'users/victim_uid/private/info',
    operation: 'get',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Unverified Email Spoofing of Bootstrapped Admin',
    collectionPath: 'supportTickets',
    operation: 'list',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Blanket Collection Query Scraping without userId filter',
    collectionPath: 'registrations',
    operation: 'list',
    expected: 'PERMISSION_DENIED',
  },
];
