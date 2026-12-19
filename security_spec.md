# Security Specification — מכל קצוות הלב אל ההר

## 1. Data Invariants
1. Every document under `/users/{userId}`, `/users/{userId}/reflections/{reflectionId}`, and `/submissions/{userId}` belongs strictly to `userId` (`ownerId == request.auth.uid`).
2. `email_verified == true` is required for all writes and admin email checks.
3. Only the owner or a verified lecturer/admin (`isAdmin()`) may read or list reflections or progress.
4. `admins/{userId}` is read-only from clients; users can never self-assign admin privileges.
5. All timestamp fields (`createdAt`, `updatedAt`) are strictly bound to `request.time`.
6. Once `createdAt` or `ownerId` is set, it is immutable.
7. Every string, array, and numeric field is bounded with explicit `.size()` and range limits.
8. `completedStations` has exact length 4 and `riddlesSolved` has exact length 8.

## 2. The Dirty Dozen Attack Payloads (Expected: PERMISSION_DENIED)
1. **Unauthenticated read** of `/users/abc`.
2. **Cross-user read** of `/users/victim/reflections/r1` by non-admin learner.
3. **Owner ID spoofing**: creating `/users/attacker` with `ownerId: "victim"`.
4. **Shadow field injection**: adding `isAdmin: true` to `/users/attacker`.
5. **Unverified email admin spoof**: `email: "zoharrb@gmail.com"`, `email_verified: false` listing `/submissions`.
6. **Self-assigned admin**: creating `/admins/attacker` with `{ role: "admin" }`.
7. **Timestamp forgery**: creating a reflection with `createdAt: "2020-01-01T00:00:00Z"`.
8. **Immutable field tampering**: updating `ownerId` or `createdAt` on `/submissions/attacker`.
9. **Oversized text poisoning**: reflection `text` with 5000 characters (> 2000 limit).
10. **Invalid tag injection**: reflection `tag: "#fake_tag"`.
11. **Oversized array**: `completedStations` with 50 booleans.
12. **Blanket list scraping**: non-admin learner issuing `list` on `/submissions` without ownership.
