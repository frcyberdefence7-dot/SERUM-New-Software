import { useState } from 'react';
import {
  CheckCircle2,
  Clock,
  FileText,
  Lock,
  Mail,
  MapPin,
  Phone,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import { SafeImage } from '../../components/SafeImage';
import { useAuth } from '../../context/AuthContext';
import type {
  Branch,
  Doctor,
  PublicPage,
  SiteContent,
} from '../../types/diagnostic';

interface InfoPagesProps {
  page:
    | 'about'
    | 'home-collection'
    | 'reports'
    | 'doctors'
    | 'laboratory'
    | 'gallery'
    | 'contact'
    | 'privacy'
    | 'terms'
    | 'auth';
  siteContent: SiteContent;
  branches: Branch[];
  doctors: Doctor[];
  onNavigate: (page: PublicPage) => void;
  onOpenPatientPortal: () => void;
}

export function InfoPages({
  page,
  siteContent,
  branches,
  doctors,
  onNavigate,
  onOpenPatientPortal,
}: InfoPagesProps) {
  const { user } = useAuth();
  const [contactSubmitted, setContactSubmitted] = useState(false);
  const [contactName, setContactName] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [contactMsg, setContactMsg] = useState('');

  if (page === 'about') {
    return (
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-12 space-y-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
          <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-8">
            <p className="text-sm font-medium text-[#6C3CCB]">About LIFE CARE</p>
            <h1 className="text-3xl font-bold text-[#0F172A] tracking-tight mt-1 mb-4">
              {siteContent.aboutTitle ||
                'Clinical Precision, Digital Traceability, and Patient-First Care'}
            </h1>
            <p className="text-sm text-slate-600 leading-relaxed mb-4">
              {siteContent.aboutBody1 ||
                'LIFE CARE DIAGNOSTIC CENTRE operates an integrated network of pathology laboratories and sample collection centres built around end-to-end specimen traceability and pathologist-governed reporting.'}
            </p>
            <p className="text-sm text-slate-600 leading-relaxed">
              {siteContent.aboutBody2 ||
                'Every sample collected at home or at our diagnostic wings receives a unique barcoded tracking chain, ensuring transparent progression from sample receipt through analytical processing and MD pathologist sign-off.'}
            </p>
          </div>
          <div className="lg:col-span-5 rounded-2xl overflow-hidden border border-slate-200 bg-white">
            <SafeImage
              src={
                siteContent.receptionImageUrl ||
                '/src/assets/images/lab_reception_facility_1796391505441.jpg'
              }
              alt="LIFE CARE reception lounge"
              className="w-full h-64 lg:h-full object-cover"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {branches
            .filter((b) => b.active)
            .map((b) => (
              <div key={b.id} className="bg-white rounded-2xl border border-slate-200 p-6">
                <div className="text-xs font-mono text-slate-500">{b.code}</div>
                <h2 className="text-lg font-bold text-[#0F172A] mt-1">{b.name}</h2>
                <p className="text-sm text-slate-600 mt-2">{b.address}</p>
                <p className="text-sm text-slate-700 mt-3 tabular-nums">{b.phone}</p>
              </div>
            ))}
        </div>
      </div>
    );
  }

  if (page === 'home-collection') {
    return (
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
          <div className="lg:col-span-6 rounded-2xl overflow-hidden border border-slate-200 bg-white">
            <SafeImage
              src={
                siteContent.homeCollectionImageUrl ||
                '/src/assets/images/home_sample_collection_1796391504088.jpg'
              }
              alt="Home blood sample collection phlebotomist"
              className="w-full h-80 lg:h-full object-cover"
            />
          </div>
          <div className="lg:col-span-6 bg-white rounded-2xl border border-slate-200 p-8 flex flex-col justify-between">
            <div>
              <p className="text-sm font-medium text-[#0891B2]">Doorstep Phlebotomy</p>
              <h1 className="text-3xl font-bold text-[#0F172A] tracking-tight mt-1 mb-4">
                {siteContent.homeCollectionTitle || 'Hygienic Home Sample Collection'}
              </h1>
              <p className="text-sm text-slate-600 leading-relaxed mb-6">
                {siteContent.homeCollectionSubtitle ||
                  'Schedule trained phlebotomists to collect blood and urine samples from the comfort of your home or office starting at 6:30 AM.'}
              </p>
              <div className="space-y-4 text-sm text-slate-700">
                <div>
                  <span className="font-semibold text-[#0F172A]">01. Sterile Single-Use Kits: </span>
                  Sealed vacutainers and sterile lancets opened in front of the patient.
                </div>
                <div>
                  <span className="font-semibold text-[#0F172A]">02. Cold-Chain Specimen Boxes: </span>
                  Insulated specimen transport maintaining sample integrity back to the central lab.
                </div>
                <div>
                  <span className="font-semibold text-[#0F172A]">03. Live Barcode Tracking: </span>
                  Track status updates in your Patient Portal from pickup to report approval.
                </div>
              </div>
            </div>
            <div className="mt-8">
              <button
                type="button"
                onClick={() => onNavigate('booking')}
                className="px-5 py-3 rounded-xl bg-[#6C3CCB] hover:bg-[#5428AE] text-white text-sm font-semibold"
              >
                Book Home Collection Now
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (page === 'reports') {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-14">
        <div className="bg-white rounded-2xl border border-slate-200 p-8">
          <div className="w-11 h-11 rounded-xl bg-[#F8F6FC] text-[#6C3CCB] flex items-center justify-center mb-4">
            <Lock className="w-5 h-5" />
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#0F172A] tracking-tight">
            Find &amp; Download Verified Diagnostic Reports
          </h1>
          <p className="text-sm text-slate-600 leading-relaxed mt-3 mb-6">
            For patient privacy, LIFE CARE DIAGNOSTIC CENTRE never exposes diagnostic PDFs on public URLs. Verified reports are accessible exclusively after verifying your registered Mobile Number via OTP in the Patient Portal.
          </p>

          <div className="p-5 rounded-xl bg-[#F8F6FC] border border-slate-200 space-y-2 text-sm text-slate-700 mb-6">
            <div className="flex items-center gap-2 font-semibold text-[#0F172A]">
              <ShieldCheck className="w-4 h-4 text-[#6C3CCB]" />
              <span>Report Release Controls</span>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              Only reports approved and digitally signed by an authorized pathologist appear in your Patient Portal. Every report view and download is recorded in the security audit trail.
            </p>
          </div>

          <button
            type="button"
            onClick={onOpenPatientPortal}
            className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-[#6C3CCB] hover:bg-[#5428AE] text-white text-sm font-semibold"
          >
            {user?.role === 'PATIENT' ? (
              <>
                <FileText className="w-4 h-4" />
                Open My Reports in Patient Portal
              </>
            ) : (
              <>
                <Smartphone className="w-4 h-4" />
                Open Patient Portal (Mobile OTP)
              </>
            )}
          </button>
        </div>
      </div>
    );
  }

  if (page === 'doctors') {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12">
        <div className="mb-8">
          <p className="text-sm font-medium text-[#6C3CCB]">Clinical Oversight</p>
          <h1 className="text-3xl font-bold text-[#0F172A] tracking-tight mt-1">
            Our Pathologists &amp; Medical Specialists
          </h1>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {doctors
            .filter((d) => d.active)
            .map((doc) => (
              <div
                key={doc.id}
                className="bg-white rounded-2xl border border-slate-200 overflow-hidden flex flex-col"
              >
                <div className="h-72 bg-[#F8F6FC] border-b border-slate-200">
                  <SafeImage
                    src={doc.photoUrl}
                    alt={doc.name}
                    className="w-full h-full object-cover object-top"
                    fallbackTitle={doc.name}
                  />
                </div>
                <div className="p-6 space-y-2">
                  <div className="text-xs font-medium text-[#6C3CCB]">
                    {doc.specialization}
                  </div>
                  <h2 className="text-lg font-bold text-[#0F172A]">{doc.name}</h2>
                  <div className="text-xs text-slate-500">
                    {doc.qualification} · Reg. {doc.registrationNumber}
                  </div>
                  <p className="text-sm text-slate-600 leading-relaxed pt-2">
                    {doc.bio}
                  </p>
                </div>
              </div>
            ))}
        </div>
      </div>
    );
  }

  if (page === 'laboratory' || page === 'gallery') {
    const galleryItems =
      siteContent.galleryItems && siteContent.galleryItems.length > 0
        ? siteContent.galleryItems
        : [
            {
              id: 'gal-1',
              imageUrl: '/src/assets/images/hero_diagnostic_lab_1796391502762.jpg',
              title: 'Automated Biochemistry & Immunoassay Bay',
              desc: 'Dedicated analyzers for metabolic, thyroid, hepatic, and renal testing.',
            },
            {
              id: 'gal-2',
              imageUrl: '/src/assets/images/lab_microscopy_suite_1796391503340.jpg',
              title: 'Hematology & Clinical Microscopy Suite',
              desc: 'High-resolution peripheral blood smear review and digital slide verification.',
            },
            {
              id: 'gal-3',
              imageUrl: '/src/assets/images/lab_reception_facility_1796391505441.jpg',
              title: 'Patient Reception & Walk-In Lounge',
              desc: 'Calm, hygienic waiting and phlebotomy bays for walk-in appointments.',
            },
            {
              id: 'gal-4',
              imageUrl: '/src/assets/images/home_sample_collection_1796391504088.jpg',
              title: 'Insulated Doorstep Sample Transit',
              desc: 'Cold-chain field transport kits supporting morning home collection routes.',
            },
          ];

    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12">
        <div className="mb-8">
          <p className="text-sm font-medium text-[#0891B2]">
            {page === 'laboratory' ? 'Laboratory Infrastructure' : 'Facility Gallery'}
          </p>
          <h1 className="text-3xl font-bold text-[#0F172A] tracking-tight mt-1">
            {page === 'laboratory'
              ? 'Our Laboratory & Clinical Departments'
              : `${siteContent.labName || 'LIFE CARE'} Facility Gallery`}
          </h1>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {galleryItems.map((item) => (
            <div
              key={item.id || item.title}
              className="bg-white rounded-2xl border border-slate-200 overflow-hidden"
            >
              <div className="h-64">
                <SafeImage
                  src={item.imageUrl}
                  alt={item.title}
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="p-6">
                <h2 className="text-lg font-bold text-[#0F172A]">{item.title}</h2>
                <p className="text-sm text-slate-600 mt-1.5">{item.desc}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (page === 'contact') {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12">
        <div className="mb-8">
          <p className="text-sm font-medium text-[#6C3CCB]">Get in Touch</p>
          <h1 className="text-3xl font-bold text-[#0F172A] tracking-tight mt-1">
            Contact Us &amp; Branch Directory
          </h1>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-6 bg-white rounded-2xl border border-slate-200 p-8">
            <h2 className="text-xl font-bold text-[#0F172A] mb-4">
              Send an Inquiry
            </h2>
            {contactSubmitted ? (
              <div className="p-6 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 space-y-2">
                <div className="flex items-center gap-2 font-semibold">
                  <CheckCircle2 className="w-5 h-5" />
                  <span>Inquiry Recorded</span>
                </div>
                <p className="text-sm">
                  Thank you, {contactName}. Our front-desk team can also be reached directly on{' '}
                  {siteContent.emergencyHelpline}.
                </p>
              </div>
            ) : (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  setContactSubmitted(true);
                }}
                className="space-y-4"
              >
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Full Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={contactName}
                    onChange={(e) => setContactName(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Phone Number *
                  </label>
                  <input
                    type="tel"
                    required
                    value={contactPhone}
                    onChange={(e) => setContactPhone(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Message *
                  </label>
                  <textarea
                    required
                    rows={4}
                    value={contactMsg}
                    onChange={(e) => setContactMsg(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
                  />
                </div>
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-xl bg-[#6C3CCB] hover:bg-[#5428AE] text-white text-sm font-semibold"
                >
                  Submit Inquiry
                </button>
              </form>
            )}
          </div>

          <div className="lg:col-span-6 space-y-4">
            <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-2">
              <div className="text-sm font-semibold text-[#0F172A] flex items-center gap-2">
                <Phone className="w-4 h-4 text-[#6C3CCB]" />
                <span className="tabular-nums">{siteContent.emergencyHelpline}</span>
              </div>
              <div className="text-sm text-slate-600 flex items-center gap-2">
                <Mail className="w-4 h-4 text-[#06B6D4]" />
                <span>{siteContent.contactEmail}</span>
              </div>
              <div className="text-sm text-slate-600 flex items-center gap-2">
                <Clock className="w-4 h-4 text-slate-400" />
                <span>{siteContent.operatingHours}</span>
              </div>
            </div>

            {branches
              .filter((b) => b.active)
              .map((b) => (
                <div key={b.id} className="bg-white rounded-2xl border border-slate-200 p-6">
                  <div className="text-xs font-mono text-slate-500">{b.code}</div>
                  <h3 className="text-base font-bold text-[#0F172A] mt-1">{b.name}</h3>
                  <p className="text-sm text-slate-600 flex items-start gap-2 mt-2">
                    <MapPin className="w-4 h-4 text-[#6C3CCB] shrink-0 mt-0.5" />
                    <span>{b.address}</span>
                  </p>
                </div>
              ))}
          </div>
        </div>
      </div>
    );
  }

  if (page === 'privacy') {
    return (
      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-12">
        <div className="bg-white rounded-2xl border border-slate-200 p-8 space-y-5">
          <h1 className="text-3xl font-bold text-[#0F172A] tracking-tight">
            Privacy Policy &amp; Patient Data Governance
          </h1>
          <p className="text-sm text-slate-600 leading-relaxed">
            {siteContent.privacyText ||
              'LIFE CARE DIAGNOSTIC CENTRE processes patient demographic details, appointment records, and diagnostic laboratory reports solely for delivering clinical diagnostic services, sample collection, billing, and authorized report retrieval.'}
          </p>
          <h2 className="text-lg font-bold text-[#0F172A]">
            01. Access Control &amp; Private Storage
          </h2>
          <p className="text-sm text-slate-600 leading-relaxed">
            Diagnostic PDF reports are stored in private server storage without public URLs and are accessed only through time-limited signed tokens after verifying authenticated user ownership and pathologist approval.
          </p>
          <h2 className="text-lg font-bold text-[#0F172A]">
            02. Data Protection Principles
          </h2>
          <p className="text-sm text-slate-600 leading-relaxed">
            Our workflows are designed around role-based least privilege, audit logging of report access, and configurable retention periods aligned with applicable Indian digital personal data protection practices.
          </p>
        </div>
      </div>
    );
  }

  if (page === 'terms') {
    return (
      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-12">
        <div className="bg-white rounded-2xl border border-slate-200 p-8 space-y-5">
          <h1 className="text-3xl font-bold text-[#0F172A] tracking-tight">
            Terms &amp; Conditions
          </h1>
          <p className="text-sm text-slate-600 leading-relaxed">
            {siteContent.termsText ||
              'Appointments booked online are subject to time-slot confirmation and fasting or sample preparation compliance by the patient.'}
          </p>
          <p className="text-sm text-slate-600 leading-relaxed">
            Diagnostic laboratory reports provide analytical observations intended for review by a licensed treating physician and must not be interpreted independently as a substitute for clinical consultation.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-xl mx-auto px-4 sm:px-6 py-16">
      <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center space-y-4">
        <h1 className="text-2xl font-bold text-[#0F172A] tracking-tight">
          Patient Portal Access (Mobile OTP)
        </h1>
        <p className="text-sm text-slate-600 leading-relaxed">
          Patients sign in with their mobile number and 6-digit OTP. Staff, Doctors, Admins, and Super Admins sign in using the dedicated portal links in the page footer.
        </p>
        <button
          type="button"
          onClick={onOpenPatientPortal}
          className="w-full py-3 rounded-xl bg-[#6C3CCB] hover:bg-[#5428AE] text-white text-sm font-semibold"
        >
          Open Patient Portal
        </button>
      </div>
    </div>
  );
}
