import type {
  AuditLog,
  Booking,
  BookingStatus,
  Branch,
  DiagnosticTest,
  Doctor,
  FamilyMember,
  HealthPackage,
  NotificationItem,
  Payment,
  PaymentMethod,
  PaymentStatus,
  Report,
  ReportStatus,
  SiteContent,
  SystemSetting,
  UserRole,
  VisitorLog,
} from '../types/diagnostic';

export interface SessionUser {
  uid: string;
  loginId: string;
  displayName: string;
  email: string;
  phone: string;
  role: UserRole;
  branchId: string;
  active: boolean;
}

export interface IssuedCredential {
  uid: string;
  loginId: string;
  displayName: string;
  email: string;
  phone: string;
  role: Exclude<UserRole, 'PATIENT'>;
  branchId: string;
  active: boolean;
  permissions: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface PatientRecord {
  uid: string;
  phone: string;
  displayName: string;
  email: string;
  active?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

// Strictly held in JS memory only (never localStorage or sessionStorage)
let memoryBearerToken: string | null = null;

export function setSessionBearerToken(token: string | null) {
  memoryBearerToken = token;
}

export function getSessionBearerToken(): string | null {
  return memoryBearerToken;
}

async function apiFetch<T>(
  url: string,
  options: RequestInit = {},
  requireAuthHeader = true
): Promise<T> {
  const headers = new Headers(options.headers || {});
  if (requireAuthHeader) {
    if (!memoryBearerToken) {
      throw new Error('Authentication required. Please sign in.');
    }
    headers.set('Authorization', `Bearer ${memoryBearerToken}`);
  }
  if (options.body && !(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(url, { ...options, headers });
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error || `Request failed (${res.status})`);
  }
  return res.json() as Promise<T>;
}

export interface PublicPaymentConfig {
  upiId: string;
  paymentMerchantName: string;
  paymentQrUrl: string;
  enableUpiPayment: boolean;
  enableOnlineGateway: boolean;
}

export async function fetchPublicCatalog(): Promise<{
  tests: DiagnosticTest[];
  packages: HealthPackage[];
  branches: Branch[];
  doctors: Doctor[];
  siteContent: SiteContent;
  paymentConfig?: PublicPaymentConfig;
}> {
  return apiFetch('/api/public/catalog', { method: 'GET' }, false);
}

export async function trackPageVisitApi(payload: {
  page: string;
  deviceType: 'Desktop' | 'Mobile' | 'Tablet';
  sessionKey: string;
  referrer: string;
}): Promise<void> {
  try {
    await fetch('/api/public/visit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
  } catch {
    // Non-blocking background analytics ping
  }
}

export async function getSuperAdminStatus(): Promise<{
  initialized: boolean;
  envConfigured: boolean;
}> {
  return apiFetch('/api/portal-auth/super-admin-status', { method: 'GET' }, false);
}

export async function bootstrapSuperAdmin(payload: {
  loginId: string;
  displayName: string;
  email: string;
  password: string;
}): Promise<{ token: string; user: SessionUser }> {
  return apiFetch(
    '/api/portal-auth/bootstrap-super-admin',
    { method: 'POST', body: JSON.stringify(payload) },
    false
  );
}

export async function portalLogin(payload: {
  loginId: string;
  password: string;
  expectedRole: 'SUPER_ADMIN' | 'ADMIN' | 'STAFF' | 'DOCTOR';
}): Promise<{ token: string; user: SessionUser }> {
  return apiFetch(
    '/api/portal-auth/login',
    { method: 'POST', body: JSON.stringify(payload) },
    false
  );
}

export async function requestPatientOtp(phone: string): Promise<{
  sent: boolean;
  channel: 'SMS' | 'PREVIEW_VERIFICATION';
  maskedPhone: string;
  expiresInSeconds: number;
  previewOtp?: string;
}> {
  return apiFetch(
    '/api/patient-auth/request-otp',
    { method: 'POST', body: JSON.stringify({ phone }) },
    false
  );
}

export async function verifyPatientOtp(payload: {
  phone: string;
  otp: string;
  displayName?: string;
}): Promise<{ token: string; user: SessionUser }> {
  return apiFetch(
    '/api/patient-auth/verify-otp',
    { method: 'POST', body: JSON.stringify(payload) },
    false
  );
}

export async function fetchPortalData(): Promise<{
  bookings?: Booking[];
  reports?: Report[];
  payments?: Payment[];
  patients?: PatientRecord[];
  credentials?: IssuedCredential[];
  staffList?: IssuedCredential[];
  branches?: Branch[];
  tests?: DiagnosticTest[];
  packages?: HealthPackage[];
  doctors?: Doctor[];
  familyMembers?: FamilyMember[];
  notifications?: NotificationItem[];
  auditLogs?: AuditLog[];
  visitors?: VisitorLog[];
  siteContent?: SiteContent;
  systemSettings?: SystemSetting;
  paymentConfig?: PublicPaymentConfig;
}> {
  return apiFetch('/api/portal/data', { method: 'GET' });
}

// Super Admin Credential Issuance
export async function createPortalCredential(payload: {
  loginId: string;
  displayName: string;
  email: string;
  phone: string;
  role: 'SUPER_ADMIN' | 'ADMIN' | 'STAFF' | 'DOCTOR';
  branchId: string;
  permissions: string;
  password: string;
}): Promise<{ credential: IssuedCredential }> {
  return apiFetch('/api/super-admin/credentials', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function updatePortalCredential(
  uid: string,
  payload: {
    displayName?: string;
    role?: 'SUPER_ADMIN' | 'ADMIN' | 'STAFF' | 'DOCTOR';
    branchId?: string;
    permissions?: string;
    active?: boolean;
    newPassword?: string;
  }
): Promise<{ credential: IssuedCredential }> {
  return apiFetch(`/api/super-admin/credentials/${encodeURIComponent(uid)}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export async function deletePortalCredential(uid: string): Promise<{ deleted: boolean }> {
  return apiFetch(`/api/super-admin/credentials/${encodeURIComponent(uid)}`, {
    method: 'DELETE',
  });
}

export async function createBranchApi(payload: {
  name: string;
  code: string;
  city: string;
  address: string;
  phone: string;
}): Promise<{ branch: Branch }> {
  return apiFetch('/api/super-admin/branches', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function toggleBranchApi(id: string, active: boolean): Promise<{ branch: Branch }> {
  return apiFetch(`/api/super-admin/branches/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify({ active }),
  });
}

export async function updateBranchApi(
  id: string,
  payload: Partial<Branch>
): Promise<{ branch: Branch }> {
  return apiFetch(`/api/super-admin/branches/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export async function deleteBranchApi(id: string): Promise<{ deleted: boolean }> {
  return apiFetch(`/api/super-admin/branches/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export async function uploadSiteImageApi(file: File): Promise<{ fileId: string; url: string }> {
  const formData = new FormData();
  formData.append('imageFile', file);
  return apiFetch('/api/super-admin/upload-image', {
    method: 'POST',
    body: formData,
  });
}

export async function uploadPaymentQrApi(
  file: File
): Promise<{ fileId: string; url: string; systemSettings: SystemSetting }> {
  const formData = new FormData();
  formData.append('qrFile', file);
  return apiFetch('/api/admin/upload-qr', {
    method: 'POST',
    body: formData,
  });
}

export async function updatePaymentConfigApi(payload: {
  upiId?: string;
  paymentMerchantName?: string;
  paymentQrUrl?: string;
  enableUpiPayment?: boolean;
  enableOnlineGateway?: boolean;
}): Promise<{ systemSettings: SystemSetting }> {
  return apiFetch('/api/admin/payment-config', {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export async function updateSystemSettingsApi(
  settings: SystemSetting
): Promise<{ systemSettings: SystemSetting }> {
  return apiFetch('/api/super-admin/settings', {
    method: 'PUT',
    body: JSON.stringify(settings),
  });
}

export async function exportBackupApi(): Promise<Record<string, unknown>> {
  return apiFetch('/api/super-admin/backup', { method: 'GET' });
}

export async function downloadBackupPdfApi(): Promise<Blob> {
  if (!memoryBearerToken) {
    throw new Error('Authentication required.');
  }
  const res = await fetch('/api/super-admin/backup-pdf', {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${memoryBearerToken}`,
    },
  });
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error || 'Full Backup PDF generation failed.');
  }
  return res.blob();
}

// Super Admin Full CRUD for Tests, Packages, Doctors, Patients, Bookings, Reports
export async function updateTestApi(
  id: string,
  payload: Partial<DiagnosticTest>
): Promise<{ test: DiagnosticTest }> {
  return apiFetch(`/api/super-admin/tests/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export async function deleteTestApi(id: string): Promise<{ deleted: boolean }> {
  return apiFetch(`/api/super-admin/tests/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export async function updatePackageApi(
  id: string,
  payload: Partial<HealthPackage>
): Promise<{ package: HealthPackage }> {
  return apiFetch(`/api/super-admin/packages/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export async function deletePackageApi(id: string): Promise<{ deleted: boolean }> {
  return apiFetch(`/api/super-admin/packages/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export async function updateDoctorApi(
  id: string,
  payload: Partial<Doctor>
): Promise<{ doctor: Doctor }> {
  return apiFetch(`/api/super-admin/doctors/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export async function deleteDoctorApi(id: string): Promise<{ deleted: boolean }> {
  return apiFetch(`/api/super-admin/doctors/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export async function updatePatientAdminApi(
  uid: string,
  payload: { displayName?: string; email?: string; phone?: string; active?: boolean }
): Promise<{ patient: PatientRecord }> {
  return apiFetch(`/api/super-admin/patients/${encodeURIComponent(uid)}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export async function deletePatientAdminApi(uid: string): Promise<{ deleted: boolean }> {
  return apiFetch(`/api/super-admin/patients/${encodeURIComponent(uid)}`, {
    method: 'DELETE',
  });
}

export async function deleteBookingAdminApi(id: string): Promise<{ deleted: boolean }> {
  return apiFetch(`/api/super-admin/bookings/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export async function updateReportAdminApi(
  id: string,
  payload: {
    reportNumber?: string;
    testSummary?: string;
    reportDate?: string;
    status?: ReportStatus;
    verificationNotes?: string;
  }
): Promise<{ report: Report }> {
  return apiFetch(`/api/super-admin/reports/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export async function deleteReportAdminApi(id: string): Promise<{ deleted: boolean }> {
  return apiFetch(`/api/super-admin/reports/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

// Bookings & Samples
export async function createBookingApi(payload: {
  patientName: string;
  patientEmail?: string;
  patientPhone: string;
  age: number;
  gender: 'Male' | 'Female' | 'Other';
  branchId: string;
  collectionType: 'HOME_COLLECTION' | 'LAB_VISIT';
  address?: string;
  bookingDate: string;
  timeSlot: string;
  itemsSummary: string;
  totalAmount: number;
  notes?: string;
  paymentMethod: PaymentMethod;
  transactionRef?: string;
}): Promise<{ booking: Booking; payment: Payment }> {
  return apiFetch('/api/bookings', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function updateBookingApi(
  id: string,
  payload: {
    status?: BookingStatus;
    assignedStaffUid?: string;
    sampleBarcode?: string;
    bookingDate?: string;
    timeSlot?: string;
    address?: string;
    patientName?: string;
    notes?: string;
  }
): Promise<{ booking: Booking }> {
  return apiFetch(`/api/bookings/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

// Reports
export async function uploadReportPdf(file: File): Promise<{
  fileId: string;
  fileName: string;
  fileSize: number;
}> {
  const formData = new FormData();
  formData.append('reportPdf', file);
  return apiFetch('/api/reports/upload', {
    method: 'POST',
    body: formData,
  });
}

export async function createReportRecordApi(payload: {
  bookingId: string;
  reportNumber: string;
  reportDate: string;
  assignedDoctorId: string;
  fileId: string;
  fileName: string;
  fileSize: number;
}): Promise<{ report: Report }> {
  return apiFetch('/api/reports', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function verifyReportApi(
  id: string,
  payload: {
    status: 'APPROVED' | 'REJECTED';
    verificationNotes?: string;
    digitalSignatureText?: string;
  }
): Promise<{ report: Report }> {
  return apiFetch(`/api/reports/${encodeURIComponent(id)}/verify`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export async function getSignedReportUrl(
  fileId: string,
  reportNumber: string
): Promise<{ downloadUrl: string; expiresInSeconds: number }> {
  return apiFetch('/api/reports/signed-url', {
    method: 'POST',
    body: JSON.stringify({ fileId, reportNumber }),
  });
}

// Payments & Invoices
export async function verifyPaymentApi(
  id: string,
  status: 'VERIFIED' | 'REFUNDED' | 'FAILED',
  notes?: string
): Promise<{ payment: Payment }> {
  return apiFetch(`/api/payments/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify({ status, ...(notes ? { notes } : {}) }),
  });
}

export async function completePatientPaymentApi(
  paymentId: string,
  payload: {
    method: 'UPI' | 'ONLINE';
    transactionRef: string;
    screenshotFile: File;
  }
): Promise<{ payment: Payment; booking?: Booking }> {
  const formData = new FormData();
  formData.append('method', payload.method);
  formData.append('transactionRef', payload.transactionRef);
  formData.append('screenshot', payload.screenshotFile);
  return apiFetch(`/api/patient/payments/${encodeURIComponent(paymentId)}/pay`, {
    method: 'POST',
    body: formData,
  });
}

export async function fetchPaymentScreenshotBlob(paymentId: string): Promise<Blob> {
  if (!memoryBearerToken) {
    throw new Error('Authentication required.');
  }
  const res = await fetch(`/api/payments/${encodeURIComponent(paymentId)}/screenshot`, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${memoryBearerToken}`,
    },
  });
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error || 'Could not load payment screenshot.');
  }
  return res.blob();
}

export async function downloadInvoicePdf(
  payload: {
    invoiceNumber: string;
    bookingCode: string;
    patientName: string;
    patientPhone: string;
    itemsSummary: string;
    amount: number;
    method: PaymentMethod;
    status: PaymentStatus;
    issuedAt: string;
  },
  mode: 'attachment' | 'inline' = 'attachment'
): Promise<Blob> {
  if (!memoryBearerToken) {
    throw new Error('Authentication required.');
  }
  const res = await fetch(`/api/invoices/pdf?mode=${mode}`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${memoryBearerToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error || 'Invoice PDF generation failed.');
  }
  return res.blob();
}

// Admin Catalog & Content
export async function createTestApi(payload: {
  name: string;
  code: string;
  category: string;
  price: number;
  sampleType: string;
  turnaroundTime: string;
  fastingRequired: boolean;
}): Promise<{ test: DiagnosticTest }> {
  return apiFetch('/api/admin/tests', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function toggleTestApi(id: string, active: boolean): Promise<{ test: DiagnosticTest }> {
  return apiFetch(`/api/admin/tests/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify({ active }),
  });
}

export async function createPackageApi(payload: {
  name: string;
  code: string;
  originalPrice: number;
  discountedPrice: number;
  includedTestsSummary: string;
}): Promise<{ package: HealthPackage }> {
  return apiFetch('/api/admin/packages', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function createDoctorApi(payload: {
  name: string;
  qualification: string;
  specialization: string;
  registrationNumber: string;
  branchId?: string;
}): Promise<{ doctor: Doctor }> {
  return apiFetch('/api/admin/doctors', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function updateSiteContentApi(
  payload: Partial<SiteContent>
): Promise<{ siteContent: SiteContent }> {
  return apiFetch('/api/admin/site-content', {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

// Patient Family & Profile
export async function addFamilyMemberApi(payload: {
  fullName: string;
  relation: string;
  age: number;
  gender: 'Male' | 'Female' | 'Other';
}): Promise<{ member: FamilyMember }> {
  return apiFetch('/api/patient/family', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function deleteFamilyMemberApi(id: string): Promise<{ deleted: boolean }> {
  return apiFetch(`/api/patient/family/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export async function updatePatientProfileApi(payload: {
  displayName: string;
  email?: string;
}): Promise<{ patient: { displayName: string; email: string } }> {
  return apiFetch('/api/patient/profile', {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export async function markNotificationReadApi(id: string): Promise<void> {
  await apiFetch(`/api/notifications/${encodeURIComponent(id)}/read`, {
    method: 'PATCH',
  });
}

export async function getNotificationProviderStatus(): Promise<{
  inApp: { configured: boolean };
  whatsapp: { configured: boolean };
  sms: { configured: boolean };
  email: { configured: boolean };
}> {
  return apiFetch('/api/notifications/providers', { method: 'GET' });
}
