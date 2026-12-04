# Security Specification — LIFE CARE DIAGNOSTIC CENTRE

## 1. Data Invariants
1. **Role Integrity**: No user may self-assign `SUPER_ADMIN`, `ADMIN`, `STAFF`, or `DOCTOR` during signup (`users/{uid}` creation forces `role == 'PATIENT'`, unless performed by an active `SUPER_ADMIN` or `ADMIN`).
2. **PII Isolation**: User profiles, bookings, family members, payments, and notifications are readable only by the owning patient (`uid == request.auth.uid`) or authorized clinical/admin staff.
3. **Report Release Gate**: Patients can read and download a `reports/{reportId}` document ONLY when `patientUid == request.auth.uid` AND `status == 'APPROVED'`. Unverified (`UPLOADED`, `PENDING_VERIFICATION`) or `REJECTED` reports are never exposed to patients.
4. **Payment Verification Integrity**: Patients may create `PENDING` payment submissions but can never mark a payment `VERIFIED` or `REFUNDED`. Only `ADMIN` or `SUPER_ADMIN` may transition payment status to `VERIFIED` or `REFUNDED`.
5. **Immutable Audit Trail**: `auditLogs/{logId}` documents cannot be updated or deleted by any client role.
6. **Document ID & String Bounds**: All document IDs match `^[a-zA-Z0-9_\-]+$` (`<= 128` chars), and every string field enforces explicit `.size()` boundaries.

## 2. Dirty Dozen Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Self-Privilege Escalation**: Unprivileged user creates `users/{uid}` with `role: 'SUPER_ADMIN'`.
2. **Role Mutation Attack**: Patient updates own `users/{uid}` changing `role` from `'PATIENT'` to `'ADMIN'`.
3. **Shadow Field Injection**: Patient creates a booking injecting `isVerified: true` or `shadowAdmin: true`.
4. **ID Poisoning**: Client writes a booking with a 500-character document ID containing invalid characters (`../etc`).
5. **Unverified Report Snooping**: Patient reads `reports/{reportId}` belonging to them while `status == 'PENDING_VERIFICATION'`.
6. **Cross-Patient PII Read**: Patient A attempts `get` on Patient B's `bookings/{bookingId}` or `users/{uidB}`.
7. **Blanket Query Scraping**: Patient runs an unfiltered `list` on `bookings` expecting all patients' appointments.
8. **Patient Self-Approving Report**: Patient attempts to update `reports/{reportId}` setting `status: 'APPROVED'`.
9. **Patient Self-Verifying Payment**: Patient updates `payments/{paymentId}` setting `status: 'VERIFIED'`.
10. **Staff Accessing System Settings**: Staff user reads or updates `systemSettings/global`.
11. **Audit Log Tampering**: Admin or Staff attempts `delete` or `update` on `auditLogs/{logId}`.
12. **Unverified Email Spoof**: Unauthenticated or `email_verified == false` token attempts write to protected collections.
