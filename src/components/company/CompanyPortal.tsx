import React, { useEffect, useState } from 'react';
import {
  Activity,
  Bell,
  Briefcase,
  ClipboardCheck,
  CreditCard,
  FileSignature,
  FolderKanban,
  Handshake,
  LayoutDashboard,
  LogOut,
  Menu,
  Settings,
  ShieldAlert,
  Star,
  Users,
  X,
} from 'lucide-react';
import { apiFetch } from '../../lib/api.ts';
import type { AppNotification, AuthUser, CompanyProfile } from '../../types.ts';
import { CompanyDashboard } from './CompanyDashboard.tsx';
import { CompanyVendors } from './CompanyVendors.tsx';
import { CompanyWorkList } from './CompanyWorkList.tsx';
import { CompanyApplications } from './CompanyApplications.tsx';
import { CompanyProjects } from './CompanyProjects.tsx';
import { CompanyContracts } from './CompanyContracts.tsx';
import { CompanyPayments } from './CompanyPayments.tsx';
import { CompanyReviews } from './CompanyReviews.tsx';
import { CompanyRisk } from './CompanyRisk.tsx';
import { CompanyTieUps } from './CompanyTieUps.tsx';
import {
  CompanyNotifications,
  CompanySettings,
} from './CompanyNotificationsAndSettings.tsx';

const NAV_ITEMS = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'vendors', label: 'Vendor Management', icon: Users },
  { id: 'work', label: 'Company Work List', icon: Briefcase },
  { id: 'applications', label: 'Vendor Applications', icon: ClipboardCheck },
  { id: 'projects', label: 'Assigned Projects', icon: FolderKanban },
  { id: 'contracts', label: 'Contract Management', icon: FileSignature },
  { id: 'payments', label: 'Payment Management', icon: CreditCard },
  { id: 'tracking', label: 'Task Tracking', icon: Activity },
  { id: 'reviews', label: 'Reviews and Ratings', icon: Star },
  { id: 'risk', label: 'Risk Assessment', icon: ShieldAlert },
  { id: 'tie-ups', label: 'Partner Tie-Ups', icon: Handshake },
  { id: 'notifications', label: 'Notifications', icon: Bell },
  { id: 'settings', label: 'Settings', icon: Settings },
] as const;

export function CompanyPortal({
  user,
  onUserProfileUpdate,
  onLogout,
  onToast,
}: {
  user: AuthUser;
  onUserProfileUpdate: (company: CompanyProfile) => void;
  onLogout: () => void;
  onToast: (type: 'success' | 'error', message: string) => void;
}) {
  const [activeTab, setActiveTab] = useState<string>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    apiFetch<{ notifications: AppNotification[] }>('/api/company/notifications')
      .then((res) => setUnreadCount(res.notifications.filter((n) => !n.isRead).length))
      .catch(() => {});
  }, [activeTab]);

  const currentLabel = NAV_ITEMS.find((i) => i.id === activeTab)?.label || 'Dashboard';

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-64 bg-slate-900 text-slate-200 flex flex-col border-r border-slate-800 transition-transform lg:static lg:translate-x-0 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="h-16 px-5 border-b border-slate-800/80 flex items-center justify-between">
          <div>
            <div className="font-display font-bold text-white text-lg tracking-tight">
              VendorPulse
            </div>
            <div className="text-[11px] text-slate-400">Company Workspace</div>
          </div>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="lg:hidden p-1 text-slate-400 hover:text-white"
            aria-label="Close sidebar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveTab(item.id);
                  setMobileMenuOpen(false);
                }}
                className={`w-full flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-lg text-xs font-medium transition-colors ${
                  active
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'text-slate-300 hover:bg-slate-800/70 hover:text-white'
                }`}
              >
                <span className="flex items-center gap-2.5 truncate">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.id === 'notifications' && unreadCount > 0 && (
                  <span className="px-1.5 py-0.5 text-[10px] font-mono-num font-bold bg-rose-600 text-white rounded">
                    {unreadCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-slate-800">
          <button
            type="button"
            onClick={onLogout}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-md text-xs font-medium text-slate-300 hover:bg-slate-900 hover:text-white transition-colors"
          >
            <LogOut className="w-4 h-4 shrink-0" />
            <span>Logout</span>
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-16 bg-white/95 backdrop-blur-sm border-b border-slate-200 px-6 flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-1.5 text-slate-600 hover:text-slate-950 rounded-md border border-slate-200"
              aria-label="Open menu"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="text-xs text-slate-500 truncate">
              <span>{user.displayName}</span>
              <span className="mx-2">/</span>
              <span className="font-semibold text-slate-950">{currentLabel}</span>
            </div>
          </div>

          <div className="flex items-center gap-4 shrink-0">
            <button
              type="button"
              onClick={() => setActiveTab('notifications')}
              className="relative p-2 text-slate-600 hover:text-slate-950 rounded-md hover:bg-slate-100"
              aria-label="Notifications"
            >
              <Bell className="w-4 h-4" />
              {unreadCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 px-1 min-w-[16px] h-4 flex items-center justify-center text-[10px] font-mono-num font-bold bg-rose-600 text-white rounded">
                  {unreadCount}
                </span>
              )}
            </button>
            <div className="text-right hidden sm:block">
              <div className="text-xs font-semibold text-slate-900">{user.displayName}</div>
              <div className="text-[11px] font-mono-num text-slate-500">{user.email}</div>
            </div>
          </div>
        </header>

        <main className="flex-1 p-6 max-w-[1440px] w-full mx-auto">
          {activeTab === 'dashboard' && <CompanyDashboard onNavigate={setActiveTab} />}
          {activeTab === 'vendors' && <CompanyVendors onToast={onToast} />}
          {activeTab === 'work' && (
            <CompanyWorkList
              onToast={onToast}
              onGoToApplications={() => setActiveTab('applications')}
            />
          )}
          {activeTab === 'applications' && (
            <CompanyApplications
              onToast={onToast}
              onAssigned={() => setActiveTab('projects')}
            />
          )}
          {activeTab === 'projects' && <CompanyProjects mode="projects" onToast={onToast} />}
          {activeTab === 'tracking' && <CompanyProjects mode="tracking" onToast={onToast} />}
          {activeTab === 'contracts' && <CompanyContracts onToast={onToast} />}
          {activeTab === 'payments' && <CompanyPayments onToast={onToast} />}
          {activeTab === 'reviews' && (
            <CompanyReviews onToast={onToast} onNavigate={setActiveTab} />
          )}
          {activeTab === 'risk' && <CompanyRisk onToast={onToast} />}
          {activeTab === 'tie-ups' && (
            <CompanyTieUps onToast={onToast} onNavigate={setActiveTab} />
          )}
          {activeTab === 'notifications' && (
            <CompanyNotifications onToast={onToast} onUnreadChange={setUnreadCount} />
          )}
          {activeTab === 'settings' && (
            <CompanySettings onToast={onToast} onCompanyUpdated={onUserProfileUpdate} />
          )}
        </main>
      </div>
    </div>
  );
}
