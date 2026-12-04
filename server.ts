import express from 'express';
import multer from 'multer';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import { z } from 'zod';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { createServer as createViteServer } from 'vite';
import {
  appendAudit,
  appendNotification,
  hashPassword,
  normalizePhone,
  readDb,
  verifyPassword,
  writeDb,
  type StaffCredentialRecord,
} from './src/server/store.ts';
import type {
  Booking,
  BookingStatus,
  Branch,
  DiagnosticTest,
  Doctor,
  FamilyMember,
  HealthPackage,
  Payment,
  Report,
  UserRole,
} from './src/types/diagnostic.ts';

dotenv.config();

const PORT = 3000;
const ROOT_DIR = process.cwd();
const UPLOADS_DIR = path.resolve(ROOT_DIR, 'uploads');
const PUBLIC_IMAGES_DIR = path.resolve(UPLOADS_DIR, 'public-images');
const PAYMENT_PROOFS_DIR = path.resolve(UPLOADS_DIR, 'payment-proofs');

if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}
if (!fs.existsSync(PUBLIC_IMAGES_DIR)) {
  fs.mkdirSync(PUBLIC_IMAGES_DIR, { recursive: true });
}
if (!fs.existsSync(PAYMENT_PROOFS_DIR)) {
  fs.mkdirSync(PAYMENT_PROOFS_DIR, { recursive: true });
}

function detectVerifiedImageExt(buf: Buffer): 'png' | 'jpg' | 'webp' | null {
  if (buf.length >= 8 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) {
    return 'png';
  }
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return 'jpg';
  }
  if (
    buf.length >= 12 &&
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'webp';
  }
  return null;
}

function sanitizeAssetUrl(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 600) return undefined;
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return trimmed;
  if (trimmed.startsWith('https://') || trimmed.startsWith('http://')) return trimmed;
  return undefined;
}

function pdfSafe(input: unknown): string {
  return String(input ?? '')
    .replaceAll('₹', 'Rs. ')
    .replaceAll('–', '-')
    .replaceAll('—', '-')
    .replaceAll('·', '-')
    .replaceAll('•', '-')
    .replaceAll('’', "'")
    .replaceAll('‘', "'")
    .replaceAll('“', '"')
    .replaceAll('”', '"')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/[^\x20-\x7E]/g, '')
    .trim();
}

const SESSION_SECRET =
  process.env.PORTAL_SESSION_SECRET ||
  process.env.REPORT_SIGNING_SECRET ||
  crypto.randomBytes(32).toString('hex');

interface SessionPayload {
  uid: string;
  loginId: string;
  displayName: string;
  email: string;
  phone: string;
  role: UserRole;
  branchId: string;
  exp: number;
}

interface AuthedRequest extends express.Request {
  session?: SessionPayload;
}

function signToken(payload: object): string {
  const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

function verifyToken<T>(token: string): T | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expected = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expBuf)) return null;
  try {
    return JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as T;
  } catch {
    return null;
  }
}

function sanitizeCredential(cred: StaffCredentialRecord) {
  return {
    uid: cred.uid,
    loginId: cred.loginId,
    displayName: cred.displayName,
    email: cred.email,
    phone: cred.phone,
    role: cred.role,
    branchId: cred.branchId,
    active: cred.active,
    permissions: cred.permissions,
    createdBy: cred.createdBy,
    createdAt: cred.createdAt,
    updatedAt: cred.updatedAt,
  };
}

function authenticateSession(authHeader: string | undefined): SessionPayload | null {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const raw = authHeader.slice('Bearer '.length).trim();
  if (!raw || raw.length > 4096) return null;

  const decoded = verifyToken<SessionPayload>(raw);
  if (!decoded || typeof decoded.exp !== 'number' || decoded.exp < Date.now()) {
    return null;
  }

  const db = readDb();
  if (decoded.role === 'PATIENT') {
    const patient = db.patients.find((p) => p.uid === decoded.uid);
    if (!patient || !patient.active) return null;
    return decoded;
  }

  // Env Super Admin override check
  if (
    decoded.role === 'SUPER_ADMIN' &&
    process.env.SUPER_ADMIN_ID &&
    decoded.loginId === process.env.SUPER_ADMIN_ID
  ) {
    return decoded;
  }

  const cred = db.credentials.find((c) => c.uid === decoded.uid);
  if (!cred || !cred.active || cred.role !== decoded.role) {
    return null;
  }
  return decoded;
}

function requireAuth(allowedRoles?: UserRole[]) {
  return (
    req: AuthedRequest,
    res: express.Response,
    next: express.NextFunction
  ) => {
    const session = authenticateSession(req.headers.authorization);
    if (!session) {
      return res.status(401).json({ error: 'Authentication required. Please sign in.' });
    }
    if (allowedRoles && !allowedRoles.includes(session.role)) {
      return res.status(403).json({
        error: `Access denied. Required portal role: ${allowedRoles.join(' or ')}.`,
      });
    }
    req.session = session;
    return next();
  };
}

// Rate limiting and login lockout protection
const apiBuckets = new Map<string, { count: number; resetAt: number }>();
function apiRateLimiter(
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
) {
  const ip = req.ip || 'unknown';
  const now = Date.now();
  const bucket = apiBuckets.get(ip);
  if (!bucket || bucket.resetAt <= now) {
    apiBuckets.set(ip, { count: 1, resetAt: now + 60_000 });
    return next();
  }
  bucket.count += 1;
  if (bucket.count > 180) {
    return res.status(429).json({ error: 'Rate limit exceeded. Please wait a minute.' });
  }
  return next();
}

const loginFailures = new Map<string, { count: number; lockedUntil: number }>();
function isLockedOut(key: string): number {
  const entry = loginFailures.get(key);
  if (!entry) return 0;
  if (entry.lockedUntil > Date.now()) {
    return Math.ceil((entry.lockedUntil - Date.now()) / 1000);
  }
  if (entry.lockedUntil > 0 && entry.lockedUntil <= Date.now()) {
    loginFailures.delete(key);
  }
  return 0;
}

function recordFailure(key: string) {
  const entry = loginFailures.get(key) || { count: 0, lockedUntil: 0 };
  entry.count += 1;
  if (entry.count >= 5) {
    entry.lockedUntil = Date.now() + 5 * 60_000;
  }
  loginFailures.set(key, entry);
}

function clearFailures(key: string) {
  loginFailures.delete(key);
}

// OTP store in server memory
const otpStore = new Map<
  string,
  { otpHash: string; exp: number; attempts: number }
>();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
});

const imageUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
});

const bootstrapSuperSchema = z.object({
  loginId: z.string().min(3).max(80),
  displayName: z.string().min(2).max(120),
  email: z.string().email().max(200),
  password: z.string().min(8).max(128),
});

const portalLoginSchema = z.object({
  loginId: z.string().min(2).max(120),
  password: z.string().min(1).max(128),
  expectedRole: z.enum(['SUPER_ADMIN', 'ADMIN', 'STAFF', 'DOCTOR']),
});

const otpRequestSchema = z.object({
  phone: z.string().min(10).max(20),
});

const otpVerifySchema = z.object({
  phone: z.string().min(10).max(20),
  otp: z.string().regex(/^\d{6}$/),
  displayName: z.string().max(120).optional(),
});

const createCredSchema = z.object({
  loginId: z.string().min(3).max(80),
  displayName: z.string().min(2).max(120),
  email: z.string().email().max(200).or(z.literal('')).default(''),
  phone: z.string().max(24).default(''),
  role: z.enum(['SUPER_ADMIN', 'ADMIN', 'STAFF', 'DOCTOR']),
  branchId: z.string().min(1).max(128),
  permissions: z.string().max(500).default(''),
  password: z.string().min(8).max(128),
});

const updateCredSchema = z.object({
  displayName: z.string().min(2).max(120).optional(),
  role: z.enum(['SUPER_ADMIN', 'ADMIN', 'STAFF', 'DOCTOR']).optional(),
  branchId: z.string().min(1).max(128).optional(),
  permissions: z.string().max(500).optional(),
  active: z.boolean().optional(),
  newPassword: z.string().min(8).max(128).optional(),
});

const createBookingSchema = z.object({
  patientName: z.string().min(2).max(120),
  patientEmail: z.string().max(200).optional().default(''),
  patientPhone: z.string().min(10).max(24),
  age: z.number().min(0).max(130),
  gender: z.enum(['Male', 'Female', 'Other']),
  branchId: z.string().min(1).max(128),
  collectionType: z.enum(['HOME_COLLECTION', 'LAB_VISIT']),
  address: z.string().max(400).optional().default(''),
  bookingDate: z.string().min(8).max(20),
  timeSlot: z.string().min(3).max(40),
  itemsSummary: z.string().min(1).max(800),
  totalAmount: z.number().min(0).max(1000000),
  notes: z.string().max(500).optional().default(''),
  paymentMethod: z.enum(['CASH', 'UPI', 'ONLINE']),
  transactionRef: z.string().max(100).optional().default(''),
});

const patientPaySchema = z.object({
  method: z.enum(['UPI', 'ONLINE']),
  transactionRef: z.string().trim().min(6).max(80),
});

const signedUrlSchema = z.object({
  fileId: z.string().regex(/^[a-zA-Z0-9_-]+\.pdf$/),
  reportNumber: z.string().min(2).max(40),
});

const invoicePdfSchema = z.object({
  invoiceNumber: z.string().min(3).max(40),
  bookingCode: z.string().min(4).max(32),
  patientName: z.string().min(2).max(120),
  patientPhone: z.string().min(4).max(24),
  itemsSummary: z.string().min(1).max(800),
  amount: z.number().min(0).max(1000000),
  method: z.enum(['CASH', 'UPI', 'ONLINE']),
  status: z.enum(['PENDING', 'UNDER_REVIEW', 'VERIFIED', 'REFUNDED', 'FAILED']),
  issuedAt: z.string().min(8).max(40),
});

async function startServer() {
  const app = express();
  app.set('trust proxy', true);
  app.use(express.json({ limit: '1mb' }));

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  app.use('/api', apiRateLimiter);

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'LIFE CARE DIAGNOSTIC CENTRE' });
  });

  // Public Catalog (no PII, no credentials)
  app.get('/api/public/catalog', (_req, res) => {
    const db = readDb();
    res.json({
      tests: db.tests,
      packages: db.packages,
      branches: db.branches,
      doctors: db.doctors,
      siteContent: db.siteContent,
      paymentConfig: {
        upiId: db.systemSettings.upiId || 'lifecare.diagnostics@upi',
        paymentMerchantName:
          db.systemSettings.paymentMerchantName || 'LIFE CARE DIAGNOSTIC CENTRE',
        paymentQrUrl: db.systemSettings.paymentQrUrl || '',
        enableUpiPayment: db.systemSettings.enableUpiPayment,
        enableOnlineGateway: db.systemSettings.enableOnlineGateway,
      },
    });
  });

  // Public Website Visitor Tracking (anonymized page, device, session key)
  app.post('/api/public/visit', (req, res) => {
    const page = typeof req.body?.page === 'string' ? req.body.page.trim().slice(0, 60) : 'home';
    const rawDevice = req.body?.deviceType;
    const deviceType: 'Desktop' | 'Mobile' | 'Tablet' =
      rawDevice === 'Mobile' || rawDevice === 'Tablet' ? rawDevice : 'Desktop';
    const sessionKey =
      typeof req.body?.sessionKey === 'string' && req.body.sessionKey.trim()
        ? req.body.sessionKey.trim().slice(0, 64)
        : `ses-${crypto.randomUUID().slice(0, 8)}`;
    const referrer =
      typeof req.body?.referrer === 'string' && req.body.referrer.trim()
        ? req.body.referrer.trim().slice(0, 120)
        : 'Direct';

    const db = readDb();
    db.visitors.unshift({
      id: `vis-${crypto.randomUUID().slice(0, 10)}`,
      page,
      deviceType,
      sessionKey,
      referrer,
      visitedAt: new Date().toISOString(),
    });
    if (db.visitors.length > 5000) {
      db.visitors = db.visitors.slice(0, 5000);
    }
    writeDb(db);
    return res.json({ tracked: true });
  });

  // Publicly accessible Super-Admin uploaded frontend images (safe validated files)
  app.get('/api/public/images/:fileId', (req, res) => {
    const fileId = String(req.params.fileId || '');
    if (!/^[a-zA-Z0-9_-]+\.(png|jpg|jpeg|webp)$/.test(fileId)) {
      return res.status(400).json({ error: 'Invalid image identifier.' });
    }
    const targetPath = path.resolve(PUBLIC_IMAGES_DIR, fileId);
    if (!targetPath.startsWith(PUBLIC_IMAGES_DIR + path.sep)) {
      return res.status(403).json({ error: 'Access denied.' });
    }
    if (!fs.existsSync(targetPath)) {
      return res.status(404).json({ error: 'Image not found.' });
    }
    res.setHeader('Cache-Control', 'public, max-age=86400');
    return res.sendFile(targetPath);
  });

  // Check if Super Admin first-run setup is required
  app.get('/api/portal-auth/super-admin-status', (_req, res) => {
    const db = readDb();
    const envConfigured = Boolean(
      process.env.SUPER_ADMIN_ID && process.env.SUPER_ADMIN_PASSWORD
    );
    const hasSuperCred = db.credentials.some((c) => c.role === 'SUPER_ADMIN');
    res.json({
      initialized: envConfigured || hasSuperCred,
      envConfigured,
    });
  });

  // One-time Super Admin Claim / Setup route (locks itself once claimed or when env configured)
  app.post('/api/portal-auth/bootstrap-super-admin', (req, res) => {
    if (process.env.SUPER_ADMIN_ID && process.env.SUPER_ADMIN_PASSWORD) {
      return res
        .status(409)
        .json({ error: 'Super Admin is already configured via environment secrets.' });
    }
    const db = readDb();
    if (db.credentials.some((c) => c.role === 'SUPER_ADMIN')) {
      return res
        .status(409)
        .json({ error: 'Super Admin account has already been initialized.' });
    }

    const parsed = bootstrapSuperSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: 'Provide a valid Super Admin ID (min 3 chars), email, and password (min 8 chars).',
      });
    }

    const now = new Date().toISOString();
    const { salt, hash } = hashPassword(parsed.data.password);
    const cred: StaffCredentialRecord = {
      uid: `sa-${crypto.randomUUID().slice(0, 10)}`,
      loginId: parsed.data.loginId.trim(),
      displayName: parsed.data.displayName.trim(),
      email: parsed.data.email.trim(),
      phone: '',
      role: 'SUPER_ADMIN',
      branchId: db.branches[0]?.id || 'branch-indiranagar',
      active: true,
      permissions: 'FULL_SYSTEM_ACCESS',
      passwordSalt: salt,
      passwordHash: hash,
      createdBy: 'FIRST_RUN_BOOTSTRAP',
      createdAt: now,
      updatedAt: now,
    };

    db.credentials.push(cred);
    appendAudit(db, {
      actorUid: cred.uid,
      actorEmail: cred.email,
      actorRole: 'SUPER_ADMIN',
      action: 'SUPER_ADMIN_INITIALIZED',
      resourceType: 'credentials',
      resourceId: cred.uid,
      details: `Super Admin ID ${cred.loginId} claimed`,
    });
    writeDb(db);

    const ttlMs = (db.systemSettings.sessionTimeoutMinutes || 120) * 60_000;
    const session: SessionPayload = {
      uid: cred.uid,
      loginId: cred.loginId,
      displayName: cred.displayName,
      email: cred.email,
      phone: '',
      role: 'SUPER_ADMIN',
      branchId: cred.branchId,
      exp: Date.now() + ttlMs,
    };

    return res.json({
      token: signToken(session),
      user: sanitizeCredential(cred),
    });
  });

  // Role-gated ID + Password login for SUPER_ADMIN, ADMIN, STAFF, DOCTOR
  app.post('/api/portal-auth/login', (req, res) => {
    const parsed = portalLoginSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Enter valid Login ID and Password.' });
    }

    const { loginId, password, expectedRole } = parsed.data;
    const lockKey = `${expectedRole}:${loginId.trim().toLowerCase()}:${req.ip}`;
    const waitSecs = isLockedOut(lockKey);
    if (waitSecs > 0) {
      return res.status(429).json({
        error: `Too many failed attempts. Try again in ${waitSecs} seconds.`,
      });
    }

    const db = readDb();
    const ttlMs = (db.systemSettings.sessionTimeoutMinutes || 120) * 60_000;

    // Environment override for Super Admin
    if (
      expectedRole === 'SUPER_ADMIN' &&
      process.env.SUPER_ADMIN_ID &&
      process.env.SUPER_ADMIN_PASSWORD
    ) {
      const idMatch = loginId.trim() === process.env.SUPER_ADMIN_ID;
      const pwBuf = Buffer.from(password);
      const envBuf = Buffer.from(process.env.SUPER_ADMIN_PASSWORD);
      const pwMatch =
        pwBuf.length === envBuf.length && crypto.timingSafeEqual(pwBuf, envBuf);

      if (idMatch && pwMatch) {
        clearFailures(lockKey);
        const session: SessionPayload = {
          uid: 'env-super-admin',
          loginId: process.env.SUPER_ADMIN_ID,
          displayName: 'Super Administrator',
          email: 'superadmin@lifecarediagnostics.in',
          phone: '',
          role: 'SUPER_ADMIN',
          branchId: db.branches[0]?.id || 'branch-indiranagar',
          exp: Date.now() + ttlMs,
        };
        appendAudit(db, {
          actorUid: session.uid,
          actorEmail: session.loginId,
          actorRole: 'SUPER_ADMIN',
          action: 'PORTAL_LOGIN',
          resourceType: 'session',
          resourceId: session.uid,
          details: 'Super Admin signed in via environment secret',
        });
        writeDb(db);
        return res.json({
          token: signToken(session),
          user: {
            uid: session.uid,
            loginId: session.loginId,
            displayName: session.displayName,
            email: session.email,
            phone: '',
            role: 'SUPER_ADMIN',
            branchId: session.branchId,
            active: true,
          },
        });
      }
    }

    const cred = db.credentials.find(
      (c) => c.loginId.toLowerCase() === loginId.trim().toLowerCase()
    );

    if (!cred || !verifyPassword(password, cred.passwordSalt, cred.passwordHash)) {
      recordFailure(lockKey);
      return res.status(401).json({ error: 'Invalid Login ID or Password.' });
    }

    if (cred.role !== expectedRole) {
      recordFailure(lockKey);
      return res.status(403).json({
        error: `This ID is not authorized for the ${expectedRole.replace('_', ' ')} portal.`,
      });
    }

    if (!cred.active) {
      return res.status(403).json({
        error: 'This portal account has been suspended by Super Admin.',
      });
    }

    clearFailures(lockKey);
    const session: SessionPayload = {
      uid: cred.uid,
      loginId: cred.loginId,
      displayName: cred.displayName,
      email: cred.email,
      phone: cred.phone,
      role: cred.role,
      branchId: cred.branchId,
      exp: Date.now() + ttlMs,
    };

    appendAudit(db, {
      actorUid: cred.uid,
      actorEmail: cred.email || cred.loginId,
      actorRole: cred.role,
      action: 'PORTAL_LOGIN',
      resourceType: 'credentials',
      resourceId: cred.uid,
      details: `${cred.role} portal login (${cred.loginId})`,
    });
    writeDb(db);

    return res.json({
      token: signToken(session),
      user: sanitizeCredential(cred),
    });
  });

  // Patient Mobile Number + OTP Request
  app.post('/api/patient-auth/request-otp', (req, res) => {
    const parsed = otpRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Enter a valid 10-digit mobile number.' });
    }

    const phone = normalizePhone(parsed.data.phone);
    if (phone.replace(/\D/g, '').length < 10) {
      return res.status(400).json({ error: 'Enter a valid 10-digit mobile number.' });
    }

    const lockKey = `OTP_REQ:${phone}:${req.ip}`;
    const waitSecs = isLockedOut(lockKey);
    if (waitSecs > 0) {
      return res.status(429).json({
        error: `Too many OTP attempts. Please wait ${waitSecs} seconds.`,
      });
    }

    const otp = String(crypto.randomInt(100000, 999999));
    const otpHash = crypto
      .createHmac('sha256', SESSION_SECRET)
      .update(`${phone}:${otp}`)
      .digest('hex');

    otpStore.set(phone, {
      otpHash,
      exp: Date.now() + 5 * 60_000,
      attempts: 0,
    });

    const smsConfigured = Boolean(process.env.SMS_API_KEY);
    const maskedPhone = `${phone.slice(0, 4)}****${phone.slice(-3)}`;

    if (smsConfigured) {
      // Integration point for external SMS provider when SMS_API_KEY is configured
      return res.json({
        sent: true,
        channel: 'SMS',
        maskedPhone,
        expiresInSeconds: 300,
      });
    }

    // Honest preview verification mode when SMS provider is not configured
    return res.json({
      sent: true,
      channel: 'PREVIEW_VERIFICATION',
      maskedPhone,
      expiresInSeconds: 300,
      previewOtp: otp,
    });
  });

  // Patient Mobile Number + OTP Verification
  app.post('/api/patient-auth/verify-otp', (req, res) => {
    const parsed = otpVerifySchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Enter a valid mobile number and 6-digit OTP.' });
    }

    const phone = normalizePhone(parsed.data.phone);
    const lockKey = `OTP_VERIFY:${phone}:${req.ip}`;
    const waitSecs = isLockedOut(lockKey);
    if (waitSecs > 0) {
      return res.status(429).json({
        error: `Account temporarily locked. Try again in ${waitSecs} seconds.`,
      });
    }

    const record = otpStore.get(phone);
    if (!record || record.exp < Date.now()) {
      recordFailure(lockKey);
      return res.status(401).json({ error: 'OTP expired or not requested. Request a new OTP.' });
    }

    record.attempts += 1;
    if (record.attempts > 5) {
      otpStore.delete(phone);
      recordFailure(lockKey);
      return res.status(429).json({ error: 'Maximum OTP attempts exceeded. Request a new OTP.' });
    }

    const expectedHash = crypto
      .createHmac('sha256', SESSION_SECRET)
      .update(`${phone}:${parsed.data.otp}`)
      .digest('hex');

    const ok = crypto.timingSafeEqual(
      Buffer.from(record.otpHash, 'hex'),
      Buffer.from(expectedHash, 'hex')
    );

    if (!ok) {
      recordFailure(lockKey);
      return res.status(401).json({ error: 'Incorrect 6-digit OTP.' });
    }

    otpStore.delete(phone);
    clearFailures(lockKey);

    const db = readDb();
    const now = new Date().toISOString();
    let patient = db.patients.find((p) => p.phone === phone);

    if (!patient) {
      patient = {
        uid: `pat-${crypto.randomUUID().slice(0, 12)}`,
        phone,
        displayName: parsed.data.displayName?.trim() || `Patient (${phone.slice(-4)})`,
        email: '',
        active: true,
        createdAt: now,
        updatedAt: now,
      };
      db.patients.push(patient);
    } else if (parsed.data.displayName?.trim() && patient.displayName.startsWith('Patient (')) {
      patient.displayName = parsed.data.displayName.trim();
      patient.updatedAt = now;
    }

    if (!patient.active) {
      return res.status(403).json({ error: 'Patient account is suspended.' });
    }

    const ttlMs = (db.systemSettings.sessionTimeoutMinutes || 120) * 60_000;
    const session: SessionPayload = {
      uid: patient.uid,
      loginId: patient.phone,
      displayName: patient.displayName,
      email: patient.email,
      phone: patient.phone,
      role: 'PATIENT',
      branchId: 'branch-indiranagar',
      exp: Date.now() + ttlMs,
    };

    appendAudit(db, {
      actorUid: patient.uid,
      actorEmail: patient.phone,
      actorRole: 'PATIENT',
      action: 'PATIENT_OTP_LOGIN',
      resourceType: 'patients',
      resourceId: patient.uid,
      details: `Verified mobile OTP login (${phone})`,
    });
    writeDb(db);

    return res.json({
      token: signToken(session),
      user: {
        uid: patient.uid,
        loginId: patient.phone,
        displayName: patient.displayName,
        email: patient.email,
        phone: patient.phone,
        role: 'PATIENT' as UserRole,
        branchId: 'branch-indiranagar',
        active: true,
      },
    });
  });

  app.get('/api/portal-auth/me', requireAuth(), (req: AuthedRequest, res) => {
    const s = req.session!;
    return res.json({
      user: {
        uid: s.uid,
        loginId: s.loginId,
        displayName: s.displayName,
        email: s.email,
        phone: s.phone,
        role: s.role,
        branchId: s.branchId,
        active: true,
      },
    });
  });

  // Role-Scoped Portal Data Endpoint
  app.get('/api/portal/data', requireAuth(), (req: AuthedRequest, res) => {
    const s = req.session!;
    const db = readDb();

    if (s.role === 'PATIENT') {
      const myBookings = db.bookings.filter(
        (b) =>
          b.patientUid === s.uid ||
          (s.phone && normalizePhone(b.patientPhone) === s.phone)
      );
      const myBookingIds = new Set(myBookings.map((b) => b.id));
      const myPayments = db.payments.filter(
        (p) => p.patientUid === s.uid || myBookingIds.has(p.bookingId)
      );
      const verifiedBookingIds = new Set(
        myPayments.filter((p) => p.status === 'VERIFIED').map((p) => p.bookingId)
      );
      for (const b of myBookings) {
        if (b.paymentStatus === 'VERIFIED') {
          verifiedBookingIds.add(b.id);
        }
      }
      const myReports = db.reports
        .filter(
          (r) =>
            (r.patientUid === s.uid || myBookingIds.has(r.bookingId)) &&
            r.status === 'APPROVED'
        )
        .map((r) =>
          verifiedBookingIds.has(r.bookingId)
            ? r
            : { ...r, fileId: '' }
        );
      const myFamily = db.familyMembers.filter((f) => f.ownerUid === s.uid);
      const myNotifs = db.notifications.filter((n) => n.recipientUid === s.uid);

      return res.json({
        bookings: myBookings,
        reports: myReports,
        payments: myPayments,
        familyMembers: myFamily,
        notifications: myNotifs,
        paymentConfig: {
          upiId: db.systemSettings.upiId || 'lifecare.diagnostics@upi',
          paymentMerchantName:
            db.systemSettings.paymentMerchantName || 'LIFE CARE DIAGNOSTIC CENTRE',
          paymentQrUrl: db.systemSettings.paymentQrUrl || '',
          enableUpiPayment: db.systemSettings.enableUpiPayment,
          enableOnlineGateway: db.systemSettings.enableOnlineGateway,
        },
      });
    }

    if (s.role === 'STAFF') {
      const staffBookings = db.bookings
        .filter((b) => !b.assignedStaffUid || b.assignedStaffUid === s.uid)
        .map((b) => ({
          ...b,
          totalAmount: 0, // Strip financial details for Staff role
        }));
      return res.json({
        bookings: staffBookings,
      });
    }

    if (s.role === 'DOCTOR') {
      return res.json({
        bookings: db.bookings,
        reports: db.reports,
        doctors: db.doctors,
      });
    }

    if (s.role === 'ADMIN') {
      return res.json({
        bookings: db.bookings,
        reports: db.reports,
        payments: db.payments,
        patients: db.patients,
        staffList: db.credentials
          .filter((c) => c.role === 'STAFF' || c.role === 'DOCTOR')
          .map(sanitizeCredential),
        tests: db.tests,
        packages: db.packages,
        doctors: db.doctors,
        branches: db.branches,
        siteContent: db.siteContent,
        systemSettings: db.systemSettings,
      });
    }

    // SUPER_ADMIN
    return res.json({
      credentials: db.credentials.map(sanitizeCredential),
      patients: db.patients,
      bookings: db.bookings,
      reports: db.reports,
      payments: db.payments,
      branches: db.branches,
      tests: db.tests,
      packages: db.packages,
      doctors: db.doctors,
      auditLogs: db.auditLogs,
      visitors: db.visitors,
      siteContent: db.siteContent,
      systemSettings: db.systemSettings,
    });
  });

  // Super Admin Credential Issuance & Governance
  app.post(
    '/api/super-admin/credentials',
    requireAuth(['SUPER_ADMIN']),
    (req: AuthedRequest, res) => {
      const s = req.session!;
      const parsed = createCredSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({
          error: 'Check fields: Login ID (3+ chars) and Password (8+ chars) required.',
        });
      }

      const db = readDb();
      const loginId = parsed.data.loginId.trim();
      if (
        db.credentials.some(
          (c) => c.loginId.toLowerCase() === loginId.toLowerCase()
        )
      ) {
        return res.status(409).json({ error: `Login ID "${loginId}" already exists.` });
      }

      const now = new Date().toISOString();
      const { salt, hash } = hashPassword(parsed.data.password);
      const cred: StaffCredentialRecord = {
        uid: `usr-${crypto.randomUUID().slice(0, 10)}`,
        loginId,
        displayName: parsed.data.displayName.trim(),
        email: parsed.data.email.trim(),
        phone: parsed.data.phone.trim(),
        role: parsed.data.role,
        branchId: parsed.data.branchId,
        active: true,
        permissions: parsed.data.permissions.trim(),
        passwordSalt: salt,
        passwordHash: hash,
        createdBy: s.loginId,
        createdAt: now,
        updatedAt: now,
      };

      db.credentials.push(cred);
      appendAudit(db, {
        actorUid: s.uid,
        actorEmail: s.loginId,
        actorRole: s.role,
        action: 'PORTAL_CREDENTIAL_ISSUED',
        resourceType: 'credentials',
        resourceId: cred.uid,
        details: `Issued ${cred.role} ID ${cred.loginId} to ${cred.displayName}`,
      });
      writeDb(db);

      return res.json({ credential: sanitizeCredential(cred) });
    }
  );

  app.patch(
    '/api/super-admin/credentials/:uid',
    requireAuth(['SUPER_ADMIN']),
    (req: AuthedRequest, res) => {
      const s = req.session!;
      const parsed = updateCredSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: 'Invalid credential update payload.' });
      }

      const db = readDb();
      const cred = db.credentials.find((c) => c.uid === req.params.uid);
      if (!cred) {
        return res.status(404).json({ error: 'Account not found.' });
      }

      if (parsed.data.displayName !== undefined) cred.displayName = parsed.data.displayName.trim();
      if (parsed.data.role !== undefined) cred.role = parsed.data.role;
      if (parsed.data.branchId !== undefined) cred.branchId = parsed.data.branchId;
      if (parsed.data.permissions !== undefined) cred.permissions = parsed.data.permissions.trim();
      if (parsed.data.active !== undefined) cred.active = parsed.data.active;
      if (parsed.data.newPassword) {
        const { salt, hash } = hashPassword(parsed.data.newPassword);
        cred.passwordSalt = salt;
        cred.passwordHash = hash;
      }
      cred.updatedAt = new Date().toISOString();

      appendAudit(db, {
        actorUid: s.uid,
        actorEmail: s.loginId,
        actorRole: s.role,
        action: 'PORTAL_CREDENTIAL_UPDATED',
        resourceType: 'credentials',
        resourceId: cred.uid,
        details: `Updated ${cred.loginId} (${cred.role} · active=${cred.active})`,
      });
      writeDb(db);

      return res.json({ credential: sanitizeCredential(cred) });
    }
  );

  app.delete(
    '/api/super-admin/credentials/:uid',
    requireAuth(['SUPER_ADMIN']),
    (req: AuthedRequest, res) => {
      const s = req.session!;
      if (req.params.uid === s.uid) {
        return res.status(400).json({ error: 'Cannot delete your active Super Admin account.' });
      }
      const db = readDb();
      const idx = db.credentials.findIndex((c) => c.uid === req.params.uid);
      if (idx === -1) {
        return res.status(404).json({ error: 'Account not found.' });
      }
      const [removed] = db.credentials.splice(idx, 1);
      appendAudit(db, {
        actorUid: s.uid,
        actorEmail: s.loginId,
        actorRole: s.role,
        action: 'PORTAL_CREDENTIAL_REVOKED',
        resourceType: 'credentials',
        resourceId: removed.uid,
        details: `Revoked ${removed.role} ID ${removed.loginId}`,
      });
      writeDb(db);
      return res.json({ deleted: true });
    }
  );

  // Super Admin Branches & Settings & Backup
  app.post(
    '/api/super-admin/branches',
    requireAuth(['SUPER_ADMIN']),
    (req: AuthedRequest, res) => {
      const s = req.session!;
      const body = req.body as Partial<Branch>;
      if (!body.name || !body.code || !body.city || !body.address || !body.phone) {
        return res.status(400).json({ error: 'All branch fields are required.' });
      }
      const db = readDb();
      const branch: Branch = {
        id: `branch-${crypto.randomUUID().slice(0, 8)}`,
        name: String(body.name).trim(),
        code: String(body.code).trim().toUpperCase(),
        city: String(body.city).trim(),
        address: String(body.address).trim(),
        phone: String(body.phone).trim(),
        hours: 'Mon - Sun · 6:30 AM to 8:30 PM',
        homeCollectionAvailable: true,
        active: true,
        createdAt: new Date().toISOString(),
      };
      db.branches.push(branch);
      appendAudit(db, {
        actorUid: s.uid,
        actorEmail: s.loginId,
        actorRole: s.role,
        action: 'BRANCH_CREATED',
        resourceType: 'branches',
        resourceId: branch.id,
        details: `${branch.name} (${branch.code})`,
      });
      writeDb(db);
      return res.json({ branch });
    }
  );

  app.patch(
    '/api/super-admin/branches/:id',
    requireAuth(['SUPER_ADMIN']),
    (req: AuthedRequest, res) => {
      const s = req.session!;
      const db = readDb();
      const branch = db.branches.find((b) => b.id === req.params.id);
      if (!branch) return res.status(404).json({ error: 'Branch not found.' });
      if (typeof req.body?.name === 'string' && req.body.name.trim()) branch.name = req.body.name.trim();
      if (typeof req.body?.code === 'string' && req.body.code.trim()) branch.code = req.body.code.trim().toUpperCase();
      if (typeof req.body?.city === 'string' && req.body.city.trim()) branch.city = req.body.city.trim();
      if (typeof req.body?.address === 'string' && req.body.address.trim()) branch.address = req.body.address.trim();
      if (typeof req.body?.phone === 'string' && req.body.phone.trim()) branch.phone = req.body.phone.trim();
      if (typeof req.body?.hours === 'string' && req.body.hours.trim()) branch.hours = req.body.hours.trim();
      if (typeof req.body?.homeCollectionAvailable === 'boolean') {
        branch.homeCollectionAvailable = req.body.homeCollectionAvailable;
      }
      if (typeof req.body?.active === 'boolean') branch.active = req.body.active;
      appendAudit(db, {
        actorUid: s.uid,
        actorEmail: s.loginId,
        actorRole: s.role,
        action: 'BRANCH_UPDATED',
        resourceType: 'branches',
        resourceId: branch.id,
        details: `${branch.name} (${branch.code})`,
      });
      writeDb(db);
      return res.json({ branch });
    }
  );

  app.delete(
    '/api/super-admin/branches/:id',
    requireAuth(['SUPER_ADMIN']),
    (req: AuthedRequest, res) => {
      const s = req.session!;
      const db = readDb();
      const idx = db.branches.findIndex((b) => b.id === req.params.id);
      if (idx === -1) return res.status(404).json({ error: 'Branch not found.' });
      const [removed] = db.branches.splice(idx, 1);
      appendAudit(db, {
        actorUid: s.uid,
        actorEmail: s.loginId,
        actorRole: s.role,
        action: 'BRANCH_DELETED',
        resourceType: 'branches',
        resourceId: removed.id,
        details: `Deleted branch ${removed.name}`,
      });
      writeDb(db);
      return res.json({ deleted: true });
    }
  );

  // Super Admin Frontend Image Upload (PNG, JPEG, WEBP verified by magic bytes)
  app.post(
    '/api/super-admin/upload-image',
    requireAuth(['SUPER_ADMIN']),
    imageUpload.single('imageFile'),
    (req: AuthedRequest, res) => {
      const s = req.session!;
      const file = req.file;
      if (!file) {
        return res.status(400).json({ error: 'No image file provided.' });
      }
      const verifiedExt = detectVerifiedImageExt(file.buffer);
      if (!verifiedExt) {
        return res.status(400).json({ error: 'Only valid PNG, JPEG, or WEBP images are allowed.' });
      }

      const fileId = `img-${crypto.randomUUID().slice(0, 12)}.${verifiedExt}`;
      const targetPath = path.resolve(PUBLIC_IMAGES_DIR, fileId);
      if (!targetPath.startsWith(PUBLIC_IMAGES_DIR + path.sep)) {
        return res.status(400).json({ error: 'Invalid storage path.' });
      }
      fs.writeFileSync(targetPath, file.buffer);

      const db = readDb();
      appendAudit(db, {
        actorUid: s.uid,
        actorEmail: s.loginId,
        actorRole: s.role,
        action: 'FRONTEND_IMAGE_UPLOADED',
        resourceType: 'siteContent',
        resourceId: fileId,
        details: `Uploaded website image (${path.basename(file.originalname).slice(0, 80)})`,
      });
      writeDb(db);

      return res.json({
        fileId,
        url: `/api/public/images/${fileId}`,
      });
    }
  );

  // Admin / Super Admin Payment QR Code Upload & UPI Config
  app.post(
    '/api/admin/upload-qr',
    requireAuth(['ADMIN', 'SUPER_ADMIN']),
    imageUpload.single('qrFile'),
    (req: AuthedRequest, res) => {
      const s = req.session!;
      const file = req.file;
      if (!file) {
        return res.status(400).json({ error: 'Please select a QR code image file.' });
      }
      const verifiedExt = detectVerifiedImageExt(file.buffer);
      if (!verifiedExt) {
        return res.status(400).json({ error: 'QR code must be a valid PNG, JPEG, or WEBP image.' });
      }

      const fileId = `qr-${crypto.randomUUID().slice(0, 12)}.${verifiedExt}`;
      const targetPath = path.resolve(PUBLIC_IMAGES_DIR, fileId);
      if (!targetPath.startsWith(PUBLIC_IMAGES_DIR + path.sep)) {
        return res.status(400).json({ error: 'Invalid storage path.' });
      }
      fs.writeFileSync(targetPath, file.buffer);

      const db = readDb();
      const url = `/api/public/images/${fileId}`;
      db.systemSettings = {
        ...db.systemSettings,
        paymentQrUrl: url,
        updatedAt: new Date().toISOString(),
      };
      appendAudit(db, {
        actorUid: s.uid,
        actorEmail: s.loginId,
        actorRole: s.role,
        action: 'PAYMENT_QR_UPLOADED',
        resourceType: 'systemSettings',
        resourceId: fileId,
        details: `Updated Payment QR image (${path.basename(file.originalname).slice(0, 80)})`,
      });
      writeDb(db);

      return res.json({ fileId, url, systemSettings: db.systemSettings });
    }
  );

  app.put(
    '/api/admin/payment-config',
    requireAuth(['ADMIN', 'SUPER_ADMIN']),
    (req: AuthedRequest, res) => {
      const s = req.session!;
      const db = readDb();
      const upiId =
        typeof req.body?.upiId === 'string' && req.body.upiId.trim()
          ? req.body.upiId.trim().slice(0, 120)
          : db.systemSettings.upiId || 'lifecare.diagnostics@upi';
      const paymentMerchantName =
        typeof req.body?.paymentMerchantName === 'string' && req.body.paymentMerchantName.trim()
          ? req.body.paymentMerchantName.trim().slice(0, 120)
          : db.systemSettings.paymentMerchantName || 'LIFE CARE DIAGNOSTIC CENTRE';
      let paymentQrUrl = db.systemSettings.paymentQrUrl || '';
      if (req.body?.paymentQrUrl === '') {
        paymentQrUrl = '';
      } else if (req.body?.paymentQrUrl !== undefined) {
        const cleanQr = sanitizeAssetUrl(req.body.paymentQrUrl);
        if (cleanQr) paymentQrUrl = cleanQr;
      }

      db.systemSettings = {
        ...db.systemSettings,
        upiId,
        paymentMerchantName,
        paymentQrUrl,
        ...(typeof req.body?.enableUpiPayment === 'boolean'
          ? { enableUpiPayment: req.body.enableUpiPayment }
          : {}),
        ...(typeof req.body?.enableOnlineGateway === 'boolean'
          ? { enableOnlineGateway: req.body.enableOnlineGateway }
          : {}),
        updatedAt: new Date().toISOString(),
      };
      appendAudit(db, {
        actorUid: s.uid,
        actorEmail: s.loginId,
        actorRole: s.role,
        action: 'PAYMENT_CONFIG_UPDATED',
        resourceType: 'systemSettings',
        resourceId: 'global',
        details: `UPI: ${upiId}`,
      });
      writeDb(db);
      return res.json({ systemSettings: db.systemSettings });
    }
  );

  // Super Admin Full CRUD over Tests, Packages, Doctors, Patients, Bookings & Reports
  app.patch(
    '/api/super-admin/tests/:id',
    requireAuth(['SUPER_ADMIN']),
    (req: AuthedRequest, res) => {
      const s = req.session!;
      const db = readDb();
      const t = db.tests.find((item) => item.id === req.params.id);
      if (!t) return res.status(404).json({ error: 'Test not found.' });
      if (typeof req.body?.name === 'string' && req.body.name.trim()) t.name = req.body.name.trim();
      if (typeof req.body?.code === 'string' && req.body.code.trim()) t.code = req.body.code.trim().toUpperCase();
      if (typeof req.body?.category === 'string' && req.body.category.trim()) t.category = req.body.category.trim();
      if (typeof req.body?.description === 'string') t.description = req.body.description.trim();
      if (typeof req.body?.price === 'number' && req.body.price >= 0) t.price = req.body.price;
      if (typeof req.body?.sampleType === 'string' && req.body.sampleType.trim()) t.sampleType = req.body.sampleType.trim();
      if (typeof req.body?.preparation === 'string') t.preparation = req.body.preparation.trim();
      if (typeof req.body?.turnaroundTime === 'string' && req.body.turnaroundTime.trim()) t.turnaroundTime = req.body.turnaroundTime.trim();
      if (typeof req.body?.fastingRequired === 'boolean') t.fastingRequired = req.body.fastingRequired;
      if (typeof req.body?.active === 'boolean') t.active = req.body.active;
      t.updatedAt = new Date().toISOString();
      appendAudit(db, {
        actorUid: s.uid,
        actorEmail: s.loginId,
        actorRole: s.role,
        action: 'TEST_UPDATED',
        resourceType: 'tests',
        resourceId: t.id,
        details: `${t.code} · ${t.name} (Rs.${t.price})`,
      });
      writeDb(db);
      return res.json({ test: t });
    }
  );

  app.delete(
    '/api/super-admin/tests/:id',
    requireAuth(['SUPER_ADMIN']),
    (req: AuthedRequest, res) => {
      const s = req.session!;
      const db = readDb();
      const idx = db.tests.findIndex((item) => item.id === req.params.id);
      if (idx === -1) return res.status(404).json({ error: 'Test not found.' });
      const [removed] = db.tests.splice(idx, 1);
      appendAudit(db, {
        actorUid: s.uid,
        actorEmail: s.loginId,
        actorRole: s.role,
        action: 'TEST_DELETED',
        resourceType: 'tests',
        resourceId: removed.id,
        details: `Deleted test ${removed.code} (${removed.name})`,
      });
      writeDb(db);
      return res.json({ deleted: true });
    }
  );

  app.patch(
    '/api/super-admin/packages/:id',
    requireAuth(['SUPER_ADMIN']),
    (req: AuthedRequest, res) => {
      const s = req.session!;
      const db = readDb();
      const pkg = db.packages.find((item) => item.id === req.params.id);
      if (!pkg) return res.status(404).json({ error: 'Package not found.' });
      if (typeof req.body?.name === 'string' && req.body.name.trim()) pkg.name = req.body.name.trim();
      if (typeof req.body?.code === 'string' && req.body.code.trim()) pkg.code = req.body.code.trim().toUpperCase();
      if (typeof req.body?.description === 'string') pkg.description = req.body.description.trim();
      if (typeof req.body?.includedTestsSummary === 'string') pkg.includedTestsSummary = req.body.includedTestsSummary.trim();
      if (typeof req.body?.testCount === 'number') pkg.testCount = req.body.testCount;
      if (typeof req.body?.originalPrice === 'number') pkg.originalPrice = req.body.originalPrice;
      if (typeof req.body?.discountedPrice === 'number') pkg.discountedPrice = req.body.discountedPrice;
      if (typeof req.body?.turnaroundTime === 'string' && req.body.turnaroundTime.trim()) pkg.turnaroundTime = req.body.turnaroundTime.trim();
      if (typeof req.body?.fastingRequired === 'boolean') pkg.fastingRequired = req.body.fastingRequired;
      if (typeof req.body?.active === 'boolean') pkg.active = req.body.active;
      pkg.updatedAt = new Date().toISOString();
      appendAudit(db, {
        actorUid: s.uid,
        actorEmail: s.loginId,
        actorRole: s.role,
        action: 'PACKAGE_UPDATED',
        resourceType: 'packages',
        resourceId: pkg.id,
        details: `${pkg.code} · ${pkg.name} (Rs.${pkg.discountedPrice})`,
      });
      writeDb(db);
      return res.json({ package: pkg });
    }
  );

  app.delete(
    '/api/super-admin/packages/:id',
    requireAuth(['SUPER_ADMIN']),
    (req: AuthedRequest, res) => {
      const s = req.session!;
      const db = readDb();
      const idx = db.packages.findIndex((item) => item.id === req.params.id);
      if (idx === -1) return res.status(404).json({ error: 'Package not found.' });
      const [removed] = db.packages.splice(idx, 1);
      appendAudit(db, {
        actorUid: s.uid,
        actorEmail: s.loginId,
        actorRole: s.role,
        action: 'PACKAGE_DELETED',
        resourceType: 'packages',
        resourceId: removed.id,
        details: `Deleted package ${removed.code}`,
      });
      writeDb(db);
      return res.json({ deleted: true });
    }
  );

  app.patch(
    '/api/super-admin/doctors/:id',
    requireAuth(['SUPER_ADMIN']),
    (req: AuthedRequest, res) => {
      const s = req.session!;
      const db = readDb();
      const doc = db.doctors.find((item) => item.id === req.params.id);
      if (!doc) return res.status(404).json({ error: 'Doctor not found.' });
      if (typeof req.body?.name === 'string' && req.body.name.trim()) doc.name = req.body.name.trim();
      if (typeof req.body?.qualification === 'string') doc.qualification = req.body.qualification.trim();
      if (typeof req.body?.specialization === 'string') doc.specialization = req.body.specialization.trim();
      if (typeof req.body?.registrationNumber === 'string') doc.registrationNumber = req.body.registrationNumber.trim();
      if (typeof req.body?.branchId === 'string') doc.branchId = req.body.branchId;
      if (typeof req.body?.experienceYears === 'number') doc.experienceYears = req.body.experienceYears;
      if (typeof req.body?.bio === 'string') doc.bio = req.body.bio.trim();
      if (req.body?.photoUrl !== undefined) {
        const cleanUrl = sanitizeAssetUrl(req.body.photoUrl);
        if (cleanUrl) doc.photoUrl = cleanUrl;
      }
      if (typeof req.body?.active === 'boolean') doc.active = req.body.active;
      appendAudit(db, {
        actorUid: s.uid,
        actorEmail: s.loginId,
        actorRole: s.role,
        action: 'DOCTOR_UPDATED',
        resourceType: 'doctors',
        resourceId: doc.id,
        details: `Updated ${doc.name}`,
      });
      writeDb(db);
      return res.json({ doctor: doc });
    }
  );

  app.delete(
    '/api/super-admin/doctors/:id',
    requireAuth(['SUPER_ADMIN']),
    (req: AuthedRequest, res) => {
      const s = req.session!;
      const db = readDb();
      const idx = db.doctors.findIndex((item) => item.id === req.params.id);
      if (idx === -1) return res.status(404).json({ error: 'Doctor not found.' });
      const [removed] = db.doctors.splice(idx, 1);
      appendAudit(db, {
        actorUid: s.uid,
        actorEmail: s.loginId,
        actorRole: s.role,
        action: 'DOCTOR_DELETED',
        resourceType: 'doctors',
        resourceId: removed.id,
        details: `Removed ${removed.name}`,
      });
      writeDb(db);
      return res.json({ deleted: true });
    }
  );

  app.patch(
    '/api/super-admin/patients/:uid',
    requireAuth(['SUPER_ADMIN']),
    (req: AuthedRequest, res) => {
      const s = req.session!;
      const db = readDb();
      const patient = db.patients.find((p) => p.uid === req.params.uid);
      if (!patient) return res.status(404).json({ error: 'Patient record not found.' });
      if (typeof req.body?.displayName === 'string' && req.body.displayName.trim()) {
        patient.displayName = req.body.displayName.trim().slice(0, 120);
      }
      if (typeof req.body?.email === 'string') {
        patient.email = req.body.email.trim().slice(0, 200);
      }
      if (typeof req.body?.phone === 'string' && req.body.phone.trim()) {
        patient.phone = normalizePhone(req.body.phone);
      }
      if (typeof req.body?.active === 'boolean') {
        patient.active = req.body.active;
      }
      patient.updatedAt = new Date().toISOString();
      appendAudit(db, {
        actorUid: s.uid,
        actorEmail: s.loginId,
        actorRole: s.role,
        action: 'PATIENT_UPDATED_BY_SUPER_ADMIN',
        resourceType: 'patients',
        resourceId: patient.uid,
        details: `${patient.displayName} (${patient.phone} · active=${patient.active})`,
      });
      writeDb(db);
      return res.json({ patient });
    }
  );

  app.delete(
    '/api/super-admin/patients/:uid',
    requireAuth(['SUPER_ADMIN']),
    (req: AuthedRequest, res) => {
      const s = req.session!;
      const db = readDb();
      const idx = db.patients.findIndex((p) => p.uid === req.params.uid);
      if (idx === -1) return res.status(404).json({ error: 'Patient record not found.' });
      const [removed] = db.patients.splice(idx, 1);
      appendAudit(db, {
        actorUid: s.uid,
        actorEmail: s.loginId,
        actorRole: s.role,
        action: 'PATIENT_DELETED_BY_SUPER_ADMIN',
        resourceType: 'patients',
        resourceId: removed.uid,
        details: `Deleted patient ${removed.displayName} (${removed.phone})`,
      });
      writeDb(db);
      return res.json({ deleted: true });
    }
  );

  app.delete(
    '/api/super-admin/bookings/:id',
    requireAuth(['SUPER_ADMIN']),
    (req: AuthedRequest, res) => {
      const s = req.session!;
      const db = readDb();
      const idx = db.bookings.findIndex((b) => b.id === req.params.id);
      if (idx === -1) return res.status(404).json({ error: 'Booking not found.' });
      const [removed] = db.bookings.splice(idx, 1);
      appendAudit(db, {
        actorUid: s.uid,
        actorEmail: s.loginId,
        actorRole: s.role,
        action: 'BOOKING_DELETED',
        resourceType: 'bookings',
        resourceId: removed.id,
        details: `Deleted booking ${removed.bookingCode}`,
      });
      writeDb(db);
      return res.json({ deleted: true });
    }
  );

  app.patch(
    '/api/super-admin/reports/:id',
    requireAuth(['SUPER_ADMIN']),
    (req: AuthedRequest, res) => {
      const s = req.session!;
      const db = readDb();
      const report = db.reports.find((r) => r.id === req.params.id);
      if (!report) return res.status(404).json({ error: 'Report not found.' });
      if (typeof req.body?.reportNumber === 'string' && req.body.reportNumber.trim()) {
        report.reportNumber = req.body.reportNumber.trim();
      }
      if (typeof req.body?.testSummary === 'string' && req.body.testSummary.trim()) {
        report.testSummary = req.body.testSummary.trim();
      }
      if (typeof req.body?.reportDate === 'string' && req.body.reportDate.trim()) {
        report.reportDate = req.body.reportDate.trim();
      }
      if (typeof req.body?.status === 'string') {
        report.status = req.body.status;
      }
      if (typeof req.body?.verificationNotes === 'string') {
        report.verificationNotes = req.body.verificationNotes.trim();
      }
      report.updatedAt = new Date().toISOString();
      appendAudit(db, {
        actorUid: s.uid,
        actorEmail: s.loginId,
        actorRole: s.role,
        action: 'REPORT_UPDATED_BY_SUPER_ADMIN',
        resourceType: 'reports',
        resourceId: report.id,
        details: `${report.reportNumber} (${report.status})`,
      });
      writeDb(db);
      return res.json({ report });
    }
  );

  app.delete(
    '/api/super-admin/reports/:id',
    requireAuth(['SUPER_ADMIN']),
    (req: AuthedRequest, res) => {
      const s = req.session!;
      const db = readDb();
      const idx = db.reports.findIndex((r) => r.id === req.params.id);
      if (idx === -1) return res.status(404).json({ error: 'Report not found.' });
      const [removed] = db.reports.splice(idx, 1);
      if (removed.fileId && /^[a-zA-Z0-9_-]+\.pdf$/.test(removed.fileId)) {
        const targetPath = path.resolve(UPLOADS_DIR, removed.fileId);
        if (targetPath.startsWith(UPLOADS_DIR + path.sep) && fs.existsSync(targetPath)) {
          fs.unlinkSync(targetPath);
        }
      }
      appendAudit(db, {
        actorUid: s.uid,
        actorEmail: s.loginId,
        actorRole: s.role,
        action: 'REPORT_DELETED',
        resourceType: 'reports',
        resourceId: removed.id,
        details: `Deleted report ${removed.reportNumber}`,
      });
      writeDb(db);
      return res.json({ deleted: true });
    }
  );

  app.put(
    '/api/super-admin/settings',
    requireAuth(['SUPER_ADMIN']),
    (req: AuthedRequest, res) => {
      const s = req.session!;
      const db = readDb();
      const nextQr =
        req.body?.paymentQrUrl === ''
          ? ''
          : sanitizeAssetUrl(req.body?.paymentQrUrl) ?? db.systemSettings.paymentQrUrl ?? '';
      db.systemSettings = {
        ...db.systemSettings,
        ...req.body,
        paymentQrUrl: nextQr,
        id: 'global',
        updatedAt: new Date().toISOString(),
      };
      appendAudit(db, {
        actorUid: s.uid,
        actorEmail: s.loginId,
        actorRole: s.role,
        action: 'SYSTEM_SETTINGS_UPDATED',
        resourceType: 'systemSettings',
        resourceId: 'global',
        details: 'Updated system retention & payment settings',
      });
      writeDb(db);
      return res.json({ systemSettings: db.systemSettings });
    }
  );

  app.get(
    '/api/super-admin/backup',
    requireAuth(['SUPER_ADMIN']),
    (req: AuthedRequest, res) => {
      const s = req.session!;
      const db = readDb();
      appendAudit(db, {
        actorUid: s.uid,
        actorEmail: s.loginId,
        actorRole: s.role,
        action: 'BACKUP_EXPORTED',
        resourceType: 'system',
        resourceId: 'backup',
        details: 'Exported complete system JSON snapshot',
      });
      writeDb(db);
      return res.json({
        exportedAt: new Date().toISOString(),
        exportedBy: s.loginId,
        siteContent: db.siteContent,
        branches: db.branches,
        tests: db.tests,
        packages: db.packages,
        doctors: db.doctors,
        patients: db.patients,
        credentials: db.credentials.map(sanitizeCredential),
        bookings: db.bookings,
        reports: db.reports,
        payments: db.payments,
        familyMembers: db.familyMembers,
        visitors: db.visitors,
        auditLogs: db.auditLogs,
        systemSettings: db.systemSettings,
      });
    }
  );

  // Multi-Page Full System Backup PDF covering ALL pages & datasets
  app.get(
    '/api/super-admin/backup-pdf',
    requireAuth(['SUPER_ADMIN']),
    async (req: AuthedRequest, res) => {
      const s = req.session!;
      const db = readDb();
      const exportedAt = new Date().toISOString();

      appendAudit(db, {
        actorUid: s.uid,
        actorEmail: s.loginId,
        actorRole: s.role,
        action: 'BACKUP_PDF_EXPORTED',
        resourceType: 'system',
        resourceId: 'backup-pdf',
        details: `Generated full multi-page PDF system backup by ${s.loginId}`,
      });
      writeDb(db);

      const pdfDoc = await PDFDocument.create();
      const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
      const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);

      const PAGE_W = 595.28;
      const PAGE_H = 841.89;
      const MARGIN = 40;
      const CONTENT_W = PAGE_W - MARGIN * 2;
      const BOTTOM_LIMIT = 52;

      const pages: ReturnType<typeof pdfDoc.addPage>[] = [];
      let page = pdfDoc.addPage([PAGE_W, PAGE_H]);
      pages.push(page);
      let y = PAGE_H - 46;

      const drawHeaderBanner = (targetPage: typeof page, title: string, subtitle: string) => {
        targetPage.drawRectangle({
          x: 0,
          y: PAGE_H - 64,
          width: PAGE_W,
          height: 64,
          color: rgb(0.424, 0.235, 0.796),
        });
        targetPage.drawText(pdfSafe(title), {
          x: MARGIN,
          y: PAGE_H - 30,
          size: 14,
          font: fontBold,
          color: rgb(1, 1, 1),
        });
        targetPage.drawText(pdfSafe(subtitle), {
          x: MARGIN,
          y: PAGE_H - 48,
          size: 8.5,
          font: fontRegular,
          color: rgb(0.88, 0.94, 1),
        });
      };

      const startNewPage = (bannerTitle = db.siteContent.labName || 'LIFE CARE DIAGNOSTIC CENTRE') => {
        page = pdfDoc.addPage([PAGE_W, PAGE_H]);
        pages.push(page);
        drawHeaderBanner(
          page,
          bannerTitle,
          `Full System Data Backup PDF - Exported ${exportedAt.slice(0, 19).replace('T', ' ')} UTC by ${s.loginId}`
        );
        y = PAGE_H - 86;
      };

      drawHeaderBanner(
        page,
        `${db.siteContent.labName || 'LIFE CARE DIAGNOSTIC CENTRE'} - FULL SYSTEM BACKUP`,
        `Master Archive (All Pages, Frontend Content, Catalog, Patients, Bookings, Reports, Visitors & Audit) - ${exportedAt.slice(0, 19).replace('T', ' ')} UTC`
      );
      y = PAGE_H - 86;

      const ensureSpace = (needed: number) => {
        if (y - needed < BOTTOM_LIMIT) {
          startNewPage();
        }
      };

      const wrapText = (text: string, maxChars: number): string[] => {
        const clean = pdfSafe(text);
        if (!clean) return ['-'];
        const words = clean.split(/\s+/);
        const lines: string[] = [];
        let line = '';
        for (const w of words) {
          if (w.length > maxChars) {
            if (line) {
              lines.push(line);
              line = '';
            }
            for (let i = 0; i < w.length; i += maxChars) {
              lines.push(w.slice(i, i + maxChars));
            }
            continue;
          }
          const candidate = line ? `${line} ${w}` : w;
          if (candidate.length > maxChars) {
            lines.push(line);
            line = w;
          } else {
            line = candidate;
          }
        }
        if (line) lines.push(line);
        return lines;
      };

      const drawSectionTitle = (num: number, title: string, countLabel?: string) => {
        ensureSpace(44);
        y -= 6;
        page.drawRectangle({
          x: MARGIN,
          y: y - 18,
          width: CONTENT_W,
          height: 22,
          color: rgb(0.945, 0.925, 0.992),
        });
        page.drawText(pdfSafe(`${num}. ${title}`), {
          x: MARGIN + 8,
          y: y - 11,
          size: 10.5,
          font: fontBold,
          color: rgb(0.28, 0.16, 0.58),
        });
        if (countLabel) {
          page.drawText(pdfSafe(countLabel), {
            x: PAGE_W - MARGIN - 110,
            y: y - 11,
            size: 8.5,
            font: fontBold,
            color: rgb(0.02, 0.55, 0.68),
          });
        }
        y -= 28;
      };

      const drawKV = (label: string, value: string) => {
        const lines = wrapText(value, 66);
        ensureSpace(lines.length * 12 + 4);
        page.drawText(pdfSafe(label), {
          x: MARGIN + 4,
          y,
          size: 8.5,
          font: fontBold,
          color: rgb(0.24, 0.29, 0.38),
        });
        lines.forEach((ln, idx) => {
          page.drawText(ln, {
            x: MARGIN + 150,
            y: y - idx * 12,
            size: 8.5,
            font: fontRegular,
            color: rgb(0.08, 0.12, 0.2),
          });
        });
        y -= lines.length * 12 + 4;
      };

      const drawRowBlock = (header: string, lines: string[], altBg = false) => {
        const wrappedLines = lines.flatMap((l) => wrapText(l, 94));
        const height = 14 + wrappedLines.length * 11 + 8;
        ensureSpace(height);
        if (altBg) {
          page.drawRectangle({
            x: MARGIN,
            y: y - height + 10,
            width: CONTENT_W,
            height,
            color: rgb(0.975, 0.98, 0.995),
          });
        }
        page.drawText(pdfSafe(header).slice(0, 96), {
          x: MARGIN + 6,
          y,
          size: 8.8,
          font: fontBold,
          color: rgb(0.07, 0.11, 0.22),
        });
        y -= 12;
        for (const wl of wrappedLines) {
          page.drawText(wl, {
            x: MARGIN + 10,
            y,
            size: 8,
            font: fontRegular,
            color: rgb(0.32, 0.38, 0.48),
          });
          y -= 11;
        }
        y -= 5;
      };

      const verifiedRevenue = db.payments
        .filter((p) => p.status === 'VERIFIED')
        .reduce((sum, p) => sum + p.amount, 0);

      // SECTION 1
      drawSectionTitle(1, 'Executive Summary & Global System Settings');
      drawKV('Exported By', `${s.displayName} (${s.loginId}) - Role: ${s.role}`);
      drawKV('Export Timestamp', exportedAt);
      drawKV(
        'System Counters',
        `Branches: ${db.branches.length} | Tests: ${db.tests.length} | Packages: ${db.packages.length} | Doctors: ${db.doctors.length}`
      );
      drawKV(
        'Operations Counters',
        `Staff IDs: ${db.credentials.length} | Patients: ${db.patients.length} | Bookings: ${db.bookings.length} | Reports: ${db.reports.length} | Payments: ${db.payments.length}`
      );
      drawKV(
        'Traffic & Billing',
        `Verified Revenue: Rs. ${verifiedRevenue.toLocaleString('en-IN')} | Website Visits Recorded: ${db.visitors.length} | Audit Logs: ${db.auditLogs.length}`
      );
      drawKV(
        'Payment & Security Rules',
        `UPI ID: ${db.systemSettings.upiId || '-'} | Cash: ${db.systemSettings.enableCashPayment} | UPI: ${db.systemSettings.enableUpiPayment} | Online: ${db.systemSettings.enableOnlineGateway} | Retention: ${db.systemSettings.reportRetentionDays} days | Session Timeout: ${db.systemSettings.sessionTimeoutMinutes} mins | Doctor Sign Required: ${db.systemSettings.requireDoctorSignature}`
      );

      // SECTION 2
      drawSectionTitle(2, 'Website Content, Frontend Copy & Media Assets (All Public Pages)');
      drawKV('Brand Name', db.siteContent.labName || 'LIFE CARE DIAGNOSTIC CENTRE');
      drawKV('Hero Headline', db.siteContent.heroTitle);
      drawKV('Hero Subtitle', db.siteContent.heroSubtitle);
      drawKV('Helpline / Email', `${db.siteContent.emergencyHelpline} | ${db.siteContent.contactEmail}`);
      drawKV('Operating Hours', db.siteContent.operatingHours);
      drawKV('Announcement', db.siteContent.announcement || '-');
      drawKV('Hero Image URL', db.siteContent.heroImageUrl || '-');
      drawKV('Home Collection Image', db.siteContent.homeCollectionImageUrl || '-');
      drawKV('Microscopy Image', db.siteContent.microscopyImageUrl || '-');
      drawKV('Reception Image', db.siteContent.receptionImageUrl || '-');
      drawKV('About Page Title', db.siteContent.aboutTitle || '-');
      drawKV('About Page Copy', `${db.siteContent.aboutBody1 || ''} ${db.siteContent.aboutBody2 || ''}`);
      drawKV('Home Collection Title', db.siteContent.homeCollectionTitle || '-');
      drawKV('Home Collection Sub', db.siteContent.homeCollectionSubtitle || '-');
      drawKV('Privacy Policy Copy', db.siteContent.privacyText || '-');
      drawKV('Terms & Conditions', db.siteContent.termsText || '-');
      (db.siteContent.galleryItems || []).forEach((g, idx) => {
        drawRowBlock(
          `Gallery Item #${idx + 1}: ${g.title}`,
          [`Description: ${g.desc}`, `Image URL: ${g.imageUrl}`],
          idx % 2 === 1
        );
      });
      (db.siteContent.testimonials || []).forEach((t, idx) => {
        drawRowBlock(
          `Testimonial #${idx + 1}: ${t.name} (${t.context})`,
          [`Statement: ${t.statement}`],
          idx % 2 === 1
        );
      });

      // SECTION 3
      startNewPage();
      drawSectionTitle(3, 'Branch Network Directory', `${db.branches.length} Branches`);
      db.branches.forEach((b, idx) => {
        drawRowBlock(
          `${b.code} - ${b.name} [${b.active ? 'ACTIVE' : 'INACTIVE'}]`,
          [`City: ${b.city} | Phone: ${b.phone} | Hours: ${b.hours || '-'}`, `Address: ${b.address}`],
          idx % 2 === 1
        );
      });

      // SECTION 4
      drawSectionTitle(
        4,
        'Diagnostic Tests & Health Packages Catalog',
        `${db.tests.length} Tests / ${db.packages.length} Pkgs`
      );
      db.tests.forEach((t, idx) => {
        drawRowBlock(
          `[${t.code}] ${t.name} - Rs. ${t.price} (${t.active ? 'ACTIVE' : 'INACTIVE'})`,
          [
            `Category: ${t.category} | Sample: ${t.sampleType} | TAT: ${t.turnaroundTime} | Fasting: ${t.fastingRequired ? 'Yes' : 'No'}`,
            `Prep: ${t.preparation || t.description || '-'}`,
          ],
          idx % 2 === 1
        );
      });
      db.packages.forEach((p, idx) => {
        drawRowBlock(
          `[PKG ${p.code}] ${p.name} - Rs. ${p.discountedPrice} (MRP Rs. ${p.originalPrice}) [${p.active ? 'ACTIVE' : 'INACTIVE'}]`,
          [`Included (${p.testCount || 0} parameters): ${p.includedTestsSummary || p.description || '-'}`],
          idx % 2 === 1
        );
      });

      // SECTION 5
      startNewPage();
      drawSectionTitle(
        5,
        'Issued Portal Credentials & Pathologists Directory',
        `${db.credentials.length} Staff / ${db.doctors.length} Doctors`
      );
      db.credentials.forEach((c, idx) => {
        drawRowBlock(
          `Login ID: ${c.loginId} | Role: ${c.role} | Name: ${c.displayName} [${c.active ? 'ACTIVE' : 'SUSPENDED'}]`,
          [
            `Branch: ${c.branchId} | Email: ${c.email || '-'} | Phone: ${c.phone || '-'} | Permissions: ${c.permissions || 'Default'}`,
          ],
          idx % 2 === 1
        );
      });
      db.doctors.forEach((d, idx) => {
        drawRowBlock(
          `Doctor: ${d.name} (${d.registrationNumber}) [${d.active ? 'ACTIVE' : 'INACTIVE'}]`,
          [
            `${d.qualification} | ${d.specialization} | Branch: ${d.branchId || '-'} | Exp: ${d.experienceYears || 0} yrs`,
          ],
          idx % 2 === 1
        );
      });

      // SECTION 6
      drawSectionTitle(6, 'Registered Patients Directory', `${db.patients.length} Patients`);
      if (db.patients.length === 0) {
        drawRowBlock('No OTP-verified patient profiles recorded yet.', []);
      } else {
        db.patients.forEach((p, idx) => {
          drawRowBlock(
            `${p.displayName} | Mobile: ${p.phone} [${p.active ? 'ACTIVE' : 'SUSPENDED'}]`,
            [`UID: ${p.uid} | Email: ${p.email || '-'} | Registered: ${p.createdAt.slice(0, 10)}`],
            idx % 2 === 1
          );
        });
      }

      // SECTION 7
      startNewPage();
      drawSectionTitle(7, 'Bookings & Sample Tracking Registry', `${db.bookings.length} Bookings`);
      if (db.bookings.length === 0) {
        drawRowBlock('No bookings recorded yet.', []);
      } else {
        db.bookings.forEach((b, idx) => {
          drawRowBlock(
            `${b.bookingCode} - ${b.patientName} (${b.patientPhone}) | Status: ${b.status} | Rs. ${b.totalAmount}`,
            [
              `Date: ${b.bookingDate} (${b.timeSlot}) | Type: ${b.collectionType} | Barcode: ${b.sampleBarcode || 'Pending'} | Staff: ${b.assignedStaffName || 'Unassigned'}`,
              `Tests: ${b.itemsSummary} | Payment: ${b.paymentMethod} (${b.paymentStatus}) | Address: ${b.address || '-'}`,
            ],
            idx % 2 === 1
          );
        });
      }

      // SECTION 8
      drawSectionTitle(8, 'Laboratory Reports & Pathologist Verification Registry', `${db.reports.length} Reports`);
      if (db.reports.length === 0) {
        drawRowBlock('No laboratory reports uploaded yet.', []);
      } else {
        db.reports.forEach((r, idx) => {
          drawRowBlock(
            `${r.reportNumber} (${r.bookingCode}) - ${r.patientName} | Status: ${r.status}`,
            [
              `Tests: ${r.testSummary} | Doctor: ${r.assignedDoctorName || '-'} | Date: ${r.reportDate} | File: ${r.fileName}`,
              `Signature: ${r.digitalSignatureText || 'Not signed'} | Notes: ${r.verificationNotes || '-'}`,
            ],
            idx % 2 === 1
          );
        });
      }

      // SECTION 9
      drawSectionTitle(9, 'Payments & Invoice Ledger', `${db.payments.length} Invoices`);
      if (db.payments.length === 0) {
        drawRowBlock('No payment invoices recorded yet.', []);
      } else {
        db.payments.forEach((p, idx) => {
          drawRowBlock(
            `${p.invoiceNumber} (${p.bookingCode}) - ${p.patientName} | Rs. ${p.amount} | ${p.method} [${p.status}]`,
            [`Ref: ${p.transactionRef || '-'} | Created: ${p.createdAt.slice(0, 10)} | Notes: ${p.notes || '-'}`],
            idx % 2 === 1
          );
        });
      }

      // SECTION 10
      startNewPage();
      drawSectionTitle(
        10,
        'Website Visitor Analytics & Security Audit Logs',
        `${db.visitors.length} Visits / ${db.auditLogs.length} Audits`
      );
      const pageCounts = db.visitors.reduce<Record<string, number>>((acc, v) => {
        acc[v.page] = (acc[v.page] || 0) + 1;
        return acc;
      }, {});
      drawKV(
        'Visitor Page Breakdown',
        Object.entries(pageCounts)
          .map(([pg, cnt]) => `${pg}: ${cnt}`)
          .join(' | ') || 'No visits tracked yet'
      );
      db.visitors.slice(0, 40).forEach((v, idx) => {
        drawRowBlock(
          `Visit: /${v.page} (${v.deviceType}) - ${v.visitedAt.slice(0, 19).replace('T', ' ')}`,
          [`Session: ${v.sessionKey} | Referrer: ${v.referrer}`],
          idx % 2 === 1
        );
      });
      db.auditLogs.slice(0, 80).forEach((a, idx) => {
        drawRowBlock(
          `[${a.createdAt.slice(0, 19).replace('T', ' ')}] ${a.action} (${a.actorRole}: ${a.actorEmail})`,
          [`Resource: ${a.resourceType}/${a.resourceId} | Details: ${a.details || '-'}`],
          idx % 2 === 1
        );
      });

      // Stamp "Page X of Y" footer across every page
      const totalPages = pages.length;
      pages.forEach((pg, index) => {
        pg.drawLine({
          start: { x: MARGIN, y: 36 },
          end: { x: PAGE_W - MARGIN, y: 36 },
          thickness: 0.5,
          color: rgb(0.84, 0.87, 0.92),
        });
        pg.drawText(
          pdfSafe(`${db.siteContent.labName || 'LIFE CARE DIAGNOSTIC CENTRE'} - Confidential Super Admin Backup`),
          {
            x: MARGIN,
            y: 22,
            size: 8,
            font: fontRegular,
            color: rgb(0.45, 0.5, 0.58),
          }
        );
        pg.drawText(`Page ${index + 1} of ${totalPages}`, {
          x: PAGE_W - MARGIN - 64,
          y: 22,
          size: 8,
          font: fontBold,
          color: rgb(0.28, 0.16, 0.58),
        });
      });

      const bytes = await pdfDoc.save();
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="LIFECARE_FULL_BACKUP_${exportedAt.slice(0, 10)}.pdf"`
      );
      res.setHeader('Cache-Control', 'no-store');
      return res.send(Buffer.from(bytes));
    }
  );

  // Bookings & Sample Tracking
  app.post(
    '/api/bookings',
    requireAuth(['PATIENT', 'STAFF', 'ADMIN', 'SUPER_ADMIN']),
    (req: AuthedRequest, res) => {
      const s = req.session!;
      const parsed = createBookingSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: 'Invalid booking fields provided.' });
      }

      const data = parsed.data;
      const phone = normalizePhone(data.patientPhone);
      if (data.collectionType === 'HOME_COLLECTION' && data.address.trim().length < 6) {
        return res.status(400).json({
          error: 'Complete street address is required for home sample collection.',
        });
      }

      const db = readDb();
      const duplicate = db.bookings.find(
        (b) =>
          b.bookingDate === data.bookingDate &&
          b.timeSlot === data.timeSlot &&
          b.status !== 'CANCELLED' &&
          normalizePhone(b.patientPhone) === phone &&
          b.patientName.trim().toLowerCase() === data.patientName.trim().toLowerCase()
      );
      if (duplicate) {
        return res.status(409).json({
          error: `An active booking (${duplicate.bookingCode}) already exists for this patient and time slot.`,
        });
      }

      const now = new Date().toISOString();
      const shortNum = crypto.randomInt(100000, 999999);
      const bookingCode = `LC-BK-${shortNum}`;
      const invoiceNumber = `LC-INV-${shortNum}`;
      const bookingId = `bk-${crypto.randomUUID().slice(0, 12)}`;
      const paymentId = `pay-${crypto.randomUUID().slice(0, 12)}`;

      const booking: Booking = {
        id: bookingId,
        bookingCode,
        patientUid: s.role === 'PATIENT' ? s.uid : `walkin-${phone}`,
        patientName: data.patientName.trim(),
        patientEmail: data.patientEmail.trim(),
        patientPhone: phone,
        age: data.age,
        gender: data.gender,
        branchId: data.branchId,
        collectionType: data.collectionType,
        address:
          data.collectionType === 'HOME_COLLECTION'
            ? data.address.trim()
            : 'Lab Walk-in Visit',
        bookingDate: data.bookingDate,
        timeSlot: data.timeSlot,
        itemsSummary: data.itemsSummary.trim(),
        totalAmount: data.totalAmount,
        status: s.role === 'STAFF' ? 'SAMPLE_COLLECTION' : 'BOOKED',
        assignedStaffUid: s.role === 'STAFF' ? s.uid : undefined,
        assignedStaffName: s.role === 'STAFF' ? s.displayName : undefined,
        sampleBarcode: s.role === 'STAFF' ? `SMP-${shortNum}` : undefined,
        notes: data.notes.trim(),
        paymentMethod: data.paymentMethod,
        paymentStatus: 'PENDING',
        createdAt: now,
        updatedAt: now,
      };

      const payment: Payment = {
        id: paymentId,
        invoiceNumber,
        bookingId,
        bookingCode,
        patientUid: booking.patientUid,
        patientName: booking.patientName,
        amount: booking.totalAmount,
        method: data.paymentMethod,
        transactionRef: data.transactionRef.trim() || undefined,
        status: 'PENDING',
        notes:
          data.paymentMethod === 'CASH'
            ? 'Pay at sample collection / desk'
            : 'Pending Admin billing verification',
        createdAt: now,
        updatedAt: now,
      };

      db.bookings.unshift(booking);
      db.payments.unshift(payment);
      appendNotification(db, {
        recipientUid: booking.patientUid,
        channel: 'IN_APP',
        deliveryStatus: 'LOGGED_IN_APP',
        title: `Booking Confirmed: ${bookingCode}`,
        message: `${
          booking.collectionType === 'HOME_COLLECTION'
            ? 'Home collection'
            : 'Lab visit'
        } scheduled for ${booking.bookingDate} (${booking.timeSlot}).`,
        bookingCode,
      });
      appendAudit(db, {
        actorUid: s.uid,
        actorEmail: s.loginId,
        actorRole: s.role,
        action: 'BOOKING_CREATED',
        resourceType: 'bookings',
        resourceId: bookingId,
        details: `${bookingCode} · ₹${booking.totalAmount}`,
      });
      writeDb(db);

      return res.json({ booking, payment });
    }
  );

  app.patch(
    '/api/bookings/:id',
    requireAuth(['PATIENT', 'STAFF', 'ADMIN', 'SUPER_ADMIN']),
    (req: AuthedRequest, res) => {
      const s = req.session!;
      const db = readDb();
      const booking = db.bookings.find((b) => b.id === req.params.id);
      if (!booking) return res.status(404).json({ error: 'Booking not found.' });

      if (s.role === 'PATIENT') {
        const owns =
          booking.patientUid === s.uid ||
          (s.phone && normalizePhone(booking.patientPhone) === s.phone);
        if (!owns) return res.status(403).json({ error: 'Access denied.' });
        if (booking.status !== 'BOOKED' || req.body?.status !== 'CANCELLED') {
          return res.status(400).json({
            error: 'Patients can only cancel appointments that are still in BOOKED status.',
          });
        }
        booking.status = 'CANCELLED';
        booking.notes = 'Cancelled by patient';
      } else if (s.role === 'STAFF') {
        if (booking.status === 'COMPLETED' || booking.status === 'CANCELLED') {
          return res.status(400).json({ error: 'Completed/cancelled bookings are locked.' });
        }
        const allowedStaffStatuses: BookingStatus[] = [
          'CONFIRMED',
          'SAMPLE_COLLECTION',
          'SAMPLE_RECEIVED',
          'PROCESSING',
        ];
        if (req.body?.status && !allowedStaffStatuses.includes(req.body.status)) {
          return res.status(403).json({ error: 'Staff cannot set this status.' });
        }
        if (req.body?.status) booking.status = req.body.status;
        if (typeof req.body?.sampleBarcode === 'string') {
          booking.sampleBarcode = req.body.sampleBarcode.trim();
        }
        if (typeof req.body?.notes === 'string') {
          booking.notes = req.body.notes.trim().slice(0, 500);
        }
      } else {
        // ADMIN / SUPER_ADMIN
        if (req.body?.status) booking.status = req.body.status;
        if (typeof req.body?.assignedStaffUid === 'string') {
          const staff = db.credentials.find(
            (c) => c.uid === req.body.assignedStaffUid && c.role === 'STAFF'
          );
          booking.assignedStaffUid = staff?.uid;
          booking.assignedStaffName = staff?.displayName;
        }
        if (typeof req.body?.sampleBarcode === 'string') {
          booking.sampleBarcode = req.body.sampleBarcode.trim();
        }
        if (typeof req.body?.bookingDate === 'string' && req.body.bookingDate.trim()) {
          booking.bookingDate = req.body.bookingDate.trim();
        }
        if (typeof req.body?.timeSlot === 'string' && req.body.timeSlot.trim()) {
          booking.timeSlot = req.body.timeSlot.trim();
        }
        if (typeof req.body?.address === 'string') {
          booking.address = req.body.address.trim().slice(0, 400);
        }
        if (typeof req.body?.notes === 'string') {
          booking.notes = req.body.notes.trim().slice(0, 500);
        }
        if (typeof req.body?.patientName === 'string' && req.body.patientName.trim()) {
          booking.patientName = req.body.patientName.trim().slice(0, 120);
        }
      }

      booking.updatedAt = new Date().toISOString();
      appendNotification(db, {
        recipientUid: booking.patientUid,
        channel: 'IN_APP',
        deliveryStatus: 'LOGGED_IN_APP',
        title: `Status Update: ${booking.bookingCode}`,
        message: `Appointment status updated to ${booking.status.replaceAll('_', ' ')}.`,
        bookingCode: booking.bookingCode,
      });
      appendAudit(db, {
        actorUid: s.uid,
        actorEmail: s.loginId,
        actorRole: s.role,
        action: 'BOOKING_UPDATED',
        resourceType: 'bookings',
        resourceId: booking.id,
        details: `${booking.bookingCode} -> ${booking.status}`,
      });
      writeDb(db);
      return res.json({ booking });
    }
  );

  // Private PDF Upload & Report Creation (Admin / Super Admin only)
  app.post(
    '/api/reports/upload',
    requireAuth(['ADMIN', 'SUPER_ADMIN']),
    upload.single('reportPdf'),
    (req: AuthedRequest, res) => {
      const file = req.file;
      if (!file) {
        return res.status(400).json({ error: 'No PDF file provided.' });
      }
      const ext = path.extname(file.originalname).toLowerCase();
      if (ext !== '.pdf' || file.mimetype !== 'application/pdf') {
        return res.status(400).json({ error: 'Only valid PDF documents (.pdf) are allowed.' });
      }
      if (file.buffer.subarray(0, 5).toString('ascii') !== '%PDF-') {
        return res.status(400).json({ error: 'Invalid PDF file signature.' });
      }

      const fileId = `${crypto.randomUUID()}.pdf`;
      const targetPath = path.resolve(UPLOADS_DIR, fileId);
      if (!targetPath.startsWith(UPLOADS_DIR + path.sep)) {
        return res.status(400).json({ error: 'Invalid storage path.' });
      }

      fs.writeFileSync(targetPath, file.buffer);
      return res.json({
        fileId,
        fileName: path.basename(file.originalname).slice(0, 180),
        fileSize: file.size,
      });
    }
  );

  app.post(
    '/api/reports',
    requireAuth(['ADMIN', 'SUPER_ADMIN']),
    (req: AuthedRequest, res) => {
      const s = req.session!;
      const db = readDb();
      const booking = db.bookings.find((b) => b.id === req.body?.bookingId);
      if (!booking) return res.status(404).json({ error: 'Booking not found.' });

      const now = new Date().toISOString();
      const doctor = db.doctors.find((d) => d.id === req.body?.assignedDoctorId);
      const report: Report = {
        id: `rpt-${crypto.randomUUID().slice(0, 12)}`,
        reportNumber: String(req.body?.reportNumber || `LC-RPT-${Date.now()}`).trim(),
        bookingId: booking.id,
        bookingCode: booking.bookingCode,
        patientUid: booking.patientUid,
        patientName: booking.patientName,
        patientPhone: booking.patientPhone,
        testSummary: booking.itemsSummary,
        reportDate: String(req.body?.reportDate || now.slice(0, 10)),
        fileId: String(req.body?.fileId || ''),
        fileName: String(req.body?.fileName || 'report.pdf'),
        fileSize: Number(req.body?.fileSize || 1024),
        assignedDoctorUid: doctor?.id,
        assignedDoctorName: doctor?.name || 'MD Pathologist',
        status: 'PENDING_VERIFICATION',
        uploadedByUid: s.uid,
        createdAt: now,
        updatedAt: now,
      };

      db.reports.unshift(report);
      appendAudit(db, {
        actorUid: s.uid,
        actorEmail: s.loginId,
        actorRole: s.role,
        action: 'REPORT_UPLOADED',
        resourceType: 'reports',
        resourceId: report.id,
        details: `Uploaded ${report.reportNumber} for ${booking.bookingCode}`,
      });
      writeDb(db);
      return res.json({ report });
    }
  );

  // Doctor / Pathologist Report Verification
  app.patch(
    '/api/reports/:id/verify',
    requireAuth(['DOCTOR', 'ADMIN', 'SUPER_ADMIN']),
    (req: AuthedRequest, res) => {
      const s = req.session!;
      const decision = req.body?.status;
      if (decision !== 'APPROVED' && decision !== 'REJECTED') {
        return res.status(400).json({ error: 'Status must be APPROVED or REJECTED.' });
      }

      const db = readDb();
      const report = db.reports.find((r) => r.id === req.params.id);
      if (!report) return res.status(404).json({ error: 'Report not found.' });

      report.status = decision;
      report.verificationNotes = String(req.body?.verificationNotes || '').trim();
      report.digitalSignatureText =
        decision === 'APPROVED'
          ? String(
              req.body?.digitalSignatureText ||
                `${s.displayName} · Authorized Pathologist Verification`
            ).trim()
          : '';
      report.updatedAt = new Date().toISOString();

      const booking = db.bookings.find((b) => b.id === report.bookingId);
      if (booking) {
        booking.status = decision === 'APPROVED' ? 'REPORT_READY' : 'PROCESSING';
        booking.updatedAt = new Date().toISOString();
      }

      if (decision === 'APPROVED') {
        appendNotification(db, {
          recipientUid: report.patientUid,
          channel: 'IN_APP',
          deliveryStatus: 'LOGGED_IN_APP',
          title: `Verified Report Ready: ${report.reportNumber}`,
          message: `Your verified report for ${report.testSummary} is available in your Patient Portal.`,
          bookingCode: report.bookingCode,
        });
      }

      appendAudit(db, {
        actorUid: s.uid,
        actorEmail: s.loginId,
        actorRole: s.role,
        action: decision === 'APPROVED' ? 'REPORT_APPROVED' : 'REPORT_REJECTED',
        resourceType: 'reports',
        resourceId: report.id,
        details: `${report.reportNumber} marked ${decision}`,
      });
      writeDb(db);
      return res.json({ report });
    }
  );

  // Signed URL Issuance (enforces Patient ownership & APPROVED status)
  app.post('/api/reports/signed-url', requireAuth(), (req: AuthedRequest, res) => {
    const s = req.session!;
    const parsed = signedUrlSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid report request.' });
    }

    const db = readDb();
    const report = db.reports.find((r) => r.fileId === parsed.data.fileId);
    if (!report) {
      return res.status(404).json({ error: 'Report record not found.' });
    }

    if (s.role === 'PATIENT') {
      const owns =
        report.patientUid === s.uid ||
        (s.phone && report.patientPhone && normalizePhone(report.patientPhone) === s.phone);
      if (!owns || report.status !== 'APPROVED') {
        return res.status(403).json({
          error: 'Only your pathologist-approved reports are authorized for download.',
        });
      }
      const linkedPayment = db.payments.find(
        (p) => p.bookingId === report.bookingId || p.bookingCode === report.bookingCode
      );
      const linkedBooking = db.bookings.find((b) => b.id === report.bookingId);
      const paymentApproved = linkedPayment
        ? linkedPayment.status === 'VERIFIED'
        : linkedBooking?.paymentStatus === 'VERIFIED';
      if (!paymentApproved) {
        return res.status(403).json({
          error: 'Payment must be approved by Super Admin before viewing or downloading your diagnostic report.',
        });
      }
    } else if (s.role === 'STAFF') {
      return res.status(403).json({ error: 'Staff accounts cannot download patient reports.' });
    }

    appendAudit(db, {
      actorUid: s.uid,
      actorEmail: s.loginId,
      actorRole: s.role,
      action: 'REPORT_SIGNED_URL_ISSUED',
      resourceType: 'reports',
      resourceId: report.id,
      details: `Issued 120s signed link for ${report.reportNumber}`,
    });
    writeDb(db);

    const token = signToken({
      fileId: parsed.data.fileId,
      reportNumber: parsed.data.reportNumber,
      uid: s.uid,
      exp: Date.now() + 120_000,
    });

    return res.json({
      downloadUrl: `/api/reports/download?token=${encodeURIComponent(token)}`,
      expiresInSeconds: 120,
    });
  });

  app.get('/api/reports/download', (req, res) => {
    const token = typeof req.query.token === 'string' ? req.query.token : '';
    const mode = req.query.mode === 'inline' ? 'inline' : 'attachment';
    const verified = verifyToken<{
      fileId: string;
      reportNumber: string;
      uid: string;
      exp: number;
    }>(token);

    if (!verified || verified.exp < Date.now()) {
      return res.status(403).json({ error: 'Download link is invalid or expired.' });
    }
    if (!/^[a-zA-Z0-9_-]+\.pdf$/.test(verified.fileId)) {
      return res.status(400).json({ error: 'Invalid file identifier.' });
    }

    const targetPath = path.resolve(UPLOADS_DIR, verified.fileId);
    if (!targetPath.startsWith(UPLOADS_DIR + path.sep)) {
      return res.status(403).json({ error: 'Access denied.' });
    }
    if (!fs.existsSync(targetPath)) {
      return res.status(404).json({ error: 'Report PDF file not found on server.' });
    }

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `${mode}; filename="${verified.reportNumber.replace(/[^a-zA-Z0-9_-]/g, '_')}.pdf"`
    );
    res.setHeader('Cache-Control', 'no-store');
    return res.sendFile(targetPath);
  });

  // Payments & Invoices — Super Admin Exclusive Approval/Rejection/Refund
  app.patch(
    '/api/payments/:id',
    requireAuth(['SUPER_ADMIN']),
    (req: AuthedRequest, res) => {
      const s = req.session!;
      const status = req.body?.status;
      if (status !== 'VERIFIED' && status !== 'REFUNDED' && status !== 'FAILED') {
        return res.status(400).json({ error: 'Invalid payment status.' });
      }
      const db = readDb();
      const payment = db.payments.find((p) => p.id === req.params.id);
      if (!payment) return res.status(404).json({ error: 'Payment not found.' });

      const customNotes =
        typeof req.body?.notes === 'string' && req.body.notes.trim()
          ? req.body.notes.trim().slice(0, 240)
          : '';

      payment.status = status;
      payment.verifiedByUid = s.uid;
      payment.notes = customNotes || `${status} by Super Admin (${s.displayName})`;
      payment.updatedAt = new Date().toISOString();

      const booking = db.bookings.find((b) => b.id === payment.bookingId);
      if (booking && (status === 'VERIFIED' || status === 'REFUNDED' || status === 'FAILED')) {
        booking.paymentStatus = status;
        booking.updatedAt = new Date().toISOString();
      }

      appendNotification(db, {
        recipientUid: payment.patientUid,
        channel: 'IN_APP',
        deliveryStatus: 'LOGGED_IN_APP',
        title:
          status === 'VERIFIED'
            ? `Payment Approved: ${payment.invoiceNumber}`
            : status === 'FAILED'
            ? `Payment Proof Rejected: ${payment.invoiceNumber}`
            : `Payment ${status}: ${payment.invoiceNumber}`,
        message:
          status === 'VERIFIED'
            ? `Super Admin approved your payment of ₹${payment.amount}. Your PDF receipt and diagnostic reports are now unlocked.`
            : status === 'FAILED'
            ? `Payment proof for ${payment.bookingCode} was not approved. Please re-submit a clear payment screenshot and UTR.`
            : `Payment of ₹${payment.amount} for ${payment.bookingCode} marked ${status}.`,
        bookingCode: payment.bookingCode,
      });
      appendAudit(db, {
        actorUid: s.uid,
        actorEmail: s.loginId,
        actorRole: s.role,
        action: `PAYMENT_${status}`,
        resourceType: 'payments',
        resourceId: payment.id,
        details: `${payment.invoiceNumber} · Rs.${payment.amount}${customNotes ? ` (${customNotes})` : ''}`,
      });
      writeDb(db);
      return res.json({ payment });
    }
  );

  // Patient Payment Proof Submission (PhonePe / UPI / Online + Required Screenshot -> Pending Super Admin Approval)
  app.post(
    '/api/patient/payments/:id/pay',
    requireAuth(['PATIENT']),
    imageUpload.single('screenshot'),
    (req: AuthedRequest, res) => {
      const s = req.session!;
      const parsed = patientPaySchema.safeParse({
        method: req.body?.method,
        transactionRef: req.body?.transactionRef,
      });
      if (!parsed.success) {
        return res.status(400).json({
          error: 'Select UPI/PhonePe or Online payment and enter a valid transaction/UTR reference (min 6 chars).',
        });
      }

      const file = req.file;
      if (!file) {
        return res.status(400).json({
          error: 'Please upload your payment screenshot after completing the PhonePe / UPI payment.',
        });
      }
      const verifiedExt = detectVerifiedImageExt(file.buffer);
      if (!verifiedExt) {
        return res.status(400).json({
          error: 'Screenshot must be a valid PNG, JPEG, or WEBP image.',
        });
      }

      const db = readDb();
      const payment = db.payments.find((p) => p.id === req.params.id);
      if (!payment) {
        return res.status(404).json({ error: 'Payment record not found.' });
      }

      const booking = db.bookings.find((b) => b.id === payment.bookingId);
      const owns =
        payment.patientUid === s.uid ||
        (booking &&
          (booking.patientUid === s.uid ||
            (s.phone && normalizePhone(booking.patientPhone) === s.phone)));
      if (!owns) {
        return res.status(403).json({ error: 'Access denied to this payment record.' });
      }

      if (payment.status === 'VERIFIED') {
        return res.status(400).json({ error: 'This invoice is already approved and verified.' });
      }
      if (payment.status === 'UNDER_REVIEW') {
        return res.status(400).json({
          error: 'Your payment screenshot is already submitted and awaiting Super Admin approval.',
        });
      }
      if (payment.status === 'REFUNDED') {
        return res.status(400).json({ error: 'Refunded invoices cannot be paid again.' });
      }
      if (booking?.status === 'CANCELLED') {
        return res.status(400).json({ error: 'Cancelled bookings cannot be paid.' });
      }

      if (parsed.data.method === 'UPI' && !db.systemSettings.enableUpiPayment) {
        return res.status(400).json({ error: 'UPI payments are currently disabled.' });
      }
      if (parsed.data.method === 'ONLINE' && !db.systemSettings.enableOnlineGateway) {
        return res.status(400).json({ error: 'Online gateway payments are currently disabled.' });
      }

      const fileId = `proof-${crypto.randomUUID().slice(0, 12)}.${verifiedExt}`;
      const targetPath = path.resolve(PAYMENT_PROOFS_DIR, fileId);
      if (!targetPath.startsWith(PAYMENT_PROOFS_DIR + path.sep)) {
        return res.status(400).json({ error: 'Invalid screenshot storage path.' });
      }
      fs.writeFileSync(targetPath, file.buffer);

      const now = new Date().toISOString();
      payment.status = 'UNDER_REVIEW';
      payment.method = parsed.data.method;
      payment.transactionRef = parsed.data.transactionRef;
      payment.screenshotFileId = fileId;
      payment.screenshotFileName = path.basename(file.originalname).slice(0, 180);
      payment.submittedAt = now;
      payment.verifiedByUid = undefined;
      payment.notes = `Screenshot submitted (${parsed.data.method} · Ref: ${parsed.data.transactionRef}) · Awaiting Super Admin approval`;
      payment.updatedAt = now;

      if (booking) {
        booking.paymentStatus = 'UNDER_REVIEW';
        booking.paymentMethod = parsed.data.method;
        booking.updatedAt = now;
      }

      appendNotification(db, {
        recipientUid: payment.patientUid,
        channel: 'IN_APP',
        deliveryStatus: 'LOGGED_IN_APP',
        title: `Payment Proof Sent: ${payment.invoiceNumber}`,
        message: `Screenshot & UTR (${parsed.data.transactionRef}) sent. Your PDF receipt & reports will open once Super Admin approves payment.`,
        bookingCode: payment.bookingCode,
      });
      appendAudit(db, {
        actorUid: s.uid,
        actorEmail: s.loginId,
        actorRole: s.role,
        action: 'PATIENT_PAYMENT_PROOF_SUBMITTED',
        resourceType: 'payments',
        resourceId: payment.id,
        details: `${payment.invoiceNumber} · Rs.${payment.amount} via ${parsed.data.method} (${parsed.data.transactionRef})`,
      });
      writeDb(db);

      return res.json({ payment, booking });
    }
  );

  // Authorized Payment Proof Screenshot Viewer (Super Admin, Admin, or Owning Patient)
  app.get(
    '/api/payments/:id/screenshot',
    requireAuth(['SUPER_ADMIN', 'ADMIN', 'PATIENT']),
    (req: AuthedRequest, res) => {
      const s = req.session!;
      const db = readDb();
      const payment = db.payments.find((p) => p.id === req.params.id);
      if (!payment || !payment.screenshotFileId) {
        return res.status(404).json({ error: 'Payment screenshot not found.' });
      }

      if (s.role === 'PATIENT') {
        const booking = db.bookings.find((b) => b.id === payment.bookingId);
        const owns =
          payment.patientUid === s.uid ||
          (booking &&
            (booking.patientUid === s.uid ||
              (s.phone && normalizePhone(booking.patientPhone) === s.phone)));
        if (!owns) {
          return res.status(403).json({ error: 'Access denied to this payment screenshot.' });
        }
      }

      if (!/^[a-zA-Z0-9_-]+\.(png|jpg|jpeg|webp)$/.test(payment.screenshotFileId)) {
        return res.status(400).json({ error: 'Invalid screenshot identifier.' });
      }
      const targetPath = path.resolve(PAYMENT_PROOFS_DIR, payment.screenshotFileId);
      if (!targetPath.startsWith(PAYMENT_PROOFS_DIR + path.sep)) {
        return res.status(403).json({ error: 'Access denied.' });
      }
      if (!fs.existsSync(targetPath)) {
        return res.status(404).json({ error: 'Screenshot file not found on server.' });
      }

      res.setHeader('Cache-Control', 'no-store');
      return res.sendFile(targetPath);
    }
  );

  app.post('/api/invoices/pdf', requireAuth(), async (req: AuthedRequest, res) => {
    const s = req.session!;
    const parsed = invoicePdfSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid invoice payload.' });
    }
    const mode = req.query.mode === 'inline' ? 'inline' : 'attachment';
    const data = parsed.data;
    const db = readDb();

    const payment = db.payments.find(
      (p) =>
        p.invoiceNumber === data.invoiceNumber ||
        p.bookingCode === data.bookingCode
    );
    const booking = payment
      ? db.bookings.find((b) => b.id === payment.bookingId)
      : db.bookings.find((b) => b.bookingCode === data.bookingCode);

    if (s.role === 'PATIENT') {
      if (!payment) {
        return res.status(404).json({ error: 'Payment record not found.' });
      }
      const owns =
        payment.patientUid === s.uid ||
        (booking &&
          (booking.patientUid === s.uid ||
            (s.phone && normalizePhone(booking.patientPhone) === s.phone)));
      if (!owns) {
        return res.status(403).json({ error: 'Access denied to this receipt.' });
      }
      if (payment.status !== 'VERIFIED') {
        return res.status(403).json({
          error: 'Super Admin payment approval is required before opening your PDF receipt.',
        });
      }
    } else if (s.role === 'STAFF' || s.role === 'DOCTOR') {
      return res.status(403).json({
        error: 'Invoices and payment receipts are restricted to Patients and Billing Admins.',
      });
    }

    // Use authoritative server-side payment/booking fields when record exists
    const authInvoiceNumber = payment?.invoiceNumber || data.invoiceNumber;
    const authBookingCode = payment?.bookingCode || data.bookingCode;
    const authPatientName = payment?.patientName || data.patientName;
    const authPhone = booking?.patientPhone || data.patientPhone;
    const authItems = booking?.itemsSummary || data.itemsSummary;
    const authAmount = payment?.amount ?? data.amount;
    const authMethod = payment?.method || data.method;
    const authStatus = payment?.status || data.status;
    const authIssuedAt = payment?.updatedAt || payment?.createdAt || data.issuedAt;
    const authTxRef = payment?.transactionRef || '-';

    const pdfDoc = await PDFDocument.create();
    const page = pdfDoc.addPage([595, 842]);
    const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
    const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);

    page.drawRectangle({
      x: 0,
      y: 742,
      width: 595,
      height: 100,
      color: rgb(0.424, 0.235, 0.796),
    });
    page.drawText(pdfSafe(db.siteContent.labName || 'LIFE CARE DIAGNOSTIC CENTRE'), {
      x: 42,
      y: 798,
      size: 18,
      font: fontBold,
      color: rgb(1, 1, 1),
    });
    page.drawText(
      pdfSafe('Pathology Laboratory & Diagnostic Services - Official Payment Receipt'),
      {
        x: 42,
        y: 774,
        size: 10,
        font: fontRegular,
        color: rgb(0.88, 0.94, 1),
      }
    );

    if (authStatus === 'VERIFIED') {
      page.drawRectangle({
        x: 42,
        y: 696,
        width: 511,
        height: 28,
        color: rgb(0.92, 0.99, 0.95),
      });
      page.drawText(
        pdfSafe(`PAYMENT RECEIPT VERIFIED (${authMethod}) - REF: ${authTxRef}`),
        {
          x: 54,
          y: 706,
          size: 9.5,
          font: fontBold,
          color: rgb(0.02, 0.48, 0.3),
        }
      );
    }

    const rows: Array<[string, string]> = [
      ['Receipt / Invoice No.', authInvoiceNumber],
      ['Booking Code', authBookingCode],
      ['Patient Name', authPatientName],
      ['Mobile Number', authPhone],
      ['Receipt Date', authIssuedAt.slice(0, 10)],
      ['Payment Method', authMethod],
      ['Transaction Reference', authTxRef],
      ['Payment Status', authStatus === 'VERIFIED' ? 'PAID & VERIFIED' : authStatus],
      ['Investigations', authItems],
      ['Total Amount Paid', `Rs. ${authAmount.toFixed(2)}`],
    ];
    let y = 660;
    for (const [label, value] of rows) {
      page.drawText(pdfSafe(label), {
        x: 42,
        y,
        size: 10,
        font: fontBold,
        color: rgb(0.28, 0.33, 0.41),
      });
      page.drawText(pdfSafe(value).slice(0, 74), {
        x: 200,
        y,
        size: 10.5,
        font: fontRegular,
        color: rgb(0.06, 0.09, 0.16),
      });
      y -= 30;
    }

    page.drawLine({
      start: { x: 42, y: 120 },
      end: { x: 553, y: 120 },
      thickness: 0.75,
      color: rgb(0.86, 0.89, 0.94),
    });
    page.drawText(
      pdfSafe(`Helpline: ${db.siteContent.emergencyHelpline} | Email: ${db.siteContent.contactEmail}`),
      {
        x: 42,
        y: 98,
        size: 8.5,
        font: fontRegular,
        color: rgb(0.45, 0.5, 0.58),
      }
    );
    page.drawText('System-generated official payment receipt. Authorized by LIFE CARE Billing.', {
      x: 42,
      y: 82,
      size: 8.5,
      font: fontRegular,
      color: rgb(0.45, 0.5, 0.58),
    });

    const bytes = await pdfDoc.save();
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `${mode}; filename="${authInvoiceNumber.replace(/[^a-zA-Z0-9_-]/g, '_')}.pdf"`
    );
    res.setHeader('Cache-Control', 'no-store');
    return res.send(Buffer.from(bytes));
  });

  // Admin Catalog & Site Content
  app.post(
    '/api/admin/tests',
    requireAuth(['ADMIN', 'SUPER_ADMIN']),
    (req: AuthedRequest, res) => {
      const db = readDb();
      const now = new Date().toISOString();
      const test: DiagnosticTest = {
        id: `test-${crypto.randomUUID().slice(0, 8)}`,
        name: String(req.body.name || '').trim(),
        code: String(req.body.code || '').trim().toUpperCase(),
        category: String(req.body.category || 'Hematology'),
        description: String(req.body.description || ''),
        price: Number(req.body.price || 0),
        sampleType: String(req.body.sampleType || 'Serum'),
        preparation: String(req.body.preparation || ''),
        turnaroundTime: String(req.body.turnaroundTime || '6 Hours'),
        fastingRequired: Boolean(req.body.fastingRequired),
        active: true,
        createdAt: now,
        updatedAt: now,
      };
      db.tests.unshift(test);
      writeDb(db);
      return res.json({ test });
    }
  );

  app.patch(
    '/api/admin/tests/:id',
    requireAuth(['ADMIN', 'SUPER_ADMIN']),
    (req: AuthedRequest, res) => {
      const db = readDb();
      const t = db.tests.find((item) => item.id === req.params.id);
      if (!t) return res.status(404).json({ error: 'Test not found.' });
      if (typeof req.body?.active === 'boolean') t.active = req.body.active;
      t.updatedAt = new Date().toISOString();
      writeDb(db);
      return res.json({ test: t });
    }
  );

  app.post(
    '/api/admin/packages',
    requireAuth(['ADMIN', 'SUPER_ADMIN']),
    (req: AuthedRequest, res) => {
      const db = readDb();
      const now = new Date().toISOString();
      const pkg: HealthPackage = {
        id: `pkg-${crypto.randomUUID().slice(0, 8)}`,
        name: String(req.body.name || '').trim(),
        code: String(req.body.code || '').trim().toUpperCase(),
        category: 'Health Packages',
        description: String(req.body.description || 'Preventive health panel.'),
        includedTestsSummary: String(req.body.includedTestsSummary || ''),
        testCount: Number(req.body.testCount || 30),
        originalPrice: Number(req.body.originalPrice || 0),
        discountedPrice: Number(req.body.discountedPrice || 0),
        fastingRequired: true,
        turnaroundTime: 'Same Day (8 Hours)',
        active: true,
        createdAt: now,
        updatedAt: now,
      };
      db.packages.unshift(pkg);
      writeDb(db);
      return res.json({ package: pkg });
    }
  );

  app.post(
    '/api/admin/doctors',
    requireAuth(['ADMIN', 'SUPER_ADMIN']),
    (req: AuthedRequest, res) => {
      const db = readDb();
      const doctor: Doctor = {
        id: `doc-${crypto.randomUUID().slice(0, 8)}`,
        name: String(req.body.name || '').trim(),
        qualification: String(req.body.qualification || ''),
        specialization: String(req.body.specialization || ''),
        registrationNumber: String(req.body.registrationNumber || ''),
        branchId: String(req.body.branchId || 'branch-indiranagar'),
        active: true,
        createdAt: new Date().toISOString(),
      };
      db.doctors.unshift(doctor);
      writeDb(db);
      return res.json({ doctor });
    }
  );

  app.put(
    '/api/admin/site-content',
    requireAuth(['ADMIN', 'SUPER_ADMIN']),
    (req: AuthedRequest, res) => {
      const s = req.session!;
      const db = readDb();
      const body = req.body || {};

      const cleanHeroImg = sanitizeAssetUrl(body.heroImageUrl);
      const cleanHomeImg = sanitizeAssetUrl(body.homeCollectionImageUrl);
      const cleanMicroImg = sanitizeAssetUrl(body.microscopyImageUrl);
      const cleanRecImg = sanitizeAssetUrl(body.receptionImageUrl);

      const cleanGallery = Array.isArray(body.galleryItems)
        ? body.galleryItems
            .slice(0, 24)
            .map((item: Record<string, unknown>, idx: number) => ({
              id: typeof item.id === 'string' && item.id.trim() ? item.id.trim() : `gal-${idx + 1}`,
              title: String(item.title || 'Laboratory Suite').trim().slice(0, 120),
              desc: String(item.desc || '').trim().slice(0, 300),
              imageUrl:
                sanitizeAssetUrl(item.imageUrl) ||
                '/src/assets/images/hero_diagnostic_lab_1796391502762.jpg',
            }))
        : db.siteContent.galleryItems;

      const cleanTestimonials = Array.isArray(body.testimonials)
        ? body.testimonials
            .slice(0, 24)
            .map((item: Record<string, unknown>, idx: number) => ({
              id: typeof item.id === 'string' && item.id.trim() ? item.id.trim() : `rev-${idx + 1}`,
              name: String(item.name || 'Patient').trim().slice(0, 80),
              context: String(item.context || 'Verified Visit').trim().slice(0, 120),
              statement: String(item.statement || '').trim().slice(0, 600),
            }))
        : db.siteContent.testimonials;

      db.siteContent = {
        ...db.siteContent,
        labName:
          typeof body.labName === 'string' && body.labName.trim()
            ? body.labName.trim().slice(0, 100)
            : db.siteContent.labName,
        heroTitle: String(body.heroTitle || db.siteContent.heroTitle).trim().slice(0, 200),
        heroSubtitle: String(body.heroSubtitle || db.siteContent.heroSubtitle).trim().slice(0, 600),
        emergencyHelpline: String(
          body.emergencyHelpline || db.siteContent.emergencyHelpline
        ).trim().slice(0, 60),
        contactEmail: String(body.contactEmail || db.siteContent.contactEmail).trim().slice(0, 120),
        operatingHours: String(
          body.operatingHours || db.siteContent.operatingHours
        ).trim().slice(0, 120),
        announcement:
          body.announcement !== undefined
            ? String(body.announcement).trim().slice(0, 300)
            : db.siteContent.announcement,
        heroImageUrl: cleanHeroImg || db.siteContent.heroImageUrl,
        homeCollectionImageUrl: cleanHomeImg || db.siteContent.homeCollectionImageUrl,
        microscopyImageUrl: cleanMicroImg || db.siteContent.microscopyImageUrl,
        receptionImageUrl: cleanRecImg || db.siteContent.receptionImageUrl,
        aboutTitle:
          typeof body.aboutTitle === 'string' && body.aboutTitle.trim()
            ? body.aboutTitle.trim().slice(0, 200)
            : db.siteContent.aboutTitle,
        aboutBody1:
          typeof body.aboutBody1 === 'string'
            ? body.aboutBody1.trim().slice(0, 1500)
            : db.siteContent.aboutBody1,
        aboutBody2:
          typeof body.aboutBody2 === 'string'
            ? body.aboutBody2.trim().slice(0, 1500)
            : db.siteContent.aboutBody2,
        homeCollectionTitle:
          typeof body.homeCollectionTitle === 'string' && body.homeCollectionTitle.trim()
            ? body.homeCollectionTitle.trim().slice(0, 200)
            : db.siteContent.homeCollectionTitle,
        homeCollectionSubtitle:
          typeof body.homeCollectionSubtitle === 'string'
            ? body.homeCollectionSubtitle.trim().slice(0, 600)
            : db.siteContent.homeCollectionSubtitle,
        privacyText:
          typeof body.privacyText === 'string'
            ? body.privacyText.trim().slice(0, 3000)
            : db.siteContent.privacyText,
        termsText:
          typeof body.termsText === 'string'
            ? body.termsText.trim().slice(0, 3000)
            : db.siteContent.termsText,
        galleryItems: cleanGallery,
        testimonials: cleanTestimonials,
        updatedAt: new Date().toISOString(),
      };
      appendAudit(db, {
        actorUid: s.uid,
        actorEmail: s.loginId,
        actorRole: s.role,
        action: 'WEBSITE_CONTENT_UPDATED',
        resourceType: 'siteContent',
        resourceId: 'main',
        details: `Updated website pages, images & content by ${s.loginId}`,
      });
      writeDb(db);
      return res.json({ siteContent: db.siteContent });
    }
  );

  // Patient Family Members, Profile & Notifications
  app.post('/api/patient/family', requireAuth(['PATIENT']), (req: AuthedRequest, res) => {
    const s = req.session!;
    const db = readDb();
    const member: FamilyMember = {
      id: `fam-${crypto.randomUUID().slice(0, 10)}`,
      ownerUid: s.uid,
      fullName: String(req.body.fullName || '').trim(),
      relation: String(req.body.relation || 'Family'),
      age: Number(req.body.age || 30),
      gender: (req.body.gender as 'Male' | 'Female' | 'Other') || 'Female',
      phone: s.phone,
      createdAt: new Date().toISOString(),
    };
    db.familyMembers.push(member);
    writeDb(db);
    return res.json({ member });
  });

  app.delete(
    '/api/patient/family/:id',
    requireAuth(['PATIENT']),
    (req: AuthedRequest, res) => {
      const s = req.session!;
      const db = readDb();
      const idx = db.familyMembers.findIndex(
        (f) => f.id === req.params.id && f.ownerUid === s.uid
      );
      if (idx === -1) return res.status(404).json({ error: 'Family member not found.' });
      db.familyMembers.splice(idx, 1);
      writeDb(db);
      return res.json({ deleted: true });
    }
  );

  app.patch('/api/patient/profile', requireAuth(['PATIENT']), (req: AuthedRequest, res) => {
    const s = req.session!;
    const db = readDb();
    const p = db.patients.find((item) => item.uid === s.uid);
    if (!p) return res.status(404).json({ error: 'Patient not found.' });
    if (typeof req.body?.displayName === 'string' && req.body.displayName.trim()) {
      p.displayName = req.body.displayName.trim().slice(0, 120);
    }
    if (typeof req.body?.email === 'string') {
      p.email = req.body.email.trim().slice(0, 200);
    }
    p.updatedAt = new Date().toISOString();
    writeDb(db);
    return res.json({ patient: p });
  });

  app.patch(
    '/api/notifications/:id/read',
    requireAuth(['PATIENT']),
    (req: AuthedRequest, res) => {
      const s = req.session!;
      const db = readDb();
      const n = db.notifications.find(
        (item) => item.id === req.params.id && item.recipientUid === s.uid
      );
      if (!n) return res.status(404).json({ error: 'Notification not found.' });
      n.read = true;
      writeDb(db);
      return res.json({ notification: n });
    }
  );

  app.get(
    '/api/notifications/providers',
    requireAuth(['SUPER_ADMIN', 'ADMIN']),
    (_req, res) => {
      res.json({
        inApp: { configured: true },
        whatsapp: { configured: Boolean(process.env.WHATSAPP_API_TOKEN) },
        sms: { configured: Boolean(process.env.SMS_API_KEY) },
        email: { configured: Boolean(process.env.SMTP_HOST) },
      });
    }
  );

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(ROOT_DIR, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`LIFE CARE DIAGNOSTIC CENTRE server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Server startup failed:', err);
  process.exit(1);
});
