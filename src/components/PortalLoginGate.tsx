import { useEffect, useState } from 'react';
import { AlertCircle, ArrowLeft, KeyRound, Lock, ShieldCheck, Smartphone } from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import { useAuth } from '../context/AuthContext';
import { getSuperAdminStatus, requestPatientOtp } from '../services/apiService';
import type { UserRole } from '../types/diagnostic';

interface PortalLoginGateProps {
  portalRole: UserRole;
  onBackToWebsite: () => void;
}

const ROLE_META: Record<
  UserRole,
  { title: string; subtitle: string; hint: string }
> = {
  PATIENT: {
    title: 'Patient Portal',
    subtitle: 'Verify your mobile number with a one-time password to view bookings, sample tracking, and verified PDF reports.',
    hint: 'Enter your registered 10-digit mobile number to receive a 6-digit OTP.',
  },
  STAFF: {
    title: 'Staff & Sample Collection Portal',
    subtitle: 'Sign in with the Staff ID and Password issued by your Super Admin.',
    hint: 'Access is granted only to active Staff IDs created by Super Admin.',
  },
  DOCTOR: {
    title: 'Doctor & Pathologist Portal',
    subtitle: 'Sign in with your Pathologist ID and Password to review and approve diagnostic reports.',
    hint: 'Access is granted only to Doctor IDs issued by Super Admin.',
  },
  ADMIN: {
    title: 'Admin Operations Portal',
    subtitle: 'Sign in with your Admin ID and Password to manage bookings, uploads, payments, and test catalog.',
    hint: 'Access is granted only to Admin IDs issued by Super Admin.',
  },
  SUPER_ADMIN: {
    title: 'Super Admin Governance Portal',
    subtitle: 'Full diagnostic centre control, branch management, and Admin/Staff/Doctor credential issuance.',
    hint: 'Sign in with your Super Admin ID and Password.',
  },
};

export function PortalLoginGate({
  portalRole,
  onBackToWebsite,
}: PortalLoginGateProps) {
  const {
    user,
    loginWithPortalCredentials,
    claimSuperAdminAccount,
    loginPatientWithOtp,
    logout,
  } = useAuth();

  // Super Admin bootstrap check
  const [saInitialized, setSaInitialized] = useState<boolean | null>(null);
  const [saSetupId, setSaSetupId] = useState('superadmin');
  const [saSetupName, setSaSetupName] = useState('Super Administrator');
  const [saSetupEmail, setSaSetupEmail] = useState('');
  const [saSetupPassword, setSaSetupPassword] = useState('');

  // ID + Password state
  const [loginId, setLoginId] = useState('');
  const [password, setPassword] = useState('');

  // Patient OTP state
  const [phone, setPhone] = useState('');
  const [patientName, setPatientName] = useState('');
  const [otpRequested, setOtpRequested] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [otpNotice, setOtpNotice] = useState<string | null>(null);
  const [previewOtp, setPreviewOtp] = useState<string | null>(null);

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    setErrorMsg(null);
    setLoginId('');
    setPassword('');
    setOtpRequested(false);
    setOtpCode('');
    setPreviewOtp(null);
    setOtpNotice(null);

    if (portalRole === 'SUPER_ADMIN') {
      void getSuperAdminStatus()
        .then((res) => setSaInitialized(res.initialized))
        .catch(() => setSaInitialized(true));
    }
  }, [portalRole]);

  const meta = ROLE_META[portalRole];

  async function handleSuperAdminSetup(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setLoading(true);
    try {
      await claimSuperAdminAccount({
        loginId: saSetupId.trim(),
        displayName: saSetupName.trim(),
        email: saSetupEmail.trim(),
        password: saSetupPassword,
      });
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to initialize Super Admin.'
      );
    } finally {
      setLoading(false);
    }
  }

  async function handleCredentialLogin(e: React.FormEvent) {
    e.preventDefault();
    if (portalRole === 'PATIENT') return;
    setErrorMsg(null);
    setLoading(true);
    try {
      await loginWithPortalCredentials(loginId.trim(), password, portalRole);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Login failed.');
    } finally {
      setLoading(false);
    }
  }

  async function handleRequestOtp(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setLoading(true);
    try {
      const res = await requestPatientOtp(phone);
      setOtpRequested(true);
      if (res.channel === 'PREVIEW_VERIFICATION' && res.previewOtp) {
        setPreviewOtp(res.previewOtp);
        setOtpNotice(
          `SMS gateway is not configured in preview mode. Use verification OTP ${res.previewOtp} for ${res.maskedPhone} (valid 5 minutes).`
        );
      } else {
        setPreviewOtp(null);
        setOtpNotice(`A 6-digit OTP has been sent via SMS to ${res.maskedPhone}.`);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not send OTP.');
    } finally {
      setLoading(false);
    }
  }

  async function handleVerifyOtp(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setLoading(true);
    try {
      await loginPatientWithOtp(phone, otpCode.trim(), patientName.trim() || undefined);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'OTP verification failed.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#F8F6FC] flex flex-col justify-center items-center px-4 py-12">
      <div className="max-w-md w-full bg-white rounded-2xl border border-slate-200 p-8 shadow-sm">
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-2.5">
            <BrandLogo size={30} />
            <span className="font-bold text-sm text-[#0F172A]">
              LIFE CARE DIAGNOSTIC CENTRE
            </span>
          </div>
          <button
            type="button"
            onClick={onBackToWebsite}
            className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-[#6C3CCB]"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Home
          </button>
        </div>

        <div className="mb-6">
          <h1 className="text-2xl font-bold text-[#0F172A] tracking-tight">
            {meta.title}
          </h1>
          <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">
            {meta.subtitle}
          </p>
        </div>

        {user && user.role !== portalRole && (
          <div className="mb-5 p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 space-y-2">
            <div>
              You are currently signed into the{' '}
              <span className="font-semibold">{user.role}</span> portal ({user.loginId}).
              Sign out or sign in below with {portalRole.replace('_', ' ')} credentials to switch.
            </div>
            <button
              type="button"
              onClick={logout}
              className="font-semibold text-amber-950 underline"
            >
              Sign out current session
            </button>
          </div>
        )}

        {errorMsg && (
          <div className="mb-5 p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        {portalRole === 'PATIENT' ? (
          otpRequested ? (
            <form onSubmit={handleVerifyOtp} className="space-y-4">
              {otpNotice && (
                <div className="p-3.5 rounded-xl bg-[#ECFEFF] border border-[#06B6D4]/30 text-xs text-[#0E7490] leading-relaxed">
                  {otpNotice}
                  {previewOtp && (
                    <button
                      type="button"
                      onClick={() => setOtpCode(previewOtp)}
                      className="block mt-2 font-semibold underline text-[#6C3CCB]"
                    >
                      Auto-fill OTP ({previewOtp})
                    </button>
                  )}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Mobile Number
                </label>
                <input
                  type="tel"
                  disabled
                  value={phone}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm text-slate-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Patient Name (for new registration)
                </label>
                <input
                  type="text"
                  value={patientName}
                  onChange={(e) => setPatientName(e.target.value)}
                  placeholder="Optional for existing patients"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  6-Digit Verification OTP *
                </label>
                <input
                  type="text"
                  required
                  maxLength={6}
                  pattern="\d{6}"
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ''))}
                  placeholder="Enter 6-digit OTP"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-base font-mono tracking-widest text-center focus:outline-none focus:border-[#6C3CCB]"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-3 rounded-xl bg-[#6C3CCB] hover:bg-[#5428AE] text-white text-sm font-semibold disabled:opacity-60"
              >
                {loading ? 'Verifying OTP...' : 'Verify OTP & Open Patient Portal'}
              </button>

              <button
                type="button"
                onClick={() => {
                  setOtpRequested(false);
                  setOtpCode('');
                  setPreviewOtp(null);
                  setOtpNotice(null);
                }}
                className="w-full text-xs text-slate-600 hover:text-[#6C3CCB] font-medium"
              >
                Change Mobile Number
              </button>
            </form>
          ) : (
            <form onSubmit={handleRequestOtp} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Mobile Number *
                </label>
                <div className="relative">
                  <Smartphone className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="Enter 10-digit mobile number"
                    className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-[#6C3CCB]"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-3 rounded-xl bg-[#6C3CCB] hover:bg-[#5428AE] text-white text-sm font-semibold disabled:opacity-60"
              >
                {loading ? 'Generating OTP...' : 'Send Mobile OTP'}
              </button>
              <p className="text-xs text-slate-500 text-center">{meta.hint}</p>
            </form>
          )
        ) : portalRole === 'SUPER_ADMIN' && saInitialized === false ? (
          <form onSubmit={handleSuperAdminSetup} className="space-y-4">
            <div className="p-3.5 rounded-xl bg-[#F8F6FC] border border-[#6C3CCB]/20 text-xs text-slate-700 leading-relaxed">
              <div className="font-semibold text-[#6C3CCB] flex items-center gap-1.5 mb-1">
                <ShieldCheck className="w-4 h-4" />
                First-Run Super Admin Setup
              </div>
              Create your primary Super Admin Login ID and Password. Once claimed, this setup form locks permanently and you can issue Staff, Doctor, and Admin IDs inside the portal.
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Super Admin Login ID *
              </label>
              <input
                type="text"
                required
                minLength={3}
                value={saSetupId}
                onChange={(e) => setSaSetupId(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Full Name *
              </label>
              <input
                type="text"
                required
                value={saSetupName}
                onChange={(e) => setSaSetupName(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Admin Email *
              </label>
              <input
                type="email"
                required
                value={saSetupEmail}
                onChange={(e) => setSaSetupEmail(e.target.value)}
                placeholder="owner@lifecarediagnostics.in"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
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
                value={saSetupPassword}
                onChange={(e) => setSaSetupPassword(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 rounded-xl bg-[#6C3CCB] hover:bg-[#5428AE] text-white text-sm font-semibold disabled:opacity-60"
            >
              {loading ? 'Securing Super Admin...' : 'Claim Super Admin Portal'}
            </button>
          </form>
        ) : (
          <form onSubmit={handleCredentialLogin} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                {portalRole.replace('_', ' ')} Login ID *
              </label>
              <div className="relative">
                <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  required
                  value={loginId}
                  onChange={(e) => setLoginId(e.target.value)}
                  placeholder={
                    portalRole === 'STAFF'
                      ? 'e.g. STF-101'
                      : portalRole === 'DOCTOR'
                      ? 'e.g. DOC-201'
                      : portalRole === 'ADMIN'
                      ? 'e.g. ADM-01'
                      : 'Super Admin ID'
                  }
                  className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-slate-200 text-sm font-mono focus:outline-none focus:border-[#6C3CCB]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Password *
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter issued password"
                  className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-[#6C3CCB]"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 rounded-xl bg-[#6C3CCB] hover:bg-[#5428AE] text-white text-sm font-semibold disabled:opacity-60"
            >
              {loading ? 'Verifying Credentials...' : `Sign In to ${meta.title}`}
            </button>
            <p className="text-xs text-slate-500 text-center">{meta.hint}</p>
          </form>
        )}
      </div>
    </div>
  );
}
