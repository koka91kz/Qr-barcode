# Security Specification — КаргоСклад Firestore Rules

## 1. Data Invariants
1. No unauthenticated or unverified (`email_verified != true`) user may read or write any warehouse, parcel, invite, or user profile document.
2. User profiles (`/users/{userId}`) contain PII (`email`) and are strictly readable and writable only by the owner (`request.auth.uid == userId`).
3. Parcels (`/warehouses/{warehouseId}/parcels/{parcelId}`) contain client PII (`recipient`, `phone`) and may only be read or modified by verified members (`/warehouses/{warehouseId}/members/{uid}`) or the warehouse owner.
4. Staff joining via `/invites/{inviteCode}` can only create a `staff` membership for their own `request.auth.uid` against an active invite code; self-escalation to `owner` is rejected.
5. Delivered parcels (`status == 'delivered'`) are locked for staff modifications except settling payment (`paymentStatus`, `paidAmount`, `notes`, `updatedAt`) while maintaining `status == 'delivered'`. Warehouse owners retain correction privileges.
6. All server-tracked timestamps (`createdAt`, `updatedAt`) must equal `request.time`.
7. All document IDs must match `^[a-zA-Z0-9_-]+$` and be <= 128 chars; all strings and arrays have bounded lengths.

## 2. Dirty Dozen Attack Payloads (Expected: PERMISSION_DENIED)
1. Unauthenticated read on `/warehouses/wh_1/parcels/p_1`.
2. Unverified email (`email_verified: false`) create on `/users/{uid}`.
3. Cross-user profile read on `/users/other_uid`.
4. Shadow field injection (`isAdmin: true`) during parcel creation.
5. Owner spoofing (`createdBy: 'other_uid'`) during parcel creation.
6. Self-escalation to `role: 'owner'` when joining `/warehouses/{id}/members/{uid}` with an invite code.
7. Joining a warehouse with a non-existent or inactive `inviteCodeUsed`.
8. Listing `/invites` collection to scrape active invite codes.
9. Staff changing `createdBy` or `createdAt` during a parcel update.
10. Staff reverting a `delivered` parcel back to `inbound`.
11. Resource poisoning: injecting a 5,000-character string into `barcode` or `recipient` or using a 500-char `parcelId`.
12. Client-forged `createdAt` timestamp not equal to `request.time`.
