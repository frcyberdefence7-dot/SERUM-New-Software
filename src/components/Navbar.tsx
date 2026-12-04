import { useState } from 'react';
import { Menu, X } from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import type { PublicPage } from '../types/diagnostic';
import { useAuth } from '../context/AuthContext';

interface NavbarProps {
  currentPage: PublicPage;
  onNavigate: (page: PublicPage) => void;
  onOpenPatientPortal: () => void;
  cartCount: number;
  labName?: string;
}

export function Navbar({
  currentPage,
  onNavigate,
  onOpenPatientPortal,
  cartCount,
  labName,
}: NavbarProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const { user } = useAuth();

  const navItems: Array<{ label: string; page?: PublicPage; action?: () => void }> = [
    { label: 'Tests', page: 'tests' },
    { label: 'Packages', page: 'packages' },
    { label: 'Home Collection', page: 'home-collection' },
    { label: 'Reports', page: 'reports' },
    {
      label: user?.role === 'PATIENT' ? 'My Patient Portal' : 'Patient Portal',
      action: onOpenPatientPortal,
    },
  ];

  function handleNavClick(item: (typeof navItems)[number]) {
    setMobileOpen(false);
    if (item.action) {
      item.action();
    } else if (item.page) {
      onNavigate(item.page);
    }
  }

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-slate-200/80">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Single-line Brand Title */}
        <button
          type="button"
          onClick={() => {
            setMobileOpen(false);
            onNavigate('home');
          }}
          className="flex items-center gap-2.5 text-left whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#6C3CCB] rounded-lg"
        >
          <BrandLogo size={30} />
          <span className="font-bold text-base sm:text-lg tracking-tight text-[#0F172A] whitespace-nowrap shrink-0">
            {labName || 'LIFE CARE DIAGNOSTIC CENTRE'}
          </span>
        </button>

        {/* Zone 2: 5 Concise Single-Line Nav Links (Patient Portal only in Header) */}
        <nav className="hidden lg:flex items-center gap-6 text-sm font-medium text-slate-600">
          {navItems.map((item) => {
            const active = item.page && currentPage === item.page;
            return (
              <button
                key={item.label}
                type="button"
                onClick={() => handleNavClick(item)}
                className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors ${
                  active
                    ? 'text-[#6C3CCB] border-[#6C3CCB]'
                    : 'border-transparent hover:text-[#0F172A] hover:border-slate-300'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: 1 Primary CTA */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => {
              setMobileOpen(false);
              onNavigate('booking');
            }}
            className="hidden sm:inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#6C3CCB] hover:bg-[#5428AE] text-white text-sm font-medium transition-colors whitespace-nowrap shrink-0"
          >
            <span>
              {cartCount > 0 ? `Book Test (${cartCount})` : 'Book Test'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label="Toggle navigation menu"
            className="lg:hidden p-2 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="lg:hidden bg-white border-t border-slate-200 px-4 py-4 space-y-2">
          {navItems.map((item) => (
            <button
              key={item.label}
              type="button"
              onClick={() => handleNavClick(item)}
              className="block w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium text-slate-700 hover:bg-[#F8F6FC] hover:text-[#6C3CCB]"
            >
              {item.label}
            </button>
          ))}
          <button
            type="button"
            onClick={() => {
              setMobileOpen(false);
              onNavigate('booking');
            }}
            className="w-full mt-2 px-4 py-2.5 rounded-lg bg-[#6C3CCB] text-white text-sm font-medium text-center"
          >
            {cartCount > 0 ? `Book Test (${cartCount})` : 'Book Test'}
          </button>
        </div>
      )}
    </header>
  );
}
