import React, { useCallback, useEffect, useState } from 'react';
import { Check, X } from 'lucide-react';
import { apiFetch, formatCurrency } from '../../lib/api.ts';
import type { WorkApplication } from '../../types.ts';
import { ConfirmDialog, StarRatingDisplay, StatusIndicator } from '../ui/SharedUI.tsx';

export function CompanyApplications({
  onToast,
  onAssigned,
}: {
  onToast: (type: 'success' | 'error', message: string) => void;
  onAssigned: () => void;
}) {
  const [apps, setApps] = useState<WorkApplication[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterStatus, setFilterStatus] = useState('ALL');
  const [confirmDecision, setConfirmDecision] = useState<{
    app: WorkApplication;
    decision: 'ACCEPT' | 'REJECT';
  } | null>(null);

  const loadApplications = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{ applications: WorkApplication[] }>('/api/company/applications');
      setApps(res.applications);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to load applications.');
    } finally {
      setLoading(false);
    }
  }, [onToast]);

  useEffect(() => {
    loadApplications();
  }, [loadApplications]);

  const handleConfirmDecision = async () => {
    if (!confirmDecision) return;
    try {
      await apiFetch(`/api/company/applications/${confirmDecision.app.id}/decide`, {
        method: 'POST',
        body: JSON.stringify({ decision: confirmDecision.decision }),
      });
      if (confirmDecision.decision === 'ACCEPT') {
        onToast(
          'success',
          `Application accepted! Project, contract, and payment ledger created for ${confirmDecision.app.vendor?.vendorName}.`,
        );
        onAssigned();
      } else {
        onToast('success', 'Application declined and vendor notified.');
      }
      setConfirmDecision(null);
      loadApplications();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Decision failed.');
    }
  };

  const visible = apps.filter(
    (a) => filterStatus === 'ALL' || a.status === filterStatus,
  );

  return (
    <div className="space-y-5">
      <div className="bg-white border border-slate-200 rounded-lg p-4 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-sm font-semibold text-slate-950">Vendor Applications</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Review submitted proposals, compare risk ratings, and convert approved bids into active
            projects.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md text-xs">
          {['ALL', 'Pending', 'Accepted', 'Rejected'].map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setFilterStatus(st)}
              className={`px-3 py-1.5 rounded font-medium ${
                filterStatus === st ? 'bg-white text-slate-950 shadow-sm' : 'text-slate-600'
              }`}
            >
              {st === 'ALL' ? 'All' : st}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="h-44 bg-white border border-slate-200 rounded-lg animate-pulse" />
      ) : visible.length === 0 ? (
        <div className="p-10 bg-white border border-slate-200 rounded-lg text-center text-xs text-slate-500">
          No applications in this view.
        </div>
      ) : (
        <div className="space-y-4">
          {visible.map((app) => (
            <div
              key={app.id}
              className="bg-white border border-slate-200 rounded-lg p-5 space-y-3"
            >
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2 text-xs text-slate-500">
                    <span className="font-mono-num">{app.work?.workCode}</span>
                    <span aria-hidden="true">·</span>
                    <span>{app.work?.serviceCategory}</span>
                    <span aria-hidden="true">·</span>
                    <StatusIndicator status={app.status} />
                  </div>
                  <h3 className="mt-1 text-base font-semibold text-slate-950">
                    {app.work?.title}
                  </h3>
                </div>

                {app.status === 'Pending' && (
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setConfirmDecision({ app, decision: 'REJECT' })}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-rose-700 bg-white border border-rose-300 rounded-md hover:bg-rose-50"
                    >
                      <X className="w-3.5 h-3.5" />
                      <span>Reject</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDecision({ app, decision: 'ACCEPT' })}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-md"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>Approve & Assign</span>
                    </button>
                  </div>
                )}
              </div>

              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-md grid grid-cols-1 md:grid-cols-4 gap-3 text-xs">
                <div>
                  <div className="text-slate-500">Applicant Vendor</div>
                  <div className="font-semibold text-slate-900 mt-0.5">
                    {app.vendor?.vendorName}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">Proposed Budget</div>
                  <div className="font-mono-num font-semibold text-slate-900 mt-0.5">
                    {formatCurrency(app.proposedBudget)}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">Estimated Completion</div>
                  <div className="font-mono-num font-semibold text-slate-900 mt-0.5">
                    {app.estimatedDays} days
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">Vendor Rating & Risk</div>
                  <div className="flex items-center gap-2 mt-0.5">
                    <StarRatingDisplay rating={app.vendor?.performanceRating ?? 0} />
                    <span aria-hidden="true">·</span>
                    <StatusIndicator status={app.vendor?.riskLevel || 'Low Risk'} />
                  </div>
                </div>
              </div>

              <div className="text-xs text-slate-700 leading-relaxed">
                <span className="font-semibold text-slate-900">Proposal: </span>
                {app.proposal}
              </div>
            </div>
          ))}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(confirmDecision)}
        title={
          confirmDecision?.decision === 'ACCEPT'
            ? 'Approve Application & Assign Project'
            : 'Reject Vendor Application'
        }
        message={
          confirmDecision?.decision === 'ACCEPT'
            ? `Approving ${confirmDecision.app.vendor?.vendorName}'s bid ($${confirmDecision.app.proposedBudget.toLocaleString()}) will automatically create an assigned project, milestone schedule, service contract, and payment ledger.`
            : `Reject ${confirmDecision?.app.vendor?.vendorName}'s proposal for "${confirmDecision?.app.work?.title}"?`
        }
        confirmLabel={confirmDecision?.decision === 'ACCEPT' ? 'Approve & Assign' : 'Reject Bid'}
        danger={confirmDecision?.decision === 'REJECT'}
        onConfirm={handleConfirmDecision}
        onCancel={() => setConfirmDecision(null)}
      />
    </div>
  );
}
