# LIFELINE Firestore Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **PII Isolation**: User profiles (`/users/{userId}`), trusted contacts (`/users/{userId}/contacts/{contactId}`), SOS alerts (`/users/{userId}/sosAlerts/{alertId}`), and safety timers (`/users/{userId}/safetyTimers/{timerId}`) contain sensitive PII (phone numbers, email, GPS coordinates). No authenticated user may read or write another user's documents.
2. **Master Gate**: Subcollections (`contacts`, `sosAlerts`, `safetyTimers`) require the parent `/users/{userId}` profile document to exist on create/update.
3. **Identity Integrity**: `uid` (on profile) and `ownerId` (on subcollection docs) must match `request.auth.uid` on create and remain immutable on update.
4. **Temporal Integrity**: `createdAt` must equal `request.time` on create and remain immutable on update; `updatedAt` must equal `request.time` on create and update.
5. **Terminal State Locking**: Once an `SosAlert` reaches `'cancelled'` or `'resolved'`, or a `SafetyTimer` reaches `'confirmed_safe'`, `'expired_triggered'`, or `'cancelled'`, it cannot be mutated back to an active state.
6. **Verified Users**: All read/write access requires `request.auth != null && request.auth.token.email_verified == true`.

## 2. The "Dirty Dozen" Adversarial Payloads (Must All Return PERMISSION_DENIED)
1. **Unauthenticated Read**: `GET /users/userA` with `auth == null`.
2. **Cross-User PII Read**: `GET /users/userA` signed in as `userB`.
3. **Blanket List Scraping**: `LIST /users` signed in as `userA`.
4. **Identity Spoofing on Contact Create**: `POST /users/userA/contacts/c1` with `ownerId: "userB"` while signed in as `userA`.
5. **Shadow Field Injection**: `POST /users/userA/contacts/c1` with extra field `isAdmin: true`.
6. **Oversized ID Poisoning**: `POST /users/userA/contacts/<200-char-id>` exceeding 128 chars or containing `/`.
7. **Client Timestamp Forgery**: `POST /users/userA/sosAlerts/a1` with `createdAt` set to a past timestamp instead of `request.time`.
8. **Immutable Owner Mutation**: `PATCH /users/userA/contacts/c1` changing `ownerId`.
9. **Terminal SOS Re-Activation**: `PATCH /users/userA/sosAlerts/a1` changing `status` from `'resolved'` to `'recorded_local_and_cloud'`.
10. **Unbounded Array Injection**: `POST /users/userA/sosAlerts/a1` with `notifiedContactIds` containing 25 items (> 20 limit) or a non-string first item.
11. **Invalid Phone Regex Bypass**: `POST /users/userA/contacts/c1` with `phone: "not-a-phone"`.
12. **Orphan Subcollection Write**: `POST /users/userA/contacts/c1` when `/users/userA` does not exist.
