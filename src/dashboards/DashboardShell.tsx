import { useState, type ReactNode } from 'react';
import { ArrowLeft, LogOut, Menu, X } from 'lucide-react';
import { BrandLogo } from '../components/BrandLogo';
import { useAuth } from '../context/AuthContext';

export interface NavTab {
  id: string;
  label: string;
}

interface DashboardShellProps {
  portalTitle: string;
  tabs: NavTab[];
  activeTab: string;
  onSelectTab: (id: string) => void;
  onExitPortal: () => void;
  children: ReactNode;
}

export function DashboardShell({
  portalTitle,
  tabs,
  activeTab,
  onSelectTab,
  onExitPortal,
  children,
}: DashboardShellProps) {
  const { user, logout } = useAuth();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const currentTabLabel = tabs.find((t) => t.id === activeTab)?.label || portalTitle;

  const sidebarContent = (
    <div className="flex flex-col h-full bg-white border-r border-slate-200 w-64">
      <div className="p-5 border-b border-slate-200 flex items-center justify-between">
        <div className="flex items-center gap-2.5 min-w-0">
          <BrandLogo size={28} />
          <div className="min-w-0">
            <div className="text-sm font-bold text-[#0F172A] truncate">
              LIFE CARE
            </div>
            <div className="text-xs text-[#6C3CCB] font-medium truncate">
              {portalTitle}
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setSidebarOpen(false)}
          className="lg:hidden p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"
          aria-label="Close sidebar"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
        {tabs.map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                onSelectTab(tab.id);
                setSidebarOpen(false);
              }}
              className={`w-full text-left px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors whitespace-nowrap truncate ${
                active
                  ? 'bg-[#6C3CCB] text-white'
                  : 'text-slate-700 hover:bg-[#F8F6FC] hover:text-[#6C3CCB]'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </nav>

      <div className="p-4 border-t border-slate-200 space-y-2">
        <div className="px-2 pb-2">
          <div className="text-xs font-semibold text-[#0F172A] truncate">
            {user?.displayName || 'Portal User'}
          </div>
          <div className="text-xs font-mono text-slate-500 truncate">
            {user?.loginId || user?.phone || user?.email}
          </div>
        </div>
        <button
          type="button"
          onClick={onExitPortal}
          className="w-full flex items-center gap-2 px-3 py-2 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Public Website
        </button>
        <button
          type="button"
          onClick={logout}
          className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-medium text-rose-700 hover:bg-rose-50"
        >
          <LogOut className="w-3.5 h-3.5" />
          Sign Out
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F8F6FC] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block shrink-0">{sidebarContent}</aside>

      {/* Mobile Drawer */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setSidebarOpen(false)}
          />
          <div className="relative z-10 h-full">{sidebarContent}</div>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-16 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 rounded-lg border border-slate-200 text-slate-700"
              aria-label="Open menu"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="text-sm text-slate-500 truncate">
              <span>{portalTitle}</span>
              <span className="mx-2">/</span>
              <span className="font-semibold text-[#0F172A]">{currentTabLabel}</span>
            </div>
          </div>
          <button
            type="button"
            onClick={onExitPortal}
            className="px-3.5 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            Back to Website
          </button>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
