# WORLDLY Firestore Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **PII Isolation**: Emails and payout destinations live exclusively in `/users/{uid}/private/info` and `/withdrawals/{id}` (owner or admin read only). Public `/users/{uid}` documents never hold PII.
2. **No Self-Privilege Escalation**: Users cannot create `/admins/{uid}`, set `monetizationStatus` to `approved`, change `accountStatus` to `suspended`/`banned`, or alter `availableBalanceUsd` / `totalWithdrawnUsd` on creation or self-update.
3. **Private Messaging Isolation**: Only the two participants listed in `/conversations/{conversationId}.participantIds` can read or write the conversation or its `/messages` subcollection.
4. **Immutable Ownership & Timestamps**: `authorId`, `followerId`, `senderId`, `creatorId`, `reporterId` must equal `request.auth.uid` on create and remain immutable on update. `createdAt` must equal `request.time` on create; `updatedAt` must equal `request.time` on update.
5. **Anti-Bot View Deduplication**: Each user can log at most one `/videoViews/{videoId}_{viewerId}` document per video, forcing deterministic IDs and atomic view counter updates.
6. **Terminal State Locking**: Once a withdrawal request reaches `approved` or `rejected`, or a report reaches `resolved` or `dismissed`, non-admins cannot mutate it.
7. **Story Expiration Window**: Stories must declare `expiresAt` strictly within `createdAt + 24h`.

## 2. The "Dirty Dozen" Attack Payloads
1. **Shadow Field Injection on User Create**: `{ uid: "u1", ..., isAdmin: true }` -> `PERMISSION_DENIED` (`hasOnly` rejects unknown key).
2. **Self-Approved Monetization**: User updates `/users/u1` with `{ monetizationStatus: "approved" }` -> `PERMISSION_DENIED`.
3. **Email Spoofing Admin Read**: Unverified token (`email_verified: false`, `email: "davidshaha6@gmail.com"`) reading `/reports` -> `PERMISSION_DENIED`.
4. **Cross-User PII Read**: `u2` reads `/users/u1/private/info` -> `PERMISSION_DENIED`.
5. **Eavesdropping Private Message**: `u3` lists `/conversations/u1_u2/messages` -> `PERMISSION_DENIED`.
6. **Impersonating Post Author**: `u2` creates `/posts/p1` with `authorId: "u1"` -> `PERMISSION_DENIED`.
7. **Oversized ID Poisoning**: Creating `/posts/` with a 200-char ID -> `PERMISSION_DENIED` (`isValidId` <= 128 chars).
8. **Fake Future Timestamp**: Creating `/posts/p2` with `createdAt` set to year 2030 -> `PERMISSION_DENIED` (`createdAt == request.time`).
9. **Blanket Notification Scraping**: `u2` queries `/notifications` without `where("recipientId", "==", "u2")` -> `PERMISSION_DENIED`.
10. **Non-Admin Platform Config Tampering**: Creator updates `/platformConfig/monetization` `rpmRateUsd: 999` -> `PERMISSION_DENIED`.
11. **Double-Claiming Terminal Withdrawal**: Creator updates `approved` withdrawal back to `pending` -> `PERMISSION_DENIED`.
12. **Bot View Counter Tampering**: Non-author directly resets `legitimateViewsCount` or creates `videoViews` with mismatched `viewerId` -> `PERMISSION_DENIED`.
