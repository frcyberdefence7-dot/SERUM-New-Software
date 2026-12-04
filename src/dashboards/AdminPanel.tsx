import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Download, FileUp, Image as ImageIcon, Plus, QrCode, RefreshCw, Upload, X } from 'lucide-react';
import { DashboardShell, type NavTab } from './DashboardShell';
import {
  createDoctorApi,
  createPackageApi,
  createReportRecordApi,
  createTestApi,
  downloadInvoicePdf,
  fetchPaymentScreenshotBlob,
  fetchPortalData,
  toggleTestApi,
  updateBookingApi,
  updatePaymentConfigApi,
  updateSiteContentApi,
  uploadPaymentQrApi,
  uploadReportPdf,
  type IssuedCredential,
} from '../services/apiService';
import {
  BOOKING_STATUS_FLOW,
  TEST_CATEGORIES,
  type Booking,
  type BookingStatus,
  type Branch,
  type DiagnosticTest,
  type Doctor,
  type HealthPackage,
  type Payment,
  type Report,
  type SiteContent,
} from '../types/diagnostic';

interface AdminPanelProps {
  onCatalogRefresh: () => void;
  onExitPortal: () => void;
}

const ADMIN_TABS: NavTab[] = [
  { id: 'overview', label: 'Dashboard Overview' },
  { id: 'bookings', label: 'Bookings & Samples' },
  { id: 'reports', label: 'Upload & Manage Reports' },
  { id: 'payments', label: 'Payments & Invoices' },
  { id: 'catalog', label: 'Tests & Packages' },
  { id: 'team', label: 'Doctors & Staff Directory' },
  { id: 'content', label: 'Website Content' },
];

export function AdminPanel({ onCatalogRefresh, onExitPortal }: AdminPanelProps) {
  const [activeTab, setActiveTab] = useState('overview');
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [reports, setReports] = useState<Report[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [patientsCount, setPatientsCount] = useState(0);
  const [staffList, setStaffList] = useState<IssuedCredential[]>([]);
  const [tests, setTests] = useState<DiagnosticTest[]>([]);
  const [packages, setPackages] = useState<HealthPackage[]>([]);
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Test form
  const [testName, setTestName] = useState('');
  const [testCode, setTestCode] = useState('');
  const [testCategory, setTestCategory] = useState<string>(TEST_CATEGORIES[0]);
  const [testPrice, setTestPrice] = useState('450');
  const [testSample, setTestSample] = useState('Serum (3 mL)');
  const [testTat, setTestTat] = useState('6 Hours');
  const [testFasting, setTestFasting] = useState(false);

  // Package form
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

  // Doctor form
  const [docName, setDocName] = useState('');
  const [docQual, setDocQual] = useState('MBBS, MD (Pathology)');
  const [docSpec, setDocSpec] = useState('Clinical Pathology');
  const [docReg, setDocReg] = useState('');

  // Site content form
  const [heroTitle, setHeroTitle] = useState('');
  const [heroSubtitle, setHeroSubtitle] = useState('');
  const [helpline, setHelpline] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [hours, setHours] = useState('');

  // Lab Payment QR & UPI Config
  const [upiId, setUpiId] = useState('lifecare.diagnostics@upi');
  const [merchantName, setMerchantName] = useState('LIFE CARE DIAGNOSTIC CENTRE');
  const [paymentQrUrl, setPaymentQrUrl] = useState('');
  const [uploadingQr, setUploadingQr] = useState(false);
  const [proofViewer, setProofViewer] = useState<{
    invoiceNumber: string;
    transactionRef?: string;
    url: string;
  } | null>(null);

  useEffect(() => {
    return () => {
      if (proofViewer?.url) {
        URL.revokeObjectURL(proofViewer.url);
      }
    };
  }, [proofViewer]);

  const loadData = useCallback(async () => {
    try {
      const data = await fetchPortalData();
      setBookings(data.bookings || []);
      setReports(data.reports || []);
      setPayments(data.payments || []);
      setPatientsCount((data.patients || []).length);
      setStaffList(data.staffList || []);
      setTests(data.tests || []);
      setPackages(data.packages || []);
      setDoctors(data.doctors || []);
      setBranches(data.branches || []);
      if (data.doctors?.length && !assignedDoctorId) {
        setAssignedDoctorId(data.doctors[0].id);
      }
      if (data.siteContent) {
        const sc: SiteContent = data.siteContent;
        setHeroTitle(sc.heroTitle);
        setHeroSubtitle(sc.heroSubtitle);
        setHelpline(sc.emergencyHelpline);
        setContactEmail(sc.contactEmail);
        setHours(sc.operatingHours);
      }
      if (data.systemSettings) {
        setUpiId(data.systemSettings.upiId || 'lifecare.diagnostics@upi');
        setMerchantName(
          data.systemSettings.paymentMerchantName || 'LIFE CARE DIAGNOSTIC CENTRE'
        );
        setPaymentQrUrl(data.systemSettings.paymentQrUrl || '');
      }
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Unable to load admin records.');
    }
  }, [assignedDoctorId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const todayStr = new Date().toISOString().slice(0, 10);

  const metrics = useMemo(() => {
    const todaysBookings = bookings.filter((b) => b.bookingDate === todayStr).length;
    const pendingBookings = bookings.filter((b) => b.status === 'BOOKED').length;
    const samplesCollected = bookings.filter(
      (b) =>
        b.status === 'SAMPLE_COLLECTION' || b.status === 'SAMPLE_RECEIVED'
    ).length;
    const processingSamples = bookings.filter((b) => b.status === 'PROCESSING').length;
    const reportsReady = reports.filter((r) => r.status === 'APPROVED').length;
    const completedReports = bookings.filter((b) => b.status === 'COMPLETED').length;
    const totalRevenue = payments
      .filter((p) => p.status === 'VERIFIED')
      .reduce((sum, p) => sum + p.amount, 0);
    const pendingPayments = payments
      .filter((p) => p.status === 'PENDING')
      .reduce((sum, p) => sum + p.amount, 0);

    return {
      patientCount: patientsCount,
      todaysBookings,
      pendingBookings,
      samplesCollected,
      processingSamples,
      reportsReady,
      completedReports,
      totalRevenue,
      pendingPayments,
    };
  }, [patientsCount, bookings, reports, payments, todayStr]);

  const chartData = useMemo(() => {
    const byDate = new Map<string, { date: string; bookings: number; revenue: number }>();
    for (const b of bookings) {
      const key = b.bookingDate;
      const cur = byDate.get(key) || { date: key, bookings: 0, revenue: 0 };
      cur.bookings += 1;
      byDate.set(key, cur);
    }
    for (const p of payments) {
      if (p.status === 'VERIFIED') {
        const key = p.createdAt.slice(0, 10);
        const cur = byDate.get(key) || { date: key, bookings: 0, revenue: 0 };
        cur.revenue += p.amount;
        byDate.set(key, cur);
      }
    }
    return Array.from(byDate.values())
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(-7);
  }, [bookings, payments]);

  const activeStaff = staffList.filter((u) => u.role === 'STAFF' && u.active);

  async function handleBookingUpdate(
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
      setFeedback(
        `Uploaded ${reportNumber.trim()} securely. Submitted to Doctor / Pathologist for verification.`
      );
      await loadData();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'PDF upload failed.');
    } finally {
      setUploadingPdf(false);
    }
  }

  async function handleUploadQr(file: File | null) {
    if (!file) return;
    setUploadingQr(true);
    try {
      const res = await uploadPaymentQrApi(file);
      setPaymentQrUrl(res.url);
      setFeedback('Lab Payment QR Code uploaded and active for all patients.');
      onCatalogRefresh();
      await loadData();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Could not upload QR code.');
    } finally {
      setUploadingQr(false);
    }
  }

  async function handleSaveUpiConfig(e: React.FormEvent) {
    e.preventDefault();
    try {
      const res = await updatePaymentConfigApi({
        upiId: upiId.trim(),
        paymentMerchantName: merchantName.trim(),
        paymentQrUrl,
      });
      setUpiId(res.systemSettings.upiId || upiId);
      setMerchantName(res.systemSettings.paymentMerchantName || merchantName);
      setPaymentQrUrl(res.systemSettings.paymentQrUrl || '');
      setFeedback('UPI & QR payment details saved.');
      onCatalogRefresh();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Could not save payment config.');
    }
  }

  async function handleRemoveQr() {
    try {
      await updatePaymentConfigApi({ paymentQrUrl: '' });
      setPaymentQrUrl('');
      setFeedback('Payment QR removed.');
      onCatalogRefresh();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Could not remove QR.');
    }
  }

  async function handleViewProof(p: Payment) {
    try {
      const blob = await fetchPaymentScreenshotBlob(p.id);
      const url = URL.createObjectURL(blob);
      setProofViewer((prev) => {
        if (prev?.url) URL.revokeObjectURL(prev.url);
        return {
          invoiceNumber: p.invoiceNumber,
          transactionRef: p.transactionRef,
          url,
        };
      });
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Could not load screenshot.');
    }
  }

  async function handleInvoicePdf(payment: Payment) {
    try {
      const booking = bookings.find((b) => b.id === payment.bookingId);
      const blob = await downloadInvoicePdf({
        invoiceNumber: payment.invoiceNumber,
        bookingCode: payment.bookingCode,
        patientName: payment.patientName,
        patientPhone: booking?.patientPhone || 'N/A',
        itemsSummary: booking?.itemsSummary || 'Diagnostic Panel',
        amount: payment.amount,
        method: payment.method,
        status: payment.status,
        issuedAt: payment.createdAt,
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${payment.invoiceNumber}.pdf`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 30_000);
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Invoice download failed.');
    }
  }

  function exportBookingsCsv() {
    const header = [
      'BookingCode',
      'Patient',
      'Phone',
      'Date',
      'Slot',
      'Collection',
      'Status',
      'Amount',
      'PaymentStatus',
    ];
    const lines = bookings.map((b) =>
      [
        b.bookingCode,
        `"${b.patientName.replace(/"/g, '""')}"`,
        b.patientPhone,
        b.bookingDate,
        `"${b.timeSlot}"`,
        b.collectionType,
        b.status,
        b.totalAmount,
        b.paymentStatus,
      ].join(',')
    );
    const csv = [header.join(','), ...lines].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `lifecare-bookings-${todayStr}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 30_000);
  }

  async function handleCreateTest(e: React.FormEvent) {
    e.preventDefault();
    try {
      const res = await createTestApi({
        name: testName.trim(),
        code: testCode.trim().toUpperCase(),
        category: testCategory,
        price: Number(testPrice) || 0,
        sampleType: testSample.trim(),
        turnaroundTime: testTat.trim(),
        fastingRequired: testFasting,
      });
      setTestName('');
      setTestCode('');
      setFeedback(`Added test ${res.test.name}.`);
      onCatalogRefresh();
      await loadData();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Could not add test.');
    }
  }

  async function handleToggleTest(t: DiagnosticTest) {
    try {
      await toggleTestApi(t.id, !t.active);
      onCatalogRefresh();
      await loadData();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Failed to toggle test.');
    }
  }

  async function handleCreatePackage(e: React.FormEvent) {
    e.preventDefault();
    try {
      const res = await createPackageApi({
        name: pkgName.trim(),
        code: pkgCode.trim().toUpperCase(),
        originalPrice: Number(pkgOrig) || 0,
        discountedPrice: Number(pkgDisc) || 0,
        includedTestsSummary: pkgSummary.trim(),
      });
      setPkgName('');
      setPkgCode('');
      setFeedback(`Added package ${res.package.name}.`);
      onCatalogRefresh();
      await loadData();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Failed to add package.');
    }
  }

  async function handleAddDoctor(e: React.FormEvent) {
    e.preventDefault();
    try {
      const res = await createDoctorApi({
        name: docName.trim(),
        qualification: docQual.trim(),
        specialization: docSpec.trim(),
        registrationNumber: docReg.trim(),
        branchId: branches[0]?.id || 'branch-indiranagar',
      });
      setDocName('');
      setDocReg('');
      setFeedback(`Added ${res.doctor.name} to medical directory.`);
      onCatalogRefresh();
      await loadData();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Could not add doctor profile.');
    }
  }

  async function handleSaveContent(e: React.FormEvent) {
    e.preventDefault();
    try {
      await updateSiteContentApi({
        heroTitle: heroTitle.trim(),
        heroSubtitle: heroSubtitle.trim(),
        emergencyHelpline: helpline.trim(),
        contactEmail: contactEmail.trim(),
        operatingHours: hours.trim(),
      });
      setFeedback('Website content updated.');
      onCatalogRefresh();
      await loadData();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Failed to update content.');
    }
  }

  return (
    <DashboardShell
      portalTitle="Admin Operations"
      tabs={ADMIN_TABS}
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
            className="text-xs text-slate-500 shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {activeTab === 'overview' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-2xl font-bold text-[#0F172A]">
                Diagnostic Centre Admin Dashboard
              </h1>
              <p className="text-sm text-slate-600">
                Real-time operational overview computed from live laboratory records.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void loadData()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Refresh
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('reports')}
                className="px-4 py-2 rounded-xl bg-[#6C3CCB] text-white text-xs font-semibold"
              >
                Upload Report PDF
              </button>
              <button
                type="button"
                onClick={exportBookingsCsv}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700"
              >
                <Download className="w-3.5 h-3.5" />
                Export CSV
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
            {[
              { label: 'OTP Patients', val: metrics.patientCount },
              { label: "Today's Bookings", val: metrics.todaysBookings },
              { label: 'Pending Bookings', val: metrics.pendingBookings },
              { label: 'Samples Collected', val: metrics.samplesCollected },
              { label: 'Processing Samples', val: metrics.processingSamples },
              { label: 'Reports Ready', val: metrics.reportsReady },
              { label: 'Completed Visits', val: metrics.completedReports },
              {
                label: 'Verified Revenue',
                val: `₹${metrics.totalRevenue.toLocaleString('en-IN')}`,
              },
              {
                label: 'Pending Payments',
                val: `₹${metrics.pendingPayments.toLocaleString('en-IN')}`,
              },
            ].map((kpi) => (
              <div
                key={kpi.label}
                className="bg-white rounded-2xl border border-slate-200 p-4"
              >
                <div className="text-xs text-slate-500">{kpi.label}</div>
                <div className="text-2xl font-bold text-[#0F172A] tabular-nums mt-1">
                  {kpi.val}
                </div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-6">
              <h2 className="text-base font-bold text-[#0F172A] mb-4">
                Booking Volume &amp; Verified Revenue Trend
              </h2>
              <div className="h-64">
                {chartData.length === 0 ? (
                  <div className="h-full flex items-center justify-center text-sm text-slate-500">
                    Booking and verified revenue charts populate automatically as orders arrive.
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={chartData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                      <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                      <YAxis tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Bar dataKey="revenue" name="Revenue (INR)" fill="#6C3CCB" radius={[6, 6, 0, 0]} />
                      <Bar dataKey="bookings" name="Bookings" fill="#06B6D4" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </div>
            </div>

            <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-6">
              <h2 className="text-base font-bold text-[#0F172A] mb-4">
                Recent Bookings
              </h2>
              <div className="divide-y divide-slate-100">
                {bookings.slice(0, 5).map((b) => (
                  <div key={b.id} className="py-3 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-[#0F172A] truncate">
                        {b.patientName}
                      </div>
                      <div className="text-xs text-slate-500 font-mono">
                        {b.bookingCode} · {b.status.replaceAll('_', ' ')}
                      </div>
                    </div>
                    <div className="text-sm font-bold tabular-nums text-[#0F172A] shrink-0">
                      ₹{b.totalAmount.toLocaleString('en-IN')}
                    </div>
                  </div>
                ))}
                {bookings.length === 0 && (
                  <p className="text-sm text-slate-500 py-6 text-center">
                    No bookings recorded yet.
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'bookings' && (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
          <div className="p-6 border-b border-slate-200 flex items-center justify-between">
            <h1 className="text-xl font-bold text-[#0F172A]">
              Bookings, Staff Assignment &amp; Sample Status
            </h1>
            <button
              type="button"
              onClick={exportBookingsCsv}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 text-xs font-semibold"
            >
              <Download className="w-3.5 h-3.5" />
              Export CSV
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#F8F6FC] text-xs text-slate-600">
                <tr>
                  <th className="px-4 py-3 font-semibold">Booking</th>
                  <th className="px-4 py-3 font-semibold">Patient</th>
                  <th className="px-4 py-3 font-semibold">Assign Staff</th>
                  <th className="px-4 py-3 font-semibold">Sample Stage</th>
                  <th className="px-4 py-3 font-semibold">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {bookings.map((b) => (
                  <tr key={b.id}>
                    <td className="px-4 py-3">
                      <div className="font-mono text-xs text-[#6C3CCB]">
                        {b.bookingCode}
                      </div>
                      <div className="text-xs text-slate-500">
                        {b.bookingDate} · {b.collectionType.replace('_', ' ')}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-[#0F172A]">{b.patientName}</div>
                      <div className="text-xs text-slate-500">{b.itemsSummary}</div>
                    </td>
                    <td className="px-4 py-3">
                      <select
                        value={b.assignedStaffUid || ''}
                        onChange={(e) =>
                          void handleBookingUpdate(b, b.status, e.target.value)
                        }
                        className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs bg-white"
                      >
                        <option value="">Unassigned</option>
                        {activeStaff.map((s) => (
                          <option key={s.uid} value={s.uid}>
                            {s.displayName} ({s.loginId})
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-4 py-3">
                      <select
                        value={b.status}
                        onChange={(e) =>
                          void handleBookingUpdate(
                            b,
                            e.target.value as BookingStatus,
                            b.assignedStaffUid
                          )
                        }
                        className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs bg-white"
                      >
                        {BOOKING_STATUS_FLOW.map((st) => (
                          <option key={st} value={st}>
                            {st.replaceAll('_', ' ')}
                          </option>
                        ))}
                        <option value="CANCELLED">CANCELLED</option>
                      </select>
                    </td>
                    <td className="px-4 py-3 font-semibold tabular-nums">
                      ₹{b.totalAmount.toLocaleString('en-IN')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === 'reports' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleUploadReport}
            className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-6 space-y-4"
          >
            <h2 className="text-lg font-bold text-[#0F172A]">
              Upload Patient Report PDF
            </h2>
            <p className="text-xs text-slate-600">
              PDFs are stored privately outside the public web root and require Doctor/Pathologist verification before release.
            </p>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Select Patient Booking *
              </label>
              <select
                required
                value={selectedBookingId}
                onChange={(e) => setSelectedBookingId(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm bg-white"
              >
                <option value="">Choose booking...</option>
                {bookings.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.bookingCode} — {b.patientName} ({b.itemsSummary.slice(0, 35)})
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Report Number *
                </label>
                <input
                  type="text"
                  required
                  value={reportNumber}
                  onChange={(e) => setReportNumber(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Report Date *
                </label>
                <input
                  type="date"
                  required
                  value={reportDate}
                  onChange={(e) => setReportDate(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Assign Authorized Pathologist *
              </label>
              <select
                value={assignedDoctorId}
                onChange={(e) => setAssignedDoctorId(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm bg-white"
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
                PDF Report File (Max 10 MB) *
              </label>
              <input
                type="file"
                required
                accept="application/pdf,.pdf"
                onChange={(e) => setPdfFile(e.target.files?.[0] || null)}
                className="w-full text-xs text-slate-600 file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border-0 file:bg-[#F3EEFC] file:text-[#6C3CCB] file:font-semibold"
              />
            </div>
            <button
              type="submit"
              disabled={uploadingPdf}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl bg-[#6C3CCB] hover:bg-[#5428AE] text-white text-sm font-semibold disabled:opacity-50"
            >
              <FileUp className="w-4 h-4" />
              {uploadingPdf ? 'Uploading Private PDF...' : 'Upload & Submit for Verification'}
            </button>
          </form>

          <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 overflow-hidden">
            <div className="p-6 border-b border-slate-200">
              <h2 className="text-lg font-bold text-[#0F172A]">Uploaded Reports</h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-[#F8F6FC] text-xs text-slate-600">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Report No.</th>
                    <th className="px-4 py-3 font-semibold">Patient</th>
                    <th className="px-4 py-3 font-semibold">Pathologist</th>
                    <th className="px-4 py-3 font-semibold">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {reports.map((r) => (
                    <tr key={r.id}>
                      <td className="px-4 py-3 font-mono text-xs">{r.reportNumber}</td>
                      <td className="px-4 py-3">{r.patientName}</td>
                      <td className="px-4 py-3 text-xs text-slate-600">
                        {r.assignedDoctorName}
                      </td>
                      <td className="px-4 py-3 text-xs font-semibold">{r.status}</td>
                    </tr>
                  ))}
                  {reports.length === 0 && (
                    <tr>
                      <td colSpan={4} className="px-4 py-8 text-center text-slate-500">
                        No reports uploaded yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'payments' && (
        <div className="space-y-6">
          <div className="bg-white rounded-2xl border border-slate-200 p-6">
            <div className="flex flex-wrap items-start justify-between gap-4 mb-4">
              <div>
                <h2 className="text-lg font-bold text-[#0F172A]">
                  Lab Payment QR Code &amp; PhonePe / UPI Setup
                </h2>
                <p className="text-xs text-slate-600 mt-1">
                  Upload your centre&apos;s PhonePe / UPI QR code image. Patients see this QR code and pay directly via PhonePe in the Patient Portal.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
              <div className="md:col-span-4 flex flex-col items-center justify-center p-4 rounded-xl bg-[#F8F6FC] border border-slate-200">
                {paymentQrUrl ? (
                  <img
                    src={paymentQrUrl}
                    alt="Lab Payment QR"
                    referrerPolicy="no-referrer"
                    className="w-40 h-40 object-contain rounded-xl bg-white border border-slate-200 p-1"
                  />
                ) : (
                  <div className="w-40 h-40 rounded-xl border border-dashed border-slate-300 bg-white flex flex-col items-center justify-center p-3 text-center text-slate-400">
                    <QrCode className="w-9 h-9 text-[#6C3CCB] mb-1.5" />
                    <span className="text-xs">No custom QR uploaded</span>
                  </div>
                )}
                <div className="flex flex-wrap items-center justify-center gap-2 mt-3">
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#6C3CCB] hover:bg-[#5428AE] text-white text-xs font-semibold cursor-pointer">
                    <Upload className="w-3.5 h-3.5" />
                    {uploadingQr ? 'Uploading...' : paymentQrUrl ? 'Replace QR' : 'Upload QR'}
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
                  {paymentQrUrl && (
                    <button
                      type="button"
                      onClick={() => void handleRemoveQr()}
                      className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-rose-600"
                    >
                      Remove
                    </button>
                  )}
                </div>
              </div>

              <form onSubmit={handleSaveUpiConfig} className="md:col-span-8 space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Centre UPI ID (PhonePe / GPay) *
                    </label>
                    <input
                      type="text"
                      required
                      value={upiId}
                      onChange={(e) => setUpiId(e.target.value)}
                      placeholder="yourlab@ybl"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Merchant / Payee Display Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={merchantName}
                      onChange={(e) => setMerchantName(e.target.value)}
                      placeholder="LIFE CARE DIAGNOSTIC CENTRE"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-[#0891B2] hover:bg-[#0E7490] text-white text-xs font-semibold"
                >
                  Save UPI &amp; QR Settings
                </button>
              </form>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
            <div className="p-6 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h1 className="text-xl font-bold text-[#0F172A]">
                  Payments, Screenshots &amp; Invoices
                </h1>
                <p className="text-xs text-slate-600 mt-1">
                  Patient payment screenshots are reviewed and approved exclusively by Super Admin before receipts &amp; reports unlock.
                </p>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-[#F8F6FC] text-xs text-slate-600">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Invoice</th>
                    <th className="px-4 py-3 font-semibold">Patient</th>
                    <th className="px-4 py-3 font-semibold">Method / UTR</th>
                    <th className="px-4 py-3 font-semibold">Amount</th>
                    <th className="px-4 py-3 font-semibold">Status</th>
                    <th className="px-4 py-3 font-semibold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {payments.map((p) => (
                    <tr key={p.id}>
                      <td className="px-4 py-3 font-mono text-xs">{p.invoiceNumber}</td>
                      <td className="px-4 py-3">{p.patientName}</td>
                      <td className="px-4 py-3 text-xs">
                        {p.method} {p.transactionRef ? `· ${p.transactionRef}` : ''}
                      </td>
                      <td className="px-4 py-3 font-semibold tabular-nums">
                        ₹{p.amount.toLocaleString('en-IN')}
                      </td>
                      <td className="px-4 py-3 text-xs font-semibold">
                        {p.status === 'UNDER_REVIEW' ? (
                          <span className="text-amber-700">AWAITING SUPER ADMIN</span>
                        ) : p.status === 'VERIFIED' ? (
                          <span className="text-emerald-700">APPROVED</span>
                        ) : (
                          p.status
                        )}
                      </td>
                      <td className="px-4 py-3 text-right space-x-2">
                        {p.screenshotFileId && (
                          <button
                            type="button"
                            onClick={() => void handleViewProof(p)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 text-xs font-medium text-slate-700"
                          >
                            <ImageIcon className="w-3.5 h-3.5" />
                            Screenshot
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => void handleInvoicePdf(p)}
                          className="px-2.5 py-1 rounded-lg border border-slate-200 text-xs font-medium text-[#6C3CCB]"
                        >
                          PDF
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'catalog' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <form
              onSubmit={handleCreateTest}
              className="bg-white rounded-2xl border border-slate-200 p-6 space-y-3"
            >
              <h2 className="text-lg font-bold text-[#0F172A]">Add Diagnostic Test</h2>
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
                  placeholder="Code (e.g. HEM-104)"
                  className="px-3 py-2 rounded-xl border border-slate-200 text-sm font-mono"
                />
                <select
                  value={testCategory}
                  onChange={(e) => setTestCategory(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
                >
                  {TEST_CATEGORIES.filter((c) => c !== 'Health Packages').map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  required
                  value={testPrice}
                  onChange={(e) => setTestPrice(e.target.value)}
                  placeholder="Price (INR)"
                  className="px-3 py-2 rounded-xl border border-slate-200 text-sm"
                />
                <input
                  type="text"
                  required
                  value={testSample}
                  onChange={(e) => setTestSample(e.target.value)}
                  placeholder="Sample Type"
                  className="px-3 py-2 rounded-xl border border-slate-200 text-sm"
                />
                <input
                  type="text"
                  required
                  value={testTat}
                  onChange={(e) => setTestTat(e.target.value)}
                  placeholder="Turnaround Time"
                  className="px-3 py-2 rounded-xl border border-slate-200 text-sm"
                />
              </div>
              <label className="flex items-center gap-2 text-xs text-slate-700">
                <input
                  type="checkbox"
                  checked={testFasting}
                  onChange={(e) => setTestFasting(e.target.checked)}
                />
                Fasting Required
              </label>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#6C3CCB] text-white text-xs font-semibold"
              >
                <Plus className="w-3.5 h-3.5" />
                Save Diagnostic Test
              </button>
            </form>

            <form
              onSubmit={handleCreatePackage}
              className="bg-white rounded-2xl border border-slate-200 p-6 space-y-3"
            >
              <h2 className="text-lg font-bold text-[#0F172A]">Add Health Package</h2>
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
                  placeholder="Code (e.g. PKG-05)"
                  className="px-3 py-2 rounded-xl border border-slate-200 text-sm font-mono"
                />
                <input
                  type="number"
                  required
                  value={pkgOrig}
                  onChange={(e) => setPkgOrig(e.target.value)}
                  placeholder="Original Price"
                  className="px-3 py-2 rounded-xl border border-slate-200 text-sm"
                />
                <input
                  type="number"
                  required
                  value={pkgDisc}
                  onChange={(e) => setPkgDisc(e.target.value)}
                  placeholder="Discounted Price"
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
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0891B2] text-white text-xs font-semibold"
              >
                <Plus className="w-3.5 h-3.5" />
                Save Health Package
              </button>
            </form>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-6">
            <h2 className="text-lg font-bold text-[#0F172A] mb-3">
              Active &amp; Inactive Tests ({tests.length})
            </h2>
            <div className="divide-y divide-slate-100">
              {tests.map((t) => (
                <div
                  key={t.id}
                  className="py-2.5 flex items-center justify-between gap-4 text-sm"
                >
                  <div>
                    <span className="font-mono text-xs text-slate-500 mr-2">
                      {t.code}
                    </span>
                    <span className="font-medium text-[#0F172A]">{t.name}</span>
                    <span className="text-xs text-slate-500 ml-2">({t.category})</span>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span className="font-semibold tabular-nums">
                      ₹{t.price.toLocaleString('en-IN')}
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleToggleTest(t)}
                      className={`px-2.5 py-1 rounded-lg text-xs font-medium ${
                        t.active
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {t.active ? 'Active' : 'Inactive'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {activeTab === 'team' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleAddDoctor}
            className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-6 space-y-3"
          >
            <h2 className="text-lg font-bold text-[#0F172A]">
              Add Pathologist / Doctor Public Profile
            </h2>
            <input
              type="text"
              required
              value={docName}
              onChange={(e) => setDocName(e.target.value)}
              placeholder="Doctor Name (e.g. Dr. Kavita Rao, MD)"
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
            <input
              type="text"
              required
              value={docSpec}
              onChange={(e) => setDocSpec(e.target.value)}
              placeholder="Specialization"
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
            />
            <input
              type="text"
              required
              value={docReg}
              onChange={(e) => setDocReg(e.target.value)}
              placeholder="Medical Council Reg. No."
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
            />
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-[#6C3CCB] text-white text-xs font-semibold"
            >
              Add Doctor Profile
            </button>
          </form>

          <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-6">
            <h2 className="text-lg font-bold text-[#0F172A] mb-1">
              Issued Staff &amp; Doctor Portal Accounts ({staffList.length})
            </h2>
            <p className="text-xs text-slate-500 mb-4">
              Login IDs and passwords for Staff and Doctors are issued and managed exclusively by Super Admin.
            </p>
            <div className="divide-y divide-slate-100">
              {staffList.map((u) => (
                <div
                  key={u.uid}
                  className="py-3 flex flex-wrap items-center justify-between gap-3 text-sm"
                >
                  <div>
                    <div className="font-semibold text-[#0F172A]">
                      {u.displayName}{' '}
                      <span className="font-mono text-xs text-[#6C3CCB]">
                        ({u.loginId})
                      </span>
                    </div>
                    <div className="text-xs text-slate-500">
                      {u.role} · {u.email || u.phone || 'Issued credential'}
                    </div>
                  </div>
                  <span
                    className={`px-2.5 py-1 rounded-lg text-xs font-medium ${
                      u.active
                        ? 'bg-emerald-50 text-emerald-700'
                        : 'bg-rose-50 text-rose-700'
                    }`}
                  >
                    {u.active ? 'Active' : 'Suspended'}
                  </span>
                </div>
              ))}
              {staffList.length === 0 && (
                <p className="py-6 text-center text-sm text-slate-500">
                  No Staff or Doctor accounts issued by Super Admin yet.
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {activeTab === 'content' && (
        <form
          onSubmit={handleSaveContent}
          className="max-w-2xl bg-white rounded-2xl border border-slate-200 p-6 space-y-4"
        >
          <h1 className="text-xl font-bold text-[#0F172A]">
            Public Website Content Settings
          </h1>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Hero Headline
            </label>
            <input
              type="text"
              required
              value={heroTitle}
              onChange={(e) => setHeroTitle(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Hero Subtitle
            </label>
            <textarea
              required
              rows={3}
              value={heroSubtitle}
              onChange={(e) => setHeroSubtitle(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Helpline
              </label>
              <input
                type="text"
                required
                value={helpline}
                onChange={(e) => setHelpline(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Contact Email
              </label>
              <input
                type="email"
                required
                value={contactEmail}
                onChange={(e) => setContactEmail(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Operating Hours
              </label>
              <input
                type="text"
                required
                value={hours}
                onChange={(e) => setHours(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
              />
            </div>
          </div>
          <button
            type="submit"
            className="px-5 py-2.5 rounded-xl bg-[#6C3CCB] text-white text-sm font-semibold"
          >
            Publish Content Changes
          </button>
        </form>
      )}
      {proofViewer && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 w-full max-w-xl overflow-hidden flex flex-col">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-4">
              <div>
                <div className="text-xs font-mono text-[#6C3CCB]">
                  {proofViewer.invoiceNumber}
                  {proofViewer.transactionRef ? ` · UTR: ${proofViewer.transactionRef}` : ''}
                </div>
                <div className="text-sm font-bold text-[#0F172A]">
                  Patient Payment Screenshot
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
            <div className="p-4 bg-slate-100 flex items-center justify-center max-h-[75vh] overflow-auto">
              <img
                src={proofViewer.url}
                alt={`Payment proof for ${proofViewer.invoiceNumber}`}
                className="max-w-full max-h-[68vh] object-contain rounded-xl border border-slate-200 bg-white"
              />
            </div>
          </div>
        </div>
      )}
    </DashboardShell>
  );
}
