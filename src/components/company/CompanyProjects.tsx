import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, FileText, Plus, RotateCcw } from 'lucide-react';
import { apiFetch, formatCurrency } from '../../lib/api.ts';
import type { ProjectRecord } from '../../types.ts';
import { Modal, ProgressBar, StatusIndicator } from '../ui/SharedUI.tsx';

export function CompanyProjects({
  mode,
  onToast,
}: {
  mode: 'projects' | 'tracking';
  onToast: (type: 'success' | 'error', message: string) => void;
}) {
  const [projects, setProjects] = useState<ProjectRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<ProjectRecord | null>(null);
  const [reviewModal, setReviewModal] = useState<{
    project: ProjectRecord;
    decision: 'APPROVE' | 'REQUEST_CORRECTIONS';
  } | null>(null);
  const [reviewFeedback, setReviewFeedback] = useState('');

  const [milestoneModal, setMilestoneModal] = useState<ProjectRecord | null>(null);
  const [milestoneForm, setMilestoneForm] = useState({
    title: '',
    description: '',
    startDate: new Date().toISOString().slice(0, 10),
    expectedDate: new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10),
    targetPercentage: '50',
  });

  const loadProjects = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{ projects: ProjectRecord[] }>('/api/company/projects');
      setProjects(res.projects);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to load projects.');
    } finally {
      setLoading(false);
    }
  }, [onToast]);

  useEffect(() => {
    loadProjects();
  }, [loadProjects]);

  const handleReviewSubmission = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewModal) return;
    try {
      await apiFetch(`/api/company/projects/${reviewModal.project.id}/review-submission`, {
        method: 'POST',
        body: JSON.stringify({
          decision: reviewModal.decision,
          feedback: reviewFeedback,
        }),
      });
      onToast(
        'success',
        reviewModal.decision === 'APPROVE'
          ? `Project "${reviewModal.project.projectName}" approved and marked Completed.`
          : `Corrections requested for "${reviewModal.project.projectName}".`,
      );
      setReviewModal(null);
      setReviewFeedback('');
      setSelected(null);
      loadProjects();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Could not submit review decision.');
    }
  };

  const handleAddMilestone = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!milestoneModal) return;
    try {
      await apiFetch(`/api/company/projects/${milestoneModal.id}/milestones`, {
        method: 'POST',
        body: JSON.stringify({
          ...milestoneForm,
          targetPercentage: Number(milestoneForm.targetPercentage),
        }),
      });
      onToast('success', 'Milestone added to project schedule.');
      setMilestoneModal(null);
      setMilestoneForm({
        title: '',
        description: '',
        startDate: new Date().toISOString().slice(0, 10),
        expectedDate: new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10),
        targetPercentage: '50',
      });
      loadProjects();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to add milestone.');
    }
  };

  return (
    <div className="space-y-5">
      <div className="bg-white border border-slate-200 rounded-lg p-4 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-sm font-semibold text-slate-950">
            {mode === 'tracking'
              ? 'Real-Time Task Completion Tracking'
              : 'Assigned Projects'}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {mode === 'tracking'
              ? 'Monitor live milestone progress, review submitted proof packages, and approve or request corrections.'
              : 'All assigned vendor projects with timelines, financial balances, and completion status.'}
          </p>
        </div>
      </div>

      {loading ? (
        <div className="h-52 bg-white border border-slate-200 rounded-lg animate-pulse" />
      ) : projects.length === 0 ? (
        <div className="p-10 bg-white border border-slate-200 rounded-lg text-center text-xs text-slate-500">
          No assigned projects found yet.
        </div>
      ) : (
        <div className="space-y-4">
          {projects.map((p) => (
            <div key={p.id} className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    <span className="font-mono-num">{p.projectCode}</span>
                    <span aria-hidden="true">·</span>
                    <span>Vendor: {p.vendor?.vendorName || 'Assigned Vendor'}</span>
                    <span aria-hidden="true">·</span>
                    <StatusIndicator status={p.status} />
                  </div>
                  <h3 className="text-base font-semibold text-slate-950">{p.projectName}</h3>
                  <p className="text-xs text-slate-600 max-w-3xl">{p.description}</p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {p.status === 'Under Review' && (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setReviewModal({ project: p, decision: 'REQUEST_CORRECTIONS' });
                          setReviewFeedback('');
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-amber-800 bg-amber-50 border border-amber-300 rounded-md hover:bg-amber-100"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Request Corrections</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setReviewModal({ project: p, decision: 'APPROVE' });
                          setReviewFeedback('Deliverables verified and approved.');
                        }}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-md"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Approve Completion</span>
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => setMilestoneModal(p)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Milestone</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelected(p)}
                    className="px-3 py-1.5 text-xs font-semibold text-blue-700 bg-blue-50 border border-blue-200 rounded-md hover:bg-blue-100"
                  >
                    Inspect Details
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-6 gap-3 pt-2 border-t border-slate-100 text-xs">
                <div>
                  <div className="text-slate-500">Assigned Date</div>
                  <div className="font-mono-num font-medium text-slate-900 mt-0.5">
                    {p.assignedDate}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">Start → Deadline</div>
                  <div className="font-mono-num font-medium text-slate-900 mt-0.5">
                    {p.startDate} → {p.deadline}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">Contract Amount</div>
                  <div className="font-mono-num font-semibold text-slate-900 mt-0.5">
                    {formatCurrency(p.contractAmount)}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">Paid / Due</div>
                  <div className="font-mono-num font-medium text-slate-900 mt-0.5">
                    {formatCurrency(p.amountPaid)} / {formatCurrency(p.amountDue)}
                  </div>
                </div>
                <div className="col-span-2">
                  <div className="text-slate-500 mb-1">Completion Progress</div>
                  <ProgressBar percentage={p.completionPercentage} status={p.status} />
                </div>
              </div>

              {p.status === 'Under Review' && p.submissionNotes && (
                <div className="p-3 bg-amber-50 border border-amber-200 rounded-md text-xs text-amber-950 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <strong>Submission Ready for Approval:</strong> {p.submissionNotes}
                  </div>
                  {p.submissionProofName && (
                    <span className="inline-flex items-center gap-1 font-mono-num text-amber-800">
                      <FileText className="w-3.5 h-3.5" />
                      {p.submissionProofName}
                    </span>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Inspect Project Details Modal */}
      <Modal
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={selected?.projectName || 'Project Details'}
        subtitle={
          selected
            ? `${selected.projectCode} · Vendor: ${selected.vendor?.vendorName ?? ''} · Status: ${selected.status}`
            : ''
        }
        maxWidth="max-w-3xl"
      >
        {selected && (
          <div className="space-y-6 text-xs">
            <div>
              <div className="font-semibold text-slate-900 mb-2">
                Task Milestones ({selected.milestones?.length ?? 0})
              </div>
              {!selected.milestones || selected.milestones.length === 0 ? (
                <p className="text-slate-500">No milestones recorded yet.</p>
              ) : (
                <div className="border border-slate-200 rounded divide-y divide-slate-100">
                  {selected.milestones.map((m) => (
                    <div key={m.id} className="p-3 flex items-start justify-between gap-4">
                      <div>
                        <div className="font-semibold text-slate-900">
                          {m.title} ({m.targetPercentage}%)
                        </div>
                        <div className="text-slate-600 mt-0.5">{m.description}</div>
                        <div className="text-slate-500 font-mono-num mt-1">
                          Expected: {m.expectedDate}
                          {m.actualDate ? ` · Actual: ${m.actualDate}` : ''}
                          {m.proofDocument ? ` · Proof: ${m.proofDocument}` : ''}
                        </div>
                      </div>
                      <StatusIndicator status={m.status} />
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div>
              <div className="font-semibold text-slate-900 mb-2">
                Progress Update History ({selected.progressLogs?.length ?? 0})
              </div>
              {!selected.progressLogs || selected.progressLogs.length === 0 ? (
                <p className="text-slate-500">No progress updates logged yet.</p>
              ) : (
                <div className="border border-slate-200 rounded divide-y divide-slate-100">
                  {selected.progressLogs.map((log) => (
                    <div key={log.id} className="p-3">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-slate-900">
                          {log.updatedByName} ({log.percentage}% · {log.status})
                        </span>
                        <span className="font-mono-num text-slate-500">
                          {new Date(log.createdAt).toLocaleDateString()}
                        </span>
                      </div>
                      <p className="text-slate-700 mt-1">{log.note}</p>
                      {log.proofDocument && (
                        <div className="mt-1 font-mono-num text-blue-700">
                          Proof: {log.proofDocument}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* Approve / Request Corrections Modal */}
      <Modal
        open={Boolean(reviewModal)}
        onClose={() => setReviewModal(null)}
        title={
          reviewModal?.decision === 'APPROVE'
            ? 'Approve Project Completion'
            : 'Request Deliverable Corrections'
        }
        subtitle={reviewModal?.project.projectName}
      >
        {reviewModal && (
          <form onSubmit={handleReviewSubmission} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {reviewModal.decision === 'APPROVE'
                  ? 'Approval Sign-Off Notes'
                  : 'Required Corrections / Feedback'}
              </label>
              <textarea
                rows={3}
                required
                value={reviewFeedback}
                onChange={(e) => setReviewFeedback(e.target.value)}
                placeholder={
                  reviewModal.decision === 'APPROVE'
                    ? 'Confirm all deliverables meet specifications...'
                    : 'Explain what items need revision before completion approval...'
                }
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReviewModal(null)}
                className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-300 rounded-md"
              >
                Cancel
              </button>
              <button
                type="submit"
                className={`px-4 py-2 text-xs font-semibold text-white rounded-md ${
                  reviewModal.decision === 'APPROVE'
                    ? 'bg-emerald-700 hover:bg-emerald-800'
                    : 'bg-amber-700 hover:bg-amber-800'
                }`}
              >
                {reviewModal.decision === 'APPROVE' ? 'Confirm Approval' : 'Send Feedback'}
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Add Milestone Modal */}
      <Modal
        open={Boolean(milestoneModal)}
        onClose={() => setMilestoneModal(null)}
        title={`Add Milestone · ${milestoneModal?.projectName ?? ''}`}
      >
        {milestoneModal && (
          <form onSubmit={handleAddMilestone} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Milestone Title
              </label>
              <input
                type="text"
                required
                value={milestoneForm.title}
                onChange={(e) => setMilestoneForm({ ...milestoneForm, title: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Description</label>
              <textarea
                rows={2}
                required
                value={milestoneForm.description}
                onChange={(e) =>
                  setMilestoneForm({ ...milestoneForm, description: e.target.value })
                }
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
              />
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Start Date</label>
                <input
                  type="date"
                  required
                  value={milestoneForm.startDate}
                  onChange={(e) =>
                    setMilestoneForm({ ...milestoneForm, startDate: e.target.value })
                  }
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md font-mono-num"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Expected Date
                </label>
                <input
                  type="date"
                  required
                  value={milestoneForm.expectedDate}
                  onChange={(e) =>
                    setMilestoneForm({ ...milestoneForm, expectedDate: e.target.value })
                  }
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md font-mono-num"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Target %</label>
                <input
                  type="number"
                  min={1}
                  max={100}
                  required
                  value={milestoneForm.targetPercentage}
                  onChange={(e) =>
                    setMilestoneForm({ ...milestoneForm, targetPercentage: e.target.value })
                  }
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md font-mono-num"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setMilestoneModal(null)}
                className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-300 rounded-md"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold text-white bg-slate-950 rounded-md"
              >
                Save Milestone
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
