/**
 * Payload-First Security Test Specification (Dirty Dozen Verification)
 * Verifies that all 12 adversarial payloads violate the rules invariants in DRAFT_firestore.rules / firestore.rules.
 */

export interface DirtyDozenCase {
  id: number;
  name: string;
  collection: string;
  operation: 'create' | 'update' | 'get' | 'list' | 'delete';
  expectedResult: 'PERMISSION_DENIED';
  rationale: string;
}

export const DIRTY_DOZEN_CASES: DirtyDozenCase[] = [
  {
    id: 1,
    name: 'Self-Privilege Escalation',
    collection: 'users',
    operation: 'create',
    expectedResult: 'PERMISSION_DENIED',
    rationale: 'Unprivileged user cannot create users/{uid} with role SUPER_ADMIN.',
  },
  {
    id: 2,
    name: 'Role Mutation Attack',
    collection: 'users',
    operation: 'update',
    expectedResult: 'PERMISSION_DENIED',
    rationale: 'Patient update affectedKeys restricted to displayName, phone, updatedAt.',
  },
  {
    id: 3,
    name: 'Shadow Field Injection',
    collection: 'bookings',
    operation: 'create',
    expectedResult: 'PERMISSION_DENIED',
    rationale: 'isValidBooking enforces keys().hasOnly(...) blocking unknown shadow fields.',
  },
  {
    id: 4,
    name: 'ID Poisoning',
    collection: 'bookings',
    operation: 'create',
    expectedResult: 'PERMISSION_DENIED',
    rationale: 'isValidId enforces <= 128 chars and ^[a-zA-Z0-9_\\-]+$.',
  },
  {
    id: 5,
    name: 'Unverified Report Snooping',
    collection: 'reports',
    operation: 'get',
    expectedResult: 'PERMISSION_DENIED',
    rationale: 'Patients can read reports only when status == APPROVED.',
  },
  {
    id: 6,
    name: 'Cross-Patient PII Read',
    collection: 'bookings',
    operation: 'get',
    expectedResult: 'PERMISSION_DENIED',
    rationale: 'Patients can only read bookings where patientUid == request.auth.uid.',
  },
  {
    id: 7,
    name: 'Blanket Query Scraping',
    collection: 'bookings',
    operation: 'list',
    expectedResult: 'PERMISSION_DENIED',
    rationale: 'allow list explicitly evaluates resource.data.patientUid == request.auth.uid.',
  },
  {
    id: 8,
    name: 'Patient Self-Approving Report',
    collection: 'reports',
    operation: 'update',
    expectedResult: 'PERMISSION_DENIED',
    rationale: 'Only DOCTOR or ADMIN can update report verification status.',
  },
  {
    id: 9,
    name: 'Patient Self-Verifying Payment',
    collection: 'payments',
    operation: 'update',
    expectedResult: 'PERMISSION_DENIED',
    rationale: 'Only ADMIN or SUPER_ADMIN can update payments.',
  },
  {
    id: 10,
    name: 'Staff Accessing System Settings',
    collection: 'systemSettings',
    operation: 'get',
    expectedResult: 'PERMISSION_DENIED',
    rationale: 'systemSettings strictly restricted to SUPER_ADMIN.',
  },
  {
    id: 11,
    name: 'Audit Log Tampering',
    collection: 'auditLogs',
    operation: 'delete',
    expectedResult: 'PERMISSION_DENIED',
    rationale: 'auditLogs update and delete are unconditionally denied.',
  },
  {
    id: 12,
    name: 'Unverified Email Spoof',
    collection: 'bookings',
    operation: 'create',
    expectedResult: 'PERMISSION_DENIED',
    rationale: 'isSignedIn() mandates request.auth.token.email_verified == true.',
  },
];
