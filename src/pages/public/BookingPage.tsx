import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  Home,
  Plus,
  QrCode,
  Smartphone,
  Trash2,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import {
  createBookingApi,
  fetchPortalData,
  fetchPublicCatalog,
  requestPatientOtp,
  type PublicPaymentConfig,
} from '../../services/apiService';
import { buildPhonePePayUrl } from '../../utils/paymentLinks';
import {
  TIME_SLOTS,
  type Branch,
  type DiagnosticTest,
  type FamilyMember,
  type HealthPackage,
  type PaymentMethod,
  type PublicPage,
} from '../../types/diagnostic';

export interface SelectedBookingItem {
  kind: 'TEST' | 'PACKAGE';
  id: string;
  code: string;
  name: string;
  price: number;
}

interface BookingPageProps {
  tests: DiagnosticTest[];
  packages: HealthPackage[];
  branches: Branch[];
  cartItems: SelectedBookingItem[];
  onUpdateCart: (items: SelectedBookingItem[]) => void;
  onNavigate: (page: PublicPage) => void;
  onOpenPatientPortal: () => void;
}

export function BookingPage({
  tests,
  packages,
  branches,
  cartItems,
  onUpdateCart,
  onNavigate,
  onOpenPatientPortal,
}: BookingPageProps) {
  const { user, loginPatientWithOtp } = useAuth();
  const [familyMembers, setFamilyMembers] = useState<FamilyMember[]>([]);

  const todayStr = new Date().toISOString().slice(0, 10);
  const [fullName, setFullName] = useState('');
  const [mobile, setMobile] = useState('');
  const [email, setEmail] = useState('');
  const [age, setAge] = useState('32');
  const [gender, setGender] = useState<'Male' | 'Female' | 'Other'>('Female');
  const [branchId, setBranchId] = useState(branches[0]?.id || 'branch-indiranagar');
  const [collectionType, setCollectionType] = useState<'HOME_COLLECTION' | 'LAB_VISIT'>(
    'HOME_COLLECTION'
  );
  const [address, setAddress] = useState('');
  const [bookingDate, setBookingDate] = useState(todayStr);
  const [timeSlot, setTimeSlot] = useState<string>(TIME_SLOTS[0]);
  const [notes, setNotes] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('UPI');
  const [transactionRef, setTransactionRef] = useState('');
  const [catalogPickerId, setCatalogPickerId] = useState('');

  // Inline Mobile OTP state for patient sign-in
  const [otpRequested, setOtpRequested] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [otpNotice, setOtpNotice] = useState<string | null>(null);
  const [previewOtp, setPreviewOtp] = useState<string | null>(null);
  const [otpLoading, setOtpLoading] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [paymentConfig, setPaymentConfig] = useState<PublicPaymentConfig>({
    upiId: 'lifecare.diagnostics@upi',
    paymentMerchantName: 'LIFE CARE DIAGNOSTIC CENTRE',
    paymentQrUrl: '',
    enableUpiPayment: true,
    enableOnlineGateway: true,
  });
  const [confirmedBooking, setConfirmedBooking] = useState<{
    bookingCode: string;
    invoiceNumber: string;
    totalAmount: number;
  } | null>(null);

  useEffect(() => {
    void fetchPublicCatalog()
      .then((cat) => {
        if (cat.paymentConfig) setPaymentConfig(cat.paymentConfig);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (user?.role === 'PATIENT') {
      if (!fullName && user.displayName && !user.displayName.startsWith('Patient (')) {
        setFullName(user.displayName);
      }
      if (!email && user.email) {
        setEmail(user.email);
      }
      if (!mobile && user.phone) {
        setMobile(user.phone);
      }
      void fetchPortalData()
        .then((data) => {
          setFamilyMembers(data.familyMembers || []);
          if (data.paymentConfig) setPaymentConfig(data.paymentConfig);
        })
        .catch(() => {});
    }
  }, [user, fullName, email, mobile]);

  const totalAmount = useMemo(
    () => cartItems.reduce((sum, item) => sum + item.price, 0),
    [cartItems]
  );

  const canSubmitBooking =
    user &&
    (user.role === 'PATIENT' ||
      user.role === 'STAFF' ||
      user.role === 'ADMIN' ||
      user.role === 'SUPER_ADMIN');

  async function handleSendOtp() {
    setErrorMsg(null);
    if (mobile.replace(/\D/g, '').length < 10) {
      setErrorMsg('Enter your 10-digit mobile number first to receive a verification OTP.');
      return;
    }
    setOtpLoading(true);
    try {
      const res = await requestPatientOtp(mobile);
      setOtpRequested(true);
      if (res.channel === 'PREVIEW_VERIFICATION' && res.previewOtp) {
        setPreviewOtp(res.previewOtp);
        setOtpNotice(
          `SMS gateway is not configured in preview mode. Use verification OTP ${res.previewOtp} for ${res.maskedPhone}.`
        );
      } else {
        setPreviewOtp(null);
        setOtpNotice(`Sent 6-digit OTP via SMS to ${res.maskedPhone}.`);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to send OTP.');
    } finally {
      setOtpLoading(false);
    }
  }

  async function handleVerifyOtp() {
    setErrorMsg(null);
    setOtpLoading(true);
    try {
      await loginPatientWithOtp(mobile, otpCode.trim(), fullName.trim() || undefined);
      setOtpRequested(false);
      setOtpCode('');
      setPreviewOtp(null);
      setOtpNotice(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'OTP verification failed.');
    } finally {
      setOtpLoading(false);
    }
  }

  function addCatalogItem() {
    if (!catalogPickerId) return;
    const test = tests.find((t) => t.id === catalogPickerId);
    if (test) {
      if (!cartItems.some((c) => c.id === test.id)) {
        onUpdateCart([
          ...cartItems,
          {
            kind: 'TEST',
            id: test.id,
            code: test.code,
            name: test.name,
            price: test.price,
          },
        ]);
      }
      setCatalogPickerId('');
      return;
    }
    const pkg = packages.find((p) => p.id === catalogPickerId);
    if (pkg && !cartItems.some((c) => c.id === pkg.id)) {
      onUpdateCart([
        ...cartItems,
        {
          kind: 'PACKAGE',
          id: pkg.id,
          code: pkg.code,
          name: pkg.name,
          price: pkg.discountedPrice,
        },
      ]);
      setCatalogPickerId('');
    }
  }

  function removeCartItem(id: string) {
    onUpdateCart(cartItems.filter((item) => item.id !== id));
  }

  function applyFamilyMember(memberId: string) {
    const m = familyMembers.find((f) => f.id === memberId);
    if (!m) return;
    setFullName(m.fullName);
    setAge(String(m.age));
    setGender(m.gender);
    if (m.phone) setMobile(m.phone);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);

    if (!canSubmitBooking) {
      setErrorMsg('Please verify your mobile number via OTP below before confirming your booking.');
      return;
    }

    if (cartItems.length === 0) {
      setErrorMsg('Please add at least one diagnostic test or health package.');
      return;
    }

    const cleanPhone = mobile.replace(/\s+/g, '');
    if (cleanPhone.length < 10) {
      setErrorMsg('Please enter a valid 10-digit mobile number.');
      return;
    }

    const parsedAge = Number(age);
    if (Number.isNaN(parsedAge) || parsedAge < 0 || parsedAge > 125) {
      setErrorMsg('Please enter a valid patient age.');
      return;
    }

    if (bookingDate < todayStr) {
      setErrorMsg('Please choose today or an upcoming appointment date.');
      return;
    }

    if (collectionType === 'HOME_COLLECTION' && address.trim().length < 8) {
      setErrorMsg('Please provide your complete street address for home sample collection.');
      return;
    }

    setSubmitting(true);
    try {
      const itemsSummary = cartItems.map((c) => `${c.name} (${c.code})`).join(', ');
      const res = await createBookingApi({
        patientName: fullName.trim(),
        patientEmail: email.trim(),
        patientPhone: cleanPhone,
        age: parsedAge,
        gender,
        branchId,
        collectionType,
        address: collectionType === 'HOME_COLLECTION' ? address.trim() : 'Lab Walk-in Visit',
        bookingDate,
        timeSlot,
        itemsSummary: itemsSummary.slice(0, 790),
        totalAmount,
        notes: notes.trim(),
        paymentMethod,
        transactionRef: transactionRef.trim(),
      });

      setConfirmedBooking({
        bookingCode: res.booking.bookingCode,
        invoiceNumber: res.payment.invoiceNumber,
        totalAmount: res.booking.totalAmount,
      });
      onUpdateCart([]);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to submit booking. Please retry.'
      );
    } finally {
      setSubmitting(false);
    }
  }

  if (confirmedBooking) {
    return (
      <div className="max-w-2xl mx-auto px-4 sm:px-6 py-16">
        <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center">
          <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto mb-4">
            <CheckCircle2 className="w-6 h-6" />
          </div>
          <h1 className="text-2xl font-bold text-[#0F172A]">
            Appointment Booking Submitted
          </h1>
          <p className="text-sm text-slate-600 mt-2">
            Your diagnostic booking has been recorded and queued for lab confirmation.
          </p>

          <div className="my-6 p-5 rounded-xl bg-[#F8F6FC] border border-slate-200 grid grid-cols-1 sm:grid-cols-3 gap-4 text-left">
            <div>
              <div className="text-xs text-slate-500">Booking ID</div>
              <div className="text-sm font-bold font-mono text-[#6C3CCB] mt-0.5 tabular-nums">
                {confirmedBooking.bookingCode}
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500">Invoice Number</div>
              <div className="text-sm font-bold font-mono text-[#0F172A] mt-0.5 tabular-nums">
                {confirmedBooking.invoiceNumber}
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500">Total Payable</div>
              <div className="text-sm font-bold text-[#0F172A] mt-0.5 tabular-nums">
                ₹{confirmedBooking.totalAmount.toLocaleString('en-IN')}
              </div>
            </div>
          </div>

          <div className="mb-6 p-4 rounded-xl border border-slate-200 bg-white flex flex-col sm:flex-row items-center justify-center gap-5 text-left">
            {paymentConfig.paymentQrUrl ? (
              <img
                src={paymentConfig.paymentQrUrl}
                alt="Centre UPI QR"
                referrerPolicy="no-referrer"
                className="w-28 h-28 object-contain rounded-xl border border-slate-200 p-1 shrink-0"
              />
            ) : (
              <div className="w-28 h-28 rounded-xl border border-dashed border-slate-300 flex flex-col items-center justify-center text-slate-400 shrink-0">
                <QrCode className="w-7 h-7 text-[#6C3CCB]" />
                <span className="text-[10px] mt-1">UPI ID Ready</span>
              </div>
            )}
            <div className="space-y-2">
              <div className="text-xs font-semibold text-[#0F172A]">
                Pay via PhonePe &amp; Upload Screenshot in Patient Portal
              </div>
              <div className="text-xs font-mono text-slate-600">
                UPI ID: {paymentConfig.upiId}
              </div>
              <a
                href={buildPhonePePayUrl({
                  upiId: paymentConfig.upiId,
                  merchantName: paymentConfig.paymentMerchantName,
                  amount: confirmedBooking.totalAmount,
                  bookingCode: confirmedBooking.bookingCode,
                  invoiceNumber: confirmedBooking.invoiceNumber,
                })}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#5F259F] hover:bg-[#4B1D7E] text-white text-xs font-semibold"
              >
                <Smartphone className="w-3.5 h-3.5" />
                Open PhonePe &amp; Pay ₹{confirmedBooking.totalAmount.toLocaleString('en-IN')}
              </a>
            </div>
          </div>

          <div className="flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={onOpenPatientPortal}
              className="px-5 py-2.5 rounded-xl bg-[#6C3CCB] hover:bg-[#5428AE] text-white text-sm font-semibold"
            >
              Upload Payment Screenshot &amp; Track Status
            </button>
            <button
              type="button"
              onClick={() => {
                setConfirmedBooking(null);
                onNavigate('tests');
              }}
              className="px-5 py-2.5 rounded-xl border border-slate-200 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Book Another Test
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12">
      <div className="mb-8">
        <p className="text-sm font-medium text-[#6C3CCB]">Online Scheduling</p>
        <h1 className="text-3xl font-bold text-[#0F172A] tracking-tight mt-1">
          Book Diagnostic Tests &amp; Home Sample Collection
        </h1>
      </div>

      {!canSubmitBooking && (
        <div className="mb-8 bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-[#0F172A] flex items-center gap-2">
                <Smartphone className="w-4 h-4 text-[#6C3CCB]" />
                Verify Mobile Number via OTP to Link Your Patient Record
              </h2>
              <p className="text-sm text-slate-600 mt-1">
                Patient verification ensures only you and authorized pathologists can view your sample tracking and verified PDF reports.
              </p>
            </div>
            {!otpRequested && (
              <button
                type="button"
                disabled={otpLoading}
                onClick={() => void handleSendOtp()}
                className="px-5 py-2.5 rounded-xl bg-[#6C3CCB] hover:bg-[#5428AE] text-white text-sm font-semibold whitespace-nowrap shrink-0 disabled:opacity-60"
              >
                {otpLoading ? 'Sending OTP...' : 'Send Mobile OTP'}
              </button>
            )}
          </div>

          {!otpRequested && (
            <div className="max-w-xs">
              <input
                type="tel"
                value={mobile}
                onChange={(e) => setMobile(e.target.value)}
                placeholder="Enter 10-digit mobile number"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
              />
            </div>
          )}

          {otpRequested && (
            <div className="space-y-3 pt-2 border-t border-slate-100">
              {otpNotice && (
                <div className="p-3 rounded-xl bg-[#ECFEFF] border border-[#06B6D4]/30 text-xs text-[#0E7490]">
                  {otpNotice}
                  {previewOtp && (
                    <button
                      type="button"
                      onClick={() => setOtpCode(previewOtp)}
                      className="ml-2 font-semibold underline text-[#6C3CCB]"
                    >
                      Auto-fill ({previewOtp})
                    </button>
                  )}
                </div>
              )}
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  maxLength={6}
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ''))}
                  placeholder="6-digit OTP"
                  className="px-3.5 py-2 rounded-xl border border-slate-200 text-sm font-mono tracking-widest w-40"
                />
                <button
                  type="button"
                  disabled={otpLoading || otpCode.length !== 6}
                  onClick={() => void handleVerifyOtp()}
                  className="px-4 py-2 rounded-xl bg-[#6C3CCB] hover:bg-[#5428AE] text-white text-xs font-semibold disabled:opacity-50"
                >
                  {otpLoading ? 'Verifying...' : 'Verify OTP'}
                </button>
                <button
                  type="button"
                  onClick={() => setOtpRequested(false)}
                  className="text-xs text-slate-500 px-2"
                >
                  Change Mobile
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-8 bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 space-y-6"
        >
          {errorMsg && (
            <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-sm flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {familyMembers.length > 0 && (
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                Quick-Fill Authorized Family Member
              </label>
              <select
                onChange={(e) => applyFamilyMember(e.target.value)}
                defaultValue=""
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm bg-white"
              >
                <option value="">Select a saved family member (optional)</option>
                {familyMembers.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.fullName} ({m.relation} · {m.age} yrs)
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Patient Full Name *
              </label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="e.g., Priya Sharma"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-[#6C3CCB]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Mobile Number *
              </label>
              <input
                type="tel"
                required
                value={mobile}
                onChange={(e) => setMobile(e.target.value)}
                placeholder="+91 98765 43210"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-[#6C3CCB]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Email Address
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="patient@example.com"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-[#6C3CCB]"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Age *
                </label>
                <input
                  type="number"
                  required
                  min={0}
                  max={125}
                  value={age}
                  onChange={(e) => setAge(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-[#6C3CCB]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Gender *
                </label>
                <select
                  value={gender}
                  onChange={(e) =>
                    setGender(e.target.value as 'Male' | 'Female' | 'Other')
                  }
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:border-[#6C3CCB]"
                >
                  <option value="Female">Female</option>
                  <option value="Male">Male</option>
                  <option value="Other">Other</option>
                </select>
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-2">
              Sample Collection Mode *
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setCollectionType('HOME_COLLECTION')}
                className={`p-4 rounded-xl border text-left flex items-start gap-3 transition-colors ${
                  collectionType === 'HOME_COLLECTION'
                    ? 'border-[#6C3CCB] bg-[#F8F6FC]'
                    : 'border-slate-200 hover:border-slate-300'
                }`}
              >
                <Home className="w-5 h-5 text-[#6C3CCB] shrink-0 mt-0.5" />
                <div>
                  <div className="text-sm font-semibold text-[#0F172A]">
                    Home Sample Collection
                  </div>
                  <div className="text-xs text-slate-600 mt-0.5">
                    Certified phlebotomist visits your doorstep.
                  </div>
                </div>
              </button>
              <button
                type="button"
                onClick={() => setCollectionType('LAB_VISIT')}
                className={`p-4 rounded-xl border text-left flex items-start gap-3 transition-colors ${
                  collectionType === 'LAB_VISIT'
                    ? 'border-[#6C3CCB] bg-[#F8F6FC]'
                    : 'border-slate-200 hover:border-slate-300'
                }`}
              >
                <Building2 className="w-5 h-5 text-[#06B6D4] shrink-0 mt-0.5" />
                <div>
                  <div className="text-sm font-semibold text-[#0F172A]">
                    Walk-In Lab Visit
                  </div>
                  <div className="text-xs text-slate-600 mt-0.5">
                    Priority sample draw at selected LIFE CARE branch.
                  </div>
                </div>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Diagnostic Centre Branch *
              </label>
              <select
                value={branchId}
                onChange={(e) => setBranchId(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm bg-white"
              >
                {branches
                  .filter((b) => b.active)
                  .map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Appointment Date *
              </label>
              <input
                type="date"
                required
                min={todayStr}
                value={bookingDate}
                onChange={(e) => setBookingDate(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Preferred Time Slot *
              </label>
              <select
                value={timeSlot}
                onChange={(e) => setTimeSlot(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm bg-white"
              >
                {TIME_SLOTS.map((slot) => (
                  <option key={slot} value={slot}>
                    {slot}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {collectionType === 'HOME_COLLECTION' && (
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Full Home Collection Address &amp; Landmark *
              </label>
              <textarea
                required
                rows={2}
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Flat/House No., Street, Area, Landmark, Pincode"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-[#6C3CCB]"
              />
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Payment Preference *
              </label>
              <select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm bg-white"
              >
                <option value="UPI">UPI Payment (Verify at Billing)</option>
                <option value="CASH">Cash at Sample Collection / Desk</option>
                <option value="ONLINE">Online Reference Submission</option>
              </select>
            </div>
            {paymentMethod !== 'CASH' && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  UPI / Transaction Reference (Optional)
                </label>
                <input
                  type="text"
                  value={transactionRef}
                  onChange={(e) => setTransactionRef(e.target.value)}
                  placeholder="e.g., UTR / Reference ID"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
                />
              </div>
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Clinical / Fasting Notes (Optional)
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g., Morning fasting slot preferred, elderly patient"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-3.5 rounded-xl bg-[#6C3CCB] hover:bg-[#5428AE] disabled:opacity-60 text-white text-sm font-semibold transition-colors"
          >
            {submitting
              ? 'Confirming Appointment...'
              : `Confirm Booking · ₹${totalAmount.toLocaleString('en-IN')}`}
          </button>
        </form>

        <aside className="lg:col-span-4 space-y-5">
          <div className="bg-white rounded-2xl border border-slate-200 p-6">
            <h2 className="text-lg font-bold text-[#0F172A] mb-4">
              Selected Tests &amp; Packages
            </h2>

            <div className="flex items-center gap-2 mb-4">
              <select
                value={catalogPickerId}
                onChange={(e) => setCatalogPickerId(e.target.value)}
                aria-label="Add test or package"
                className="flex-1 min-w-0 px-3 py-2 rounded-lg border border-slate-200 text-xs bg-white"
              >
                <option value="">+ Add test or package...</option>
                <optgroup label="Health Packages">
                  {packages
                    .filter((p) => p.active)
                    .map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} — ₹{p.discountedPrice}
                      </option>
                    ))}
                </optgroup>
                <optgroup label="Diagnostic Tests">
                  {tests
                    .filter((t) => t.active)
                    .map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name} — ₹{t.price}
                      </option>
                    ))}
                </optgroup>
              </select>
              <button
                type="button"
                onClick={addCatalogItem}
                className="p-2 rounded-lg bg-[#6C3CCB] text-white hover:bg-[#5428AE] shrink-0"
                aria-label="Add selected item"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>

            {cartItems.length === 0 ? (
              <div className="p-5 rounded-xl bg-[#F8F6FC] border border-slate-200 text-center text-sm text-slate-600">
                No tests selected yet. Add from the dropdown above or{' '}
                <button
                  type="button"
                  onClick={() => onNavigate('tests')}
                  className="text-[#6C3CCB] font-semibold underline"
                >
                  browse catalog
                </button>
                .
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {cartItems.map((item) => (
                  <div
                    key={item.id}
                    className="py-3 flex items-start justify-between gap-3"
                  >
                    <div>
                      <div className="text-xs font-mono text-slate-500">
                        {item.code}
                      </div>
                      <div className="text-sm font-medium text-[#0F172A]">
                        {item.name}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-sm font-semibold text-[#0F172A] tabular-nums">
                        ₹{item.price.toLocaleString('en-IN')}
                      </span>
                      <button
                        type="button"
                        onClick={() => removeCartItem(item.id)}
                        className="p-1 text-slate-400 hover:text-rose-600"
                        aria-label={`Remove ${item.name}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="mt-4 pt-4 border-t border-slate-200 flex items-center justify-between">
              <span className="text-sm font-semibold text-slate-700">
                Estimated Total
              </span>
              <span className="text-xl font-bold text-[#0F172A] tabular-nums">
                ₹{totalAmount.toLocaleString('en-IN')}
              </span>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
