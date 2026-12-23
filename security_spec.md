# MetroMind AI Firestore Security Specification

## 1. Data Invariants
1. A `UserProfile` document at `/users/{userId}` can only be read, created, or updated by the verified authenticated user whose `request.auth.uid == userId`.
2. A `SimulationScenarioDoc` at `/scenarios/{scenarioId}` must belong to `ownerId == request.auth.uid`, enforce bounded string lengths and array sizes, and preserve immutable `id`, `ownerId`, and `createdAt`.
3. An `OptimizationReportDoc` at `/scenarios/{scenarioId}/reports/{reportId}` must reference an existing parent scenario owned by `request.auth.uid` (Master Gate `get()` check) and match `scenarioId` in the path.
4. All writes require `request.auth != null` and `request.auth.token.email_verified == true`.
5. No client may read or list another user's scenarios, reports, or profile settings.

## 2. Adversarial Payloads Covered ("Dirty Dozen")
1. Unauthenticated read on `/users/u1` -> DENIED
2. Unverified email user creating `/scenarios/s1` -> DENIED
3. Cross-user `get` on `/users/otherUid` -> DENIED
4. Blanket `list` query on `/scenarios` without `ownerId == uid` -> DENIED
5. Identity spoofing (`ownerId: "victimUid"`) on create -> DENIED
6. Shadow field injection (`isAdmin: true`) on `/users/{uid}` -> DENIED
7. Oversized `name` (> 100 chars) or `appliedStrategyIds` (> 12 items) -> DENIED
8. Path ID poisoning (`../admin`) on `{scenarioId}` -> DENIED
9. Forged `createdAt` or `updatedAt` != `request.time` -> DENIED
10. Immutable `ownerId` mutation on scenario update -> DENIED
11. Orphaned report creation under non-existent or non-owned parent scenario -> DENIED
12. Invalid numeric types (`demandMultiplier: "999"`) -> DENIED
