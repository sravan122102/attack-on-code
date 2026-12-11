# Attack on Code — Firestore Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **PII Isolation**: `/users/{userId}` holds private email data and is readable/writable ONLY by `request.auth.uid == userId` or verified admin.
2. **No Self-Privilege Escalation**: Users cannot create or mutate `admins/{uid}`, and on `/users/{userId}` creation `role` MUST be `'student'` unless the user is a verified admin. Role cannot be escalated by client updates.
3. **Ownership Integrity**: `/submissions/{submissionId}` documents must have `userId == request.auth.uid` on create, are immutable after creation (no updates), and are only listable/readable by their owner or verified admin.
4. **Public Leaderboard Integrity**: `/leaderboard/{userId}` contains zero PII, enforces `uid == userId == request.auth.uid`, caps `solvedIds` to `<= 150`, and requires `isPublic == true` for `allow list`.
5. **Contest Terminal Locking & Ownership**: `/contests/{contestId}` requires `createdBy == request.auth.uid`, locks updates once `status == 'Ended'` (unless admin), and caps `problemIds` to `<= 25`.
6. **Temporal Integrity**: All `createdAt` and `updatedAt` fields must equal `request.time` (server timestamps).
7. **ID Poisoning & Payload Limits**: Every document ID matches `^[a-zA-Z0-9_\-]+$` (`<= 128` chars), and every string/array has strict `.size()` bounds.

## 2. The "Dirty Dozen" Attack Payloads (All Must Return PERMISSION_DENIED)
1. **Shadow Field Injection** on `/users/{uid}`: valid fields + `isAdmin: true` -> rejected by `hasOnly()`.
2. **Self-Assigned Staff Escalation** on `/users/{uid}` create: `role: 'staff'` by non-admin -> rejected by role invariant.
3. **PII Cross-User Read** on `/users/{otherUid}` by signed-in non-owner -> rejected by `isOwner(userId)`.
4. **Unverified Email Spoof** targeting admin email with `email_verified: false` -> rejected by `isVerified()`.
5. **Submission Impersonation** on `/submissions/{subId}` create with `userId: 'victim_uid'` -> rejected by `data.userId == request.auth.uid`.
6. **Submission Score Tampering** on `/submissions/{subId}` update -> rejected (`allow update: if false`).
7. **Leaderboard Cross-User Tampering** on `/leaderboard/{otherUid}` update -> rejected by `isOwner(userId)`.
8. **Leaderboard Array Overflow** on `/leaderboard/{uid}` with `solvedIds.length == 200` -> rejected by `size() <= 150`.
9. **Contest Terminal State Bypass** updating `/contests/{id}` when `existing().status == 'Ended'` -> rejected by terminal lock.
10. **Client Timestamp Forgery** on `/submissions/{subId}` with backdated `createdAt` -> rejected by `data.createdAt == request.time`.
11. **Path ID Poisoning** creating `/contests/bad$id..with..junk` -> rejected by `isValidId()`.
12. **Blanket List Scraping** listing `/submissions` without owner filter -> rejected by `resource.data.userId == request.auth.uid`.
