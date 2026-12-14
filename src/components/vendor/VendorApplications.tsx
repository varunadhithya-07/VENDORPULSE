import React, { useCallback, useEffect, useState } from 'react';
import { apiFetch, formatCurrency } from '../../lib/api.ts';
import type { WorkApplication } from '../../types.ts';
import { ConfirmDialog, StatusIndicator } from '../ui/SharedUI.tsx';

export function VendorApplications({
  onToast,
}: {
  onToast: (type: 'success' | 'error', message: string) => void;
}) {
  const [apps, setApps] = useState<WorkApplication[]>([]);
  const [loading, setLoading] = useState(true);
  const [withdrawTarget, setWithdrawTarget] = useState<WorkApplication | null>(null);

  const loadApps = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{ applications: WorkApplication[] }>('/api/vendor/applications');
      setApps(res.applications);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to load applications.');
    } finally {
      setLoading(false);
    }
  }, [onToast]);

  useEffect(() => {
    loadApps();
  }, [loadApps]);

  const handleWithdraw = async () => {
    if (!withdrawTarget) return;
    try {
      await apiFetch(`/api/vendor/applications/${withdrawTarget.id}/withdraw`, {
        method: 'POST',
      });
      onToast('success', 'Application withdrawn.');
      setWithdrawTarget(null);
      loadApps();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Could not withdraw application.');
    }
  };

  return (
    <div className="space-y-5">
      <div className="bg-white border border-slate-200 rounded-lg p-4">
        <h2 className="text-sm font-semibold text-slate-950">My Submitted Applications</h2>
        <p className="text-xs text-slate-500 mt-0.5">
          Track approval status for proposals submitted to hiring companies.
        </p>
      </div>

      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                <th className="py-3 px-4">Work Scope</th>
                <th className="py-3 px-4">Company</th>
                <th className="py-3 px-4 text-right">Proposed Budget</th>
                <th className="py-3 px-4 text-right">Est. Days</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {loading ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-500">
                    Loading applications...
                  </td>
                </tr>
              ) : apps.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-slate-500">
                    You have not applied to any work opportunities yet.
                  </td>
                </tr>
              ) : (
                apps.map((a) => (
                  <tr key={a.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-900">{a.work?.title}</div>
                      <div className="text-[11px] text-slate-500 truncate max-w-md">
                        {a.proposal}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-slate-700">{a.companyName}</td>
                    <td className="py-3 px-4 text-right font-mono-num font-semibold text-slate-900">
                      {formatCurrency(a.proposedBudget)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono-num text-slate-700">
                      {a.estimatedDays}d
                    </td>
                    <td className="py-3 px-4">
                      <StatusIndicator status={a.status} />
                    </td>
                    <td className="py-3 px-4 text-right">
                      {a.status === 'Pending' && (
                        <button
                          type="button"
                          onClick={() => setWithdrawTarget(a)}
                          className="text-xs font-medium text-rose-700 hover:underline"
                        >
                          Withdraw
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(withdrawTarget)}
        title="Withdraw Application"
        message={`Withdraw your proposal for "${withdrawTarget?.work?.title}"?`}
        confirmLabel="Withdraw"
        danger
        onConfirm={handleWithdraw}
        onCancel={() => setWithdrawTarget(null)}
      />
    </div>
  );
}
