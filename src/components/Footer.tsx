import { BrandLogo } from './BrandLogo';
import type { PublicPage, SiteContent, UserRole } from '../types/diagnostic';

interface FooterProps {
  siteContent: SiteContent;
  onNavigate: (page: PublicPage) => void;
  onOpenPortal: (role: UserRole) => void;
}

export function Footer({ siteContent, onNavigate, onOpenPortal }: FooterProps) {
  return (
    <footer className="bg-[#0F172A] text-slate-300 border-t border-slate-800">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-14 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-10">
        <div className="space-y-4">
          <div className="flex items-center gap-2.5">
            <BrandLogo size={32} />
            <span className="font-bold text-white text-base tracking-tight">
              {siteContent.labName || 'LIFE CARE DIAGNOSTIC CENTRE'}
            </span>
          </div>
          <p className="text-sm text-slate-400 leading-relaxed">
            Pathology laboratory and diagnostic services delivering structured specimen tracking, pathologist-verified PDF reports, and scheduled home sample collection.
          </p>
          <div className="text-xs text-slate-400 space-y-1">
            <div>Helpline: {siteContent.emergencyHelpline}</div>
            <div>Email: {siteContent.contactEmail}</div>
            <div>Hours: {siteContent.operatingHours}</div>
          </div>
        </div>

        <div>
          <h3 className="text-sm font-semibold text-white mb-4">Diagnostic Services</h3>
          <ul className="space-y-2.5 text-sm">
            <li>
              <button type="button" onClick={() => onNavigate('tests')} className="hover:text-[#06B6D4] transition-colors">
                All Diagnostic Tests
              </button>
            </li>
            <li>
              <button type="button" onClick={() => onNavigate('categories')} className="hover:text-[#06B6D4] transition-colors">
                Test Categories
              </button>
            </li>
            <li>
              <button type="button" onClick={() => onNavigate('packages')} className="hover:text-[#06B6D4] transition-colors">
                Health Packages
              </button>
            </li>
            <li>
              <button type="button" onClick={() => onNavigate('home-collection')} className="hover:text-[#06B6D4] transition-colors">
                Home Sample Collection
              </button>
            </li>
            <li>
              <button type="button" onClick={() => onNavigate('booking')} className="hover:text-[#06B6D4] transition-colors">
                Online Booking
              </button>
            </li>
          </ul>
        </div>

        <div>
          <h3 className="text-sm font-semibold text-white mb-4">Centre &amp; Policies</h3>
          <ul className="space-y-2.5 text-sm">
            <li>
              <button type="button" onClick={() => onNavigate('about')} className="hover:text-[#06B6D4] transition-colors">
                About Us
              </button>
            </li>
            <li>
              <button type="button" onClick={() => onNavigate('doctors')} className="hover:text-[#06B6D4] transition-colors">
                Our Doctors &amp; Pathologists
              </button>
            </li>
            <li>
              <button type="button" onClick={() => onNavigate('laboratory')} className="hover:text-[#06B6D4] transition-colors">
                Our Laboratory
              </button>
            </li>
            <li>
              <button type="button" onClick={() => onNavigate('gallery')} className="hover:text-[#06B6D4] transition-colors">
                Facility Gallery
              </button>
            </li>
            <li>
              <button type="button" onClick={() => onNavigate('contact')} className="hover:text-[#06B6D4] transition-colors">
                Contact &amp; Branches
              </button>
            </li>
            <li>
              <button type="button" onClick={() => onNavigate('privacy')} className="hover:text-[#06B6D4] transition-colors">
                Privacy Policy
              </button>
            </li>
            <li>
              <button type="button" onClick={() => onNavigate('terms')} className="hover:text-[#06B6D4] transition-colors">
                Terms &amp; Conditions
              </button>
            </li>
          </ul>
        </div>

        <div>
          <h3 className="text-sm font-semibold text-white mb-4">
            Staff &amp; Administration Portals
          </h3>
          <ul className="space-y-2.5 text-sm">
            <li>
              <button
                type="button"
                onClick={() => onOpenPortal('PATIENT')}
                className="hover:text-[#06B6D4] transition-colors"
              >
                Patient Portal (Mobile OTP)
              </button>
            </li>
            <li>
              <button
                type="button"
                onClick={() => onOpenPortal('STAFF')}
                className="hover:text-[#06B6D4] transition-colors"
              >
                Staff Portal (ID Login)
              </button>
            </li>
            <li>
              <button
                type="button"
                onClick={() => onOpenPortal('DOCTOR')}
                className="hover:text-[#06B6D4] transition-colors"
              >
                Doctor / Pathologist Portal
              </button>
            </li>
            <li>
              <button
                type="button"
                onClick={() => onOpenPortal('ADMIN')}
                className="hover:text-[#06B6D4] transition-colors"
              >
                Admin Portal (ID Login)
              </button>
            </li>
            <li>
              <button
                type="button"
                onClick={() => onOpenPortal('SUPER_ADMIN')}
                className="hover:text-[#06B6D4] transition-colors"
              >
                Super Admin Portal
              </button>
            </li>
          </ul>
        </div>
      </div>

      <div className="border-t border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-5 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-400">
          <span>
            &copy; {new Date().getFullYear()} {siteContent.labName || 'LIFE CARE DIAGNOSTIC CENTRE'}. All rights reserved.
          </span>
          <span>
            Staff, Doctor, and Admin access requires credentials issued by Super Admin.
          </span>
        </div>
      </div>
    </footer>
  );
}
