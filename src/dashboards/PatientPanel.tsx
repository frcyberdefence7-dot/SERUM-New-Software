import { useCallback, useEffect, useState } from 'react';
import {
  Check,
  Clock,
  Copy,
  CreditCard,
  Download,
  ExternalLink,
  Eye,
  Image as ImageIcon,
  Lock,
  Plus,
  Printer,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { DashboardShell, type NavTab } from './DashboardShell';
import { useAuth } from '../context/AuthContext';
import {
  addFamilyMemberApi,
  completePatientPaymentApi,
  deleteFamilyMemberApi,
  downloadInvoicePdf,
  fetchPaymentScreenshotBlob,
  fetchPortalData,
  getSignedReportUrl,
  markNotificationReadApi,
  updateBookingApi,
  updatePatientProfileApi,
} from '../services/apiService';
import {
  buildGenericUpiPayUrl,
  buildPhonePePayUrl,
} from '../utils/paymentLinks';
import {
  BOOKING_STATUS_FLOW,
  type Booking,
  type FamilyMember,
  type NotificationItem,
  type Payment,
  type Report,
} from '../types/diagnostic';

interface PatientPanelProps {
  onBookNewTest: () => void;
  onExitPortal: () => void;
}

const PATIENT_TABS: NavTab[] = [
  { id: 'appointments', label: 'Appointments & Tracking' },
  { id: 'reports', label: 'Verified Reports' },
  { id: 'payments', label: 'Payments & Invoices' },
  { id: 'family', label: 'Family Members' },
  { id: 'notifications', label: 'Notifications' },
  { id: 'profile', label: 'My Profile' },
];

export function PatientPanel({ onBookNewTest, onExitPortal }: PatientPanelProps) {
  const { user, updateLocalUser } = useAuth();
  const [activeTab, setActiveTab] = useState('appointments');
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [reports, setReports] = useState<Report[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [family, setFamily] = useState<FamilyMember[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Family member form
  const [famName, setFamName] = useState('');
  const [famRelation, setFamRelation] = useState('Parent');
  const [famAge, setFamAge] = useState('55');
  const [famGender, setFamGender] = useState<'Male' | 'Female' | 'Other'>('Female');

  // Profile form
  const [displayName, setDisplayName] = useState(user?.displayName || '');
  const [email, setEmail] = useState(user?.email || '');

  // Patient Payment Checkout, PhonePe/QR & PDF Receipt Viewer state
  const [paymentConfig, setPaymentConfig] = useState({
    upiId: 'lifecare.diagnostics@upi',
    paymentMerchantName: 'LIFE CARE DIAGNOSTIC CENTRE',
    paymentQrUrl: '',
    enableUpiPayment: true,
    enableOnlineGateway: true,
  });
  const [payingPayment, setPayingPayment] = useState<Payment | null>(null);
  const [payMethod, setPayMethod] = useState<'UPI' | 'ONLINE'>('UPI');
  const [payRef, setPayRef] = useState('');
  const [screenshotFile, setScreenshotFile] = useState<File | null>(null);
  const [screenshotPreviewUrl, setScreenshotPreviewUrl] = useState<string | null>(null);
  const [copiedUpi, setCopiedUpi] = useState(false);
  const [payingSubmitting, setPayingSubmitting] = useState(false);
  const [receiptViewer, setReceiptViewer] = useState<{
    invoiceNumber: string;
    bookingCode: string;
    url: string;
  } | null>(null);
  const [proofViewer, setProofViewer] = useState<{
    invoiceNumber: string;
    transactionRef?: string;
    url: string;
  } | null>(null);

  useEffect(() => {
    if (user) {
      setDisplayName(user.displayName);
      setEmail(user.email || '');
    }
  }, [user]);

  useEffect(() => {
    return () => {
      if (receiptViewer?.url) {
        URL.revokeObjectURL(receiptViewer.url);
      }
    };
  }, [receiptViewer]);

  useEffect(() => {
    return () => {
      if (proofViewer?.url) {
        URL.revokeObjectURL(proofViewer.url);
      }
    };
  }, [proofViewer]);

  useEffect(() => {
    return () => {
      if (screenshotPreviewUrl) {
        URL.revokeObjectURL(screenshotPreviewUrl);
      }
    };
  }, [screenshotPreviewUrl]);

  const loadData = useCallback(async () => {
    try {
      const data = await fetchPortalData();
      setBookings(data.bookings || []);
      setReports(data.reports || []);
      setPayments(data.payments || []);
      setFamily(data.familyMembers || []);
      setNotifications(data.notifications || []);
      if (data.paymentConfig) {
        setPaymentConfig(data.paymentConfig);
      }
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Unable to load patient records.');
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  async function handleDownloadReport(report: Report, mode: 'attachment' | 'inline') {
    try {
      const { downloadUrl } = await getSignedReportUrl(
        report.fileId,
        report.reportNumber
      );

      const res = await fetch(`${downloadUrl}&mode=${mode}`);
      if (!res.ok) {
        const errData = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(errData.error || 'Could not retrieve PDF file.');
      }
      const blob = await res.blob();
      const blobUrl = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = blobUrl;
      if (mode === 'attachment') {
        anchor.download = `${report.reportNumber}.pdf`;
      } else {
        anchor.target = '_blank';
        anchor.rel = 'noopener noreferrer';
      }
      anchor.click();
      setTimeout(() => URL.revokeObjectURL(blobUrl), 60_000);
    } catch (err) {
      setFeedback(
        err instanceof Error ? err.message : 'Unable to download report PDF.'
      );
    }
  }

  async function handleReceiptPdf(payment: Payment, action: 'open' | 'download') {
    if (payment.status !== 'VERIFIED') {
      setFeedback('Payment is required first. Complete payment to open your PDF receipt.');
      return;
    }
    try {
      const booking = bookings.find((b) => b.id === payment.bookingId);
      const blob = await downloadInvoicePdf(
        {
          invoiceNumber: payment.invoiceNumber,
          bookingCode: payment.bookingCode,
          patientName: payment.patientName,
          patientPhone: booking?.patientPhone || user?.phone || 'N/A',
          itemsSummary: booking?.itemsSummary || 'Diagnostic Investigation',
          amount: payment.amount,
          method: payment.method,
          status: payment.status,
          issuedAt: payment.updatedAt || payment.createdAt,
        },
        action === 'open' ? 'inline' : 'attachment'
      );
      const url = URL.createObjectURL(blob);
      if (action === 'open') {
        setReceiptViewer((prev) => {
          if (prev?.url) URL.revokeObjectURL(prev.url);
          return {
            invoiceNumber: payment.invoiceNumber,
            bookingCode: payment.bookingCode,
            url,
          };
        });
      } else {
        const a = document.createElement('a');
        a.href = url;
        a.download = `${payment.invoiceNumber}.pdf`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 30_000);
      }
    } catch (err) {
      setFeedback(
        err instanceof Error ? err.message : 'Could not open payment receipt PDF.'
      );
    }
  }

  function openPayCheckout(payment: Payment) {
    setPayingPayment(payment);
    setPayMethod(paymentConfig.enableUpiPayment ? 'UPI' : 'ONLINE');
    setPayRef('');
    setScreenshotFile(null);
    if (screenshotPreviewUrl) {
      URL.revokeObjectURL(screenshotPreviewUrl);
      setScreenshotPreviewUrl(null);
    }
  }

  function handleSelectScreenshot(file: File | null) {
    if (screenshotPreviewUrl) {
      URL.revokeObjectURL(screenshotPreviewUrl);
      setScreenshotPreviewUrl(null);
    }
    setScreenshotFile(file);
    if (file) {
      setScreenshotPreviewUrl(URL.createObjectURL(file));
    }
  }

  async function handleCopyUpi() {
    try {
      await navigator.clipboard.writeText(paymentConfig.upiId);
      setCopiedUpi(true);
      setTimeout(() => setCopiedUpi(false), 2000);
    } catch {
      setFeedback(`UPI ID: ${paymentConfig.upiId}`);
    }
  }

  async function handleViewProof(payment: Payment) {
    try {
      const blob = await fetchPaymentScreenshotBlob(payment.id);
      const url = URL.createObjectURL(blob);
      setProofViewer((prev) => {
        if (prev?.url) URL.revokeObjectURL(prev.url);
        return {
          invoiceNumber: payment.invoiceNumber,
          transactionRef: payment.transactionRef,
          url,
        };
      });
    } catch (err) {
      setFeedback(
        err instanceof Error ? err.message : 'Unable to open payment screenshot.'
      );
    }
  }

  async function handleConfirmPayment(e: React.FormEvent) {
    e.preventDefault();
    if (!payingPayment) return;
    const cleanRef = payRef.trim();
    if (cleanRef.length < 6) {
      setFeedback('Enter a valid 6+ character PhonePe / UPI UTR transaction reference.');
      return;
    }
    if (!screenshotFile) {
      setFeedback('Please attach your PhonePe / UPI payment screenshot before submitting.');
      return;
    }

    setPayingSubmitting(true);
    try {
      const res = await completePatientPaymentApi(payingPayment.id, {
        method: payMethod,
        transactionRef: cleanRef,
        screenshotFile,
      });
      setPayingPayment(null);
      setPayRef('');
      handleSelectScreenshot(null);
      setFeedback(
        `Screenshot sent for ${res.payment.invoiceNumber}. Your PDF receipt and diagnostic reports will open once Super Admin approves the payment.`
      );
      await loadData();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Could not submit payment screenshot.');
    } finally {
      setPayingSubmitting(false);
    }
  }

  async function handleCancelBooking(b: Booking) {
    try {
      await updateBookingApi(b.id, { status: 'CANCELLED' });
      setFeedback(`Cancelled booking ${b.bookingCode}.`);
      await loadData();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Could not cancel booking.');
    }
  }

  async function handleAddFamilyMember(e: React.FormEvent) {
    e.preventDefault();
    try {
      const res = await addFamilyMemberApi({
        fullName: famName.trim(),
        relation: famRelation,
        age: Number(famAge) || 30,
        gender: famGender,
      });
      setFamName('');
      setFeedback(`Added ${res.member.fullName} to your authorized family members.`);
      await loadData();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Could not add family member.');
    }
  }

  async function handleRemoveFamily(id: string) {
    try {
      await deleteFamilyMemberApi(id);
      await loadData();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Could not remove family member.');
    }
  }

  async function handleMarkRead(id: string) {
    try {
      await markNotificationReadApi(id);
      await loadData();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Could not update notification.');
    }
  }

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    try {
      const res = await updatePatientProfileApi({
        displayName: displayName.trim(),
        email: email.trim(),
      });
      updateLocalUser({
        displayName: res.patient.displayName,
        email: res.patient.email,
      });
      setFeedback('Profile updated.');
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Could not update profile.');
    }
  }

  return (
    <DashboardShell
      portalTitle="Patient Portal"
      tabs={PATIENT_TABS}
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

      {activeTab === 'appointments' && (
        <div className="space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h1 className="text-2xl font-bold text-[#0F172A]">
                My Appointments &amp; Live Sample Status
              </h1>
              <p className="text-sm text-slate-600">
                Track every step from booking confirmation to verified report readiness.
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => void loadData()}
                className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Refresh
              </button>
              <button
                type="button"
                onClick={onBookNewTest}
                className="px-4 py-2.5 rounded-xl bg-[#6C3CCB] hover:bg-[#5428AE] text-white text-sm font-semibold whitespace-nowrap"
              >
                Book New Test
              </button>
            </div>
          </div>

          {bookings.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center">
              <p className="text-sm text-slate-600 mb-4">
                You have not booked any diagnostic tests yet.
              </p>
              <button
                type="button"
                onClick={onBookNewTest}
                className="px-4 py-2 rounded-xl bg-[#6C3CCB] text-white text-sm font-semibold"
              >
                Book Your First Test
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              {bookings.map((b) => {
                const currentIdx = BOOKING_STATUS_FLOW.indexOf(b.status);
                return (
                  <div
                    key={b.id}
                    className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                      <div>
                        <div className="text-xs font-mono text-[#6C3CCB]">
                          {b.bookingCode} · {b.bookingDate} · {b.timeSlot}
                        </div>
                        <h2 className="text-lg font-bold text-[#0F172A] mt-0.5">
                          {b.patientName} — {b.itemsSummary}
                        </h2>
                        <div className="text-xs text-slate-500 mt-1">
                          {b.collectionType === 'HOME_COLLECTION'
                            ? `Home Collection: ${b.address}`
                            : 'Lab Walk-In Visit'}
                          {b.sampleBarcode ? ` · Sample ID: ${b.sampleBarcode}` : ''}
                        </div>
                      </div>
                      <div className="text-left sm:text-right shrink-0">
                        <div className="text-lg font-bold text-[#0F172A] tabular-nums">
                          ₹{b.totalAmount.toLocaleString('en-IN')}
                        </div>
                        <div className="text-xs text-slate-500">
                          {b.paymentMethod} · {b.paymentStatus}
                        </div>
                        {(() => {
                          const linkedPay = payments.find(
                            (p) => p.bookingId === b.id || p.bookingCode === b.bookingCode
                          );
                          if (!linkedPay) return null;
                          if (linkedPay.status === 'VERIFIED') {
                            return (
                              <button
                                type="button"
                                onClick={() => void handleReceiptPdf(linkedPay, 'open')}
                                className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-[#6C3CCB] hover:underline"
                              >
                                <Eye className="w-3.5 h-3.5" />
                                Open PDF Receipt
                              </button>
                            );
                          }
                          if (linkedPay.status === 'UNDER_REVIEW') {
                            return (
                              <div className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700">
                                <Clock className="w-3.5 h-3.5" />
                                Screenshot Sent · Awaiting Super Admin Approval
                              </div>
                            );
                          }
                          if (
                            (linkedPay.status === 'PENDING' || linkedPay.status === 'FAILED') &&
                            b.status !== 'CANCELLED'
                          ) {
                            return (
                              <button
                                type="button"
                                onClick={() => {
                                  setActiveTab('payments');
                                  openPayCheckout(linkedPay);
                                }}
                                className="mt-2 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#6C3CCB] text-white text-xs font-semibold hover:bg-[#5428AE]"
                              >
                                <Smartphone className="w-3 h-3" />
                                {linkedPay.status === 'FAILED'
                                  ? 'Re-pay & Send Screenshot'
                                  : 'Pay via PhonePe / Upload Proof'}
                              </button>
                            );
                          }
                          return null;
                        })()}
                        {b.status === 'BOOKED' && (
                          <div>
                            <button
                              type="button"
                              onClick={() => void handleCancelBooking(b)}
                              className="mt-1.5 text-xs font-medium text-rose-600 hover:underline"
                            >
                              Cancel Booking
                            </button>
                          </div>
                        )}
                      </div>
                    </div>

                    {b.status === 'CANCELLED' ? (
                      <div className="p-3 rounded-xl bg-rose-50 text-rose-800 text-xs font-medium">
                        Booking Cancelled
                      </div>
                    ) : (
                      <div className="grid grid-cols-2 sm:grid-cols-7 gap-2 pt-2">
                        {BOOKING_STATUS_FLOW.map((step, idx) => {
                          const completed = currentIdx >= idx;
                          return (
                            <div
                              key={step}
                              className={`p-2 rounded-lg text-center border text-[11px] font-medium ${
                                completed
                                  ? 'bg-[#F3EEFC] border-[#6C3CCB]/30 text-[#6C3CCB]'
                                  : 'bg-slate-50 border-slate-200 text-slate-400'
                              }`}
                            >
                              {step.replaceAll('_', ' ')}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {activeTab === 'reports' && (
        <div className="space-y-4">
          <div>
            <h1 className="text-2xl font-bold text-[#0F172A]">
              Verified Laboratory Reports
            </h1>
            <p className="text-sm text-slate-600">
              Pathologist-verified reports unlock for viewing and PDF download once Super Admin approves your payment.
            </p>
          </div>

          {reports.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-sm text-slate-600">
              No verified reports are available yet.
            </div>
          ) : (
            <div className="space-y-3">
              {reports.map((r) => {
                const linkedPay = payments.find(
                  (p) => p.bookingId === r.bookingId || p.bookingCode === r.bookingCode
                );
                const linkedBooking = bookings.find((b) => b.id === r.bookingId);
                const paymentApproved =
                  Boolean(r.fileId) &&
                  (linkedPay
                    ? linkedPay.status === 'VERIFIED'
                    : linkedBooking?.paymentStatus === 'VERIFIED');

                return (
                  <div
                    key={r.id}
                    className="bg-white rounded-2xl border border-slate-200 p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div>
                      <div className="text-xs font-mono text-[#6C3CCB]">
                        {r.reportNumber} · {r.reportDate} ·{' '}
                        {paymentApproved ? 'Unlocked' : 'Awaiting Super Admin Payment Approval'}
                      </div>
                      <h2 className="text-base font-bold text-[#0F172A] mt-0.5">
                        {r.testSummary}
                      </h2>
                      <div className="text-xs text-slate-500 mt-1">
                        Authorized by: {r.digitalSignatureText || r.assignedDoctorName || 'MD Pathologist'}
                      </div>
                    </div>
                    {paymentApproved ? (
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => void handleDownloadReport(r, 'inline')}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          <Printer className="w-3.5 h-3.5" />
                          View / Print
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDownloadReport(r, 'attachment')}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#6C3CCB] hover:bg-[#5428AE] text-white text-xs font-semibold"
                        >
                          <Download className="w-3.5 h-3.5" />
                          Download PDF
                        </button>
                      </div>
                    ) : (
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <span className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs font-semibold">
                          <Lock className="w-3.5 h-3.5" />
                          {linkedPay?.status === 'UNDER_REVIEW'
                            ? 'Screenshot Under Review'
                            : 'Locked Until Paid & Approved'}
                        </span>
                        {linkedPay &&
                          (linkedPay.status === 'PENDING' || linkedPay.status === 'FAILED') && (
                            <button
                              type="button"
                              onClick={() => {
                                setActiveTab('payments');
                                openPayCheckout(linkedPay);
                              }}
                              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#6C3CCB] hover:bg-[#5428AE] text-white text-xs font-semibold"
                            >
                              <Smartphone className="w-3.5 h-3.5" />
                              Pay &amp; Send Screenshot
                            </button>
                          )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {activeTab === 'payments' && (
        <div className="space-y-5">
          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
            <div className="p-6 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h1 className="text-xl font-bold text-[#0F172A]">
                  PhonePe / QR Payments &amp; Approved PDF Receipts
                </h1>
                <p className="text-xs text-slate-600 mt-1">
                  Pay directly with PhonePe or scan the Lab QR, upload your payment screenshot, and download PDF receipts &amp; reports after Super Admin approval.
                </p>
              </div>
              <button
                type="button"
                onClick={() => void loadData()}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Refresh
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-[#F8F6FC] text-xs text-slate-600">
                  <tr>
                    <th className="px-5 py-3 font-semibold">Invoice</th>
                    <th className="px-5 py-3 font-semibold">Booking ID</th>
                    <th className="px-5 py-3 font-semibold">Method / UTR</th>
                    <th className="px-5 py-3 font-semibold">Amount</th>
                    <th className="px-5 py-3 font-semibold">Approval Status</th>
                    <th className="px-5 py-3 font-semibold text-right">Action / PDF Receipt</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {payments.map((p) => {
                    const booking = bookings.find((b) => b.id === p.bookingId);
                    const isPaid = p.status === 'VERIFIED';
                    const isUnderReview = p.status === 'UNDER_REVIEW';
                    const isPayable =
                      (p.status === 'PENDING' || p.status === 'FAILED') &&
                      booking?.status !== 'CANCELLED';

                    return (
                      <tr key={p.id}>
                        <td className="px-5 py-3.5 font-mono text-xs">{p.invoiceNumber}</td>
                        <td className="px-5 py-3.5 font-mono text-xs">{p.bookingCode}</td>
                        <td className="px-5 py-3.5 text-xs">
                          <div className="font-medium text-[#0F172A]">{p.method}</div>
                          {p.transactionRef && (
                            <div className="font-mono text-[11px] text-slate-500">
                              UTR: {p.transactionRef}
                            </div>
                          )}
                        </td>
                        <td className="px-5 py-3.5 font-semibold tabular-nums">
                          ₹{p.amount.toLocaleString('en-IN')}
                        </td>
                        <td className="px-5 py-3.5 text-xs font-semibold">
                          {isPaid ? (
                            <span className="text-emerald-700">
                              SUPER ADMIN APPROVED · PAID
                            </span>
                          ) : isUnderReview ? (
                            <span className="text-amber-700">
                              SCREENSHOT SENT · PENDING APPROVAL
                            </span>
                          ) : p.status === 'FAILED' ? (
                            <span className="text-rose-700">
                              PROOF REJECTED · RE-SUBMIT
                            </span>
                          ) : p.status === 'REFUNDED' ? (
                            <span className="text-slate-500">REFUNDED</span>
                          ) : (
                            <span className="text-amber-700">PENDING · RECEIPT LOCKED</span>
                          )}
                        </td>
                        <td className="px-5 py-3.5 text-right">
                          {isPaid ? (
                            <div className="inline-flex items-center justify-end gap-2">
                              {p.screenshotFileId && (
                                <button
                                  type="button"
                                  onClick={() => void handleViewProof(p)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                                >
                                  <ImageIcon className="w-3.5 h-3.5" />
                                  Proof
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => void handleReceiptPdf(p, 'open')}
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#6C3CCB] hover:bg-[#5428AE] text-white text-xs font-semibold whitespace-nowrap"
                              >
                                <Eye className="w-3.5 h-3.5" />
                                Open PDF Receipt
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleReceiptPdf(p, 'download')}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                              >
                                <Download className="w-3.5 h-3.5" />
                                Download
                              </button>
                            </div>
                          ) : isUnderReview ? (
                            <div className="inline-flex items-center justify-end gap-2">
                              <span className="inline-flex items-center gap-1 text-xs text-amber-700 font-medium">
                                <Lock className="w-3.5 h-3.5" />
                                Locked
                              </span>
                              {p.screenshotFileId && (
                                <button
                                  type="button"
                                  onClick={() => void handleViewProof(p)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                                >
                                  <ImageIcon className="w-3.5 h-3.5" />
                                  My Screenshot
                                </button>
                              )}
                            </div>
                          ) : isPayable ? (
                            <div className="inline-flex items-center justify-end gap-3">
                              <span className="inline-flex items-center gap-1 text-xs text-slate-400">
                                <Lock className="w-3.5 h-3.5" />
                                Locked
                              </span>
                              <button
                                type="button"
                                onClick={() => openPayCheckout(p)}
                                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#06B6D4] hover:bg-[#0891B2] text-white text-xs font-semibold whitespace-nowrap"
                              >
                                <Smartphone className="w-3.5 h-3.5" />
                                {p.status === 'FAILED'
                                  ? 'Re-pay & Send Screenshot'
                                  : 'Pay Now (PhonePe / QR)'}
                              </button>
                            </div>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-xs text-slate-400">
                              <Lock className="w-3.5 h-3.5" />
                              Receipt Unavailable
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                  {payments.length === 0 && (
                    <tr>
                      <td colSpan={6} className="px-5 py-8 text-center text-slate-500">
                        No payment transactions recorded yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {payingPayment && (
            <form
              onSubmit={handleConfirmPayment}
              className="bg-white rounded-2xl border-2 border-[#6C3CCB] p-6 space-y-5 max-w-3xl"
            >
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-xs font-mono text-[#6C3CCB]">
                    {payingPayment.invoiceNumber} · {payingPayment.bookingCode}
                  </p>
                  <h2 className="text-lg font-bold text-[#0F172A] mt-0.5">
                    Pay via PhonePe / Lab QR &amp; Upload Screenshot
                  </h2>
                  <p className="text-xs text-slate-600 mt-1">
                    Step 1: Tap Pay Directly in PhonePe (or scan Lab QR). Step 2: Upload your payment screenshot below for Super Admin approval.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setPayingPayment(null)}
                  className="p-1.5 rounded-lg border border-slate-200 text-slate-500 hover:text-[#0F172A]"
                  aria-label="Close payment form"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-center p-4 rounded-xl bg-[#F8F6FC] border border-slate-200">
                <div className="md:col-span-5 flex flex-col items-center justify-center bg-white rounded-xl border border-slate-200 p-4 text-center">
                  {paymentConfig.paymentQrUrl ? (
                    <img
                      src={paymentConfig.paymentQrUrl}
                      alt="Lab Payment QR Code"
                      referrerPolicy="no-referrer"
                      className="w-44 h-44 object-contain rounded-lg border border-slate-100"
                    />
                  ) : (
                    <div className="w-44 h-44 rounded-lg border border-dashed border-slate-300 bg-slate-50 flex flex-col items-center justify-center p-4 text-slate-500">
                      <QrCode className="w-10 h-10 text-[#6C3CCB] mb-2" />
                      <span className="text-xs font-medium">
                        Use PhonePe button or UPI ID to pay ₹{payingPayment.amount.toLocaleString('en-IN')}
                      </span>
                    </div>
                  )}
                  <div className="mt-2.5 text-[11px] font-semibold text-slate-700">
                    {paymentConfig.paymentMerchantName}
                  </div>
                </div>

                <div className="md:col-span-7 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200">
                    <div>
                      <div className="text-xs text-slate-500">Patient</div>
                      <div className="text-sm font-semibold text-[#0F172A]">
                        {payingPayment.patientName}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-xs text-slate-500">Payable Amount</div>
                      <div className="text-xl font-bold text-[#6C3CCB] tabular-nums">
                        ₹{payingPayment.amount.toLocaleString('en-IN')}
                      </div>
                    </div>
                  </div>

                  <div>
                    <div className="text-xs text-slate-500 mb-1">Centre UPI ID</div>
                    <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-white border border-slate-200">
                      <span className="text-xs font-mono font-semibold text-[#0F172A] truncate">
                        {paymentConfig.upiId}
                      </span>
                      <button
                        type="button"
                        onClick={() => void handleCopyUpi()}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[#6C3CCB] shrink-0"
                      >
                        {copiedUpi ? (
                          <>
                            <Check className="w-3.5 h-3.5" />
                            Copied
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" />
                            Copy
                          </>
                        )}
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2.5 pt-1">
                    <a
                      href={buildPhonePePayUrl({
                        upiId: paymentConfig.upiId,
                        merchantName: paymentConfig.paymentMerchantName,
                        amount: payingPayment.amount,
                        bookingCode: payingPayment.bookingCode,
                        invoiceNumber: payingPayment.invoiceNumber,
                      })}
                      className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#5F259F] hover:bg-[#4B1D7E] text-white text-xs font-semibold flex-1 min-w-[180px]"
                    >
                      <Smartphone className="w-4 h-4" />
                      Open PhonePe App &amp; Pay ₹{payingPayment.amount.toLocaleString('en-IN')}
                    </a>
                    <a
                      href={buildGenericUpiPayUrl({
                        upiId: paymentConfig.upiId,
                        merchantName: paymentConfig.paymentMerchantName,
                        amount: payingPayment.amount,
                        bookingCode: payingPayment.bookingCode,
                        invoiceNumber: payingPayment.invoiceNumber,
                      })}
                      className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-[#0F172A] text-xs font-semibold"
                    >
                      <QrCode className="w-3.5 h-3.5 text-[#06B6D4]" />
                      Other UPI App
                    </a>
                  </div>
                  <p className="text-[11px] text-slate-500">
                    On mobile, tapping PhonePe launches the PhonePe app with the lab UPI ID and exact ₹{payingPayment.amount} pre-filled. On desktop, scan the QR code above.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Payment Method Used *
                  </label>
                  <select
                    value={payMethod}
                    onChange={(e) => setPayMethod(e.target.value as 'UPI' | 'ONLINE')}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm bg-white"
                  >
                    {paymentConfig.enableUpiPayment && (
                      <option value="UPI">PhonePe / UPI QR</option>
                    )}
                    {paymentConfig.enableOnlineGateway && (
                      <option value="ONLINE">Online Transfer / Netbanking</option>
                    )}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    PhonePe / UPI Transaction UTR No. *
                  </label>
                  <input
                    type="text"
                    required
                    minLength={6}
                    value={payRef}
                    onChange={(e) => setPayRef(e.target.value)}
                    placeholder="e.g. T261204182940 / UTR429812"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Upload Payment Screenshot (PNG / JPG / WEBP, max 5MB) *
                </label>
                <div className="flex flex-wrap items-center gap-4 p-3.5 rounded-xl border border-dashed border-slate-300 bg-slate-50/70">
                  <label className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white border border-slate-300 text-xs font-semibold text-[#0F172A] cursor-pointer hover:bg-slate-50">
                    <Upload className="w-3.5 h-3.5 text-[#6C3CCB]" />
                    {screenshotFile ? 'Change Screenshot' : 'Choose Screenshot Image'}
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      className="hidden"
                      onChange={(e) => handleSelectScreenshot(e.target.files?.[0] || null)}
                    />
                  </label>
                  {screenshotFile ? (
                    <span className="text-xs font-medium text-emerald-700 truncate max-w-xs">
                      Selected: {screenshotFile.name}
                    </span>
                  ) : (
                    <span className="text-xs text-slate-500">
                      Attach screenshot from PhonePe / UPI after paying
                    </span>
                  )}
                </div>
                {screenshotPreviewUrl && (
                  <div className="mt-3 flex items-center gap-3">
                    <img
                      src={screenshotPreviewUrl}
                      alt="Selected payment screenshot preview"
                      className="w-24 h-24 object-cover rounded-xl border border-slate-200 bg-white"
                    />
                    <span className="text-xs text-slate-600">
                      Screenshot ready to send to Super Admin for verification.
                    </span>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <span className="inline-flex items-center gap-1.5 text-xs text-slate-600">
                  <ShieldCheck className="w-4 h-4 text-[#06B6D4]" />
                  PDF receipt &amp; diagnostic reports unlock after Super Admin approves your screenshot.
                </span>
                <button
                  type="submit"
                  disabled={payingSubmitting || !screenshotFile}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#6C3CCB] hover:bg-[#5428AE] text-white text-sm font-semibold disabled:opacity-60"
                >
                  <CreditCard className="w-4 h-4" />
                  {payingSubmitting ? 'Uploading Proof...' : 'Send Screenshot for Approval'}
                </button>
              </div>
            </form>
          )}
        </div>
      )}

      {activeTab === 'family' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleAddFamilyMember}
            className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-6 space-y-4"
          >
            <h2 className="text-lg font-bold text-[#0F172A]">
              Add Authorized Family Member
            </h2>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Full Name *
              </label>
              <input
                type="text"
                required
                value={famName}
                onChange={(e) => setFamName(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
              />
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Relation
                </label>
                <input
                  type="text"
                  required
                  value={famRelation}
                  onChange={(e) => setFamRelation(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Age
                </label>
                <input
                  type="number"
                  required
                  min={0}
                  max={125}
                  value={famAge}
                  onChange={(e) => setFamAge(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Gender
                </label>
                <select
                  value={famGender}
                  onChange={(e) =>
                    setFamGender(e.target.value as 'Male' | 'Female' | 'Other')
                  }
                  className="w-full px-2.5 py-2.5 rounded-xl border border-slate-200 text-sm bg-white"
                >
                  <option value="Female">Female</option>
                  <option value="Male">Male</option>
                  <option value="Other">Other</option>
                </select>
              </div>
            </div>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#6C3CCB] text-white text-sm font-semibold"
            >
              <Plus className="w-4 h-4" />
              Save Family Member
            </button>
          </form>

          <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-6">
            <h2 className="text-lg font-bold text-[#0F172A] mb-4">
              Saved Family Profiles
            </h2>
            {family.length === 0 ? (
              <p className="text-sm text-slate-500">
                No family members added yet.
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {family.map((m) => (
                  <div
                    key={m.id}
                    className="py-3 flex items-center justify-between gap-4"
                  >
                    <div>
                      <div className="font-semibold text-[#0F172A] text-sm">
                        {m.fullName}
                      </div>
                      <div className="text-xs text-slate-500">
                        {m.relation} · {m.age} yrs · {m.gender}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleRemoveFamily(m.id)}
                      className="p-2 text-slate-400 hover:text-rose-600"
                      aria-label={`Remove ${m.fullName}`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {activeTab === 'notifications' && (
        <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-3">
          <h1 className="text-xl font-bold text-[#0F172A] mb-2">
            Notifications &amp; Booking Alerts
          </h1>
          {notifications.length === 0 ? (
            <p className="text-sm text-slate-500">No notifications yet.</p>
          ) : (
            notifications.map((n) => (
              <div
                key={n.id}
                className={`p-4 rounded-xl border flex items-start justify-between gap-4 ${
                  n.read ? 'bg-white border-slate-200' : 'bg-[#F8F6FC] border-[#6C3CCB]/30'
                }`}
              >
                <div>
                  <div className="text-sm font-semibold text-[#0F172A]">{n.title}</div>
                  <div className="text-xs text-slate-600 mt-1">{n.message}</div>
                  <div className="text-[11px] text-slate-400 mt-1">
                    {n.channel} · {n.createdAt.slice(0, 16).replace('T', ' ')}
                  </div>
                </div>
                {!n.read && (
                  <button
                    type="button"
                    onClick={() => void handleMarkRead(n.id)}
                    className="text-xs font-semibold text-[#6C3CCB] shrink-0"
                  >
                    Mark Read
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {activeTab === 'profile' && (
        <form
          onSubmit={handleSaveProfile}
          className="max-w-lg bg-white rounded-2xl border border-slate-200 p-6 space-y-4"
        >
          <h1 className="text-xl font-bold text-[#0F172A]">Personal Profile</h1>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Verified Mobile Number
            </label>
            <input
              type="text"
              disabled
              value={user?.phone || user?.loginId || ''}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm text-slate-500 font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Full Name
            </label>
            <input
              type="text"
              required
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Email Address (for report alerts)
            </label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="patient@example.com"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
            />
          </div>
          <button
            type="submit"
            className="px-5 py-2.5 rounded-xl bg-[#6C3CCB] text-white text-sm font-semibold"
          >
            Save Profile
          </button>
        </form>
      )}
      {receiptViewer && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 w-full max-w-4xl h-[85vh] flex flex-col overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-4">
              <div>
                <div className="text-xs font-mono text-[#6C3CCB]">
                  {receiptViewer.invoiceNumber} · {receiptViewer.bookingCode}
                </div>
                <div className="text-sm font-bold text-[#0F172A]">
                  Verified Payment Receipt (PDF)
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <a
                  href={receiptViewer.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-[#0F172A] hover:bg-slate-50"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  New Tab
                </a>
                <a
                  href={receiptViewer.url}
                  download={`${receiptViewer.invoiceNumber}.pdf`}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#6C3CCB] text-white text-xs font-semibold hover:bg-[#5428AE]"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download PDF
                </a>
                <button
                  type="button"
                  onClick={() => {
                    URL.revokeObjectURL(receiptViewer.url);
                    setReceiptViewer(null);
                  }}
                  className="p-1.5 rounded-lg border border-slate-200 text-slate-500 hover:text-[#0F172A]"
                  aria-label="Close receipt viewer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <iframe
              src={receiptViewer.url}
              title={`Payment Receipt ${receiptViewer.invoiceNumber}`}
              className="w-full flex-1 bg-slate-100"
            />
          </div>
        </div>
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
                  Submitted Payment Screenshot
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
