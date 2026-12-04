import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  DEFAULT_SITE_CONTENT,
  DEFAULT_SYSTEM_SETTING,
  SEED_BRANCHES,
  SEED_DOCTORS,
  SEED_PACKAGES,
  SEED_TESTS,
} from '../data/seedCatalog.ts';
import type {
  AuditLog,
  Booking,
  Branch,
  DiagnosticTest,
  Doctor,
  FamilyMember,
  HealthPackage,
  NotificationItem,
  Payment,
  Report,
  SiteContent,
  SystemSetting,
  UserRole,
  VisitorLog,
} from '../types/diagnostic.ts';

export interface StaffCredentialRecord {
  uid: string;
  loginId: string;
  displayName: string;
  email: string;
  phone: string;
  role: Exclude<UserRole, 'PATIENT'>;
  branchId: string;
  active: boolean;
  permissions: string;
  passwordSalt: string;
  passwordHash: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface PatientRecord {
  uid: string;
  phone: string;
  displayName: string;
  email: string;
  age?: number;
  gender?: 'Male' | 'Female' | 'Other';
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PortalDatabase {
  credentials: StaffCredentialRecord[];
  patients: PatientRecord[];
  branches: Branch[];
  tests: DiagnosticTest[];
  packages: HealthPackage[];
  doctors: Doctor[];
  familyMembers: FamilyMember[];
  bookings: Booking[];
  reports: Report[];
  payments: Payment[];
  notifications: NotificationItem[];
  auditLogs: AuditLog[];
  visitors: VisitorLog[];
  siteContent: SiteContent;
  systemSettings: SystemSetting;
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_FILE = path.resolve(DATA_DIR, 'lifecare-db.json');

if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

function createInitialDb(): PortalDatabase {
  return {
    credentials: [],
    patients: [],
    branches: SEED_BRANCHES,
    tests: SEED_TESTS,
    packages: SEED_PACKAGES,
    doctors: SEED_DOCTORS,
    familyMembers: [],
    bookings: [],
    reports: [],
    payments: [],
    notifications: [],
    auditLogs: [],
    visitors: [],
    siteContent: DEFAULT_SITE_CONTENT,
    systemSettings: DEFAULT_SYSTEM_SETTING,
  };
}

let cachedDb: PortalDatabase | null = null;

export function readDb(): PortalDatabase {
  if (cachedDb) {
    return cachedDb;
  }
  if (!fs.existsSync(DB_FILE)) {
    const initial = createInitialDb();
    fs.writeFileSync(DB_FILE, JSON.stringify(initial, null, 2), 'utf8');
    cachedDb = initial;
    return initial;
  }
  try {
    const raw = fs.readFileSync(DB_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<PortalDatabase>;
    const base = createInitialDb();
    cachedDb = {
      ...base,
      ...parsed,
      branches: parsed.branches?.length ? parsed.branches : base.branches,
      tests: parsed.tests?.length ? parsed.tests : base.tests,
      packages: parsed.packages?.length ? parsed.packages : base.packages,
      doctors: parsed.doctors?.length ? parsed.doctors : base.doctors,
      visitors: Array.isArray(parsed.visitors) ? parsed.visitors : [],
      siteContent: { ...base.siteContent, ...(parsed.siteContent || {}) },
      systemSettings: { ...base.systemSettings, ...(parsed.systemSettings || {}) },
    };
    return cachedDb;
  } catch {
    const fallback = createInitialDb();
    cachedDb = fallback;
    return fallback;
  }
}

export function writeDb(db: PortalDatabase): void {
  cachedDb = db;
  const tmpFile = path.resolve(DATA_DIR, `lifecare-db.${crypto.randomUUID()}.tmp`);
  fs.writeFileSync(tmpFile, JSON.stringify(db, null, 2), 'utf8');
  fs.renameSync(tmpFile, DB_FILE);
}

export function hashPassword(password: string): { salt: string; hash: string } {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return { salt, hash: derived };
}

export function verifyPassword(
  password: string,
  salt: string,
  expectedHash: string
): boolean {
  const derived = crypto.scryptSync(password, salt, 64);
  const expectedBuf = Buffer.from(expectedHash, 'hex');
  if (derived.length !== expectedBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(derived, expectedBuf);
}

export function normalizePhone(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 10) {
    return `+91${digits}`;
  }
  if (digits.length === 12 && digits.startsWith('91')) {
    return `+${digits}`;
  }
  return digits.length >= 10 ? `+${digits}` : raw.trim();
}

export function appendAudit(
  db: PortalDatabase,
  entry: Omit<AuditLog, 'id' | 'createdAt'>
): void {
  db.auditLogs.unshift({
    id: `audit-${crypto.randomUUID().slice(0, 12)}`,
    ...entry,
    createdAt: new Date().toISOString(),
  });
  if (db.auditLogs.length > 2000) {
    db.auditLogs.length = 2000;
  }
}

export function appendNotification(
  db: PortalDatabase,
  item: Omit<NotificationItem, 'id' | 'createdAt' | 'read'>
): void {
  db.notifications.unshift({
    id: `notif-${crypto.randomUUID().slice(0, 12)}`,
    ...item,
    read: false,
    createdAt: new Date().toISOString(),
  });
}
