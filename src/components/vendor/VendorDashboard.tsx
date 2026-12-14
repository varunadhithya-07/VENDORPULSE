import React, { useEffect, useState } from 'react';
import { AlertTriangle, ArrowRight, CalendarClock } from 'lucide-react';
import { apiFetch, formatCurrency } from '../../lib/api.ts';
import type {
  AppNotification,
  ContractRecord,
  ProjectRecord,
  VendorProfile,
} from '../../types.ts';
import { ProgressBar, StatusIndicator } from '../ui/SharedUI.tsx';

interface VendorDashboardData {
  vendor: VendorProfile;
  stats: {
    availableWork: number;
    allOpenWork: number;
    appliedProjects: number;
    assignedProjects: number;
    inProgressProjects: number;
    completedProjects: number;
    pendingPayments: number;
    totalEarnings: number;
    contractsExpiring7Days: number;
    expiredContractsCount: number;
  };
  expiringContractsReminder: ContractRecord[];
  expiredContractsReminder: ContractRecord[];
  activeProjects: ProjectRecord[];
  unreadNotifications: AppNotification[];
}

export function VendorDashboard({
  onNavigate,
}: {
  onNavigate: (tab: string) => void;
}) {
  const [data, setData] = useState<VendorDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setLoading(true);
    apiFetch<VendorDashboardData>('/api/vendor/dashboard')
      .then(setData)
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load dashboard.'))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {Array.from({ length: 8 }).map((_, idx) => (
            <div key={idx} className="h-24 bg-white border border-slate-200 rounded-lg animate-pulse" />
          ))}
        </div>
        <div className="h-56 bg-white border border-slate-200 rounded-lg animate-pulse" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="p-6 bg-rose-50 border border-rose-200 rounded-lg text-sm text-rose-800">
        {error || 'Dashboard unavailable.'}
      </div>
    );
  }

  const { stats } = data;

  const kpis = [
    { label: 'Available Work Opportunities', value: stats.availableWork, tab: 'available-work' },
    { label: 'Applied Projects', value: stats.appliedProjects, tab: 'applications' },
    { label: 'Assigned Projects', value: stats.assignedProjects, tab: 'projects' },
    { label: 'Projects in Progress', value: stats.inProgressProjects, tab: 'progress' },
    { label: 'Completed Projects', value: stats.completedProjects, tab: 'projects' },
    { label: 'Pending Payments', value: formatCurrency(stats.pendingPayments), tab: 'payments' },
    { label: 'Total Earnings', value: formatCurrency(stats.totalEarnings), tab: 'payments' },
    {
      label: 'Contracts Expiring (≤7 Days)',
      value: stats.contractsExpiring7Days,
      tab: 'contracts',
      highlight: stats.contractsExpiring7Days > 0 ? 'amber' : undefined,
    },
  ];

  return (
    <div className="space-y-6">
      {/* Prominent 7-Day Contract Expiry Reminders (DB Date-Driven) */}
      {data.expiringContractsReminder.length > 0 && (
        <div className="bg-amber-50 border border-amber-300 rounded-lg p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <CalendarClock className="w-5 h-5 text-amber-800 shrink-0" />
              <div>
                <h2 className="text-sm font-bold text-amber-950">
                  7-Day Contract Expiry Reminder
                </h2>
                <p className="text-xs text-amber-800">
                  Action required on active agreements approaching end date.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('contracts')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-amber-950 bg-white border border-amber-300 rounded-md hover:bg-amber-100"
            >
              <span>Inspect Contracts</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="mt-3 space-y-2">
            {data.expiringContractsReminder.map((c) => (
              <div
                key={c.id}
                className="p-3 bg-white border border-amber-200 rounded-md flex flex-wrap items-center justify-between gap-2 text-xs"
              >
                <div>
                  <span className="font-semibold text-slate-950">
                    Your contract for {c.title} will expire in {c.daysRemaining} day
                    {c.daysRemaining === 1 ? '' : 's'}.
                  </span>
                  <div className="text-slate-600 mt-0.5">
                    {c.contractCode} · {c.companyName} · Expiry Date:{' '}
                    <strong className="font-mono-num">{c.endDate}</strong>
                  </div>
                </div>
                <span className="font-mono-num font-bold text-amber-800">
                  {c.daysRemaining} day{c.daysRemaining === 1 ? '' : 's'} left
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Separate Highlighted Expired Contracts Banner */}
      {data.expiredContractsReminder.length > 0 && (
        <div className="bg-rose-50 border border-rose-300 rounded-lg p-5">
          <div className="flex items-center gap-2.5">
            <AlertTriangle className="w-5 h-5 text-rose-800 shrink-0" />
            <div>
              <h2 className="text-sm font-bold text-rose-950">Expired Contracts</h2>
              <p className="text-xs text-rose-800">
                These contracts have passed their end date and require renewal or closeout.
              </p>
            </div>
          </div>
          <div className="mt-3 space-y-2">
            {data.expiredContractsReminder.map((c) => (
              <div
                key={c.id}
                className="p-3 bg-white border border-rose-200 rounded-md flex flex-wrap items-center justify-between gap-2 text-xs"
              >
                <div>
                  <span className="font-semibold text-slate-950">{c.title}</span>
                  <span className="text-slate-500 ml-2">
                    ({c.contractCode} · {c.companyName})
                  </span>
                </div>
                <span className="font-mono-num font-bold text-rose-700">
                  Expired {Math.abs(c.daysRemaining)} day
                  {Math.abs(c.daysRemaining) === 1 ? '' : 's'} ago ({c.endDate})
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 8 KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        {kpis.map((kpi) => (
          <button
            key={kpi.label}
            type="button"
            onClick={() => onNavigate(kpi.tab)}
            className="text-left p-4 bg-white border border-slate-200 rounded-lg hover:border-slate-300 transition-colors"
          >
            <div className="text-xs text-slate-500 truncate">{kpi.label}</div>
            <div
              className={`mt-2 text-xl font-bold font-mono-num ${
                kpi.highlight === 'amber' ? 'text-amber-700' : 'text-slate-950'
              }`}
            >
              {kpi.value}
            </div>
          </button>
        ))}
      </div>

      {/* Active Projects & Quick Status */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-slate-950">Assigned Projects</h2>
              <p className="text-xs text-slate-500">
                Update progress milestones or submit completed deliverables
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('progress')}
              className="text-xs font-semibold text-blue-700 hover:underline"
            >
              Update Progress
            </button>
          </div>
          <div className="divide-y divide-slate-100">
            {data.activeProjects.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                No assigned projects yet. Browse Available Work to submit a proposal.
              </div>
            ) : (
              data.activeProjects.map((p) => (
                <div key={p.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 text-xs text-slate-500">
                      <span className="font-mono-num">{p.projectCode}</span>
                      <span aria-hidden="true">·</span>
                      <span>Deadline {p.deadline}</span>
                      <span aria-hidden="true">·</span>
                      <StatusIndicator status={p.status} />
                    </div>
                    <div className="text-sm font-semibold text-slate-950 mt-0.5 truncate">
                      {p.projectName}
                    </div>
                  </div>
                  <div className="w-full sm:w-48 shrink-0">
                    <ProgressBar percentage={p.completionPercentage} status={p.status} />
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-lg p-5">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h2 className="text-sm font-semibold text-slate-950">Recent Alerts</h2>
            <button
              type="button"
              onClick={() => onNavigate('notifications')}
              className="text-xs font-medium text-blue-700 hover:underline"
            >
              View All
            </button>
          </div>
          <div className="mt-3 divide-y divide-slate-100 text-xs">
            {data.unreadNotifications.length === 0 ? (
              <p className="py-6 text-slate-500">No unread notifications.</p>
            ) : (
              data.unreadNotifications.map((n) => (
                <div key={n.id} className="py-2.5">
                  <div className="font-semibold text-slate-900">{n.title}</div>
                  <p className="text-slate-600 mt-0.5 line-clamp-2">{n.message}</p>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
