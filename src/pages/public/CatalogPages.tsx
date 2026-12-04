import { useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, Search } from 'lucide-react';
import {
  TEST_CATEGORIES,
  type DiagnosticTest,
  type HealthPackage,
  type PublicPage,
} from '../../types/diagnostic';

interface CatalogPagesProps {
  mode: 'tests' | 'categories' | 'packages' | 'test-details';
  tests: DiagnosticTest[];
  packages: HealthPackage[];
  selectedTest: DiagnosticTest | null;
  searchQuery: string;
  selectedCategory: string;
  onSearchChange: (q: string) => void;
  onCategoryChange: (cat: string) => void;
  onSelectTestDetails: (test: DiagnosticTest) => void;
  onAddTestToBooking: (test: DiagnosticTest) => void;
  onAddPackageToBooking: (pkg: HealthPackage) => void;
  onNavigate: (page: PublicPage) => void;
}

export function CatalogPages({
  mode,
  tests,
  packages,
  selectedTest,
  searchQuery,
  selectedCategory,
  onSearchChange,
  onCategoryChange,
  onSelectTestDetails,
  onAddTestToBooking,
  onAddPackageToBooking,
  onNavigate,
}: CatalogPagesProps) {
  const [fastingOnly, setFastingOnly] = useState<'all' | 'fasting' | 'non_fasting'>('all');
  const [sortBy, setSortBy] = useState<'name' | 'price_asc' | 'price_desc'>('name');

  const activeTests = useMemo(() => tests.filter((t) => t.active), [tests]);
  const activePackages = useMemo(() => packages.filter((p) => p.active), [packages]);

  const filteredTests = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = activeTests.filter((t) => {
      const matchesCat =
        selectedCategory === 'All' || t.category === selectedCategory;
      const matchesQuery =
        !q ||
        t.name.toLowerCase().includes(q) ||
        t.code.toLowerCase().includes(q) ||
        t.category.toLowerCase().includes(q) ||
        (t.description || '').toLowerCase().includes(q);
      const matchesFasting =
        fastingOnly === 'all' ||
        (fastingOnly === 'fasting' && t.fastingRequired) ||
        (fastingOnly === 'non_fasting' && !t.fastingRequired);
      return matchesCat && matchesQuery && matchesFasting;
    });

    list.sort((a, b) => {
      if (sortBy === 'price_asc') return a.price - b.price;
      if (sortBy === 'price_desc') return b.price - a.price;
      return a.name.localeCompare(b.name);
    });
    return list;
  }, [activeTests, searchQuery, selectedCategory, fastingOnly, sortBy]);

  if (mode === 'categories') {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12">
        <div className="mb-8">
          <p className="text-sm font-medium text-[#6C3CCB]">Departments</p>
          <h1 className="text-3xl font-bold text-[#0F172A] tracking-tight mt-1">
            Diagnostic Test Categories
          </h1>
          <p className="text-sm text-slate-600 mt-2 max-w-2xl">
            Select any laboratory specialty below to inspect available diagnostic tests, sample requirements, and turnaround timelines.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {TEST_CATEGORIES.map((category, index) => {
            const count =
              category === 'Health Packages'
                ? activePackages.length
                : activeTests.filter((t) => t.category === category).length;

            return (
              <button
                key={category}
                type="button"
                onClick={() => {
                  if (category === 'Health Packages') {
                    onNavigate('packages');
                  } else {
                    onCategoryChange(category);
                    onNavigate('tests');
                  }
                }}
                className="text-left bg-white rounded-2xl border border-slate-200 p-6 hover:border-[#6C3CCB] transition-colors flex flex-col justify-between"
              >
                <div>
                  <span className="text-xs font-mono text-slate-400">
                    {String(index + 1).padStart(2, '0')}
                  </span>
                  <h2 className="text-lg font-bold text-[#0F172A] mt-2">
                    {category}
                  </h2>
                </div>
                <div className="mt-6 pt-4 border-t border-slate-100 flex items-center justify-between text-sm">
                  <span className="text-slate-600 tabular-nums">
                    {count} {count === 1 ? 'listing' : 'listings'}
                  </span>
                  <span className="inline-flex items-center gap-1 text-[#6C3CCB] font-medium">
                    <span>Explore</span>
                    <ArrowRight className="w-4 h-4" />
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  if (mode === 'packages') {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12">
        <div className="mb-8">
          <p className="text-sm font-medium text-[#0891B2]">Preventive Panels</p>
          <h1 className="text-3xl font-bold text-[#0F172A] tracking-tight mt-1">
            Preventive Health Packages
          </h1>
          <p className="text-sm text-slate-600 mt-2 max-w-2xl">
            Curated multi-test diagnostic panels with bundled package savings and doorstep sample collection.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {activePackages.map((pkg) => {
            const savings = Math.max(0, pkg.originalPrice - pkg.discountedPrice);
            return (
              <div
                key={pkg.id}
                className="bg-white rounded-2xl border border-slate-200 p-7 flex flex-col justify-between"
              >
                <div>
                  <div className="text-xs text-slate-500 flex items-center gap-2 mb-2">
                    <span className="font-mono">{pkg.code}</span>
                    <span aria-hidden="true">·</span>
                    <span>{pkg.testCount || 25}+ Parameters</span>
                    <span aria-hidden="true">·</span>
                    <span>{pkg.fastingRequired ? 'Fasting Required' : 'No Fasting'}</span>
                  </div>
                  <h2 className="text-xl font-bold text-[#0F172A] mb-2">
                    {pkg.name}
                  </h2>
                  <p className="text-sm text-slate-600 leading-relaxed mb-4">
                    {pkg.description}
                  </p>
                  <div className="p-4 rounded-xl bg-[#F8F6FC] border border-slate-200/80 mb-5">
                    <div className="text-xs font-semibold text-[#0F172A] mb-1">
                      Included Investigations
                    </div>
                    <p className="text-sm text-slate-600 leading-relaxed">
                      {pkg.includedTestsSummary}
                    </p>
                  </div>
                </div>

                <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <div className="flex items-baseline gap-2.5">
                      <span className="text-2xl font-bold text-[#0F172A] tabular-nums">
                        ₹{pkg.discountedPrice.toLocaleString('en-IN')}
                      </span>
                      <span className="text-sm text-slate-400 line-through tabular-nums">
                        ₹{pkg.originalPrice.toLocaleString('en-IN')}
                      </span>
                      <span className="text-xs font-semibold text-[#0E7490] tabular-nums">
                        Save ₹{savings.toLocaleString('en-IN')}
                      </span>
                    </div>
                    <div className="text-xs text-slate-500 mt-1">
                      Expected Turnaround: {pkg.turnaroundTime}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onAddPackageToBooking(pkg)}
                    className="px-5 py-2.5 rounded-xl bg-[#6C3CCB] hover:bg-[#5428AE] text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
                  >
                    Book Package
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  if (mode === 'test-details') {
    const item = selectedTest || activeTests[0];
    if (!item) {
      return null;
    }

    return (
      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-12">
        <button
          type="button"
          onClick={() => onNavigate('tests')}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-[#6C3CCB] mb-6"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to All Tests
        </button>

        <div className="bg-white rounded-2xl border border-slate-200 p-8">
          <div className="text-xs text-slate-500 flex items-center gap-2 mb-2">
            <span className="font-mono">{item.code}</span>
            <span aria-hidden="true">·</span>
            <span>{item.category}</span>
          </div>
          <div className="flex flex-col md:flex-row md:items-start justify-between gap-6 pb-6 border-b border-slate-200">
            <div>
              <h1 className="text-2xl sm:text-3xl font-bold text-[#0F172A] tracking-tight">
                {item.name}
              </h1>
              <p className="text-sm text-slate-600 leading-relaxed mt-3 max-w-2xl">
                {item.description}
              </p>
            </div>
            <div className="shrink-0 text-left md:text-right">
              <div className="text-xs text-slate-500">Test Fee</div>
              <div className="text-3xl font-bold text-[#0F172A] tabular-nums mt-0.5">
                ₹{item.price.toLocaleString('en-IN')}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 py-6 border-b border-slate-200">
            <div>
              <div className="text-xs font-medium text-slate-500">Sample Type</div>
              <div className="text-sm font-semibold text-[#0F172A] mt-1">
                {item.sampleType}
              </div>
            </div>
            <div>
              <div className="text-xs font-medium text-slate-500">
                Expected Turnaround Time
              </div>
              <div className="text-sm font-semibold text-[#0F172A] mt-1">
                {item.turnaroundTime}
              </div>
            </div>
            <div>
              <div className="text-xs font-medium text-slate-500">
                Fasting Requirement
              </div>
              <div className="text-sm font-semibold text-[#0F172A] mt-1">
                {item.fastingRequired
                  ? 'Yes — 8 to 12 hours overnight fasting'
                  : 'No fasting required'}
              </div>
            </div>
            <div>
              <div className="text-xs font-medium text-slate-500">
                Report Verification
              </div>
              <div className="text-sm font-semibold text-[#0F172A] mt-1">
                Reviewed and signed by MD Pathologist
              </div>
            </div>
          </div>

          <div className="py-6">
            <h2 className="text-sm font-semibold text-[#0F172A] mb-2">
              Preparation Instructions
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              {item.preparation || 'Follow standard hydration guidelines prior to sample draw.'}
            </p>
            <p className="text-xs text-slate-500 mt-4">
              Clinical interpretation and reference intervals are entered and verified by qualified laboratory pathologists on your final signed PDF report.
            </p>
          </div>

          <div className="pt-4 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => onAddTestToBooking(item)}
              className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-[#6C3CCB] hover:bg-[#5428AE] text-white text-sm font-semibold transition-colors"
            >
              <Check className="w-4 h-4" />
              Book This Test
            </button>
            <button
              type="button"
              onClick={() => onNavigate('home-collection')}
              className="px-5 py-3 rounded-xl border border-slate-200 hover:bg-slate-50 text-sm font-medium text-slate-700"
            >
              View Home Collection Info
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Default: All Diagnostic Tests
  const categoryButtons = ['All', ...TEST_CATEGORIES.filter((c) => c !== 'Health Packages')];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
        <div>
          <p className="text-sm font-medium text-[#6C3CCB]">Test Catalog</p>
          <h1 className="text-3xl font-bold text-[#0F172A] tracking-tight mt-1">
            All Diagnostic Tests
          </h1>
          <p className="text-sm text-slate-600 mt-1.5">
            Search by test name, laboratory code, or specialty. Select tests to schedule lab visit or doorstep pickup.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('packages')}
          className="px-4 py-2.5 rounded-xl bg-[#ECFEFF] text-[#0E7490] border border-[#06B6D4]/30 text-sm font-semibold whitespace-nowrap shrink-0"
        >
          View Health Packages
        </button>
      </div>

      {/* Filters Toolbar */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 mb-6 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-6 relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search tests (e.g., CBC, Thyroid, HEM-101, Lipid)..."
              className="w-full pl-10 pr-3 py-2.5 rounded-xl border border-slate-200 text-sm text-[#0F172A] focus:outline-none focus:border-[#6C3CCB]"
            />
          </div>
          <div className="md:col-span-3">
            <select
              value={fastingOnly}
              onChange={(e) =>
                setFastingOnly(e.target.value as 'all' | 'fasting' | 'non_fasting')
              }
              aria-label="Filter by fasting requirement"
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm text-[#0F172A] bg-white focus:outline-none focus:border-[#6C3CCB]"
            >
              <option value="all">All Preparation Types</option>
              <option value="fasting">Fasting Required</option>
              <option value="non_fasting">No Fasting Required</option>
            </select>
          </div>
          <div className="md:col-span-3">
            <select
              value={sortBy}
              onChange={(e) =>
                setSortBy(e.target.value as 'name' | 'price_asc' | 'price_desc')
              }
              aria-label="Sort tests"
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm text-[#0F172A] bg-white focus:outline-none focus:border-[#6C3CCB]"
            >
              <option value="name">Sort: Name (A–Z)</option>
              <option value="price_asc">Sort: Price (Low to High)</option>
              <option value="price_desc">Sort: Price (High to Low)</option>
            </select>
          </div>
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {categoryButtons.map((cat) => {
            const active = selectedCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => onCategoryChange(cat)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                  active
                    ? 'bg-[#6C3CCB] text-white'
                    : 'bg-[#F8F6FC] text-slate-700 hover:bg-slate-200/70'
                }`}
              >
                {cat}
              </button>
            );
          })}
        </div>
      </div>

      {filteredTests.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center">
          <h2 className="text-lg font-semibold text-[#0F172A]">
            No diagnostic tests match your filter
          </h2>
          <p className="text-sm text-slate-600 mt-1 mb-5">
            Clear your search terms or select All Categories to view the full laboratory catalog.
          </p>
          <button
            type="button"
            onClick={() => {
              onSearchChange('');
              onCategoryChange('All');
              setFastingOnly('all');
            }}
            className="px-4 py-2 rounded-lg bg-[#6C3CCB] text-white text-sm font-medium"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredTests.map((test) => (
            <div
              key={test.id}
              className="bg-white rounded-2xl border border-slate-200 p-6 flex flex-col justify-between"
            >
              <div>
                <div className="text-xs text-slate-500 flex items-center gap-2 mb-2">
                  <span className="font-mono">{test.code}</span>
                  <span aria-hidden="true">·</span>
                  <span>{test.category}</span>
                </div>
                <h2 className="text-lg font-bold text-[#0F172A] mb-2">
                  {test.name}
                </h2>
                <p className="text-sm text-slate-600 leading-relaxed mb-4">
                  {test.description}
                </p>
                <div className="text-xs text-slate-500 space-y-1 mb-5">
                  <div>Sample: {test.sampleType}</div>
                  <div>
                    TAT: {test.turnaroundTime} ·{' '}
                    {test.fastingRequired ? 'Fasting Required' : 'No Fasting'}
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
                    className="px-3.5 py-2 rounded-lg bg-[#6C3CCB] hover:bg-[#5428AE] text-white text-xs font-medium whitespace-nowrap shrink-0"
                  >
                    Book Test
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
