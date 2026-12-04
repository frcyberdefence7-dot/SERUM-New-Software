import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  CheckCircle2,
  Download,
  ExternalLink,
  FileText,
  FileUp,
  Image as ImageIcon,
  ImagePlus,
  KeyRound,
  Plus,
  QrCode,
  RefreshCw,
  Save,
  Trash2,
  Upload,
  X,
  XCircle,
} from 'lucide-react';
import { DashboardShell, type NavTab } from './DashboardShell';
import {
  createBranchApi,
  createDoctorApi,
  createPackageApi,
  createPortalCredential,
  createReportRecordApi,
  createTestApi,
  deleteBookingAdminApi,
  deleteBranchApi,
  deleteDoctorApi,
  deletePackageApi,
  deletePatientAdminApi,
  deletePortalCredential,
  deleteReportAdminApi,
  deleteTestApi,
  downloadBackupPdfApi,
  downloadInvoicePdf,
  exportBackupApi,
  fetchPaymentScreenshotBlob,
  fetchPortalData,
  getNotificationProviderStatus,
  getSignedReportUrl,
  updateBookingApi,
  updateBranchApi,
  updateDoctorApi,
  updatePackageApi,
  updatePatientAdminApi,
  updatePortalCredential,
  updateReportAdminApi,
  updateSiteContentApi,
  updateSystemSettingsApi,
  updateTestApi,
  uploadPaymentQrApi,
  uploadReportPdf,
  uploadSiteImageApi,
  verifyPaymentApi,
  verifyReportApi,
  type IssuedCredential,
  type PatientRecord,
} from '../services/apiService';
import { DEFAULT_SITE_CONTENT, DEFAULT_SYSTEM_SETTING } from '../data/seedCatalog';
import {
  BOOKING_STATUS_FLOW,
  TEST_CATEGORIES,
  TIME_SLOTS,
  type AuditLog,
  type Booking,
  type BookingStatus,
  type Branch,
  type DiagnosticTest,
  type Doctor,
  type GalleryItem,
  type HealthPackage,
  type Payment,
  type Report,
  type ReportStatus,
  type SiteContent,
  type SystemSetting,
  type TestimonialItem,
  type VisitorLog,
} from '../types/diagnostic';

interface SuperAdminPanelProps {
  onCatalogRefresh: () => void;
  onExitPortal: () => void;
}

const SUPER_TABS: NavTab[] = [
  { id: 'credentials', label: 'Portal IDs & Passwords' },
  { id: 'website', label: 'Website & Images Control' },
  { id: 'catalog', label: 'Tests & Packages' },
  { id: 'patients', label: 'Patients Registry' },
  { id: 'bookings', label: 'Bookings & Samples' },
  { id: 'reports', label: 'Reports & Payments' },
  { id: 'team', label: 'Doctors & Branches' },
  { id: 'visitors', label: 'Visitors & Analytics' },
  { id: 'backup', label: 'Backup PDF & JSON' },
  { id: 'settings', label: 'Settings & Audit' },
];

export function SuperAdminPanel({
  onCatalogRefresh,
  onExitPortal,
}: SuperAdminPanelProps) {
  const [activeTab, setActiveTab] = useState('credentials');
  const [credentials, setCredentials] = useState<IssuedCredential[]>([]);
  const [patients, setPatients] = useState<PatientRecord[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [reports, setReports] = useState<Report[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [tests, setTests] = useState<DiagnosticTest[]>([]);
  const [packages, setPackages] = useState<HealthPackage[]>([]);
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [visitors, setVisitors] = useState<VisitorLog[]>([]);
  const [siteForm, setSiteForm] = useState<SiteContent>(DEFAULT_SITE_CONTENT);
  const [settings, setSettings] = useState<SystemSetting>(DEFAULT_SYSTEM_SETTING);
  const [providerStatus, setProviderStatus] = useState<{
    inApp: { configured: boolean };
    whatsapp: { configured: boolean };
    sms: { configured: boolean };
    email: { configured: boolean };
  } | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Filters & drafts
  const [auditSearch, setAuditSearch] = useState('');
  const [patientSearch, setPatientSearch] = useState('');
  const [bookingSearch, setBookingSearch] = useState('');
  const [testSearch, setTestSearch] = useState('');
  const [uploadingSlot, setUploadingSlot] = useState<string | null>(null);
  const [uploadingQr, setUploadingQr] = useState(false);
  const [downloadingPdfBackup, setDownloadingPdfBackup] = useState(false);
  const [proofViewer, setProofViewer] = useState<{
    payment: Payment;
    url: string;
  } | null>(null);

  useEffect(() => {
    return () => {
      if (proofViewer?.url) {
        URL.revokeObjectURL(proofViewer.url);
      }
    };
  }, [proofViewer]);

  // Credential Issuance form
  const [newRole, setNewRole] = useState<'STAFF' | 'DOCTOR' | 'ADMIN' | 'SUPER_ADMIN'>('STAFF');
  const [newLoginId, setNewLoginId] = useState('STF-101');
  const [newName, setNewName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newBranchId, setNewBranchId] = useState('');
  const [newPermissions, setNewPermissions] = useState('Sample collection & barcode updates');
  const [newPassword, setNewPassword] = useState('');
  const [resetDrafts, setResetDrafts] = useState<Record<string, string>>({});

  // Editing states for Tests / Packages / Patients / Bookings / Doctors / Branches / Reports
  const [editingTest, setEditingTest] = useState<DiagnosticTest | null>(null);
  const [editingPkg, setEditingPkg] = useState<HealthPackage | null>(null);
  const [editingPatient, setEditingPatient] = useState<PatientRecord | null>(null);
  const [editingBooking, setEditingBooking] = useState<Booking | null>(null);
  const [editingDoctor, setEditingDoctor] = useState<Doctor | null>(null);
  const [editingBranch, setEditingBranch] = useState<Branch | null>(null);

  // Create Test form
  const [testName, setTestName] = useState('');
  const [testCode, setTestCode] = useState('');
  const [testCategory, setTestCategory] = useState<string>(TEST_CATEGORIES[0]);
  const [testPrice, setTestPrice] = useState('450');
  const [testSample, setTestSample] = useState('Serum (3 mL)');
  const [testTat, setTestTat] = useState('6 Hours');
  const [testFasting, setTestFasting] = useState(false);

  // Create Package form
  const [pkgName, setPkgName] = useState('');
  const [pkgCode, setPkgCode] = useState('');
  const [pkgOrig, setPkgOrig] = useState('3000');
  const [pkgDisc, setPkgDisc] = useState('1899');
  const [pkgSummary, setPkgSummary] = useState('CBC, HbA1c, Lipid, Thyroid');

  // Report upload form
  const [selectedBookingId, setSelectedBookingId] = useState('');
  const [reportNumber, setReportNumber] = useState(
    `LC-RPT-${Math.floor(10000 + Math.random() * 90000)}`
  );
  const [reportDate, setReportDate] = useState(new Date().toISOString().slice(0, 10));
  const [assignedDoctorId, setAssignedDoctorId] = useState('');
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [uploadingPdf, setUploadingPdf] = useState(false);

  // Create Doctor form
  const [docName, setDocName] = useState('');
  const [docQual, setDocQual] = useState('MBBS, MD (Pathology)');
  const [docSpec, setDocSpec] = useState('Clinical Pathology');
  const [docReg, setDocReg] = useState('');

  // Create Branch form
  const [brName, setBrName] = useState('');
  const [brCode, setBrCode] = useState('');
  const [brCity, setBrCity] = useState('Bengaluru');
  const [brAddress, setBrAddress] = useState('');
  const [brPhone, setBrPhone] = useState('');

  const loadData = useCallback(async () => {
    try {
      const data = await fetchPortalData();
      setCredentials(data.credentials || []);
      setPatients(data.patients || []);
      setBookings(data.bookings || []);
      setReports(data.reports || []);
      setPayments(data.payments || []);
      setBranches(data.branches || []);
      setTests(data.tests || []);
      setPackages(data.packages || []);
      setDoctors(data.doctors || []);
      setAuditLogs(data.auditLogs || []);
      setVisitors(data.visitors || []);
      if (data.siteContent) {
        setSiteForm({
          ...DEFAULT_SITE_CONTENT,
          ...data.siteContent,
          galleryItems: data.siteContent.galleryItems || DEFAULT_SITE_CONTENT.galleryItems,
          testimonials: data.siteContent.testimonials || DEFAULT_SITE_CONTENT.testimonials,
        });
      }
      if (data.systemSettings) setSettings(data.systemSettings);
      if (data.branches?.length && !newBranchId) {
        setNewBranchId(data.branches[0].id);
      }
      if (data.doctors?.length && !assignedDoctorId) {
        setAssignedDoctorId(data.doctors[0].id);
      }
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Failed to load governance data.');
    }
  }, [newBranchId, assignedDoctorId]);

  useEffect(() => {
    void loadData();
    void getNotificationProviderStatus()
      .then(setProviderStatus)
      .catch(() => {});
  }, [loadData]);

  function handleRolePresetChange(role: 'STAFF' | 'DOCTOR' | 'ADMIN' | 'SUPER_ADMIN') {
    setNewRole(role);
    if (role === 'STAFF') {
      setNewLoginId(`STF-${Math.floor(100 + Math.random() * 899)}`);
      setNewPermissions('Sample collection, walk-in intake & barcode updates');
    } else if (role === 'DOCTOR') {
      setNewLoginId(`DOC-${Math.floor(100 + Math.random() * 899)}`);
      setNewPermissions('Report inspection, clinical verification & digital sign-off');
    } else if (role === 'ADMIN') {
      setNewLoginId(`ADM-${Math.floor(10 + Math.random() * 89)}`);
      setNewPermissions('Operations, bookings, report PDF uploads, payments & catalog');
    } else {
      setNewLoginId(`SUP-${Math.floor(10 + Math.random() * 89)}`);
      setNewPermissions('FULL_SYSTEM_ACCESS');
    }
  }

  const totalRevenue = useMemo(
    () =>
      payments
        .filter((p) => p.status === 'VERIFIED')
        .reduce((sum, p) => sum + p.amount, 0),
    [payments]
  );

  const revenueSeries = useMemo(() => {
    const map = new Map<string, { date: string; amount: number }>();
    for (const p of payments) {
      if (p.status !== 'VERIFIED') continue;
      const day = p.createdAt.slice(0, 10);
      const item = map.get(day) || { date: day, amount: 0 };
      item.amount += p.amount;
      map.set(day, item);
    }
    return Array.from(map.values()).sort((a, b) => a.date.localeCompare(b.date));
  }, [payments]);

  const visitorMetrics = useMemo(() => {
    const today = new Date().toISOString().slice(0, 10);
    const todayCount = visitors.filter((v) => v.visitedAt.startsWith(today)).length;
    const uniqueSessions = new Set(visitors.map((v) => v.sessionKey)).size;
    const pageMap = new Map<string, number>();
    const deviceMap = new Map<string, number>();
    for (const v of visitors) {
      pageMap.set(v.page, (pageMap.get(v.page) || 0) + 1);
      deviceMap.set(v.deviceType, (deviceMap.get(v.deviceType) || 0) + 1);
    }
    const pageSeries = Array.from(pageMap.entries())
      .map(([page, visits]) => ({ page, visits }))
      .sort((a, b) => b.visits - a.visits)
      .slice(0, 10);
    const deviceBreakdown = Array.from(deviceMap.entries()).map(([device, count]) => ({
      device,
      count,
    }));
    return {
      totalVisits: visitors.length,
      todayCount,
      uniqueSessions,
      pageSeries,
      deviceBreakdown,
    };
  }, [visitors]);

  // Credential Handlers
  async function handleIssueCredential(e: React.FormEvent) {
    e.preventDefault();
    try {
      const res = await createPortalCredential({
        loginId: newLoginId.trim(),
        displayName: newName.trim(),
        email: newEmail.trim(),
        phone: newPhone.trim(),
        role: newRole,
        branchId: newBranchId || branches[0]?.id || 'branch-indiranagar',
        permissions: newPermissions.trim(),
        password: newPassword,
      });
      setFeedback(
        `Issued ${res.credential.role} credentials: Login ID "${res.credential.loginId}" is now active.`
      );
      setNewName('');
      setNewEmail('');
      setNewPhone('');
      setNewPassword('');
      handleRolePresetChange(newRole);
      await loadData();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Failed to issue credential.');
    }
  }

  async function handleToggleActive(cred: IssuedCredential) {
    try {
      await updatePortalCredential(cred.uid, { active: !cred.active });
      setFeedback(`${cred.loginId} is now ${!cred.active ? 'Active' : 'Suspended'}.`);
      await loadData();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Could not update status.');
    }
  }

  async function handleResetPassword(cred: IssuedCredential) {
    const pwd = (resetDrafts[cred.uid] || '').trim();
    if (pwd.length < 8) {
      setFeedback('Replacement password must be at least 8 characters.');
      return;
    }
    try {
      await updatePortalCredential(cred.uid, { newPassword: pwd });
      setResetDrafts((prev) => ({ ...prev, [cred.uid]: '' }));
      setFeedback(`Password updated for ${cred.loginId}.`);
      await loadData();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Password reset failed.');
    }
  }

  async function handleRevokeCredential(cred: IssuedCredential) {
    try {
      await deletePortalCredential(cred.uid);
      setFeedback(`Revoked access for ${cred.loginId}.`);
      await loadData();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Could not revoke account.');
    }
  }

  // Image Upload + Website Save Handlers
  async function handleUploadSiteImage(
    slotKey: string,
    file: File | undefined,
    onUrl: (url: string) => void
  ) {
    if (!file) return;
    setUploadingSlot(slotKey);
    try {
      const uploaded = await uploadSiteImageApi(file);
      onUrl(uploaded.url);
      setFeedback(`Uploaded image ${uploaded.fileId}. Click "Save All Website Changes" to publish.`);
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Image upload failed.');
    } finally {
      setUploadingSlot(null);
    }
  }

  async function handleSaveSiteContent(e: React.FormEvent) {
    e.preventDefault();
    try {
      const res = await updateSiteContentApi(siteForm);
      setSiteForm(res.siteContent);
      onCatalogRefresh();
      setFeedback('All website pages, frontend copy, images, gallery, and testimonials saved live.');
      await loadData();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Failed to update website content.');
    }
  }

  function updateGalleryItem(idx: number, patch: Partial<GalleryItem>) {
    const list = [...(siteForm.galleryItems || [])];
    list[idx] = { ...list[idx], ...patch };
    setSiteForm({ ...siteForm, galleryItems: list });
  }

  function addGalleryItem() {
    const list = [...(siteForm.galleryItems || [])];
    list.push({
      id: `gal-${Date.now()}`,
      title: 'New Laboratory Wing',
      desc: 'Automated clinical analyzers and quality verification desk.',
      imageUrl: '/src/assets/images/hero_diagnostic_lab_1796391502762.jpg',
    });
    setSiteForm({ ...siteForm, galleryItems: list });
  }

  function removeGalleryItem(idx: number) {
    const list = [...(siteForm.galleryItems || [])];
    list.splice(idx, 1);
    setSiteForm({ ...siteForm, galleryItems: list });
  }

  function updateTestimonialItem(idx: number, patch: Partial<TestimonialItem>) {
    const list = [...(siteForm.testimonials || [])];
    list[idx] = { ...list[idx], ...patch };
    setSiteForm({ ...siteForm, testimonials: list });
  }

  function addTestimonialItem() {
    const list = [...(siteForm.testimonials || [])];
    list.push({
      id: `rev-${Date.now()}`,
      name: 'Verified Patient',
      context: 'Home Sample Collection',
      statement: 'Prompt sample collection and pathologist-verified PDF report delivered on time.',
    });
    setSiteForm({ ...siteForm, testimonials: list });
  }

  function removeTestimonialItem(idx: number) {
    const list = [...(siteForm.testimonials || [])];
    list.splice(idx, 1);
    setSiteForm({ ...siteForm, testimonials: list });
  }

  // Tests & Packages Handlers
  async function handleCreateTest(e: React.FormEvent) {
    e.preventDefault();
    try {
      await createTestApi({
        name: testName.trim(),
        code: testCode.trim().toUpperCase(),
        category: testCategory,
        price: Number(testPrice),
        sampleType: testSample.trim(),
        turnaroundTime: testTat.trim(),
        fastingRequired: testFasting,
      });
      setTestName('');
      setTestCode('');
      setFeedback(`Created diagnostic test ${testCode.trim().toUpperCase()}.`);
      onCatalogRefresh();
      await loadData();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Failed to create test.');
    }
  }

  async function handleSaveTestEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editingTest) return;
    try {
      await updateTestApi(editingTest.id, {
        name: editingTest.name,
        code: editingTest.code,
        category: editingTest.category,
        price: Number(editingTest.price),
        sampleType: editingTest.sampleType,
        turnaroundTime: editingTest.turnaroundTime,
        preparation: editingTest.preparation,
        description: editingTest.description,
        fastingRequired: editingTest.fastingRequired,
        active: editingTest.active,
      });
      setFeedback(`Updated test ${editingTest.code} (${editingTest.name}).`);
      setEditingTest(null);
      onCatalogRefresh();
      await loadData();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Failed to update test.');
    }
  }

  async function handleDeleteTest(t: DiagnosticTest) {
    try {
      await deleteTestApi(t.id);
      setFeedback(`Deleted test ${t.code}.`);
      onCatalogRefresh();
      await loadData();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Failed to delete test.');
    }
  }

  async function handleCreatePackage(e: React.FormEvent) {
    e.preventDefault();
    try {
      await createPackageApi({
        name: pkgName.trim(),
        code: pkgCode.trim().toUpperCase(),
        originalPrice: Number(pkgOrig),
        discountedPrice: Number(pkgDisc),
        includedTestsSummary: pkgSummary.trim(),
      });
      setPkgName('');
      setPkgCode('');
      setFeedback(`Created health package ${pkgCode.trim().toUpperCase()}.`);
      onCatalogRefresh();
      await loadData();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Failed to create package.');
    }
  }

  async function handleSavePkgEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editingPkg) return;
    try {
      await updatePackageApi(editingPkg.id, {
        name: editingPkg.name,
        code: editingPkg.code,
        originalPrice: Number(editingPkg.originalPrice),
        discountedPrice: Number(editingPkg.discountedPrice),
        includedTestsSummary: editingPkg.includedTestsSummary,
        turnaroundTime: editingPkg.turnaroundTime,
        active: editingPkg.active,
      });
      setFeedback(`Updated package ${editingPkg.code}.`);
      setEditingPkg(null);
      onCatalogRefresh();
      await loadData();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Failed to update package.');
    }
  }

  async function handleDeletePkg(pkg: HealthPackage) {
    try {
      await deletePackageApi(pkg.id);
      setFeedback(`Deleted package ${pkg.code}.`);
      onCatalogRefresh();
      await loadData();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Failed to delete package.');
    }
  }

  // Patients Handlers
  async function handleSavePatientEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editingPatient) return;
    try {
      await updatePatientAdminApi(editingPatient.uid, {
        displayName: editingPatient.displayName,
        phone: editingPatient.phone,
        email: editingPatient.email,
        active: editingPatient.active,
      });
      setFeedback(`Updated patient ${editingPatient.displayName}.`);
      setEditingPatient(null);
      await loadData();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Failed to update patient.');
    }
  }

  async function handleDeletePatient(p: PatientRecord) {
    try {
      await deletePatientAdminApi(p.uid);
      setFeedback(`Removed patient record ${p.displayName}.`);
      await loadData();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Failed to delete patient.');
    }
  }

  // Bookings Handlers
  async function handleQuickBookingUpdate(
    b: Booking,
    nextStatus: BookingStatus,
    staffUid?: string
  ) {
    try {
      await updateBookingApi(b.id, {
        status: nextStatus,
        ...(staffUid !== undefined ? { assignedStaffUid: staffUid } : {}),
      });
      setFeedback(`Updated ${b.bookingCode} to ${nextStatus.replaceAll('_', ' ')}.`);
      await loadData();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Failed to update booking.');
    }
  }

  async function handleSaveBookingEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editingBooking) return;
    try {
      await updateBookingApi(editingBooking.id, {
        patientName: editingBooking.patientName,
        bookingDate: editingBooking.bookingDate,
        timeSlot: editingBooking.timeSlot,
        address: editingBooking.address,
        sampleBarcode: editingBooking.sampleBarcode,
        notes: editingBooking.notes,
        status: editingBooking.status,
      });
      setFeedback(`Saved changes for booking ${editingBooking.bookingCode}.`);
      setEditingBooking(null);
      await loadData();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Failed to save booking.');
    }
  }

  async function handleDeleteBooking(b: Booking) {
    try {
      await deleteBookingAdminApi(b.id);
      setFeedback(`Deleted booking ${b.bookingCode}.`);
      await loadData();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Failed to delete booking.');
    }
  }

  // Reports & Payments Handlers
  async function handleUploadReport(e: React.FormEvent) {
    e.preventDefault();
    const booking = bookings.find((b) => b.id === selectedBookingId);
    if (!booking || !pdfFile) {
      setFeedback('Select a booking and attach a valid PDF report.');
      return;
    }
    setUploadingPdf(true);
    try {
      const uploaded = await uploadReportPdf(pdfFile);
      await createReportRecordApi({
        bookingId: booking.id,
        reportNumber: reportNumber.trim(),
        reportDate,
        assignedDoctorId: assignedDoctorId || doctors[0]?.id || '',
        fileId: uploaded.fileId,
        fileName: uploaded.fileName,
        fileSize: uploaded.fileSize,
      });
      setPdfFile(null);
      setReportNumber(`LC-RPT-${Math.floor(10000 + Math.random() * 90000)}`);
      setFeedback(`Uploaded report PDF for ${booking.bookingCode}.`);
      await loadData();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Report upload failed.');
    } finally {
      setUploadingPdf(false);
    }
  }

  async function handleInspectReportPdf(r: Report) {
    try {
      const { downloadUrl } = await getSignedReportUrl(r.fileId, r.reportNumber);
      const res = await fetch(`${downloadUrl}&mode=inline`);
      if (!res.ok) throw new Error('Unable to open report PDF.');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      window.open(url, '_blank', 'noopener,noreferrer');
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Could not open PDF.');
    }
  }

  async function handleOverrideReportStatus(r: Report, status: ReportStatus) {
    try {
      if (status === 'APPROVED' || status === 'REJECTED') {
        await verifyReportApi(r.id, {
          status,
          verificationNotes: `${status} by Super Admin override`,
          digitalSignatureText:
            status === 'APPROVED' ? 'Verified & Released (Super Admin Governance)' : '',
        });
      } else {
        await updateReportAdminApi(r.id, { status });
      }
      setFeedback(`Report ${r.reportNumber} updated to ${status}.`);
      await loadData();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Failed to update report status.');
    }
  }

  async function handleDeleteReport(r: Report) {
    try {
      await deleteReportAdminApi(r.id);
      setFeedback(`Deleted report ${r.reportNumber} and PDF file.`);
      await loadData();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Failed to delete report.');
    }
  }

  async function handlePaymentDecision(
    p: Payment,
    status: 'VERIFIED' | 'FAILED' | 'REFUNDED'
  ) {
    try {
      await verifyPaymentApi(p.id, status);
      setFeedback(
        status === 'VERIFIED'
          ? `Approved ${p.invoiceNumber}. Patient can now open PDF receipt and diagnostic reports.`
          : status === 'FAILED'
          ? `Rejected payment proof for ${p.invoiceNumber}. Patient notified to re-submit.`
          : `Payment ${p.invoiceNumber} marked ${status}.`
      );
      if (proofViewer?.payment.id === p.id) {
        URL.revokeObjectURL(proofViewer.url);
        setProofViewer(null);
      }
      await loadData();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Failed to update payment.');
    }
  }

  async function handleViewPaymentScreenshot(p: Payment) {
    try {
      const blob = await fetchPaymentScreenshotBlob(p.id);
      const url = URL.createObjectURL(blob);
      setProofViewer((prev) => {
        if (prev?.url) URL.revokeObjectURL(prev.url);
        return { payment: p, url };
      });
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Could not open payment screenshot.');
    }
  }

  async function handleUploadQr(file: File | null) {
    if (!file) return;
    setUploadingQr(true);
    try {
      const res = await uploadPaymentQrApi(file);
      setSettings(res.systemSettings);
      setFeedback('Payment QR code uploaded and activated across bookings & patient portal.');
      onCatalogRefresh();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'QR upload failed.');
    } finally {
      setUploadingQr(false);
    }
  }

  async function handleInvoicePdf(p: Payment) {
    const b = bookings.find((bk) => bk.id === p.bookingId);
    try {
      const blob = await downloadInvoicePdf({
        invoiceNumber: p.invoiceNumber,
        bookingCode: p.bookingCode,
        patientName: p.patientName,
        patientPhone: b?.patientPhone || 'N/A',
        itemsSummary: b?.itemsSummary || 'Laboratory Diagnostic Services',
        amount: p.amount,
        method: p.method,
        status: p.status,
        issuedAt: p.createdAt,
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${p.invoiceNumber}.pdf`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 30_000);
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Invoice download failed.');
    }
  }

  // Doctors & Branches Handlers
  async function handleCreateDoctor(e: React.FormEvent) {
    e.preventDefault();
    try {
      await createDoctorApi({
        name: docName.trim(),
        qualification: docQual.trim(),
        specialization: docSpec.trim(),
        registrationNumber: docReg.trim(),
        branchId: branches[0]?.id || 'branch-indiranagar',
      });
      setDocName('');
      setDocReg('');
      setFeedback('Doctor profile added.');
      onCatalogRefresh();
      await loadData();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Failed to add doctor.');
    }
  }

  async function handleSaveDoctorEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editingDoctor) return;
    try {
      await updateDoctorApi(editingDoctor.id, {
        name: editingDoctor.name,
        qualification: editingDoctor.qualification,
        specialization: editingDoctor.specialization,
        registrationNumber: editingDoctor.registrationNumber,
        branchId: editingDoctor.branchId,
        photoUrl: editingDoctor.photoUrl,
        bio: editingDoctor.bio,
        active: editingDoctor.active,
      });
      setFeedback(`Updated doctor ${editingDoctor.name}.`);
      setEditingDoctor(null);
      onCatalogRefresh();
      await loadData();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Failed to update doctor.');
    }
  }

  async function handleDeleteDoctor(d: Doctor) {
    try {
      await deleteDoctorApi(d.id);
      setFeedback(`Removed ${d.name}.`);
      onCatalogRefresh();
      await loadData();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Failed to delete doctor.');
    }
  }

  async function handleCreateBranch(e: React.FormEvent) {
    e.preventDefault();
    try {
      const res = await createBranchApi({
        name: brName.trim(),
        code: brCode.trim().toUpperCase(),
        city: brCity.trim(),
        address: brAddress.trim(),
        phone: brPhone.trim(),
      });
      setBrName('');
      setBrCode('');
      setBrAddress('');
      setBrPhone('');
      setFeedback(`Branch ${res.branch.name} added.`);
      onCatalogRefresh();
      await loadData();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Failed to create branch.');
    }
  }

  async function handleSaveBranchEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editingBranch) return;
    try {
      await updateBranchApi(editingBranch.id, {
        name: editingBranch.name,
        code: editingBranch.code,
        city: editingBranch.city,
        address: editingBranch.address,
        phone: editingBranch.phone,
        hours: editingBranch.hours,
        active: editingBranch.active,
      });
      setFeedback(`Updated branch ${editingBranch.name}.`);
      setEditingBranch(null);
      onCatalogRefresh();
      await loadData();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Failed to update branch.');
    }
  }

  async function handleDeleteBranch(b: Branch) {
    try {
      await deleteBranchApi(b.id);
      setFeedback(`Deleted branch ${b.name}.`);
      onCatalogRefresh();
      await loadData();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Failed to delete branch.');
    }
  }

  // Settings & Backups Handlers
  async function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault();
    try {
      await updateSystemSettingsApi(settings);
      setFeedback('System and security settings saved.');
      await loadData();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Failed to save settings.');
    }
  }

  async function handleDownloadJsonBackup() {
    try {
      const snapshot = await exportBackupApi();
      const blob = new Blob([JSON.stringify(snapshot, null, 2)], {
        type: 'application/json',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `lifecare-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 30_000);
      setFeedback('Full JSON backup downloaded.');
      await loadData();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Backup export failed.');
    }
  }

  async function handleDownloadFullPdfBackup() {
    setDownloadingPdfBackup(true);
    try {
      const blob = await downloadBackupPdfApi();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `LIFECARE_FULL_BACKUP_${new Date().toISOString().slice(0, 10)}.pdf`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 30_000);
      setFeedback('Complete Multi-Page Backup PDF (All Pages & Data) downloaded.');
      await loadData();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Full Backup PDF generation failed.');
    } finally {
      setDownloadingPdfBackup(false);
    }
  }

  const activeStaff = credentials.filter((c) => c.role === 'STAFF' && c.active);

  const filteredTests = tests.filter((t) => {
    const q = testSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      t.name.toLowerCase().includes(q) ||
      t.code.toLowerCase().includes(q) ||
      t.category.toLowerCase().includes(q)
    );
  });

  const filteredPatients = patients.filter((p) => {
    const q = patientSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      p.displayName.toLowerCase().includes(q) ||
      p.phone.toLowerCase().includes(q) ||
      p.email.toLowerCase().includes(q)
    );
  });

  const filteredBookings = bookings.filter((b) => {
    const q = bookingSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      b.bookingCode.toLowerCase().includes(q) ||
      b.patientName.toLowerCase().includes(q) ||
      b.patientPhone.toLowerCase().includes(q) ||
      (b.sampleBarcode || '').toLowerCase().includes(q)
    );
  });

  const filteredLogs = auditLogs.filter((l) => {
    const q = auditSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      l.action.toLowerCase().includes(q) ||
      l.actorEmail.toLowerCase().includes(q) ||
      (l.details || '').toLowerCase().includes(q)
    );
  });

  return (
    <DashboardShell
      portalTitle="Super Admin Full Control"
      tabs={SUPER_TABS}
      activeTab={activeTab}
      onSelectTab={setActiveTab}
      onExitPortal={onExitPortal}
    >
      {feedback && (
        <div className="mb-5 p-3.5 rounded-xl bg-white border border-[#6C3CCB]/30 text-sm text-[#0F172A] flex items-center justify-between gap-4">
          <span>{feedback}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-xs font-semibold text-slate-500 shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* 1. CREDENTIALS */}
      {activeTab === 'credentials' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-2xl font-bold text-[#0F172A]">
                Issue Staff, Doctor &amp; Admin Portal Credentials
              </h1>
              <p className="text-sm text-slate-600">
                Staff, Doctor / Pathologist, and Admin portals remain locked unless Super Admin creates an active Login ID and Password.
              </p>
            </div>
            <button
              type="button"
              onClick={() => void loadData()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Refresh
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <form
              onSubmit={handleIssueCredential}
              className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-6 space-y-4"
            >
              <div className="flex items-center gap-2">
                <KeyRound className="w-5 h-5 text-[#6C3CCB]" />
                <h2 className="text-lg font-bold text-[#0F172A]">
                  Create Portal ID &amp; Password
                </h2>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Portal Role *
                  </label>
                  <select
                    value={newRole}
                    onChange={(e) =>
                      handleRolePresetChange(
                        e.target.value as 'STAFF' | 'DOCTOR' | 'ADMIN' | 'SUPER_ADMIN'
                      )
                    }
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm bg-white"
                  >
                    <option value="STAFF">STAFF</option>
                    <option value="DOCTOR">DOCTOR</option>
                    <option value="ADMIN">ADMIN</option>
                    <option value="SUPER_ADMIN">SUPER_ADMIN</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Login ID *
                  </label>
                  <input
                    type="text"
                    required
                    minLength={3}
                    value={newLoginId}
                    onChange={(e) => setNewLoginId(e.target.value)}
                    placeholder="e.g. STF-101"
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Full Name *
                </label>
                <input
                  type="text"
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Staff / Doctor / Admin full name"
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Work Email
                  </label>
                  <input
                    type="email"
                    value={newEmail}
                    onChange={(e) => setNewEmail(e.target.value)}
                    placeholder="optional@lifecare.in"
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Mobile Number
                  </label>
                  <input
                    type="tel"
                    value={newPhone}
                    onChange={(e) => setNewPhone(e.target.value)}
                    placeholder="+91 98..."
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Assigned Branch *
                </label>
                <select
                  value={newBranchId || branches[0]?.id || ''}
                  onChange={(e) => setNewBranchId(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm bg-white"
                >
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name} ({b.code})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Assigned Permissions Scope
                </label>
                <input
                  type="text"
                  value={newPermissions}
                  onChange={(e) => setNewPermissions(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Password (min 8 characters) *
                </label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Create strong password"
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm"
                />
              </div>

              <button
                type="submit"
                className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-3 rounded-xl bg-[#6C3CCB] hover:bg-[#5428AE] text-white text-sm font-semibold"
              >
                <Plus className="w-4 h-4" />
                Issue Portal ID &amp; Password
              </button>
            </form>

            <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 overflow-hidden">
              <div className="p-6 border-b border-slate-200">
                <h2 className="text-lg font-bold text-[#0F172A]">
                  Issued Staff, Doctor &amp; Admin Accounts ({credentials.length})
                </h2>
                <p className="text-xs text-slate-600 mt-1">
                  Passwords are stored as salted scrypt hashes. Reset password or suspend access anytime.
                </p>
              </div>
              <div className="divide-y divide-slate-100">
                {credentials.map((cred) => (
                  <div key={cred.uid} className="p-5 space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <div className="text-xs font-mono text-[#6C3CCB]">
                          {cred.loginId} · {cred.role} ·{' '}
                          {branches.find((b) => b.id === cred.branchId)?.code || cred.branchId}
                        </div>
                        <div className="text-base font-bold text-[#0F172A] mt-0.5">
                          {cred.displayName}
                        </div>
                        <div className="text-xs text-slate-500">
                          {cred.email || cred.phone || 'Issued portal user'} · {cred.permissions}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => void handleToggleActive(cred)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                            cred.active
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-rose-50 text-rose-700'
                          }`}
                        >
                          {cred.active ? 'Active' : 'Suspended'}
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleRevokeCredential(cred)}
                          className="p-1.5 rounded-lg border border-slate-200 text-slate-500 hover:text-rose-600"
                          aria-label={`Revoke ${cred.loginId}`}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <input
                        type="password"
                        value={resetDrafts[cred.uid] || ''}
                        onChange={(e) =>
                          setResetDrafts((prev) => ({
                            ...prev,
                            [cred.uid]: e.target.value,
                          }))
                        }
                        placeholder="New password (min 8 chars)"
                        className="flex-1 min-w-0 px-3 py-1.5 rounded-lg border border-slate-200 text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => void handleResetPassword(cred)}
                        className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-[#0F172A] hover:bg-slate-50 whitespace-nowrap"
                      >
                        Reset Password
                      </button>
                    </div>
                  </div>
                ))}
                {credentials.length === 0 && (
                  <div className="p-8 text-center text-sm text-slate-500">
                    No issued staff, doctor, or admin credentials yet. Use the form on the left to issue IDs and passwords.
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 2. FULL WEBSITE & IMAGES CONTROL */}
      {activeTab === 'website' && (
        <form onSubmit={handleSaveSiteContent} className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h1 className="text-2xl font-bold text-[#0F172A]">
                Full Website, Pages &amp; Frontend Images Control
              </h1>
              <p className="text-sm text-slate-600">
                Upload new frontend images or edit copy across Home, About, Home Collection, Gallery, Reviews, Privacy &amp; Terms.
              </p>
            </div>
            <button
              type="submit"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#6C3CCB] hover:bg-[#5428AE] text-white text-sm font-semibold whitespace-nowrap shrink-0"
            >
              <Save className="w-4 h-4" />
              Save All Website Changes
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Brand & Hero Section */}
            <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
              <h2 className="text-lg font-bold text-[#0F172A]">Brand, Hero &amp; Contact Info</h2>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Diagnostic Centre Name
                </label>
                <input
                  type="text"
                  value={siteForm.labName || ''}
                  onChange={(e) => setSiteForm({ ...siteForm, labName: e.target.value })}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Homepage Hero Headline
                </label>
                <input
                  type="text"
                  value={siteForm.heroTitle}
                  onChange={(e) => setSiteForm({ ...siteForm, heroTitle: e.target.value })}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Homepage Hero Subtitle
                </label>
                <textarea
                  rows={3}
                  value={siteForm.heroSubtitle}
                  onChange={(e) => setSiteForm({ ...siteForm, heroSubtitle: e.target.value })}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Announcement Banner Text
                </label>
                <input
                  type="text"
                  value={siteForm.announcement || ''}
                  onChange={(e) => setSiteForm({ ...siteForm, announcement: e.target.value })}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Helpline</label>
                  <input
                    type="text"
                    value={siteForm.emergencyHelpline}
                    onChange={(e) =>
                      setSiteForm({ ...siteForm, emergencyHelpline: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Email</label>
                  <input
                    type="email"
                    value={siteForm.contactEmail}
                    onChange={(e) => setSiteForm({ ...siteForm, contactEmail: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Hours</label>
                  <input
                    type="text"
                    value={siteForm.operatingHours}
                    onChange={(e) => setSiteForm({ ...siteForm, operatingHours: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                  />
                </div>
              </div>
            </div>

            {/* Frontend Image Uploads */}
            <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
              <h2 className="text-lg font-bold text-[#0F172A]">
                Frontend Page Images (Upload PNG / JPG / WEBP)
              </h2>
              {(
                [
                  {
                    key: 'heroImageUrl',
                    label: 'Homepage Hero Banner Image',
                    value: siteForm.heroImageUrl || '',
                  },
                  {
                    key: 'homeCollectionImageUrl',
                    label: 'Home Collection Banner Image',
                    value: siteForm.homeCollectionImageUrl || '',
                  },
                  {
                    key: 'microscopyImageUrl',
                    label: 'Lab Microscopy Infrastructure Image',
                    value: siteForm.microscopyImageUrl || '',
                  },
                  {
                    key: 'receptionImageUrl',
                    label: 'About / Reception Lounge Image',
                    value: siteForm.receptionImageUrl || '',
                  },
                ] as const
              ).map((slot) => (
                <div
                  key={slot.key}
                  className="p-3.5 rounded-xl border border-slate-200 flex items-center gap-3.5"
                >
                  <img
                    src={slot.value || '/src/assets/images/hero_diagnostic_lab_1796391502762.jpg'}
                    alt={slot.label}
                    referrerPolicy="no-referrer"
                    className="w-16 h-12 rounded-lg object-cover border border-slate-200 shrink-0"
                  />
                  <div className="flex-1 min-w-0">
                    <div className="text-xs font-semibold text-[#0F172A]">{slot.label}</div>
                    <input
                      type="text"
                      value={slot.value}
                      onChange={(e) => setSiteForm({ ...siteForm, [slot.key]: e.target.value })}
                      className="mt-1 w-full px-2.5 py-1 rounded-lg border border-slate-200 text-xs font-mono text-slate-600"
                    />
                  </div>
                  <label className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-[#F4F0FA] hover:bg-[#E9E2F8] text-[#6C3CCB] text-xs font-semibold cursor-pointer shrink-0 whitespace-nowrap">
                    <ImagePlus className="w-3.5 h-3.5" />
                    {uploadingSlot === slot.key ? 'Uploading...' : 'Upload'}
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      className="hidden"
                      onChange={(e) =>
                        void handleUploadSiteImage(slot.key, e.target.files?.[0], (url) =>
                          setSiteForm((prev) => ({ ...prev, [slot.key]: url }))
                        )
                      }
                    />
                  </label>
                </div>
              ))}
            </div>
          </div>

          {/* Public Pages Copy */}
          <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
            <h2 className="text-lg font-bold text-[#0F172A]">
              About Us, Home Collection &amp; Legal Pages Content
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  About Page Headline
                </label>
                <input
                  type="text"
                  value={siteForm.aboutTitle || ''}
                  onChange={(e) => setSiteForm({ ...siteForm, aboutTitle: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Home Collection Headline
                </label>
                <input
                  type="text"
                  value={siteForm.homeCollectionTitle || ''}
                  onChange={(e) =>
                    setSiteForm({ ...siteForm, homeCollectionTitle: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  About Us Paragraph 1
                </label>
                <textarea
                  rows={3}
                  value={siteForm.aboutBody1 || ''}
                  onChange={(e) => setSiteForm({ ...siteForm, aboutBody1: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Home Collection Subtitle
                </label>
                <textarea
                  rows={3}
                  value={siteForm.homeCollectionSubtitle || ''}
                  onChange={(e) =>
                    setSiteForm({ ...siteForm, homeCollectionSubtitle: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  About Us Paragraph 2
                </label>
                <textarea
                  rows={3}
                  value={siteForm.aboutBody2 || ''}
                  onChange={(e) => setSiteForm({ ...siteForm, aboutBody2: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Privacy Policy Statement
                </label>
                <textarea
                  rows={3}
                  value={siteForm.privacyText || ''}
                  onChange={(e) => setSiteForm({ ...siteForm, privacyText: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Terms &amp; Conditions Statement
              </label>
              <textarea
                rows={2}
                value={siteForm.termsText || ''}
                onChange={(e) => setSiteForm({ ...siteForm, termsText: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
              />
            </div>
          </div>

          {/* Gallery Manager */}
          <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-lg font-bold text-[#0F172A]">
                Gallery Images &amp; Infrastructure Cards ({(siteForm.galleryItems || []).length})
              </h2>
              <button
                type="button"
                onClick={addGalleryItem}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-[#0F172A] hover:bg-slate-50"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Gallery Card
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {(siteForm.galleryItems || []).map((g, idx) => (
                <div
                  key={g.id}
                  className="p-4 rounded-xl border border-slate-200 space-y-3 bg-[#F8F6FC]/40"
                >
                  <div className="flex items-center gap-3">
                    <img
                      src={g.imageUrl}
                      alt={g.title}
                      referrerPolicy="no-referrer"
                      className="w-16 h-12 rounded-lg object-cover border border-slate-200 shrink-0"
                    />
                    <div className="flex-1 min-w-0">
                      <input
                        type="text"
                        value={g.title}
                        onChange={(e) => updateGalleryItem(idx, { title: e.target.value })}
                        placeholder="Card Title"
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 text-sm font-semibold bg-white"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => removeGalleryItem(idx)}
                      className="p-1.5 rounded-lg border border-slate-200 text-slate-500 hover:text-rose-600 bg-white"
                      aria-label="Remove gallery item"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <input
                    type="text"
                    value={g.desc}
                    onChange={(e) => updateGalleryItem(idx, { desc: e.target.value })}
                    placeholder="Short caption"
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs bg-white"
                  />
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={g.imageUrl}
                      onChange={(e) => updateGalleryItem(idx, { imageUrl: e.target.value })}
                      className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-mono bg-white"
                    />
                    <label className="px-2.5 py-1.5 rounded-lg bg-[#6C3CCB] text-white text-xs font-semibold cursor-pointer whitespace-nowrap">
                      {uploadingSlot === `gal-${idx}` ? '...' : 'Upload Photo'}
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        className="hidden"
                        onChange={(e) =>
                          void handleUploadSiteImage(`gal-${idx}`, e.target.files?.[0], (url) =>
                            updateGalleryItem(idx, { imageUrl: url })
                          )
                        }
                      />
                    </label>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Testimonials Manager */}
          <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-lg font-bold text-[#0F172A]">
                Homepage Patient Testimonials ({(siteForm.testimonials || []).length})
              </h2>
              <button
                type="button"
                onClick={addTestimonialItem}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-[#0F172A] hover:bg-slate-50"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Testimonial
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {(siteForm.testimonials || []).map((t, idx) => (
                <div key={t.id} className="p-4 rounded-xl border border-slate-200 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <input
                      type="text"
                      value={t.name}
                      onChange={(e) => updateTestimonialItem(idx, { name: e.target.value })}
                      placeholder="Patient Name"
                      className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg border border-slate-200 text-sm font-semibold"
                    />
                    <button
                      type="button"
                      onClick={() => removeTestimonialItem(idx)}
                      className="p-1.5 rounded-lg border border-slate-200 text-slate-500 hover:text-rose-600"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <input
                    type="text"
                    value={t.context}
                    onChange={(e) => updateTestimonialItem(idx, { context: e.target.value })}
                    placeholder="Branch & Test Context"
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs"
                  />
                  <textarea
                    rows={3}
                    value={t.statement}
                    onChange={(e) => updateTestimonialItem(idx, { statement: e.target.value })}
                    placeholder="Patient feedback statement"
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs"
                  />
                </div>
              ))}
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#6C3CCB] hover:bg-[#5428AE] text-white text-sm font-semibold"
            >
              <Save className="w-4 h-4" />
              Save All Website Changes
            </button>
          </div>
        </form>
      )}

      {/* 3. TESTS & PACKAGES FULL CONTROL */}
      {activeTab === 'catalog' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <form
              onSubmit={handleCreateTest}
              className="bg-white rounded-2xl border border-slate-200 p-6 space-y-3"
            >
              <h2 className="text-lg font-bold text-[#0F172A]">Create Diagnostic Test</h2>
              <div className="grid grid-cols-2 gap-3">
                <input
                  type="text"
                  required
                  value={testName}
                  onChange={(e) => setTestName(e.target.value)}
                  placeholder="Test Name"
                  className="px-3 py-2 rounded-xl border border-slate-200 text-sm"
                />
                <input
                  type="text"
                  required
                  value={testCode}
                  onChange={(e) => setTestCode(e.target.value)}
                  placeholder="Code (e.g. HEM-109)"
                  className="px-3 py-2 rounded-xl border border-slate-200 text-sm font-mono"
                />
              </div>
              <div className="grid grid-cols-3 gap-3">
                <select
                  value={testCategory}
                  onChange={(e) => setTestCategory(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
                >
                  {TEST_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  required
                  min={0}
                  value={testPrice}
                  onChange={(e) => setTestPrice(e.target.value)}
                  placeholder="Price ₹"
                  className="px-3 py-2 rounded-xl border border-slate-200 text-sm"
                />
                <input
                  type="text"
                  value={testTat}
                  onChange={(e) => setTestTat(e.target.value)}
                  placeholder="TAT"
                  className="px-3 py-2 rounded-xl border border-slate-200 text-sm"
                />
              </div>
              <div className="flex items-center justify-between gap-3">
                <input
                  type="text"
                  value={testSample}
                  onChange={(e) => setTestSample(e.target.value)}
                  placeholder="Sample Type"
                  className="flex-1 px-3 py-2 rounded-xl border border-slate-200 text-sm"
                />
                <label className="flex items-center gap-1.5 text-xs font-medium text-slate-700 shrink-0">
                  <input
                    type="checkbox"
                    checked={testFasting}
                    onChange={(e) => setTestFasting(e.target.checked)}
                  />
                  Fasting
                </label>
              </div>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#6C3CCB] text-white text-xs font-semibold"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Diagnostic Test
              </button>
            </form>

            <form
              onSubmit={handleCreatePackage}
              className="bg-white rounded-2xl border border-slate-200 p-6 space-y-3"
            >
              <h2 className="text-lg font-bold text-[#0F172A]">Create Health Package</h2>
              <div className="grid grid-cols-2 gap-3">
                <input
                  type="text"
                  required
                  value={pkgName}
                  onChange={(e) => setPkgName(e.target.value)}
                  placeholder="Package Name"
                  className="px-3 py-2 rounded-xl border border-slate-200 text-sm"
                />
                <input
                  type="text"
                  required
                  value={pkgCode}
                  onChange={(e) => setPkgCode(e.target.value)}
                  placeholder="Code (e.g. PKG-09)"
                  className="px-3 py-2 rounded-xl border border-slate-200 text-sm font-mono"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <input
                  type="number"
                  required
                  min={0}
                  value={pkgOrig}
                  onChange={(e) => setPkgOrig(e.target.value)}
                  placeholder="MRP ₹"
                  className="px-3 py-2 rounded-xl border border-slate-200 text-sm"
                />
                <input
                  type="number"
                  required
                  min={0}
                  value={pkgDisc}
                  onChange={(e) => setPkgDisc(e.target.value)}
                  placeholder="Offer Price ₹"
                  className="px-3 py-2 rounded-xl border border-slate-200 text-sm"
                />
              </div>
              <input
                type="text"
                required
                value={pkgSummary}
                onChange={(e) => setPkgSummary(e.target.value)}
                placeholder="Included Tests Summary"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#06B6D4] text-white text-xs font-semibold"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Health Package
              </button>
            </form>
          </div>

          {/* Inline Edit Modal Cards */}
          {editingTest && (
            <form
              onSubmit={handleSaveTestEdit}
              className="bg-white rounded-2xl border-2 border-[#6C3CCB] p-6 space-y-3"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold text-[#0F172A]">
                  Editing Test: {editingTest.code}
                </h3>
                <button
                  type="button"
                  onClick={() => setEditingTest(null)}
                  className="text-xs font-semibold text-slate-500"
                >
                  Cancel
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <input
                  type="text"
                  required
                  value={editingTest.name}
                  onChange={(e) => setEditingTest({ ...editingTest, name: e.target.value })}
                  className="sm:col-span-2 px-3 py-2 rounded-xl border border-slate-200 text-sm"
                />
                <input
                  type="text"
                  required
                  value={editingTest.code}
                  onChange={(e) => setEditingTest({ ...editingTest, code: e.target.value })}
                  className="px-3 py-2 rounded-xl border border-slate-200 text-sm font-mono"
                />
                <input
                  type="number"
                  required
                  min={0}
                  value={editingTest.price}
                  onChange={(e) =>
                    setEditingTest({ ...editingTest, price: Number(e.target.value) })
                  }
                  className="px-3 py-2 rounded-xl border border-slate-200 text-sm"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <select
                  value={editingTest.category}
                  onChange={(e) => setEditingTest({ ...editingTest, category: e.target.value })}
                  className="px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
                >
                  {TEST_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={editingTest.sampleType}
                  onChange={(e) => setEditingTest({ ...editingTest, sampleType: e.target.value })}
                  placeholder="Sample Type"
                  className="px-3 py-2 rounded-xl border border-slate-200 text-sm"
                />
                <input
                  type="text"
                  value={editingTest.turnaroundTime}
                  onChange={(e) =>
                    setEditingTest({ ...editingTest, turnaroundTime: e.target.value })
                  }
                  placeholder="Turnaround Time"
                  className="px-3 py-2 rounded-xl border border-slate-200 text-sm"
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-4 text-xs font-medium text-slate-700">
                  <label className="flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={editingTest.fastingRequired}
                      onChange={(e) =>
                        setEditingTest({ ...editingTest, fastingRequired: e.target.checked })
                      }
                    />
                    Fasting Required
                  </label>
                  <label className="flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={editingTest.active}
                      onChange={(e) =>
                        setEditingTest({ ...editingTest, active: e.target.checked })
                      }
                    />
                    Active on Public Site
                  </label>
                </div>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-[#6C3CCB] text-white text-xs font-semibold"
                >
                  Save Test Changes
                </button>
              </div>
            </form>
          )}

          {editingPkg && (
            <form
              onSubmit={handleSavePkgEdit}
              className="bg-white rounded-2xl border-2 border-[#06B6D4] p-6 space-y-3"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold text-[#0F172A]">
                  Editing Package: {editingPkg.code}
                </h3>
                <button
                  type="button"
                  onClick={() => setEditingPkg(null)}
                  className="text-xs font-semibold text-slate-500"
                >
                  Cancel
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <input
                  type="text"
                  required
                  value={editingPkg.name}
                  onChange={(e) => setEditingPkg({ ...editingPkg, name: e.target.value })}
                  className="sm:col-span-2 px-3 py-2 rounded-xl border border-slate-200 text-sm"
                />
                <input
                  type="number"
                  required
                  value={editingPkg.originalPrice}
                  onChange={(e) =>
                    setEditingPkg({ ...editingPkg, originalPrice: Number(e.target.value) })
                  }
                  placeholder="MRP ₹"
                  className="px-3 py-2 rounded-xl border border-slate-200 text-sm"
                />
                <input
                  type="number"
                  required
                  value={editingPkg.discountedPrice}
                  onChange={(e) =>
                    setEditingPkg({ ...editingPkg, discountedPrice: Number(e.target.value) })
                  }
                  placeholder="Offer Price ₹"
                  className="px-3 py-2 rounded-xl border border-slate-200 text-sm"
                />
              </div>
              <input
                type="text"
                value={editingPkg.includedTestsSummary || ''}
                onChange={(e) =>
                  setEditingPkg({ ...editingPkg, includedTestsSummary: e.target.value })
                }
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
              />
              <div className="flex items-center justify-between">
                <label className="flex items-center gap-1.5 text-xs font-medium text-slate-700">
                  <input
                    type="checkbox"
                    checked={editingPkg.active}
                    onChange={(e) => setEditingPkg({ ...editingPkg, active: e.target.checked })}
                  />
                  Active on Public Site
                </label>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-[#06B6D4] text-white text-xs font-semibold"
                >
                  Save Package Changes
                </button>
              </div>
            </form>
          )}

          {/* Catalog Tables */}
          <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-lg font-bold text-[#0F172A]">
                All Diagnostic Tests ({tests.length}) &amp; Packages ({packages.length})
              </h2>
              <input
                type="text"
                value={testSearch}
                onChange={(e) => setTestSearch(e.target.value)}
                placeholder="Search test code or name..."
                className="px-3 py-2 rounded-xl border border-slate-200 text-sm"
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {filteredTests.map((t) => (
                <div
                  key={t.id}
                  className="p-3.5 rounded-xl border border-slate-200 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-mono text-slate-500">
                      {t.code} · {t.category} · {t.active ? 'ACTIVE' : 'HIDDEN'}
                    </div>
                    <div className="text-sm font-semibold text-[#0F172A] truncate">{t.name}</div>
                    <div className="text-xs text-slate-600 tabular-nums">
                      ₹{t.price} · {t.sampleType} · {t.turnaroundTime}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => setEditingTest(t)}
                      className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-[#6C3CCB] hover:bg-slate-50"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeleteTest(t)}
                      className="p-1.5 rounded-lg border border-slate-200 text-slate-500 hover:text-rose-600"
                      aria-label={`Delete ${t.code}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <div className="pt-4 border-t border-slate-200 grid grid-cols-1 md:grid-cols-2 gap-3">
              {packages.map((p) => (
                <div
                  key={p.id}
                  className="p-3.5 rounded-xl border border-slate-200 bg-[#F8F6FC]/50 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-mono text-[#0E7490]">
                      {p.code} · {p.active ? 'ACTIVE' : 'HIDDEN'}
                    </div>
                    <div className="text-sm font-semibold text-[#0F172A] truncate">{p.name}</div>
                    <div className="text-xs text-slate-600 tabular-nums">
                      ₹{p.discountedPrice} (MRP ₹{p.originalPrice})
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => setEditingPkg(p)}
                      className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-[#6C3CCB]"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeletePkg(p)}
                      className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-500 hover:text-rose-600"
                      aria-label={`Delete ${p.code}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 4. PATIENTS REGISTRY FULL CONTROL */}
      {activeTab === 'patients' && (
        <div className="space-y-5">
          <div className="bg-white rounded-2xl border border-slate-200 p-6 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-2xl font-bold text-[#0F172A]">
                Registered Patients Full Control ({patients.length})
              </h1>
              <p className="text-sm text-slate-600">
                Edit patient mobile/name/email records, suspend accounts, or remove duplicate entries.
              </p>
            </div>
            <input
              type="text"
              value={patientSearch}
              onChange={(e) => setPatientSearch(e.target.value)}
              placeholder="Search patient name or mobile..."
              className="px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
            />
          </div>

          {editingPatient && (
            <form
              onSubmit={handleSavePatientEdit}
              className="bg-white rounded-2xl border-2 border-[#6C3CCB] p-6 space-y-3"
            >
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-[#0F172A]">
                  Edit Patient Record ({editingPatient.uid})
                </h2>
                <button
                  type="button"
                  onClick={() => setEditingPatient(null)}
                  className="text-xs font-semibold text-slate-500"
                >
                  Cancel
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input
                  type="text"
                  required
                  value={editingPatient.displayName}
                  onChange={(e) =>
                    setEditingPatient({ ...editingPatient, displayName: e.target.value })
                  }
                  placeholder="Patient Name"
                  className="px-3 py-2 rounded-xl border border-slate-200 text-sm"
                />
                <input
                  type="text"
                  required
                  value={editingPatient.phone}
                  onChange={(e) =>
                    setEditingPatient({ ...editingPatient, phone: e.target.value })
                  }
                  placeholder="Mobile Number"
                  className="px-3 py-2 rounded-xl border border-slate-200 text-sm font-mono"
                />
                <input
                  type="email"
                  value={editingPatient.email}
                  onChange={(e) =>
                    setEditingPatient({ ...editingPatient, email: e.target.value })
                  }
                  placeholder="Email (optional)"
                  className="px-3 py-2 rounded-xl border border-slate-200 text-sm"
                />
              </div>
              <div className="flex items-center justify-between">
                <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
                  <input
                    type="checkbox"
                    checked={editingPatient.active !== false}
                    onChange={(e) =>
                      setEditingPatient({ ...editingPatient, active: e.target.checked })
                    }
                  />
                  Patient Account Active
                </label>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-[#6C3CCB] text-white text-xs font-semibold"
                >
                  Save Patient Profile
                </button>
              </div>
            </form>
          )}

          <div className="bg-white rounded-2xl border border-slate-200 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#F8F6FC] text-xs text-slate-600">
                <tr>
                  <th className="px-5 py-3.5 font-semibold">Patient</th>
                  <th className="px-5 py-3.5 font-semibold">Mobile</th>
                  <th className="px-5 py-3.5 font-semibold">Email</th>
                  <th className="px-5 py-3.5 font-semibold">Status</th>
                  <th className="px-5 py-3.5 font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredPatients.map((p) => (
                  <tr key={p.uid}>
                    <td className="px-5 py-3.5 font-semibold text-[#0F172A]">{p.displayName}</td>
                    <td className="px-5 py-3.5 font-mono text-xs tabular-nums">{p.phone}</td>
                    <td className="px-5 py-3.5 text-xs text-slate-600">{p.email || '—'}</td>
                    <td className="px-5 py-3.5 text-xs font-semibold">
                      <span className={p.active !== false ? 'text-emerald-700' : 'text-rose-700'}>
                        {p.active !== false ? 'Active' : 'Suspended'}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setEditingPatient(p)}
                        className="px-2.5 py-1 rounded-lg border border-slate-200 text-xs font-semibold text-[#6C3CCB]"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeletePatient(p)}
                        className="p-1.5 rounded-lg border border-slate-200 text-slate-500 hover:text-rose-600"
                        aria-label={`Delete patient ${p.displayName}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
                {filteredPatients.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-6 py-8 text-center text-sm text-slate-500">
                      No registered OTP patients yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 5. BOOKINGS & SAMPLES FULL CONTROL */}
      {activeTab === 'bookings' && (
        <div className="space-y-5">
          <div className="bg-white rounded-2xl border border-slate-200 p-6 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-2xl font-bold text-[#0F172A]">
                All Bookings &amp; Sample Operations ({bookings.length})
              </h1>
              <p className="text-sm text-slate-600">
                Override any appointment status, barcode, staff assignment, date, slot, or delete bookings.
              </p>
            </div>
            <input
              type="text"
              value={bookingSearch}
              onChange={(e) => setBookingSearch(e.target.value)}
              placeholder="Search code, patient, phone..."
              className="px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
            />
          </div>

          {editingBooking && (
            <form
              onSubmit={handleSaveBookingEdit}
              className="bg-white rounded-2xl border-2 border-[#6C3CCB] p-6 space-y-3"
            >
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-[#0F172A]">
                  Edit Booking {editingBooking.bookingCode}
                </h2>
                <button
                  type="button"
                  onClick={() => setEditingBooking(null)}
                  className="text-xs font-semibold text-slate-500"
                >
                  Cancel
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <input
                  type="text"
                  value={editingBooking.patientName}
                  onChange={(e) =>
                    setEditingBooking({ ...editingBooking, patientName: e.target.value })
                  }
                  placeholder="Patient Name"
                  className="px-3 py-2 rounded-xl border border-slate-200 text-sm"
                />
                <input
                  type="date"
                  value={editingBooking.bookingDate}
                  onChange={(e) =>
                    setEditingBooking({ ...editingBooking, bookingDate: e.target.value })
                  }
                  className="px-3 py-2 rounded-xl border border-slate-200 text-sm"
                />
                <select
                  value={editingBooking.timeSlot}
                  onChange={(e) =>
                    setEditingBooking({ ...editingBooking, timeSlot: e.target.value })
                  }
                  className="px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
                >
                  {TIME_SLOTS.map((slot) => (
                    <option key={slot} value={slot}>
                      {slot}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={editingBooking.sampleBarcode || ''}
                  onChange={(e) =>
                    setEditingBooking({ ...editingBooking, sampleBarcode: e.target.value })
                  }
                  placeholder="Sample Barcode"
                  className="px-3 py-2 rounded-xl border border-slate-200 text-sm font-mono"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  value={editingBooking.address || ''}
                  onChange={(e) =>
                    setEditingBooking({ ...editingBooking, address: e.target.value })
                  }
                  placeholder="Collection Address"
                  className="px-3 py-2 rounded-xl border border-slate-200 text-sm"
                />
                <input
                  type="text"
                  value={editingBooking.notes || ''}
                  onChange={(e) =>
                    setEditingBooking({ ...editingBooking, notes: e.target.value })
                  }
                  placeholder="Clinical / Phlebotomy Notes"
                  className="px-3 py-2 rounded-xl border border-slate-200 text-sm"
                />
              </div>
              <div className="flex justify-end">
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-[#6C3CCB] text-white text-xs font-semibold"
                >
                  Save Booking Updates
                </button>
              </div>
            </form>
          )}

          <div className="bg-white rounded-2xl border border-slate-200 divide-y divide-slate-100">
            {filteredBookings.map((b) => (
              <div
                key={b.id}
                className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
              >
                <div>
                  <div className="text-xs font-mono text-[#6C3CCB]">
                    {b.bookingCode} · {b.collectionType.replace('_', ' ')} · {b.bookingDate} (
                    {b.timeSlot})
                  </div>
                  <div className="text-base font-bold text-[#0F172A] mt-0.5">
                    {b.patientName} · {b.patientPhone} ·{' '}
                    <span className="tabular-nums">₹{b.totalAmount}</span>
                  </div>
                  <div className="text-xs text-slate-600 mt-0.5">{b.itemsSummary}</div>
                  {b.sampleBarcode && (
                    <div className="text-xs font-mono text-[#0E7490] mt-0.5">
                      Sample Barcode: {b.sampleBarcode}
                    </div>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <select
                    value={b.assignedStaffUid || ''}
                    onChange={(e) =>
                      void handleQuickBookingUpdate(b, b.status, e.target.value)
                    }
                    className="px-2.5 py-2 rounded-xl border border-slate-200 text-xs bg-white"
                  >
                    <option value="">Assign Staff...</option>
                    {activeStaff.map((s) => (
                      <option key={s.uid} value={s.uid}>
                        {s.displayName} ({s.loginId})
                      </option>
                    ))}
                  </select>
                  <select
                    value={b.status}
                    onChange={(e) =>
                      void handleQuickBookingUpdate(b, e.target.value as BookingStatus)
                    }
                    className="px-2.5 py-2 rounded-xl border border-slate-200 text-xs font-semibold bg-white"
                  >
                    {[...BOOKING_STATUS_FLOW, 'CANCELLED' as BookingStatus].map((st) => (
                      <option key={st} value={st}>
                        {st.replaceAll('_', ' ')}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => setEditingBooking(b)}
                    className="px-2.5 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-[#6C3CCB]"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDeleteBooking(b)}
                    className="p-2 rounded-xl border border-slate-200 text-slate-500 hover:text-rose-600"
                    aria-label={`Delete booking ${b.bookingCode}`}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
            {filteredBookings.length === 0 && (
              <div className="p-8 text-center text-sm text-slate-500">
                No matching bookings found.
              </div>
            )}
          </div>
        </div>
      )}

      {/* 6. REPORTS & PAYMENTS FULL CONTROL */}
      {activeTab === 'reports' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <form
              onSubmit={handleUploadReport}
              className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-6 space-y-4"
            >
              <div className="flex items-center gap-2">
                <FileUp className="w-5 h-5 text-[#6C3CCB]" />
                <h2 className="text-lg font-bold text-[#0F172A]">
                  Upload Report PDF to Private Storage
                </h2>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Booking *
                </label>
                <select
                  required
                  value={selectedBookingId}
                  onChange={(e) => setSelectedBookingId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
                >
                  <option value="">Choose booking...</option>
                  {bookings.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.bookingCode} · {b.patientName}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Report Number
                  </label>
                  <input
                    type="text"
                    required
                    value={reportNumber}
                    onChange={(e) => setReportNumber(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Report Date
                  </label>
                  <input
                    type="date"
                    required
                    value={reportDate}
                    onChange={(e) => setReportDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Assigned Doctor / Pathologist
                </label>
                <select
                  value={assignedDoctorId}
                  onChange={(e) => setAssignedDoctorId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
                >
                  {doctors.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Report PDF (max 10 MB) *
                </label>
                <input
                  type="file"
                  accept="application/pdf,.pdf"
                  required
                  onChange={(e) => setPdfFile(e.target.files?.[0] || null)}
                  className="w-full text-xs text-slate-600 file:mr-3 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-[#F4F0FA] file:text-[#6C3CCB]"
                />
              </div>
              <button
                type="submit"
                disabled={uploadingPdf}
                className="w-full py-2.5 rounded-xl bg-[#6C3CCB] hover:bg-[#5428AE] text-white text-sm font-semibold disabled:opacity-60"
              >
                {uploadingPdf ? 'Uploading...' : 'Upload Report PDF'}
              </button>
            </form>

            <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-6 space-y-3">
              <h2 className="text-lg font-bold text-[#0F172A]">
                All Uploaded Reports ({reports.length})
              </h2>
              {reports.map((r) => (
                <div
                  key={r.id}
                  className="p-4 rounded-xl border border-slate-200 flex flex-wrap items-center justify-between gap-3"
                >
                  <div>
                    <div className="text-xs font-mono text-[#6C3CCB]">
                      {r.reportNumber} · {r.bookingCode} · {r.status}
                    </div>
                    <div className="text-sm font-bold text-[#0F172A]">{r.patientName}</div>
                    <div className="text-xs text-slate-500">
                      {r.testSummary} · {r.assignedDoctorName}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => void handleInspectReportPdf(r)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-[#0F172A]"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      PDF
                    </button>
                    {r.status !== 'APPROVED' && (
                      <button
                        type="button"
                        onClick={() => void handleOverrideReportStatus(r, 'APPROVED')}
                        className="px-2.5 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold"
                      >
                        Approve
                      </button>
                    )}
                    {r.status !== 'REJECTED' && (
                      <button
                        type="button"
                        onClick={() => void handleOverrideReportStatus(r, 'REJECTED')}
                        className="px-2.5 py-1.5 rounded-lg border border-rose-200 text-rose-700 text-xs font-semibold"
                      >
                        Reject
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void handleDeleteReport(r)}
                      className="p-1.5 rounded-lg border border-slate-200 text-slate-500 hover:text-rose-600"
                      aria-label={`Delete report ${r.reportNumber}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
              {reports.length === 0 && (
                <div className="p-6 text-center text-sm text-slate-500">
                  No reports uploaded yet.
                </div>
              )}
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-[#0F172A]">
                  Payments, Screenshot Verification &amp; Approval Ledger ({payments.length})
                </h2>
                <p className="text-xs text-slate-600">
                  Patients can open their PDF receipts and diagnostic reports only after Super Admin approves their payment.
                </p>
              </div>
              <div className="text-xs font-semibold text-amber-700 bg-amber-50 border border-amber-200 px-3 py-1.5 rounded-lg tabular-nums">
                Pending Proof Reviews: {payments.filter((p) => p.status === 'UNDER_REVIEW').length}
              </div>
            </div>
            <div className="divide-y divide-slate-100">
              {payments.map((p) => (
                <div
                  key={p.id}
                  className="py-3.5 flex flex-wrap items-center justify-between gap-3"
                >
                  <div>
                    <div className="text-xs font-mono text-[#6C3CCB]">
                      {p.invoiceNumber} · {p.bookingCode} · {p.method} ·{' '}
                      <span
                        className={
                          p.status === 'VERIFIED'
                            ? 'text-emerald-700 font-bold'
                            : p.status === 'UNDER_REVIEW'
                            ? 'text-amber-700 font-bold'
                            : p.status === 'FAILED'
                            ? 'text-rose-700 font-bold'
                            : ''
                        }
                      >
                        {p.status}
                      </span>
                    </div>
                    <div className="text-sm font-bold text-[#0F172A] tabular-nums">
                      {p.patientName} · ₹{p.amount.toLocaleString('en-IN')}
                    </div>
                    {p.transactionRef && (
                      <div className="text-xs font-mono text-slate-500 mt-0.5">
                        UTR / Ref: {p.transactionRef}
                        {p.submittedAt ? ` · Sent: ${p.submittedAt.slice(0, 16).replace('T', ' ')}` : ''}
                      </div>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {p.screenshotFileId && (
                      <button
                        type="button"
                        onClick={() => void handleViewPaymentScreenshot(p)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-[#0F172A] hover:bg-slate-50"
                      >
                        <ImageIcon className="w-3.5 h-3.5 text-[#6C3CCB]" />
                        View Screenshot
                      </button>
                    )}
                    {(p.status === 'PENDING' || p.status === 'UNDER_REVIEW' || p.status === 'FAILED') && (
                      <button
                        type="button"
                        onClick={() => void handlePaymentDecision(p, 'VERIFIED')}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Approve Payment
                      </button>
                    )}
                    {p.status === 'UNDER_REVIEW' && (
                      <button
                        type="button"
                        onClick={() => void handlePaymentDecision(p, 'FAILED')}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-rose-200 text-rose-700 text-xs font-semibold hover:bg-rose-50"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        Reject
                      </button>
                    )}
                    {p.status === 'VERIFIED' && (
                      <button
                        type="button"
                        onClick={() => void handlePaymentDecision(p, 'REFUNDED')}
                        className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-rose-700"
                      >
                        Refund
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void handleInvoicePdf(p)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-[#0F172A]"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Invoice PDF
                    </button>
                  </div>
                </div>
              ))}
              {payments.length === 0 && (
                <div className="py-6 text-center text-sm text-slate-500">
                  No payment records yet.
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 7. DOCTORS & BRANCHES FULL CONTROL */}
      {activeTab === 'team' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <form
              onSubmit={handleCreateDoctor}
              className="bg-white rounded-2xl border border-slate-200 p-6 space-y-3"
            >
              <h2 className="text-lg font-bold text-[#0F172A]">Add Pathologist / Doctor Profile</h2>
              <input
                type="text"
                required
                value={docName}
                onChange={(e) => setDocName(e.target.value)}
                placeholder="Dr. Full Name"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
              />
              <input
                type="text"
                required
                value={docQual}
                onChange={(e) => setDocQual(e.target.value)}
                placeholder="Qualification"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
              />
              <div className="grid grid-cols-2 gap-3">
                <input
                  type="text"
                  required
                  value={docSpec}
                  onChange={(e) => setDocSpec(e.target.value)}
                  placeholder="Specialization"
                  className="px-3 py-2 rounded-xl border border-slate-200 text-sm"
                />
                <input
                  type="text"
                  required
                  value={docReg}
                  onChange={(e) => setDocReg(e.target.value)}
                  placeholder="Reg. No (KMC-xxxxx)"
                  className="px-3 py-2 rounded-xl border border-slate-200 text-sm font-mono"
                />
              </div>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#6C3CCB] text-white text-xs font-semibold"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Doctor Profile
              </button>
            </form>

            <form
              onSubmit={handleCreateBranch}
              className="bg-white rounded-2xl border border-slate-200 p-6 space-y-3"
            >
              <h2 className="text-lg font-bold text-[#0F172A]">Add Diagnostic Branch</h2>
              <input
                type="text"
                required
                value={brName}
                onChange={(e) => setBrName(e.target.value)}
                placeholder="Branch Name"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
              />
              <div className="grid grid-cols-2 gap-3">
                <input
                  type="text"
                  required
                  value={brCode}
                  onChange={(e) => setBrCode(e.target.value)}
                  placeholder="Code (LC-BLR-04)"
                  className="px-3 py-2 rounded-xl border border-slate-200 text-sm font-mono"
                />
                <input
                  type="text"
                  required
                  value={brCity}
                  onChange={(e) => setBrCity(e.target.value)}
                  placeholder="City"
                  className="px-3 py-2 rounded-xl border border-slate-200 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <input
                  type="text"
                  required
                  value={brAddress}
                  onChange={(e) => setBrAddress(e.target.value)}
                  placeholder="Address"
                  className="px-3 py-2 rounded-xl border border-slate-200 text-sm"
                />
                <input
                  type="tel"
                  required
                  value={brPhone}
                  onChange={(e) => setBrPhone(e.target.value)}
                  placeholder="Phone"
                  className="px-3 py-2 rounded-xl border border-slate-200 text-sm"
                />
              </div>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#06B6D4] text-white text-xs font-semibold"
              >
                <Plus className="w-3.5 h-3.5" />
                Create Branch
              </button>
            </form>
          </div>

          {editingDoctor && (
            <form
              onSubmit={handleSaveDoctorEdit}
              className="bg-white rounded-2xl border-2 border-[#6C3CCB] p-6 space-y-3"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold text-[#0F172A]">
                  Edit Doctor: {editingDoctor.name}
                </h3>
                <button
                  type="button"
                  onClick={() => setEditingDoctor(null)}
                  className="text-xs font-semibold text-slate-500"
                >
                  Cancel
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input
                  type="text"
                  required
                  value={editingDoctor.name}
                  onChange={(e) => setEditingDoctor({ ...editingDoctor, name: e.target.value })}
                  className="px-3 py-2 rounded-xl border border-slate-200 text-sm"
                />
                <input
                  type="text"
                  value={editingDoctor.qualification}
                  onChange={(e) =>
                    setEditingDoctor({ ...editingDoctor, qualification: e.target.value })
                  }
                  className="px-3 py-2 rounded-xl border border-slate-200 text-sm"
                />
                <input
                  type="text"
                  value={editingDoctor.specialization}
                  onChange={(e) =>
                    setEditingDoctor({ ...editingDoctor, specialization: e.target.value })
                  }
                  className="px-3 py-2 rounded-xl border border-slate-200 text-sm"
                />
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <input
                  type="text"
                  value={editingDoctor.photoUrl || ''}
                  onChange={(e) => setEditingDoctor({ ...editingDoctor, photoUrl: e.target.value })}
                  placeholder="Photo URL"
                  className="flex-1 px-3 py-2 rounded-xl border border-slate-200 text-xs font-mono"
                />
                <label className="px-3 py-2 rounded-xl bg-[#F4F0FA] text-[#6C3CCB] text-xs font-semibold cursor-pointer">
                  {uploadingSlot === 'doc-photo' ? 'Uploading...' : 'Upload Photo'}
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="hidden"
                    onChange={(e) =>
                      void handleUploadSiteImage('doc-photo', e.target.files?.[0], (url) =>
                        setEditingDoctor((prev) => (prev ? { ...prev, photoUrl: url } : null))
                      )
                    }
                  />
                </label>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-[#6C3CCB] text-white text-xs font-semibold"
                >
                  Save Doctor
                </button>
              </div>
            </form>
          )}

          {editingBranch && (
            <form
              onSubmit={handleSaveBranchEdit}
              className="bg-white rounded-2xl border-2 border-[#06B6D4] p-6 space-y-3"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold text-[#0F172A]">
                  Edit Branch: {editingBranch.code}
                </h3>
                <button
                  type="button"
                  onClick={() => setEditingBranch(null)}
                  className="text-xs font-semibold text-slate-500"
                >
                  Cancel
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input
                  type="text"
                  value={editingBranch.name}
                  onChange={(e) => setEditingBranch({ ...editingBranch, name: e.target.value })}
                  className="px-3 py-2 rounded-xl border border-slate-200 text-sm"
                />
                <input
                  type="text"
                  value={editingBranch.city}
                  onChange={(e) => setEditingBranch({ ...editingBranch, city: e.target.value })}
                  className="px-3 py-2 rounded-xl border border-slate-200 text-sm"
                />
                <input
                  type="text"
                  value={editingBranch.phone}
                  onChange={(e) => setEditingBranch({ ...editingBranch, phone: e.target.value })}
                  className="px-3 py-2 rounded-xl border border-slate-200 text-sm"
                />
              </div>
              <input
                type="text"
                value={editingBranch.address}
                onChange={(e) => setEditingBranch({ ...editingBranch, address: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
              />
              <div className="flex items-center justify-between">
                <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
                  <input
                    type="checkbox"
                    checked={editingBranch.active}
                    onChange={(e) =>
                      setEditingBranch({ ...editingBranch, active: e.target.checked })
                    }
                  />
                  Branch Active
                </label>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-[#06B6D4] text-white text-xs font-semibold"
                >
                  Save Branch
                </button>
              </div>
            </form>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-3">
              <h2 className="text-lg font-bold text-[#0F172A]">
                Doctors &amp; Pathologists ({doctors.length})
              </h2>
              {doctors.map((d) => (
                <div
                  key={d.id}
                  className="p-3.5 rounded-xl border border-slate-200 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <img
                      src={d.photoUrl || '/src/assets/images/doctor_pathologist_one_1796391504602.jpg'}
                      alt={d.name}
                      referrerPolicy="no-referrer"
                      className="w-11 h-11 rounded-xl object-cover border border-slate-200 shrink-0"
                    />
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-[#0F172A] truncate">{d.name}</div>
                      <div className="text-xs text-slate-500 truncate">
                        {d.specialization} · {d.registrationNumber}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => setEditingDoctor(d)}
                      className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-[#6C3CCB]"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeleteDoctor(d)}
                      className="p-1.5 rounded-lg border border-slate-200 text-slate-500 hover:text-rose-600"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-3">
              <h2 className="text-lg font-bold text-[#0F172A]">
                Diagnostic Branches ({branches.length})
              </h2>
              {branches.map((b) => (
                <div
                  key={b.id}
                  className="p-3.5 rounded-xl border border-slate-200 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-mono text-slate-500">
                      {b.code} · {b.city} · {b.active ? 'ACTIVE' : 'INACTIVE'}
                    </div>
                    <div className="text-sm font-bold text-[#0F172A] truncate">{b.name}</div>
                    <div className="text-xs text-slate-600 truncate">{b.address}</div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => setEditingBranch(b)}
                      className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-[#6C3CCB]"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeleteBranch(b)}
                      className="p-1.5 rounded-lg border border-slate-200 text-slate-500 hover:text-rose-600"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 8. VISITORS & SYSTEM ANALYTICS */}
      {activeTab === 'visitors' && (
        <div className="space-y-6">
          <div>
            <h1 className="text-2xl font-bold text-[#0F172A]">
              Website Visitor Analytics &amp; Business Overview
            </h1>
            <p className="text-sm text-slate-600">
              Live page visit metrics across the public website alongside verified revenue and lab volume.
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
            <div className="bg-white rounded-2xl border border-slate-200 p-4">
              <div className="text-xs text-slate-500">Total Visits</div>
              <div className="text-2xl font-bold text-[#0F172A] tabular-nums mt-1">
                {visitorMetrics.totalVisits}
              </div>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200 p-4">
              <div className="text-xs text-slate-500">Unique Sessions</div>
              <div className="text-2xl font-bold text-[#6C3CCB] tabular-nums mt-1">
                {visitorMetrics.uniqueSessions}
              </div>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200 p-4">
              <div className="text-xs text-slate-500">Today&apos;s Visits</div>
              <div className="text-2xl font-bold text-[#0E7490] tabular-nums mt-1">
                {visitorMetrics.todayCount}
              </div>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200 p-4">
              <div className="text-xs text-slate-500">OTP Patients</div>
              <div className="text-2xl font-bold text-[#0F172A] tabular-nums mt-1">
                {patients.length}
              </div>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200 p-4">
              <div className="text-xs text-slate-500">Total Bookings</div>
              <div className="text-2xl font-bold text-[#0F172A] tabular-nums mt-1">
                {bookings.length}
              </div>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200 p-4">
              <div className="text-xs text-slate-500">Verified Revenue</div>
              <div className="text-2xl font-bold text-[#0F172A] tabular-nums mt-1">
                ₹{totalRevenue.toLocaleString('en-IN')}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white rounded-2xl border border-slate-200 p-6">
              <h2 className="text-base font-bold text-[#0F172A] mb-4">
                Most Visited Public Pages
              </h2>
              <div className="h-64">
                {visitorMetrics.pageSeries.length === 0 ? (
                  <div className="h-full flex items-center justify-center text-sm text-slate-500">
                    Public page visits will appear here automatically as visitors browse.
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={visitorMetrics.pageSeries}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                      <XAxis dataKey="page" tick={{ fontSize: 11 }} />
                      <YAxis tick={{ fontSize: 11 }} allowDecimals={false} />
                      <Tooltip />
                      <Bar dataKey="visits" fill="#06B6D4" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-6">
              <h2 className="text-base font-bold text-[#0F172A] mb-4">
                Verified Collections Over Time
              </h2>
              <div className="h-64">
                {revenueSeries.length === 0 ? (
                  <div className="h-full flex items-center justify-center text-sm text-slate-500">
                    No verified revenue transactions yet.
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={revenueSeries}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                      <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                      <YAxis tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Area
                        type="monotone"
                        dataKey="amount"
                        stroke="#6C3CCB"
                        fill="#6C3CCB"
                        fillOpacity={0.14}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                )}
              </div>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
            <div className="p-6 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-lg font-bold text-[#0F172A]">
                Recent Website Visitor Traffic ({visitors.length})
              </h2>
              <div className="text-xs text-slate-600">
                {visitorMetrics.deviceBreakdown
                  .map((d) => `${d.device}: ${d.count}`)
                  .join(' · ') || 'No traffic yet'}
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-[#F8F6FC] text-xs text-slate-600">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Timestamp</th>
                    <th className="px-4 py-3 font-semibold">Page</th>
                    <th className="px-4 py-3 font-semibold">Device</th>
                    <th className="px-4 py-3 font-semibold">Session ID</th>
                    <th className="px-4 py-3 font-semibold">Source</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {visitors.slice(0, 50).map((v) => (
                    <tr key={v.id}>
                      <td className="px-4 py-2.5 font-mono text-xs text-slate-500 tabular-nums">
                        {v.visitedAt.slice(0, 19).replace('T', ' ')}
                      </td>
                      <td className="px-4 py-2.5 font-mono text-xs font-semibold text-[#6C3CCB]">
                        /{v.page}
                      </td>
                      <td className="px-4 py-2.5 text-xs text-slate-700">{v.deviceType}</td>
                      <td className="px-4 py-2.5 font-mono text-xs text-slate-500">
                        {v.sessionKey}
                      </td>
                      <td className="px-4 py-2.5 text-xs text-slate-600">{v.referrer}</td>
                    </tr>
                  ))}
                  {visitors.length === 0 && (
                    <tr>
                      <td colSpan={5} className="px-6 py-8 text-center text-sm text-slate-500">
                        No public page visits logged yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* 9. FULL BACKUP PDF (ALL PAGES) & JSON */}
      {activeTab === 'backup' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-8 space-y-5">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-xl bg-[#F4F0FA] flex items-center justify-center">
                <FileText className="w-5 h-5 text-[#6C3CCB]" />
              </div>
              <div>
                <h1 className="text-xl font-bold text-[#0F172A]">
                  Complete Multi-Page System Backup PDF
                </h1>
                <p className="text-xs text-slate-600">
                  Generates a paginated archive covering every page, table, and dataset in LIFE CARE DIAGNOSTIC CENTRE.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs text-slate-700">
              {[
                '1. Executive Summary & System Settings',
                '2. All Frontend Pages, Copy & Image URLs',
                '3. Branch Network Directory',
                '4. Diagnostic Tests & Health Packages',
                '5. Issued Staff/Doctor IDs & Pathologists',
                '6. Registered OTP Patients Directory',
                '7. Bookings & Sample Barcode Registry',
                '8. Laboratory Reports & Verification Status',
                '9. Payments & Tax Invoice Ledger',
                '10. Visitor Analytics & Security Audit Logs',
              ].map((sec) => (
                <div
                  key={sec}
                  className="px-3 py-2 rounded-xl bg-[#F8F6FC] border border-slate-200 font-medium"
                >
                  {sec}
                </div>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="button"
                disabled={downloadingPdfBackup}
                onClick={() => void handleDownloadFullPdfBackup()}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#6C3CCB] hover:bg-[#5428AE] text-white text-sm font-semibold disabled:opacity-60"
              >
                <Download className="w-4 h-4" />
                {downloadingPdfBackup
                  ? 'Building Multi-Page Backup PDF...'
                  : 'Download Full Backup PDF (All Pages)'}
              </button>
              <button
                type="button"
                onClick={() => void handleDownloadJsonBackup()}
                className="inline-flex items-center gap-2 px-5 py-3 rounded-xl border border-slate-200 hover:bg-slate-50 text-[#0F172A] text-sm font-semibold"
              >
                <Download className="w-4 h-4" />
                Export JSON Archive
              </button>
            </div>
          </div>

          <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-6 space-y-3">
            <h2 className="text-base font-bold text-[#0F172A]">Live Archive Counters</h2>
            <div className="space-y-2 text-sm">
              {[
                ['Frontend Gallery & Reviews', `${(siteForm.galleryItems || []).length} / ${(siteForm.testimonials || []).length}`],
                ['Tests & Health Packages', `${tests.length} / ${packages.length}`],
                ['Branches & Doctors', `${branches.length} / ${doctors.length}`],
                ['Staff / Admin IDs', String(credentials.length)],
                ['Registered Patients', String(patients.length)],
                ['Bookings & Reports', `${bookings.length} / ${reports.length}`],
                ['Invoices / Payments', String(payments.length)],
                ['Website Visitor Logs', String(visitors.length)],
                ['Security Audit Records', String(auditLogs.length)],
              ].map(([label, val]) => (
                <div
                  key={label}
                  className="px-3.5 py-2.5 rounded-xl border border-slate-200 flex items-center justify-between"
                >
                  <span className="text-slate-600">{label}</span>
                  <span className="font-bold text-[#0F172A] tabular-nums">{val}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 10. SETTINGS & AUDIT */}
      {activeTab === 'settings' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <form
              onSubmit={handleSaveSettings}
              className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-6 space-y-4"
            >
              <h1 className="text-xl font-bold text-[#0F172A]">
                Security, Billing, QR Code &amp; Retention Policies
              </h1>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Centre UPI ID (PhonePe / UPI)
                  </label>
                  <input
                    type="text"
                    value={settings.upiId || ''}
                    onChange={(e) => setSettings({ ...settings, upiId: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Merchant / Payee Name
                  </label>
                  <input
                    type="text"
                    value={settings.paymentMerchantName || ''}
                    onChange={(e) =>
                      setSettings({ ...settings, paymentMerchantName: e.target.value })
                    }
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
                  />
                </div>
              </div>
              <div className="p-4 rounded-xl bg-[#F8F6FC] border border-slate-200 flex flex-wrap items-center gap-4">
                {settings.paymentQrUrl ? (
                  <img
                    src={settings.paymentQrUrl}
                    alt="Lab Payment QR"
                    referrerPolicy="no-referrer"
                    className="w-24 h-24 object-contain rounded-xl bg-white border border-slate-200 p-1"
                  />
                ) : (
                  <div className="w-24 h-24 rounded-xl border border-dashed border-slate-300 bg-white flex flex-col items-center justify-center text-slate-400">
                    <QrCode className="w-7 h-7 text-[#6C3CCB]" />
                    <span className="text-[10px] mt-1">No QR</span>
                  </div>
                )}
                <div className="space-y-2">
                  <div className="text-xs font-semibold text-[#0F172A]">
                    Lab Payment QR Code (Shown in Patient PhonePe / QR Checkout)
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#6C3CCB] hover:bg-[#5428AE] text-white text-xs font-semibold cursor-pointer">
                      <Upload className="w-3.5 h-3.5" />
                      {uploadingQr ? 'Uploading...' : settings.paymentQrUrl ? 'Replace QR' : 'Upload QR'}
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        className="hidden"
                        disabled={uploadingQr}
                        onChange={(e) => {
                          void handleUploadQr(e.target.files?.[0] || null);
                          e.target.value = '';
                        }}
                      />
                    </label>
                    {settings.paymentQrUrl && (
                      <button
                        type="button"
                        onClick={() => setSettings({ ...settings, paymentQrUrl: '' })}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-rose-600"
                      >
                        Remove QR
                      </button>
                    )}
                  </div>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Report Retention (Days)
                  </label>
                  <input
                    type="number"
                    min={30}
                    max={3650}
                    value={settings.reportRetentionDays}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        reportRetentionDays: Number(e.target.value),
                      })
                    }
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Session Timeout (Minutes)
                  </label>
                  <input
                    type="number"
                    min={5}
                    max={1440}
                    value={settings.sessionTimeoutMinutes}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        sessionTimeoutMinutes: Number(e.target.value),
                      })
                    }
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
                  />
                </div>
              </div>
              <div className="space-y-2 text-sm text-slate-700">
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={settings.enableCashPayment}
                    onChange={(e) =>
                      setSettings({ ...settings, enableCashPayment: e.target.checked })
                    }
                  />
                  Enable Cash Collection Payments
                </label>
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={settings.enableUpiPayment}
                    onChange={(e) =>
                      setSettings({ ...settings, enableUpiPayment: e.target.checked })
                    }
                  />
                  Enable UPI Payments
                </label>
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={settings.requireDoctorSignature}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        requireDoctorSignature: e.target.checked,
                      })
                    }
                  />
                  Require Pathologist Verification Before Patient Report Release
                </label>
              </div>
              <button
                type="submit"
                className="px-5 py-2.5 rounded-xl bg-[#6C3CCB] text-white text-sm font-semibold"
              >
                Save System Settings
              </button>
            </form>

            <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-6 space-y-3">
              <h2 className="text-lg font-bold text-[#0F172A]">External Notification Gateways</h2>
              <p className="text-xs text-slate-600">
                External SMS, WhatsApp, and SMTP gateways activate automatically once configured in server secrets.
              </p>
              <div className="space-y-2 text-sm">
                {[
                  { label: 'In-App Patient Alerts', ok: providerStatus?.inApp.configured ?? true },
                  {
                    label: 'SMS OTP Gateway (SMS_API_KEY)',
                    ok: providerStatus?.sms.configured ?? false,
                  },
                  {
                    label: 'WhatsApp Business API',
                    ok: providerStatus?.whatsapp.configured ?? false,
                  },
                  {
                    label: 'SMTP Email Server',
                    ok: providerStatus?.email.configured ?? false,
                  },
                ].map((ch) => (
                  <div
                    key={ch.label}
                    className="p-3 rounded-xl border border-slate-200 flex items-center justify-between"
                  >
                    <span>{ch.label}</span>
                    <span
                      className={`text-xs font-semibold ${
                        ch.ok ? 'text-emerald-700' : 'text-slate-500'
                      }`}
                    >
                      {ch.ok ? 'Configured' : 'Preview / Off'}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
            <div className="p-6 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <h2 className="text-lg font-bold text-[#0F172A]">
                Immutable Security &amp; Access Audit Trail
              </h2>
              <input
                type="text"
                value={auditSearch}
                onChange={(e) => setAuditSearch(e.target.value)}
                placeholder="Filter by action or ID..."
                className="px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
              />
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-[#F8F6FC] text-xs text-slate-600">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Timestamp</th>
                    <th className="px-4 py-3 font-semibold">Actor</th>
                    <th className="px-4 py-3 font-semibold">Action</th>
                    <th className="px-4 py-3 font-semibold">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredLogs.slice(0, 80).map((log) => (
                    <tr key={log.id}>
                      <td className="px-4 py-3 font-mono text-xs text-slate-500">
                        {log.createdAt.slice(0, 19).replace('T', ' ')}
                      </td>
                      <td className="px-4 py-3 text-xs">
                        <span className="font-medium text-[#0F172A]">{log.actorEmail}</span>{' '}
                        <span className="text-slate-500">({log.actorRole})</span>
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-[#6C3CCB]">
                        {log.action}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">
                        {log.details || log.resourceId}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
      {proofViewer && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 w-full max-w-xl overflow-hidden flex flex-col">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-4">
              <div>
                <div className="text-xs font-mono text-[#6C3CCB]">
                  {proofViewer.payment.invoiceNumber} · {proofViewer.payment.bookingCode}
                  {proofViewer.payment.transactionRef
                    ? ` · UTR: ${proofViewer.payment.transactionRef}`
                    : ''}
                </div>
                <div className="text-sm font-bold text-[#0F172A]">
                  {proofViewer.payment.patientName} · ₹
                  {proofViewer.payment.amount.toLocaleString('en-IN')}
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  URL.revokeObjectURL(proofViewer.url);
                  setProofViewer(null);
                }}
                className="p-1.5 rounded-lg border border-slate-200 text-slate-500 hover:text-[#0F172A]"
                aria-label="Close screenshot viewer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 bg-slate-100 flex items-center justify-center max-h-[65vh] overflow-auto">
              <img
                src={proofViewer.url}
                alt={`Payment proof for ${proofViewer.payment.invoiceNumber}`}
                className="max-w-full max-h-[58vh] object-contain rounded-xl border border-slate-200 bg-white"
              />
            </div>
            <div className="px-5 py-3.5 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 bg-white">
              <span className="text-xs text-slate-600">
                Status: <strong className="text-[#0F172A]">{proofViewer.payment.status}</strong>
              </span>
              <div className="flex items-center gap-2">
                {proofViewer.payment.status !== 'VERIFIED' && (
                  <>
                    <button
                      type="button"
                      onClick={() => void handlePaymentDecision(proofViewer.payment, 'FAILED')}
                      className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl border border-rose-200 text-rose-700 text-xs font-semibold hover:bg-rose-50"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      Reject Proof
                    </button>
                    <button
                      type="button"
                      onClick={() => void handlePaymentDecision(proofViewer.payment, 'VERIFIED')}
                      className="inline-flex items-center gap-1 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Approve Payment &amp; Unlock
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </DashboardShell>
  );
}
