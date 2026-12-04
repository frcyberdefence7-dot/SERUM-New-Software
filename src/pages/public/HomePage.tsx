import { useState } from 'react';
import {
  ArrowRight,
  CalendarCheck,
  Clock,
  FileText,
  Home,
  MapPin,
  Phone,
  Search,
  ShieldCheck,
} from 'lucide-react';
import { SafeImage } from '../../components/SafeImage';
import type {
  Branch,
  DiagnosticTest,
  Doctor,
  HealthPackage,
  PublicPage,
  SiteContent,
} from '../../types/diagnostic';

interface HomePageProps {
  siteContent: SiteContent;
  tests: DiagnosticTest[];
  packages: HealthPackage[];
  doctors: Doctor[];
  branches: Branch[];
  onNavigate: (page: PublicPage) => void;
  onSearchTests: (term: string) => void;
  onSelectTestDetails: (test: DiagnosticTest) => void;
  onAddTestToBooking: (test: DiagnosticTest) => void;
  onAddPackageToBooking: (pkg: HealthPackage) => void;
  onEnterPortal: () => void;
}

const PATIENT_REVIEWS = [
  {
    name: 'Ananya Deshpande',
    context: 'Indiranagar · Executive Full Body Checkup',
    statement:
      'Booked a 7:00 AM home collection slot online. The phlebotomist arrived on time with sealed barcoded vials, and my verified PDF report was available in the patient portal the same evening.',
  },
  {
    name: 'Rajeshwari Iyer',
    context: 'Koramangala · Senior Citizen Care',
    statement:
      'Managing appointments for my parents from one account saved us multiple clinic visits. Tracking every step from sample pickup to pathologist sign-off made the process transparent.',
  },
  {
    name: 'Karthik Subramanian',
    context: 'Whitefield · Thyroid & HbA1c Profile',
    statement:
      'Clear fasting instructions before the visit and downloadable tax invoices for reimbursement. The digital report verification details are clearly listed on every PDF.',
  },
];

export function HomePage({
  siteContent,
  tests,
  packages,
  doctors,
  branches,
  onNavigate,
  onSearchTests,
  onSelectTestDetails,
  onAddTestToBooking,
  onAddPackageToBooking,
  onEnterPortal,
}: HomePageProps) {
  const [heroSearch, setHeroSearch] = useState('');

  const activeTests = tests.filter((t) => t.active).slice(0, 6);
  const activePackages = packages.filter((p) => p.active).slice(0, 3);
  const activeDoctors = doctors.filter((d) => d.active).slice(0, 3);
  const activeBranches = branches.filter((b) => b.active);

  function handleHeroSearchSubmit(e: React.FormEvent) {
    e.preventDefault();
    onSearchTests(heroSearch);
    onNavigate('tests');
  }

  return (
    <div>
      {/* 1. Hero Split */}
      <section className="bg-white border-b border-slate-200/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12 lg:py-16">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-between py-2">
              <div>
                <p className="text-sm font-medium text-[#6C3CCB] mb-3">
                  {siteContent.labName || 'LIFE CARE DIAGNOSTIC CENTRE'} · {siteContent.operatingHours}
                </p>
                {siteContent.announcement && (
                  <p className="text-xs font-medium text-[#0E7490] bg-[#ECFEFF] border border-[#06B6D4]/25 rounded-lg px-3 py-1.5 inline-block mb-3">
                    {siteContent.announcement}
                  </p>
                )}
                <h1
                  className="font-bold text-[#0F172A] tracking-tight leading-[1.12] text-balance mb-5"
                  style={{ fontSize: 'clamp(2.15rem, 3.6vw, 3.35rem)' }}
                >
                  {siteContent.heroTitle}
                </h1>
                <p className="text-base text-slate-600 leading-relaxed max-w-xl mb-8">
                  {siteContent.heroSubtitle}
                </p>

                <div className="flex flex-wrap items-center gap-3 mb-8">
                  <button
                    type="button"
                    onClick={() => onNavigate('booking')}
                    className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-[#6C3CCB] hover:bg-[#5428AE] text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
                  >
                    <CalendarCheck className="w-4 h-4" />
                    Book a Diagnostic Test
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('home-collection')}
                    className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-[#ECFEFF] hover:bg-[#CFFAFE] text-[#0E7490] border border-[#06B6D4]/30 text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
                  >
                    <Home className="w-4 h-4" />
                    Schedule Home Collection
                  </button>
                  <button
                    type="button"
                    onClick={onEnterPortal}
                    className="inline-flex items-center gap-1.5 px-4 py-3 rounded-xl border border-slate-200 hover:border-slate-300 text-sm font-medium text-slate-700 hover:text-[#0F172A] transition-colors whitespace-nowrap shrink-0"
                  >
                    <span>Patient Portal (Mobile OTP)</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <form
                onSubmit={handleHeroSearchSubmit}
                className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 p-2 rounded-xl bg-[#F8F6FC] border border-slate-200"
              >
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={heroSearch}
                    onChange={(e) => setHeroSearch(e.target.value)}
                    placeholder="Search CBC, HbA1c, Thyroid, Lipid, Vitamin D..."
                    className="w-full pl-9 pr-3 py-2.5 bg-white rounded-lg border border-slate-200 text-sm text-[#0F172A] placeholder:text-slate-400 focus:outline-none focus:border-[#6C3CCB]"
                  />
                </div>
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-lg bg-[#0F172A] hover:bg-slate-800 text-white text-sm font-medium transition-colors whitespace-nowrap shrink-0"
                >
                  Search Tests
                </button>
              </form>
            </div>

            <div className="lg:col-span-6">
              <div className="h-72 sm:h-96 lg:h-full rounded-2xl overflow-hidden border border-slate-200 bg-slate-100">
                <SafeImage
                  src={
                    siteContent.heroImageUrl ||
                    '/src/assets/images/hero_diagnostic_lab_1796391502762.jpg'
                  }
                  alt="LIFE CARE DIAGNOSTIC CENTRE automated clinical laboratory"
                  className="w-full h-full object-cover"
                  fallbackTitle="Automated Pathology & Biochemistry Laboratory"
                />
              </div>
            </div>
          </div>

          {/* 4-Column Operational Highlights Row */}
          <div className="mt-10 pt-8 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            <div>
              <p className="text-xs font-medium text-slate-500">01. Doorstep Pickup</p>
              <p className="text-base font-semibold text-[#0F172A] mt-1">
                6:30 AM Home Collection
              </p>
              <p className="text-sm text-slate-600 mt-1">
                Barcoded vacutainers and temperature-monitored transport boxes.
              </p>
            </div>
            <div>
              <p className="text-xs font-medium text-slate-500">02. Report Governance</p>
              <p className="text-base font-semibold text-[#0F172A] mt-1">
                Pathologist Sign-Off
              </p>
              <p className="text-sm text-slate-600 mt-1">
                Reports are released to patients only after qualified MD verification.
              </p>
            </div>
            <div>
              <p className="text-xs font-medium text-slate-500">03. Live Tracking</p>
              <p className="text-base font-semibold text-[#0F172A] mt-1">
                7-Stage Sample Lifecycle
              </p>
              <p className="text-sm text-slate-600 mt-1">
                Follow every specimen from booking confirmation through completion.
              </p>
            </div>
            <div>
              <p className="text-xs font-medium text-slate-500">04. Private Delivery</p>
              <p className="text-base font-semibold text-[#0F172A] mt-1">
                Signed PDF Downloads
              </p>
              <p className="text-sm text-slate-600 mt-1">
                Time-limited signed download links with patient ownership checks.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Popular Diagnostic Tests */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 py-14">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
          <div>
            <p className="text-sm font-medium text-[#6C3CCB]">Diagnostic Directory</p>
            <h2 className="text-2xl sm:text-3xl font-bold text-[#0F172A] tracking-tight mt-1">
              Popular Laboratory Tests
            </h2>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('tests')}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#6C3CCB] hover:text-[#5428AE] whitespace-nowrap shrink-0"
          >
            <span>Browse All {tests.length} Tests</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {activeTests.map((test) => (
            <div
              key={test.id}
              className="bg-white rounded-2xl border border-slate-200 p-6 flex flex-col justify-between hover:border-[#6C3CCB]/40 transition-colors"
            >
              <div>
                <div className="text-xs text-slate-500 flex items-center gap-2 mb-2">
                  <span className="font-mono">{test.code}</span>
                  <span aria-hidden="true">·</span>
                  <span>{test.category}</span>
                </div>
                <h3 className="text-lg font-semibold text-[#0F172A] mb-2">
                  {test.name}
                </h3>
                <p className="text-sm text-slate-600 leading-relaxed mb-4 line-clamp-2">
                  {test.description}
                </p>
                <div className="text-xs text-slate-500 space-y-1 mb-5">
                  <div>Sample: {test.sampleType}</div>
                  <div>
                    Turnaround: {test.turnaroundTime} ·{' '}
                    {test.fastingRequired ? 'Fasting Required' : 'No Fasting Required'}
                  </div>
                </div>
              </div>

              <div className="pt-4 border-t border-slate-100 flex items-center justify-between gap-3">
                <span className="text-xl font-bold text-[#0F172A] tabular-nums">
                  ₹{test.price.toLocaleString('en-IN')}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onSelectTestDetails(test)}
                    className="px-3 py-2 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                  >
                    Details
                  </button>
                  <button
                    type="button"
                    onClick={() => onAddTestToBooking(test)}
                    className="px-3.5 py-2 rounded-lg bg-[#6C3CCB] hover:bg-[#5428AE] text-white text-xs font-medium transition-colors whitespace-nowrap shrink-0"
                  >
                    Book Test
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 3. Preventive Health Packages */}
      <section className="bg-white border-y border-slate-200/80 py-14">
        <div className="max-w-7xl mx-auto px-4 sm:px-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
            <div>
              <p className="text-sm font-medium text-[#0891B2]">Preventive Screening</p>
              <h2 className="text-2xl sm:text-3xl font-bold text-[#0F172A] tracking-tight mt-1">
                Health Checkup Packages
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('packages')}
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#6C3CCB] hover:text-[#5428AE] whitespace-nowrap shrink-0"
            >
              <span>View All Packages</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {activePackages.map((pkg) => {
              const savings = Math.max(0, pkg.originalPrice - pkg.discountedPrice);
              const pct =
                pkg.originalPrice > 0
                  ? Math.round((savings / pkg.originalPrice) * 100)
                  : 0;
              return (
                <div
                  key={pkg.id}
                  className="rounded-2xl bg-[#F8F6FC] border border-slate-200 p-6 flex flex-col justify-between"
                >
                  <div>
                    <div className="text-xs text-slate-500 flex items-center gap-2 mb-2">
                      <span className="font-mono">{pkg.code}</span>
                      <span aria-hidden="true">·</span>
                      <span>{pkg.testCount || 25}+ Parameters</span>
                      <span aria-hidden="true">·</span>
                      <span className="text-[#0E7490] font-medium">Save {pct}%</span>
                    </div>
                    <h3 className="text-xl font-bold text-[#0F172A] mb-2">
                      {pkg.name}
                    </h3>
                    <p className="text-sm text-slate-600 leading-relaxed mb-4">
                      {pkg.description}
                    </p>
                    <p className="text-xs text-slate-600 leading-relaxed mb-5">
                      <span className="font-semibold text-[#0F172A]">Includes: </span>
                      {pkg.includedTestsSummary}
                    </p>
                  </div>

                  <div className="pt-4 border-t border-slate-200/80 flex items-center justify-between gap-4">
                    <div>
                      <div className="flex items-baseline gap-2">
                        <span className="text-2xl font-bold text-[#0F172A] tabular-nums">
                          ₹{pkg.discountedPrice.toLocaleString('en-IN')}
                        </span>
                        <span className="text-sm text-slate-400 line-through tabular-nums">
                          ₹{pkg.originalPrice.toLocaleString('en-IN')}
                        </span>
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5">
                        Turnaround: {pkg.turnaroundTime}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onAddPackageToBooking(pkg)}
                      className="px-4 py-2.5 rounded-xl bg-[#6C3CCB] hover:bg-[#5428AE] text-white text-sm font-medium transition-colors whitespace-nowrap shrink-0"
                    >
                      Book Package
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 4. Lab Infrastructure & Home Collection */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 py-14">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
          <div className="lg:col-span-5 rounded-2xl overflow-hidden border border-slate-200 bg-white">
            <SafeImage
              src={
                siteContent.homeCollectionImageUrl ||
                '/src/assets/images/home_sample_collection_1796391504088.jpg'
              }
              alt="Certified phlebotomist arriving for home sample collection"
              className="w-full h-72 lg:h-full object-cover"
              fallbackTitle="Home Sample Collection Service"
            />
          </div>
          <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-8 flex flex-col justify-between">
            <div>
              <p className="text-sm font-medium text-[#0891B2]">
                Our Services &amp; Infrastructure
              </p>
              <h2 className="text-2xl sm:text-3xl font-bold text-[#0F172A] tracking-tight mt-1 mb-4">
                Structured Clinical Workflow From Doorstep To Pathologist Desk
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 mt-6">
                <div>
                  <h3 className="text-base font-semibold text-[#0F172A]">
                    01. Hygienic Home Sample Pickup
                  </h3>
                  <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">
                    Single-use sterile needles, barcoded sample tubes linked to your Booking ID, and cold-chain transit containers.
                  </p>
                </div>
                <div>
                  <h3 className="text-base font-semibold text-[#0F172A]">
                    02. Automated Analyzer Integration
                  </h3>
                  <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">
                    Dedicated Hematology, Clinical Biochemistry, Immunoassay, and Microbiology wings at our central lab.
                  </p>
                </div>
                <div>
                  <h3 className="text-base font-semibold text-[#0F172A]">
                    03. Pathologist Verification Gate
                  </h3>
                  <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">
                    Every uploaded report undergoes MD Pathologist review and digital signature authorization before patient release.
                  </p>
                </div>
                <div>
                  <h3 className="text-base font-semibold text-[#0F172A]">
                    04. Encrypted Private Reports
                  </h3>
                  <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">
                    Reports are stored in private server storage and served exclusively via time-limited signed URLs.
                  </p>
                </div>
              </div>
            </div>

            <div className="mt-8 pt-6 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="h-40 rounded-xl overflow-hidden border border-slate-200">
                <SafeImage
                  src={
                    siteContent.microscopyImageUrl ||
                    '/src/assets/images/lab_microscopy_suite_1796391503340.jpg'
                  }
                  alt="Clinical microscopy workstation"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="h-40 rounded-xl overflow-hidden border border-slate-200">
                <SafeImage
                  src={
                    siteContent.receptionImageUrl ||
                    '/src/assets/images/lab_reception_facility_1796391505441.jpg'
                  }
                  alt="Diagnostic centre patient reception lounge"
                  className="w-full h-full object-cover"
                />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 5. Qualified Professionals & Patient Reviews */}
      <section className="bg-white border-y border-slate-200/80 py-14">
        <div className="max-w-7xl mx-auto px-4 sm:px-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
            <div>
              <p className="text-sm font-medium text-[#6C3CCB]">Medical Leadership</p>
              <h2 className="text-2xl sm:text-3xl font-bold text-[#0F172A] tracking-tight mt-1">
                Qualified Pathologists &amp; Specialists
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('doctors')}
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#6C3CCB] hover:text-[#5428AE] whitespace-nowrap shrink-0"
            >
              <span>Meet Medical Team</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-14">
            {activeDoctors.map((doc) => (
              <div
                key={doc.id}
                className="rounded-2xl border border-slate-200 bg-white overflow-hidden flex flex-col"
              >
                <div className="h-64 bg-[#F8F6FC] border-b border-slate-200">
                  <SafeImage
                    src={doc.photoUrl}
                    alt={doc.name}
                    className="w-full h-full object-cover object-top"
                    fallbackTitle={doc.name}
                  />
                </div>
                <div className="p-6 flex-1 flex flex-col justify-between">
                  <div>
                    <p className="text-xs text-[#6C3CCB] font-medium">
                      {doc.specialization}
                    </p>
                    <h3 className="text-lg font-bold text-[#0F172A] mt-1">
                      {doc.name}
                    </h3>
                    <p className="text-xs text-slate-500 mt-1">
                      {doc.qualification} · Reg. {doc.registrationNumber}
                    </p>
                    <p className="text-sm text-slate-600 leading-relaxed mt-3">
                      {doc.bio}
                    </p>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Patient Reviews */}
          <div className="pt-10 border-t border-slate-200">
            <div className="mb-6">
              <p className="text-sm font-medium text-[#0891B2]">Patient Feedback</p>
              <h2 className="text-2xl font-bold text-[#0F172A] tracking-tight mt-1">
                Patient Experiences With LIFE CARE
              </h2>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {(siteContent.testimonials && siteContent.testimonials.length > 0
                ? siteContent.testimonials
                : PATIENT_REVIEWS.map((r, i) => ({ ...r, id: `def-${i}` }))
              ).map((review) => (
                <div
                  key={review.id || review.name}
                  className="rounded-2xl bg-[#F8F6FC] border border-slate-200 p-6 flex flex-col justify-between"
                >
                  <p className="text-sm text-slate-700 leading-relaxed mb-4">
                    &ldquo;{review.statement}&rdquo;
                  </p>
                  <div className="pt-3 border-t border-slate-200/80">
                    <div className="text-sm font-semibold text-[#0F172A]">
                      {review.name}
                    </div>
                    <div className="text-xs text-slate-500">{review.context}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* 6. Contact & Branch Locations */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 py-14">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
          <div>
            <p className="text-sm font-medium text-[#6C3CCB]">Centres &amp; Contact</p>
            <h2 className="text-2xl sm:text-3xl font-bold text-[#0F172A] tracking-tight mt-1">
              Visit Our Diagnostic Centres
            </h2>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('contact')}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#6C3CCB] hover:text-[#5428AE] whitespace-nowrap shrink-0"
          >
            <span>Contact Us</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {activeBranches.map((branch) => (
            <div
              key={branch.id}
              className="bg-white rounded-2xl border border-slate-200 p-6 space-y-3"
            >
              <div className="text-xs font-mono text-slate-500">
                {branch.code} · {branch.city}
              </div>
              <h3 className="text-lg font-bold text-[#0F172A]">{branch.name}</h3>
              <p className="text-sm text-slate-600 flex items-start gap-2">
                <MapPin className="w-4 h-4 text-[#6C3CCB] shrink-0 mt-0.5" />
                <span>{branch.address}</span>
              </p>
              <p className="text-sm text-slate-600 flex items-center gap-2">
                <Phone className="w-4 h-4 text-[#06B6D4] shrink-0" />
                <span className="tabular-nums">{branch.phone}</span>
              </p>
              <p className="text-xs text-slate-500 flex items-center gap-2">
                <Clock className="w-4 h-4 text-slate-400 shrink-0" />
                <span>{branch.hours || siteContent.operatingHours}</span>
              </p>
              <div className="pt-3 flex items-center gap-2 text-xs text-slate-600">
                <ShieldCheck className="w-4 h-4 text-[#6C3CCB]" />
                <span>
                  {branch.homeCollectionAvailable
                    ? 'Home Sample Collection Available'
                    : 'Walk-in Centre Only'}
                </span>
              </div>
            </div>
          ))}
        </div>

        <div className="mt-10 rounded-2xl bg-[#6C3CCB] text-white p-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div>
            <h3 className="text-xl sm:text-2xl font-bold">
              Ready to schedule your blood test or download a verified report?
            </h3>
            <p className="text-sm text-purple-100 mt-1.5">
              Book online in under two minutes or access your family reports securely.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('booking')}
              className="px-5 py-3 rounded-xl bg-white text-[#6C3CCB] font-semibold text-sm hover:bg-purple-50 transition-colors whitespace-nowrap shrink-0"
            >
              Book Diagnostic Test
            </button>
            <button
              type="button"
              onClick={() => onNavigate('reports')}
              className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-[#06B6D4] text-[#0F172A] font-semibold text-sm hover:bg-cyan-300 transition-colors whitespace-nowrap shrink-0"
            >
              <FileText className="w-4 h-4" />
              Find Reports
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
