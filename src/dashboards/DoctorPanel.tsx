import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Eye, RefreshCw, XCircle } from 'lucide-react';
import { DashboardShell, type NavTab } from './DashboardShell';
import { useAuth } from '../context/AuthContext';
import {
  fetchPortalData,
  getSignedReportUrl,
  verifyReportApi,
} from '../services/apiService';
import type { Booking, Report } from '../types/diagnostic';

interface DoctorPanelProps {
  onExitPortal: () => void;
}

const DOCTOR_TABS: NavTab[] = [
  { id: 'pending', label: 'Pending Verification' },
  { id: 'history', label: 'Verification History' },
  { id: 'patients', label: 'Authorized Patient Tests' },
];

export function DoctorPanel({ onExitPortal }: DoctorPanelProps) {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState('pending');
  const [reports, setReports] = useState<Report[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [notesDraft, setNotesDraft] = useState<Record<string, string>>({});
  const [sigDraft, setSigDraft] = useState<Record<string, string>>({});
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    try {
      const data = await fetchPortalData();
      setReports(data.reports || []);
      setBookings(data.bookings || []);
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Unable to load reports.');
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  async function handleInspectPdf(report: Report) {
    try {
      const { downloadUrl } = await getSignedReportUrl(
        report.fileId,
        report.reportNumber
      );
      setPreviewUrl(`${downloadUrl}&mode=inline`);
    } catch (err) {
      setFeedback(
        err instanceof Error ? err.message : 'Unable to preview PDF report.'
      );
    }
  }

  async function handleDecision(report: Report, decision: 'APPROVED' | 'REJECTED') {
    const signature =
      (sigDraft[report.id] || '').trim() ||
      `${user?.displayName || 'Pathologist'} · Authorized Pathologist Verification`;
    const notes =
      (notesDraft[report.id] || '').trim() ||
      (decision === 'APPROVED'
        ? 'Verified against clinical analyzer logs.'
        : 'Returned for specimen re-verification.');

    try {
      await verifyReportApi(report.id, {
        status: decision,
        verificationNotes: notes,
        digitalSignatureText: decision === 'APPROVED' ? signature : '',
      });
      setFeedback(`Report ${report.reportNumber} marked ${decision}.`);
      await loadData();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Verification update failed.');
    }
  }

  const pendingReports = reports.filter(
    (r) => r.status === 'UPLOADED' || r.status === 'PENDING_VERIFICATION'
  );
  const reviewedReports = reports.filter(
    (r) => r.status === 'APPROVED' || r.status === 'REJECTED'
  );

  return (
    <DashboardShell
      portalTitle="Doctor / Pathologist Portal"
      tabs={DOCTOR_TABS}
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

      {previewUrl && (
        <div className="mb-6 bg-white rounded-2xl border border-slate-200 overflow-hidden">
          <div className="px-5 py-3 border-b border-slate-200 flex items-center justify-between">
            <span className="text-sm font-semibold text-[#0F172A]">
              Secure Report PDF Viewer (Signed Time-Limited Access)
            </span>
            <button
              type="button"
              onClick={() => setPreviewUrl(null)}
              className="text-xs font-medium text-slate-600 hover:text-slate-900"
            >
              Close Viewer
            </button>
          </div>
          <iframe
            src={previewUrl}
            title="Report PDF Review"
            className="w-full h-[460px] bg-slate-100"
          />
        </div>
      )}

      {activeTab === 'pending' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-2xl font-bold text-[#0F172A]">
                Reports Awaiting Pathologist Verification
              </h1>
              <p className="text-sm text-slate-600">
                Review uploaded PDF documents, record clinical verification notes, and apply authorized sign-off before patient release.
              </p>
            </div>
            <button
              type="button"
              onClick={() => void loadData()}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Refresh
            </button>
          </div>

          {pendingReports.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-sm text-slate-600">
              All uploaded laboratory reports have been reviewed.
            </div>
          ) : (
            pendingReports.map((r) => (
              <div
                key={r.id}
                className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-mono text-[#6C3CCB]">
                      {r.reportNumber} · Booking {r.bookingCode} · {r.reportDate}
                    </div>
                    <h2 className="text-lg font-bold text-[#0F172A] mt-0.5">
                      {r.patientName} — {r.testSummary}
                    </h2>
                    <div className="text-xs text-slate-500 mt-0.5">
                      File: {r.fileName} ({Math.round(r.fileSize / 1024)} KB)
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleInspectPdf(r)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-[#0F172A] hover:bg-slate-50 shrink-0"
                  >
                    <Eye className="w-4 h-4 text-[#6C3CCB]" />
                    Inspect PDF
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <input
                    type="text"
                    value={notesDraft[r.id] || ''}
                    onChange={(e) =>
                      setNotesDraft((prev) => ({ ...prev, [r.id]: e.target.value }))
                    }
                    placeholder="Verification remarks (optional)"
                    className="px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
                  />
                  <input
                    type="text"
                    value={sigDraft[r.id] || ''}
                    onChange={(e) =>
                      setSigDraft((prev) => ({ ...prev, [r.id]: e.target.value }))
                    }
                    placeholder={`Authorized Digital Signature (default: ${user?.displayName || 'Pathologist'})`}
                    className="px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => void handleDecision(r, 'APPROVED')}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    Approve &amp; Release to Patient
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDecision(r, 'REJECTED')}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold"
                  >
                    <XCircle className="w-4 h-4" />
                    Reject / Request Re-Test
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {activeTab === 'history' && (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
          <div className="p-6 border-b border-slate-200">
            <h1 className="text-xl font-bold text-[#0F172A]">
              Report Verification History
            </h1>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#F8F6FC] text-xs text-slate-600">
                <tr>
                  <th className="px-5 py-3 font-semibold">Report No.</th>
                  <th className="px-5 py-3 font-semibold">Patient</th>
                  <th className="px-5 py-3 font-semibold">Tests</th>
                  <th className="px-5 py-3 font-semibold">Status</th>
                  <th className="px-5 py-3 font-semibold">Authorized Signature</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {reviewedReports.map((r) => (
                  <tr key={r.id}>
                    <td className="px-5 py-3 font-mono text-xs">{r.reportNumber}</td>
                    <td className="px-5 py-3 font-medium text-[#0F172A]">{r.patientName}</td>
                    <td className="px-5 py-3 text-slate-600">{r.testSummary}</td>
                    <td className="px-5 py-3 font-medium">{r.status}</td>
                    <td className="px-5 py-3 text-xs text-slate-600">
                      {r.digitalSignatureText || r.verificationNotes || '—'}
                    </td>
                  </tr>
                ))}
                {reviewedReports.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-5 py-8 text-center text-slate-500">
                      No reviewed reports recorded yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === 'patients' && (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
          <div className="p-6 border-b border-slate-200">
            <h1 className="text-xl font-bold text-[#0F172A]">
              Authorized Patient Investigations
            </h1>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#F8F6FC] text-xs text-slate-600">
                <tr>
                  <th className="px-5 py-3 font-semibold">Booking ID</th>
                  <th className="px-5 py-3 font-semibold">Patient</th>
                  <th className="px-5 py-3 font-semibold">Investigations</th>
                  <th className="px-5 py-3 font-semibold">Sample Barcode</th>
                  <th className="px-5 py-3 font-semibold">Workflow Stage</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {bookings.map((b) => (
                  <tr key={b.id}>
                    <td className="px-5 py-3 font-mono text-xs">{b.bookingCode}</td>
                    <td className="px-5 py-3">
                      <div className="font-medium text-[#0F172A]">{b.patientName}</div>
                      <div className="text-xs text-slate-500">
                        {b.age}y · {b.gender}
                      </div>
                    </td>
                    <td className="px-5 py-3 text-slate-600">{b.itemsSummary}</td>
                    <td className="px-5 py-3 font-mono text-xs">
                      {b.sampleBarcode || 'Pending'}
                    </td>
                    <td className="px-5 py-3 text-xs font-medium">
                      {b.status.replaceAll('_', ' ')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </DashboardShell>
  );
}
