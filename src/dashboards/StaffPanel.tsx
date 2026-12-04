import { useCallback, useEffect, useMemo, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { DashboardShell, type NavTab } from './DashboardShell';
import {
  createBookingApi,
  fetchPortalData,
  updateBookingApi,
} from '../services/apiService';
import {
  TIME_SLOTS,
  type Booking,
  type BookingStatus,
  type Branch,
  type DiagnosticTest,
} from '../types/diagnostic';

interface StaffPanelProps {
  tests: DiagnosticTest[];
  branches: Branch[];
  onExitPortal: () => void;
}

const STAFF_TABS: NavTab[] = [
  { id: 'assigned', label: 'Assigned Samples' },
  { id: 'walkin', label: 'Register Walk-In Patient' },
];

const STAFF_STATUS_STEPS: BookingStatus[] = [
  'CONFIRMED',
  'SAMPLE_COLLECTION',
  'SAMPLE_RECEIVED',
  'PROCESSING',
];

export function StaffPanel({ tests, branches, onExitPortal }: StaffPanelProps) {
  const [activeTab, setActiveTab] = useState('assigned');
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [barcodeDrafts, setBarcodeDrafts] = useState<Record<string, string>>({});
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [feedback, setFeedback] = useState<string | null>(null);

  // Walk-in registration form state
  const [patientName, setPatientName] = useState('');
  const [patientPhone, setPatientPhone] = useState('');
  const [age, setAge] = useState('30');
  const [gender, setGender] = useState<'Male' | 'Female' | 'Other'>('Male');
  const [selectedTestId, setSelectedTestId] = useState(tests[0]?.id || '');
  const [branchId, setBranchId] = useState(branches[0]?.id || 'branch-indiranagar');

  const loadData = useCallback(async () => {
    try {
      const data = await fetchPortalData();
      setBookings(data.bookings || []);
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Unable to load sample queue.');
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const visibleBookings = useMemo(() => {
    return bookings.filter((b) => {
      if (statusFilter !== 'ALL' && b.status !== statusFilter) return false;
      return true;
    });
  }, [bookings, statusFilter]);

  async function handleUpdateSample(booking: Booking, nextStatus: BookingStatus) {
    const barcode = (barcodeDrafts[booking.id] ?? booking.sampleBarcode ?? '').trim();
    if (
      (nextStatus === 'SAMPLE_COLLECTION' || nextStatus === 'SAMPLE_RECEIVED') &&
      !barcode
    ) {
      setFeedback(`Enter a Sample Barcode ID before moving ${booking.bookingCode} to ${nextStatus}.`);
      return;
    }

    try {
      await updateBookingApi(booking.id, {
        status: nextStatus,
        sampleBarcode: barcode || booking.sampleBarcode || undefined,
      });
      setFeedback(`Updated ${booking.bookingCode} to ${nextStatus.replaceAll('_', ' ')}.`);
      await loadData();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Could not update sample status.');
    }
  }

  async function handleRegisterWalkIn(e: React.FormEvent) {
    e.preventDefault();
    const test = tests.find((t) => t.id === selectedTestId) || tests[0];
    if (!test) return;

    try {
      const res = await createBookingApi({
        patientName: patientName.trim(),
        patientPhone: patientPhone.trim(),
        age: Number(age) || 30,
        gender,
        branchId: branchId || branches[0]?.id || 'branch-indiranagar',
        collectionType: 'LAB_VISIT',
        address: 'Lab Walk-In Desk',
        bookingDate: new Date().toISOString().slice(0, 10),
        timeSlot: TIME_SLOTS[0],
        itemsSummary: `${test.name} (${test.code})`,
        totalAmount: test.price,
        notes: 'Walk-in sample registration at desk',
        paymentMethod: 'CASH',
      });
      setPatientName('');
      setPatientPhone('');
      setFeedback(
        `Registered walk-in booking ${res.booking.bookingCode} with barcode ${res.booking.sampleBarcode || 'assigned'}.`
      );
      setActiveTab('assigned');
      await loadData();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Walk-in registration failed.');
    }
  }

  return (
    <DashboardShell
      portalTitle="Staff & Sample Desk"
      tabs={STAFF_TABS}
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
            className="text-xs text-slate-500 hover:text-slate-800 shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {activeTab === 'assigned' && (
        <div className="space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h1 className="text-2xl font-bold text-[#0F172A]">
                Sample Collection &amp; Lab Processing Queue
              </h1>
              <p className="text-sm text-slate-600">
                Assign sample barcode IDs and update collection or processing status. Billing and administrative controls remain restricted.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void loadData()}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Refresh
              </button>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-sm"
              >
                <option value="ALL">All Active Stages</option>
                <option value="BOOKED">Booked</option>
                <option value="CONFIRMED">Confirmed</option>
                <option value="SAMPLE_COLLECTION">Sample Collection</option>
                <option value="SAMPLE_RECEIVED">Sample Received</option>
                <option value="PROCESSING">Processing</option>
              </select>
            </div>
          </div>

          {visibleBookings.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-sm text-slate-600">
              No bookings in the sample collection queue matching this filter.
            </div>
          ) : (
            <div className="space-y-4">
              {visibleBookings.map((b) => (
                <div
                  key={b.id}
                  className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                >
                  <div className="space-y-1">
                    <div className="text-xs font-mono text-[#6C3CCB] flex items-center gap-2">
                      <span>{b.bookingCode}</span>
                      <span aria-hidden="true">·</span>
                      <span>{b.collectionType.replace('_', ' ')}</span>
                      <span aria-hidden="true">·</span>
                      <span>{b.status.replaceAll('_', ' ')}</span>
                    </div>
                    <div className="text-base font-bold text-[#0F172A]">
                      {b.patientName} ({b.age}y, {b.gender}) · {b.patientPhone}
                    </div>
                    <div className="text-sm text-slate-600">{b.itemsSummary}</div>
                    <div className="text-xs text-slate-500">
                      {b.bookingDate} · {b.timeSlot} · {b.address}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <input
                      type="text"
                      value={barcodeDrafts[b.id] ?? b.sampleBarcode ?? ''}
                      onChange={(e) =>
                        setBarcodeDrafts((prev) => ({ ...prev, [b.id]: e.target.value }))
                      }
                      placeholder="Sample Barcode ID"
                      className="px-3 py-2 rounded-lg border border-slate-200 text-xs font-mono w-36"
                    />
                    {STAFF_STATUS_STEPS.map((step) => (
                      <button
                        key={step}
                        type="button"
                        disabled={b.status === 'COMPLETED' || b.status === 'CANCELLED'}
                        onClick={() => void handleUpdateSample(b, step)}
                        className={`px-3 py-2 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                          b.status === step
                            ? 'bg-[#6C3CCB] text-white'
                            : 'border border-slate-200 text-slate-700 hover:bg-slate-50 disabled:opacity-40'
                        }`}
                      >
                        {step.replaceAll('_', ' ')}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {activeTab === 'walkin' && (
        <form
          onSubmit={handleRegisterWalkIn}
          className="max-w-2xl bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 space-y-5"
        >
          <div>
            <h1 className="text-xl font-bold text-[#0F172A]">
              Walk-In Patient &amp; Sample Registration
            </h1>
            <p className="text-sm text-slate-600 mt-1">
              Register walk-in patients for immediate sample draw. Financial verification remains restricted to Admin billing.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Patient Name *
              </label>
              <input
                type="text"
                required
                value={patientName}
                onChange={(e) => setPatientName(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Mobile Number *
              </label>
              <input
                type="tel"
                required
                value={patientPhone}
                onChange={(e) => setPatientPhone(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
              />
            </div>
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
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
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
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm bg-white"
              >
                <option value="Male">Male</option>
                <option value="Female">Female</option>
                <option value="Other">Other</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Diagnostic Test *
              </label>
              <select
                value={selectedTestId}
                onChange={(e) => setSelectedTestId(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm bg-white"
              >
                {tests
                  .filter((t) => t.active)
                  .map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name} ({t.code})
                    </option>
                  ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Branch *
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
          </div>

          <button
            type="submit"
            className="px-5 py-3 rounded-xl bg-[#6C3CCB] hover:bg-[#5428AE] text-white text-sm font-semibold"
          >
            Register &amp; Generate Sample Barcode
          </button>
        </form>
      )}
    </DashboardShell>
  );
}
