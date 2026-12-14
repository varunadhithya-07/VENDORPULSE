import React, { useEffect, useState } from 'react';
import {
  Activity,
  ArrowRight,
  Briefcase,
  CalendarClock,
  CheckCircle2,
  CreditCard,
  FolderKanban,
  Handshake,
  ShieldAlert,
  Users,
  Wallet,
} from 'lucide-react';
import { apiFetch, formatCurrency } from '../../lib/api.ts';
import type { AppNotification, ContractRecord, ProjectRecord, VendorProfile } from '../../types.ts';
import { ProgressBar, StatusIndicator } from '../ui/SharedUI.tsx';

interface CompanyDashboardData {
  stats: {
    totalVendors: number;
    activeVendors: number;
    availableWork: number;
    assignedProjects: number;
    completedProjects: number;
    pendingProjects: number;
    pendingApplications: number;
    totalPaid: number;
    totalDue: number;
    contractsExpiringSoon: number;
    expiredContracts: number;
    highRiskVendors: number;
  };
  projectStatusBreakdown: Array<{ label: string; count: number }>;
  riskDistribution: Array<{ label: string; count: number }>;
  expiringContracts: ContractRecord[];
  expiredContracts: ContractRecord[];
  highRiskVendorsList: VendorProfile[];
  recentProjects: Array<ProjectRecord & { vendorName: string }>;
  unreadNotifications: AppNotification[];
}

export function CompanyDashboard({
  onNavigate,
}: {
  onNavigate: (tab: string) => void;
}) {
  const [data, setData] = useState<CompanyDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setLoading(true);
    apiFetch<CompanyDashboardData>('/api/company/dashboard')
      .then(setData)
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load dashboard.'))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
          {Array.from({ length: 10 }).map((_, idx) => (
            <div key={idx} className="h-24 bg-white border border-slate-200 rounded-lg animate-pulse" />
          ))}
        </div>
        <div className="h-64 bg-white border border-slate-200 rounded-lg animate-pulse" />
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
  const maxProjCount = Math.max(1, ...data.projectStatusBreakdown.map((b) => b.count));
  const totalRiskVendors = Math.max(
    1,
    data.riskDistribution.reduce((sum, r) => sum + r.count, 0),
  );

  const kpis = [
    {
      label: 'Registered Vendors',
      value: stats.totalVendors,
      tab: 'vendors',
      icon: Users,
      tint: 'bg-blue-50 text-blue-700',
    },
    {
      label: 'Active Vendors',
      value: stats.activeVendors,
      tab: 'vendors',
      icon: CheckCircle2,
      tint: 'bg-emerald-50 text-emerald-700',
    },
    {
      label: 'Open Work Scopes',
      value: stats.availableWork,
      tab: 'work',
      icon: Briefcase,
      tint: 'bg-indigo-50 text-indigo-700',
    },
    {
      label: 'Assigned Projects',
      value: stats.assignedProjects,
      tab: 'projects',
      icon: FolderKanban,
      tint: 'bg-sky-50 text-sky-700',
    },
    {
      label: 'Completed Projects',
      value: stats.completedProjects,
      tab: 'projects',
      icon: CheckCircle2,
      tint: 'bg-emerald-50 text-emerald-700',
    },
    {
      label: 'Pending Approval',
      value: stats.pendingProjects,
      tab: 'tracking',
      icon: Activity,
      tint: 'bg-amber-50 text-amber-700',
    },
    {
      label: 'Total Paid',
      value: formatCurrency(stats.totalPaid),
      tab: 'payments',
      icon: CreditCard,
      tint: 'bg-emerald-50 text-emerald-700',
    },
    {
      label: 'Balance Due',
      value: formatCurrency(stats.totalDue),
      tab: 'payments',
      icon: Wallet,
      tint: 'bg-slate-100 text-slate-700',
    },
    {
      label: 'Expiring ≤ 7 Days',
      value: stats.contractsExpiringSoon,
      tab: 'contracts',
      icon: CalendarClock,
      tint: stats.contractsExpiringSoon > 0 ? 'bg-amber-50 text-amber-700' : 'bg-slate-100 text-slate-600',
      highlight: stats.contractsExpiringSoon > 0 ? 'amber' : undefined,
    },
    {
      label: 'High-Risk Vendors',
      value: stats.highRiskVendors,
      tab: 'risk',
      icon: ShieldAlert,
      tint: stats.highRiskVendors > 0 ? 'bg-rose-50 text-rose-700' : 'bg-slate-100 text-slate-600',
      highlight: stats.highRiskVendors > 0 ? 'rose' : undefined,
    },
  ];

  const lowCount = data.riskDistribution.find((r) => r.label === 'Low Risk')?.count ?? 0;
  const medCount = data.riskDistribution.find((r) => r.label === 'Medium Risk')?.count ?? 0;
  const highCount = data.riskDistribution.find((r) => r.label === 'High Risk')?.count ?? 0;
  const riskSum = Math.max(1, lowCount + medCount + highCount);
  const lowPct = (lowCount / riskSum) * 100;
  const medPct = (medCount / riskSum) * 100;
  const highPct = (highCount / riskSum) * 100;

  return (
    <div className="space-y-6">
      {/* Action Header Banner */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-lg font-bold text-slate-950">Company Operations Overview</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Monitor active vendor deliverables, contract expirations, risk signals, and B2B tie-ups.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => onNavigate('tie-ups')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-blue-700 bg-blue-50 border border-blue-200 hover:bg-blue-100 rounded-lg transition-colors whitespace-nowrap"
          >
            <Handshake className="w-3.5 h-3.5" />
            <span>Partner Tie-Ups</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('work')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg shadow-xs transition-colors whitespace-nowrap"
          >
            <span>Post New Work</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* 10 KPI Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
        {kpis.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <button
              key={kpi.label}
              type="button"
              onClick={() => onNavigate(kpi.tab)}
              className="text-left p-4 bg-white border border-slate-200 rounded-xl shadow-xs hover:border-blue-300 hover:shadow-sm transition-all flex flex-col justify-between gap-3"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-500 truncate">{kpi.label}</span>
                <span className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${kpi.tint}`}>
                  <Icon className="w-3.5 h-3.5" />
                </span>
              </div>
              <div
                className={`text-xl font-bold font-mono-num ${
                  kpi.highlight === 'rose'
                    ? 'text-rose-700'
                    : kpi.highlight === 'amber'
                      ? 'text-amber-700'
                      : 'text-slate-950'
                }`}
              >
                {kpi.value}
              </div>
            </button>
          );
        })}
      </div>

      {/* Upcoming Contract Expirations & High-Risk Alerts */}
      {(data.expiringContracts.length > 0 ||
        data.expiredContracts.length > 0 ||
        data.highRiskVendorsList.length > 0) && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white border border-slate-200 rounded-lg p-5">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <CalendarClock className="w-4 h-4 text-amber-700" />
                <h2 className="text-sm font-semibold text-slate-950">
                  Contract Expiry Watchlist
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('contracts')}
                className="text-xs font-medium text-blue-700 hover:underline inline-flex items-center gap-1"
              >
                <span>View All</span>
                <ArrowRight className="w-3 h-3" />
              </button>
            </div>
            <div className="mt-3 divide-y divide-slate-100">
              {[...data.expiredContracts, ...data.expiringContracts].length === 0 ? (
                <p className="py-4 text-xs text-slate-500">
                  No contracts expiring within the next 7 days.
                </p>
              ) : (
                [...data.expiredContracts, ...data.expiringContracts].map((c) => (
                  <div key={c.id} className="py-2.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-900 truncate">{c.title}</div>
                      <div className="text-[11px] text-slate-500">
                        {c.vendorName} · Ends <span className="font-mono-num">{c.endDate}</span>
                      </div>
                    </div>
                    <span
                      className={`text-xs font-mono-num font-semibold whitespace-nowrap ${
                        c.isExpired ? 'text-rose-700' : 'text-amber-700'
                      }`}
                    >
                      {c.isExpired
                        ? `Expired ${Math.abs(c.daysRemaining)}d ago`
                        : `${c.daysRemaining}d remaining`}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-lg p-5">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 text-rose-700" />
                <h2 className="text-sm font-semibold text-slate-950">High-Risk Vendor Alerts</h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('risk')}
                className="text-xs font-medium text-blue-700 hover:underline inline-flex items-center gap-1"
              >
                <span>Risk Console</span>
                <ArrowRight className="w-3 h-3" />
              </button>
            </div>
            <div className="mt-3 divide-y divide-slate-100">
              {data.highRiskVendorsList.length === 0 ? (
                <p className="py-4 text-xs text-slate-500">
                  All associated vendors are currently Low or Medium risk.
                </p>
              ) : (
                data.highRiskVendorsList.map((v) => (
                  <div key={v.id} className="py-2.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-900 truncate">
                        {v.vendorName}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {v.vendorCode} · {v.serviceCategory}
                      </div>
                    </div>
                    <span className="text-xs font-mono-num font-bold text-rose-700 whitespace-nowrap">
                      Score {v.riskScore}/100
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Analytics Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-lg p-5">
          <h2 className="text-sm font-semibold text-slate-950">Project Pipeline Distribution</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Real-time status breakdown across all assigned vendor projects
          </p>
          <div className="mt-5 space-y-3">
            {data.projectStatusBreakdown.map((item) => {
              const widthPct = Math.round((item.count / maxProjCount) * 100);
              const barColor =
                item.label === 'Completed'
                  ? 'bg-emerald-600'
                  : item.label === 'Delayed'
                    ? 'bg-rose-600'
                    : item.label === 'Under Review'
                      ? 'bg-amber-600'
                      : 'bg-blue-700';
              return (
                <div key={item.label} className="grid grid-cols-12 items-center gap-3">
                  <div className="col-span-4 text-xs text-slate-700">{item.label}</div>
                  <div className="col-span-7 h-3 bg-slate-100 rounded-sm overflow-hidden">
                    <div
                      className={`h-full ${barColor} transition-all duration-300`}
                      style={{ width: `${item.count === 0 ? 0 : Math.max(8, widthPct)}%` }}
                    />
                  </div>
                  <div className="col-span-1 text-right text-xs font-mono-num font-semibold text-slate-900">
                    {item.count}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-5 shadow-xs">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-950">Vendor Risk Classification</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Rule-based score distribution across portfolio vendors
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('risk')}
              className="text-xs font-semibold text-blue-700 hover:underline whitespace-nowrap"
            >
              Risk Console
            </button>
          </div>

          <div className="mt-5 flex flex-col sm:flex-row items-center gap-5">
            {/* SVG Risk Ring Chart */}
            <div className="relative w-32 h-32 shrink-0">
              <svg viewBox="0 0 36 36" className="w-full h-full -rotate-90">
                <circle
                  cx="18"
                  cy="18"
                  r="14"
                  fill="none"
                  stroke="#e2e8f0"
                  strokeWidth="4"
                />
                <circle
                  cx="18"
                  cy="18"
                  r="14"
                  fill="none"
                  stroke="#059669"
                  strokeWidth="4"
                  strokeDasharray={`${lowPct} ${100 - lowPct}`}
                  strokeDashoffset="0"
                />
                <circle
                  cx="18"
                  cy="18"
                  r="14"
                  fill="none"
                  stroke="#d97706"
                  strokeWidth="4"
                  strokeDasharray={`${medPct} ${100 - medPct}`}
                  strokeDashoffset={-lowPct}
                />
                <circle
                  cx="18"
                  cy="18"
                  r="14"
                  fill="none"
                  stroke="#e11d48"
                  strokeWidth="4"
                  strokeDasharray={`${highPct} ${100 - highPct}`}
                  strokeDashoffset={-(lowPct + medPct)}
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-lg font-bold font-mono-num text-slate-950">
                  {totalRiskVendors}
                </span>
                <span className="text-[10px] text-slate-500">Vendors</span>
              </div>
            </div>

            <div className="flex-1 w-full space-y-3">
              {data.riskDistribution.map((r) => {
                const pct = Math.round((r.count / totalRiskVendors) * 100);
                const barColor =
                  r.label === 'Low Risk'
                    ? 'bg-emerald-600'
                    : r.label === 'Medium Risk'
                      ? 'bg-amber-600'
                      : 'bg-rose-600';
                return (
                  <div key={r.label}>
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className="font-medium text-slate-800">{r.label}</span>
                      <span className="font-mono-num text-slate-600">
                        {r.count} ({pct}%)
                      </span>
                    </div>
                    <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                      <div className={`h-full ${barColor} rounded-full`} style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
          {stats.pendingApplications > 0 && (
            <div className="mt-6 pt-4 border-t border-slate-100 flex items-center justify-between">
              <span className="text-xs text-slate-600">
                <strong className="font-mono-num text-slate-950">
                  {stats.pendingApplications}
                </strong>{' '}
                pending vendor application{stats.pendingApplications === 1 ? '' : 's'} awaiting
                review
              </span>
              <button
                type="button"
                onClick={() => onNavigate('applications')}
                className="text-xs font-semibold text-blue-700 hover:underline"
              >
                Review Bids
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Active Project Progress Table */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-slate-950">Recent Assigned Projects</h2>
            <p className="text-xs text-slate-500">Live progress and financial summary</p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('projects')}
            className="text-xs font-medium text-blue-700 hover:underline"
          >
            All Projects
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                <th className="py-2.5 px-4">Project</th>
                <th className="py-2.5 px-4">Vendor</th>
                <th className="py-2.5 px-4">Deadline</th>
                <th className="py-2.5 px-4">Status</th>
                <th className="py-2.5 px-4 w-44">Completion</th>
                <th className="py-2.5 px-4 text-right">Contract Value</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {data.recentProjects.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-500">
                    No assigned projects yet. Publish work and accept a vendor application to begin.
                  </td>
                </tr>
              ) : (
                data.recentProjects.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4 font-medium text-slate-900">
                      <div>{p.projectName}</div>
                      <div className="text-[11px] font-mono-num text-slate-500">
                        {p.projectCode}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-slate-700">{p.vendorName}</td>
                    <td className="py-3 px-4 font-mono-num text-slate-600">{p.deadline}</td>
                    <td className="py-3 px-4">
                      <StatusIndicator status={p.status} />
                    </td>
                    <td className="py-3 px-4">
                      <ProgressBar percentage={p.completionPercentage} status={p.status} />
                    </td>
                    <td className="py-3 px-4 text-right font-mono-num font-medium text-slate-900">
                      {formatCurrency(p.contractAmount)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
