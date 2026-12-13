# Security Specification — Forma Project Creation Workspace

## 1. Data Invariants

1. **Identity Ownership**: Every `Project` document must have `ownerId == request.auth.uid` on creation, and `ownerId` is strictly immutable on update.
2. **Email Verification Gate**: All authenticated read/write operations require `request.auth != null && request.auth.token.email_verified == true`.
3. **Orphan Prevention (Master Gate)**: A `Milestone` document under `/projects/{projectId}/milestones/{milestoneId}` cannot be created, updated, or read unless its parent `/projects/{projectId}` exists (or is created atomically in the same batch via `getAfter`) and belongs to `request.auth.uid`.
4. **Immutable Audit Fields**: `createdAt` must equal `request.time` on creation and cannot be modified on update. `projectId` on milestones cannot change after creation.
5. **Terminal State Locking**: Once a `Project` reaches `status == 'archived'`, no further updates are permitted (only read or delete by owner).
6. **Bounded Payloads & Strict Keys**: Every string field enforces explicit `.size()` bounds; `tags` is bounded to `<= 8` strings and `stack` to `<= 10` strings; `hasAll` + `hasOnly` prevents shadow/ghost fields on create, and `diff().affectedKeys().hasOnly(...)` restricts update mutations.
7. **Scoped Queries**: `allow list` on `/projects` enforces `resource.data.ownerId == request.auth.uid`; `allow list` on `/projects/{projectId}/milestones` enforces `resource.data.ownerId == request.auth.uid` and verifies parent ownership.

## 2. The "Dirty Dozen" Adversarial Payloads (Must All Return PERMISSION_DENIED)

1. **Unauthenticated Create**: Creating `/projects/p1` without `request.auth`.
2. **Identity Spoofing**: Creating `/projects/p1` with `ownerId: "victim-uid"` while signed in as `"attacker-uid"`.
3. **Unverified Email Bypass**: Signed-in user with `email_verified: false` attempting to create `/projects/p1`.
4. **Shadow / Ghost Field Injection**: Creating `/projects/p1` with valid required fields plus `isAdmin: true`.
5. **Client Timestamp Forgery**: Creating `/projects/p1` with `createdAt` set to a past timestamp instead of `request.time`.
6. **Oversized String Poisoning (DoW)**: Creating `/projects/p1` with `title` of 500 characters (> 120 max) or `projectId` of 300 characters (> 128 max).
7. **Invalid Path ID Injection**: Creating `/projects/bad$id/milestones/m1` where `{projectId}` fails `^[a-zA-Z0-9_\-]+$`.
8. **Unbounded Array Injection**: Creating `/projects/p1` with 25 items in `tags` (> 8 max) or non-string element `[123]`.
9. **Cross-Tenant Read/List Scraping**: Signed-in user B attempting `get` or `list` on user A's projects without `ownerId == userB.uid`.
10. **Immutable Field Mutation**: Updating `/projects/p1` to change `ownerId` or `createdAt`.
11. **Archived Terminal State Tampering**: Updating a project whose existing `status == 'archived'` back to `'active'`.
12. **Orphaned / Cross-Owner Milestone Write**: User B creating `/projects/{userAProjectId}/milestones/m1` with `ownerId: userB.uid`.
