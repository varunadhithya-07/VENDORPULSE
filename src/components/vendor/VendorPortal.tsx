import React, { useEffect, useState } from 'react';
import {
  Activity,
  Bell,
  Briefcase,
  ClipboardList,
  CreditCard,
  FileSignature,
  FolderKanban,
  LayoutDashboard,
  LogOut,
  Menu,
  Star,
  UserCircle,
  X,
} from 'lucide-react';
import { apiFetch } from '../../lib/api.ts';
import type { AppNotification, AuthUser, VendorProfile } from '../../types.ts';
import { VendorDashboard } from './VendorDashboard.tsx';
import { VendorAvailableWork } from './VendorAvailableWork.tsx';
import { VendorApplications } from './VendorApplications.tsx';
import { VendorProjects } from './VendorProjects.tsx';
import { VendorContracts } from './VendorContracts.tsx';
import { VendorPayments } from './VendorPayments.tsx';
import { VendorReviews } from './VendorReviews.tsx';
import {
  VendorNotifications,
  VendorProfileView,
} from './VendorNotificationsAndProfile.tsx';

const VENDOR_NAV = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'available-work', label: 'Available Work', icon: Briefcase },
  { id: 'applications', label: 'My Applications', icon: ClipboardList },
  { id: 'projects', label: 'My Assigned Projects', icon: FolderKanban },
  { id: 'progress', label: 'Task Progress', icon: Activity },
  { id: 'contracts', label: 'My Contracts', icon: FileSignature },
  { id: 'payments', label: 'Payments', icon: CreditCard },
  { id: 'notifications', label: 'Notifications', icon: Bell },
  { id: 'reviews', label: 'Reviews', icon: Star },
  { id: 'profile', label: 'My Profile', icon: UserCircle },
] as const;

export function VendorPortal({
  user,
  onUserProfileUpdate,
  onLogout,
  onToast,
}: {
  user: AuthUser;
  onUserProfileUpdate: (vendor: VendorProfile) => void;
  onLogout: () => void;
  onToast: (type: 'success' | 'error', message: string) => void;
}) {
  const [activeTab, setActiveTab] = useState<string>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    apiFetch<{ notifications: AppNotification[] }>('/api/vendor/notifications')
      .then((res) => setUnreadCount(res.notifications.filter((n) => !n.isRead).length))
      .catch(() => {});
  }, [activeTab]);

  const currentLabel = VENDOR_NAV.find((i) => i.id === activeTab)?.label || 'Dashboard';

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
            <div className="text-[11px] text-blue-300">Vendor Workspace</div>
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
          {VENDOR_NAV.map((item) => {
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
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-md text-xs font-medium text-slate-300 hover:bg-slate-800 hover:text-white transition-colors"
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
          {activeTab === 'dashboard' && <VendorDashboard onNavigate={setActiveTab} />}
          {activeTab === 'available-work' && (
            <VendorAvailableWork
              onToast={onToast}
              onApplied={() => setActiveTab('applications')}
            />
          )}
          {activeTab === 'applications' && <VendorApplications onToast={onToast} />}
          {activeTab === 'projects' && <VendorProjects mode="projects" onToast={onToast} />}
          {activeTab === 'progress' && <VendorProjects mode="progress" onToast={onToast} />}
          {activeTab === 'contracts' && <VendorContracts onToast={onToast} />}
          {activeTab === 'payments' && <VendorPayments onToast={onToast} />}
          {activeTab === 'notifications' && (
            <VendorNotifications onToast={onToast} onUnreadChange={setUnreadCount} />
          )}
          {activeTab === 'reviews' && (
            <VendorReviews onToast={onToast} onNavigate={setActiveTab} />
          )}
          {activeTab === 'profile' && (
            <VendorProfileView onToast={onToast} onVendorUpdated={onUserProfileUpdate} />
          )}
        </main>
      </div>
    </div>
  );
}
