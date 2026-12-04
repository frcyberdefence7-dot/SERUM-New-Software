import { useCallback, useEffect, useMemo, useState } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Navbar } from './components/Navbar';
import { Footer } from './components/Footer';
import { PortalLoginGate } from './components/PortalLoginGate';
import { HomePage } from './pages/public/HomePage';
import { CatalogPages } from './pages/public/CatalogPages';
import { BookingPage, type SelectedBookingItem } from './pages/public/BookingPage';
import { InfoPages } from './pages/public/InfoPages';
import { SuperAdminPanel } from './dashboards/SuperAdminPanel';
import { AdminPanel } from './dashboards/AdminPanel';
import { StaffPanel } from './dashboards/StaffPanel';
import { DoctorPanel } from './dashboards/DoctorPanel';
import { PatientPanel } from './dashboards/PatientPanel';
import { fetchPublicCatalog, trackPageVisitApi } from './services/apiService';
import {
  DEFAULT_SITE_CONTENT,
  SEED_BRANCHES,
  SEED_DOCTORS,
  SEED_PACKAGES,
  SEED_TESTS,
} from './data/seedCatalog';
import type {
  Branch,
  DiagnosticTest,
  Doctor,
  HealthPackage,
  PublicPage,
  SiteContent,
  UserRole,
} from './types/diagnostic';

function DiagnosticAppContent() {
  const { user } = useAuth();
  const [currentPage, setCurrentPage] = useState<PublicPage>('home');
  const [portalView, setPortalView] = useState<UserRole | null>(null);

  const [tests, setTests] = useState<DiagnosticTest[]>(SEED_TESTS);
  const [packages, setPackages] = useState<HealthPackage[]>(SEED_PACKAGES);
  const [branches, setBranches] = useState<Branch[]>(SEED_BRANCHES);
  const [doctors, setDoctors] = useState<Doctor[]>(SEED_DOCTORS);
  const [siteContent, setSiteContent] = useState<SiteContent>(DEFAULT_SITE_CONTENT);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [selectedTest, setSelectedTest] = useState<DiagnosticTest | null>(null);
  const [cartItems, setCartItems] = useState<SelectedBookingItem[]>([]);

  const visitorSessionKey = useMemo(
    () => `ses-${Math.random().toString(36).slice(2, 10)}`,
    []
  );

  const loadCatalog = useCallback(async () => {
    try {
      const cat = await fetchPublicCatalog();
      if (cat.tests?.length) setTests(cat.tests);
      if (cat.packages?.length) setPackages(cat.packages);
      if (cat.branches?.length) setBranches(cat.branches);
      if (cat.doctors?.length) setDoctors(cat.doctors);
      if (cat.siteContent) setSiteContent(cat.siteContent);
    } catch {
      // Keep default seed catalog if server request fails transiently
    }
  }, []);

  useEffect(() => {
    void loadCatalog();
  }, [loadCatalog]);

  useEffect(() => {
    if (portalView !== null) return;
    const width = typeof window !== 'undefined' ? window.innerWidth : 1280;
    const deviceType: 'Desktop' | 'Mobile' | 'Tablet' =
      width < 640 ? 'Mobile' : width < 1024 ? 'Tablet' : 'Desktop';
    const rawRef = typeof document !== 'undefined' && document.referrer ? document.referrer : 'Direct';
    void trackPageVisitApi({
      page: currentPage,
      deviceType,
      sessionKey: visitorSessionKey,
      referrer: rawRef.slice(0, 100),
    });
  }, [currentPage, portalView, visitorSessionKey]);

  function navigateTo(page: PublicPage) {
    setPortalView(null);
    setCurrentPage(page);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function openPortal(role: UserRole) {
    setPortalView(role);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function addTestToBooking(test: DiagnosticTest) {
    setCartItems((prev) =>
      prev.some((i) => i.id === test.id)
        ? prev
        : [
            ...prev,
            {
              kind: 'TEST',
              id: test.id,
              code: test.code,
              name: test.name,
              price: test.price,
            },
          ]
    );
    navigateTo('booking');
  }

  function addPackageToBooking(pkg: HealthPackage) {
    setCartItems((prev) =>
      prev.some((i) => i.id === pkg.id)
        ? prev
        : [
            ...prev,
            {
              kind: 'PACKAGE',
              id: pkg.id,
              code: pkg.code,
              name: pkg.name,
              price: pkg.discountedPrice,
            },
          ]
    );
    navigateTo('booking');
  }

  if (portalView !== null) {
    if (!user || user.role !== portalView) {
      return (
        <PortalLoginGate
          portalRole={portalView}
          onBackToWebsite={() => setPortalView(null)}
        />
      );
    }

    if (portalView === 'SUPER_ADMIN') {
      return (
        <SuperAdminPanel
          onCatalogRefresh={() => void loadCatalog()}
          onExitPortal={() => setPortalView(null)}
        />
      );
    }
    if (portalView === 'ADMIN') {
      return (
        <AdminPanel
          onCatalogRefresh={() => void loadCatalog()}
          onExitPortal={() => setPortalView(null)}
        />
      );
    }
    if (portalView === 'STAFF') {
      return (
        <StaffPanel
          tests={tests}
          branches={branches}
          onExitPortal={() => setPortalView(null)}
        />
      );
    }
    if (portalView === 'DOCTOR') {
      return <DoctorPanel onExitPortal={() => setPortalView(null)} />;
    }
    return (
      <PatientPanel
        onBookNewTest={() => navigateTo('booking')}
        onExitPortal={() => setPortalView(null)}
      />
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#F8F6FC]">
      <Navbar
        currentPage={currentPage}
        onNavigate={navigateTo}
        onOpenPatientPortal={() => openPortal('PATIENT')}
        cartCount={cartItems.length}
        labName={siteContent.labName}
      />

      <main className="flex-1">
        {currentPage === 'home' && (
          <HomePage
            siteContent={siteContent}
            tests={tests}
            packages={packages}
            doctors={doctors}
            branches={branches}
            onNavigate={navigateTo}
            onSearchTests={(q) => setSearchQuery(q)}
            onSelectTestDetails={(test) => {
              setSelectedTest(test);
              navigateTo('test-details');
            }}
            onAddTestToBooking={addTestToBooking}
            onAddPackageToBooking={addPackageToBooking}
            onEnterPortal={() => openPortal('PATIENT')}
          />
        )}

        {(currentPage === 'tests' ||
          currentPage === 'categories' ||
          currentPage === 'packages' ||
          currentPage === 'test-details') && (
          <CatalogPages
            mode={currentPage}
            tests={tests}
            packages={packages}
            selectedTest={selectedTest}
            searchQuery={searchQuery}
            selectedCategory={selectedCategory}
            onSearchChange={setSearchQuery}
            onCategoryChange={setSelectedCategory}
            onSelectTestDetails={(test) => {
              setSelectedTest(test);
              navigateTo('test-details');
            }}
            onAddTestToBooking={addTestToBooking}
            onAddPackageToBooking={addPackageToBooking}
            onNavigate={navigateTo}
          />
        )}

        {currentPage === 'booking' && (
          <BookingPage
            tests={tests}
            packages={packages}
            branches={branches}
            cartItems={cartItems}
            onUpdateCart={setCartItems}
            onNavigate={navigateTo}
            onOpenPatientPortal={() => openPortal('PATIENT')}
          />
        )}

        {(currentPage === 'about' ||
          currentPage === 'home-collection' ||
          currentPage === 'reports' ||
          currentPage === 'doctors' ||
          currentPage === 'laboratory' ||
          currentPage === 'gallery' ||
          currentPage === 'contact' ||
          currentPage === 'privacy' ||
          currentPage === 'terms' ||
          currentPage === 'auth') && (
          <InfoPages
            page={currentPage}
            siteContent={siteContent}
            branches={branches}
            doctors={doctors}
            onNavigate={navigateTo}
            onOpenPatientPortal={() => openPortal('PATIENT')}
          />
        )}
      </main>

      <Footer
        siteContent={siteContent}
        onNavigate={navigateTo}
        onOpenPortal={(role) => openPortal(role)}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <DiagnosticAppContent />
      </AuthProvider>
    </ErrorBoundary>
  );
}
