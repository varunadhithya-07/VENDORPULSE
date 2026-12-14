import React, { useCallback, useEffect, useState } from 'react';
import { Building2, Search, Send } from 'lucide-react';
import { apiFetch, formatCurrency } from '../../lib/api.ts';
import type { WorkOpportunity } from '../../types.ts';
import { Modal, StarRatingDisplay, StatusIndicator } from '../ui/SharedUI.tsx';

export function VendorAvailableWork({
  onToast,
  onApplied,
}: {
  onToast: (type: 'success' | 'error', message: string) => void;
  onApplied: () => void;
}) {
  const [works, setWorks] = useState<WorkOpportunity[]>([]);
  const [vendorCategory, setVendorCategory] = useState('');
  const [filterMode, setFilterMode] = useState<'matching' | 'all'>('matching');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  const [applyTarget, setApplyTarget] = useState<WorkOpportunity | null>(null);
  const [applyForm, setApplyForm] = useState({
    proposal: '',
    estimatedDays: '14',
    proposedBudget: '',
  });

  const loadWork = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ filter: filterMode, search });
      const res = await apiFetch<{
        workOpportunities: WorkOpportunity[];
        vendorCategory: string;
      }>(`/api/vendor/work?${params.toString()}`);
      setWorks(res.workOpportunities);
      setVendorCategory(res.vendorCategory);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to load available work.');
    } finally {
      setLoading(false);
    }
  }, [filterMode, search, onToast]);

  useEffect(() => {
    loadWork();
  }, [loadWork]);

  const handleApplySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!applyTarget) return;
    try {
      await apiFetch(`/api/vendor/work/${applyTarget.id}/apply`, {
        method: 'POST',
        body: JSON.stringify({
          proposal: applyForm.proposal,
          estimatedDays: Number(applyForm.estimatedDays),
          proposedBudget: Number(applyForm.proposedBudget),
        }),
      });
      onToast('success', `Proposal submitted for "${applyTarget.title}".`);
      setApplyTarget(null);
      setApplyForm({ proposal: '', estimatedDays: '14', proposedBudget: '' });
      onApplied();
      loadWork();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to submit application.');
    }
  };

  return (
    <div className="space-y-5">
      <div className="bg-white border border-slate-200 rounded-lg p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3 flex-1 min-w-[260px]">
          <div className="relative flex-1 max-w-xs">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search title, skills, location..."
              className="w-full pl-9 pr-3 py-2 text-xs border border-slate-300 rounded-md"
            />
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md text-xs">
            <button
              type="button"
              onClick={() => setFilterMode('matching')}
              className={`px-3 py-1.5 rounded font-medium ${
                filterMode === 'matching'
                  ? 'bg-white text-slate-950 shadow-sm'
                  : 'text-slate-600'
              }`}
            >
              Matching ({vendorCategory || 'My Category'})
            </button>
            <button
              type="button"
              onClick={() => setFilterMode('all')}
              className={`px-3 py-1.5 rounded font-medium ${
                filterMode === 'all' ? 'bg-white text-slate-950 shadow-sm' : 'text-slate-600'
              }`}
            >
              All Open Work
            </button>
          </div>
        </div>
      </div>

      {loading ? (
        <div className="h-48 bg-white border border-slate-200 rounded-lg animate-pulse" />
      ) : works.length === 0 ? (
        <div className="p-10 bg-white border border-slate-200 rounded-lg text-center space-y-2">
          <p className="text-sm text-slate-700">
            No open opportunities found in {filterMode === 'matching' ? vendorCategory : 'any category'}.
          </p>
          {filterMode === 'matching' && (
            <button
              type="button"
              onClick={() => setFilterMode('all')}
              className="text-xs font-semibold text-blue-700 hover:underline"
            >
              Browse All Open Categories
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {works.map((w) => (
            <div key={w.id} className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    <span className="font-mono-num">{w.workCode}</span>
                    <span aria-hidden="true">·</span>
                    <span>{w.serviceCategory}</span>
                    <span aria-hidden="true">·</span>
                    <span>Priority: {w.priority}</span>
                    <span aria-hidden="true">·</span>
                    <StatusIndicator status={w.status} />
                  </div>
                  <h3 className="mt-1 text-base font-semibold text-slate-950">{w.title}</h3>
                </div>

                {w.myApplication ? (
                  <div className="px-3 py-1.5 bg-slate-100 rounded-md text-xs font-medium text-slate-700">
                    Applied · <StatusIndicator status={w.myApplication.status} />
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setApplyTarget(w);
                      setApplyForm({
                        proposal: '',
                        estimatedDays: '14',
                        proposedBudget: String(w.budget),
                      });
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-md whitespace-nowrap"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>Apply for Work</span>
                  </button>
                )}
              </div>

              <p className="text-xs text-slate-700 leading-relaxed">{w.description}</p>

              <div className="p-3 bg-slate-50 border border-slate-200 rounded-md grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div>
                  <div className="text-slate-500">Hiring Company</div>
                  <div className="font-semibold text-slate-900 mt-0.5 flex items-center gap-1.5">
                    <Building2 className="w-3.5 h-3.5 text-slate-400" />
                    <span>{w.company?.companyName}</span>
                  </div>
                  {w.company && <StarRatingDisplay rating={w.company.averageRating} />}
                </div>
                <div>
                  <div className="text-slate-500">Target Budget</div>
                  <div className="font-mono-num font-semibold text-slate-950 mt-0.5">
                    {formatCurrency(w.budget)}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">Timeline</div>
                  <div className="font-mono-num text-slate-800 mt-0.5">
                    {w.expectedStartDate} → {w.deadline}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">Location & Skills</div>
                  <div className="text-slate-800 mt-0.5">
                    {w.location} · {w.requiredSkills}
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Apply Modal */}
      <Modal
        open={Boolean(applyTarget)}
        onClose={() => setApplyTarget(null)}
        title={`Submit Proposal · ${applyTarget?.title ?? ''}`}
        subtitle={
          applyTarget
            ? `${applyTarget.company?.companyName} · Budget: ${formatCurrency(applyTarget.budget)} · Deadline: ${applyTarget.deadline}`
            : ''
        }
      >
        {applyTarget && (
          <form onSubmit={handleApplySubmit} className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Proposed Bid Amount ($)
                </label>
                <input
                  type="number"
                  required
                  min={100}
                  value={applyForm.proposedBudget}
                  onChange={(e) => setApplyForm({ ...applyForm, proposedBudget: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md font-mono-num"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Estimated Completion Time (Days)
                </label>
                <input
                  type="number"
                  required
                  min={1}
                  value={applyForm.estimatedDays}
                  onChange={(e) => setApplyForm({ ...applyForm, estimatedDays: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md font-mono-num"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Technical Proposal & Execution Plan
              </label>
              <textarea
                rows={4}
                required
                value={applyForm.proposal}
                onChange={(e) => setApplyForm({ ...applyForm, proposal: e.target.value })}
                placeholder="Outline your team certifications, crew size, equipment readiness, and execution milestones..."
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setApplyTarget(null)}
                className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-300 rounded-md"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold text-white bg-blue-700 rounded-md"
              >
                Submit Proposal
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
