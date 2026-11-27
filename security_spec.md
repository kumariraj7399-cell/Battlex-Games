# Battles Game Security Specification (Phase 0)

## 1. Data Invariants
1. **Identity & Ownership**: Every player profile (`/users/{userId}`), private info (`/users/{userId}/private/{docId}`), notification, transaction, registration, and support ticket MUST bind `uid` / `userId` strictly to `request.auth.uid`.
2. **PII Isolation**: Email, mobile number, and full legal name reside ONLY under `/users/{userId}/private/{docId}` and are readable ONLY by the owner (`isOwner(userId)`) or a verified admin (`isAdmin()`).
3. **Orphan Prevention (Master Gate & Atomicity)**: Subcollection documents (`/users/{userId}/private/{docId}`, `/users/{userId}/notifications/{notificationId}`, `/users/{userId}/transactions/{transactionId}`) CANNOT exist without an existing or atomically created parent `/users/{userId}` document.
4. **Immutable Audit & Ownership Fields**: `uid`, `userId`, and `createdAt` are immutable after creation; `createdAt` and `updatedAt` MUST match `request.time`.
5. **Terminal State Locking**: Once a `registration` reaches `status: 'Cancelled'` or a `supportTicket` reaches `status: 'Resolved'`, non-admin users CANNOT mutate it.
6. **System/Admin Only Fields**: Players CANNOT set or edit `reply` on `supportTickets` or create/modify `/admins/{userId}`.
7. **Zero Unverified Writes & No Spoofing**: All writes require `request.auth.token.email_verified == true`. Bootstrapped admin access requires BOTH `request.auth.token.email_verified == true` AND the verified email match.
8. **Secure List Queries**: Every `allow list` rule evaluates `resource.data.userId == request.auth.uid` (or verified admin email without `get()`/`exists()` calls) so unauthorized scraping is rejected server-side.

## 2. The "Dirty Dozen" Attack Payloads
1. **Shadow Field Injection (User Profile)**: `{"uid":"u1","username":"Ace","avatarId":"crest-cyan","gameName":"Free Fire","gameUid":"123456","totalMatches":0,"totalWins":0,"totalLosses":0,"totalKills":0,"totalEarnings":0,"isAdmin":true,"createdAt":"REQUEST_TIME","updatedAt":"REQUEST_TIME"}` -> **PERMISSION_DENIED** (rejected by `keys().hasOnly(...)`).
2. **Identity Spoofing (Registration)**: `{"userId":"victim_uid","tournamentId":"t1","tournamentCode":"BG101","tournamentName":"CS Cup","playerUsername":"Ace","gameUid":"123456","teamName":"Solo","teamSlot":1,"positionSlot":1,"teamMembers":["Ace"],"status":"Confirmed","createdAt":"REQUEST_TIME","updatedAt":"REQUEST_TIME"}` when signed in as `attacker_uid` -> **PERMISSION_DENIED**.
3. **Path Variable ID Poisoning**: Attempting `setDoc(doc(db, 'registrations', 'a'.repeat(500) + '$$$'), ...)` -> **PERMISSION_DENIED** (`isValidId()` rejects invalid chars and >128 length).
4. **Orphaned Subcollection Write**: Creating `/users/u1/transactions/tx1` before `/users/u1` exists -> **PERMISSION_DENIED** (Master Gate `exists()` check).
5. **Client Timestamp Forgery**: Creating a ticket with `"createdAt": "2020-01-01T00:00:00Z"` instead of `serverTimestamp()` -> **PERMISSION_DENIED** (`incoming().createdAt == request.time`).
6. **Immortal Field Tampering**: Updating a `supportTicket` while changing `createdAt` or `userId` -> **PERMISSION_DENIED**.
7. **Terminal State Bypass**: Non-admin updating a `supportTicket` after `status == 'Resolved'` -> **PERMISSION_DENIED**.
8. **System Field Escalation**: Creating or updating a `supportTicket` as a regular user with `"reply": "Approved refund 99999"` -> **PERMISSION_DENIED**.
9. **Unbounded Array / Denial-of-Wallet**: Creating a `registration` with `teamMembers: ["a","b","c","d","e"]` (5 elements) or 2KB strings -> **PERMISSION_DENIED**.
10. **PII Cross-User Read**: Signed-in user `u2` reading `/users/u1/private/info` -> **PERMISSION_DENIED**.
11. **Unverified Email Spoof**: Signed-in user with `email: "kumariraj7399@gmail.com"` and `email_verified: false` reading admin collections -> **PERMISSION_DENIED**.
12. **Blanket Query Scraping**: Signed-in non-admin user executing `getDocs(collection(db, 'registrations'))` without `where('userId', '==', uid)` -> **PERMISSION_DENIED**.
