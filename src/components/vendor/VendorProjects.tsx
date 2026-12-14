import React, { useCallback, useEffect, useState } from 'react';
import { CheckSquare, Send, TrendingUp } from 'lucide-react';
import { apiFetch, formatCurrency } from '../../lib/api.ts';
import type { ProjectRecord } from '../../types.ts';
import { Modal, ProgressBar, StatusIndicator } from '../ui/SharedUI.tsx';

export function VendorProjects({
  mode,
  onToast,
}: {
  mode: 'projects' | 'progress';
  onToast: (type: 'success' | 'error', message: string) => void;
}) {
  const [projects, setProjects] = useState<ProjectRecord[]>([]);
  const [loading, setLoading] = useState(true);

  const [progressModal, setProgressModal] = useState<ProjectRecord | null>(null);
  const [progressForm, setProgressForm] = useState({
    completionPercentage: 25,
    status: 'In Progress',
    note: '',
    proofDocument: '',
    milestoneId: '',
    milestoneStatus: 'Completed',
  });

  const [submitModal, setSubmitModal] = useState<ProjectRecord | null>(null);
  const [submitForm, setSubmitForm] = useState({
    submissionNotes: '',
    submissionProofName: '',
  });

  const loadProjects = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{ projects: ProjectRecord[] }>('/api/vendor/projects');
      setProjects(res.projects);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to load assigned projects.');
    } finally {
      setLoading(false);
    }
  }, [onToast]);

  useEffect(() => {
    loadProjects();
  }, [loadProjects]);

  const handleProgressSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!progressModal) return;
    try {
      await apiFetch(`/api/vendor/projects/${progressModal.id}/progress`, {
        method: 'POST',
        body: JSON.stringify({
          completionPercentage: Number(progressForm.completionPercentage),
          status: progressForm.status,
          note: progressForm.note,
          proofDocument: progressForm.proofDocument,
          milestoneId: progressForm.milestoneId ? Number(progressForm.milestoneId) : undefined,
          milestoneStatus: progressForm.milestoneStatus,
        }),
      });
      onToast(
        'success',
        `Progress updated to ${progressForm.completionPercentage}% and company notified.`,
      );
      setProgressModal(null);
      loadProjects();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to update progress.');
    }
  };

  const handleSubmitCompletion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!submitModal) return;
    try {
      await apiFetch(`/api/vendor/projects/${submitModal.id}/submit`, {
        method: 'POST',
        body: JSON.stringify(submitForm),
      });
      onToast(
        'success',
        `Completed work submitted for "${submitModal.projectName}". Pending company approval.`,
      );
      setSubmitModal(null);
      loadProjects();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to submit completion.');
    }
  };

  return (
    <div className="space-y-5">
      <div className="bg-white border border-slate-200 rounded-lg p-4">
        <h2 className="text-sm font-semibold text-slate-950">
          {mode === 'progress' ? 'Task Completion Tracking' : 'My Assigned Projects'}
        </h2>
        <p className="text-xs text-slate-500 mt-0.5">
          Update incremental completion milestones (25% / 50% / 75%), upload completion proofs,
          and submit finished work for company sign-off.
        </p>
      </div>

      {loading ? (
        <div className="h-48 bg-white border border-slate-200 rounded-lg animate-pulse" />
      ) : projects.length === 0 ? (
        <div className="p-10 bg-white border border-slate-200 rounded-lg text-center text-xs text-slate-500">
          You have no assigned projects yet.
        </div>
      ) : (
        <div className="space-y-4">
          {projects.map((p) => (
            <div key={p.id} className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    <span className="font-mono-num">{p.projectCode}</span>
                    <span aria-hidden="true">·</span>
                    <span>Client: {p.company?.companyName}</span>
                    <span aria-hidden="true">·</span>
                    <StatusIndicator status={p.status} />
                  </div>
                  <h3 className="mt-1 text-base font-semibold text-slate-950">{p.projectName}</h3>
                  <p className="text-xs text-slate-600 mt-1 max-w-3xl">{p.description}</p>
                </div>

                {p.status !== 'Completed' && (
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setProgressModal(p);
                        const nextPct = Math.min(100, p.completionPercentage + 25);
                        setProgressForm({
                          completionPercentage: nextPct,
                          status: p.status === 'Not Started' ? 'In Progress' : p.status,
                          note: '',
                          proofDocument: '',
                          milestoneId:
                            p.milestones?.find((m) => m.status !== 'Completed')?.id.toString() || '',
                          milestoneStatus: 'Completed',
                        });
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-900 bg-white border border-slate-300 rounded-md hover:bg-slate-50"
                    >
                      <TrendingUp className="w-3.5 h-3.5" />
                      <span>Update Progress</span>
                    </button>
                    {p.status !== 'Under Review' && (
                      <button
                        type="button"
                        onClick={() => {
                          setSubmitModal(p);
                          setSubmitForm({
                            submissionNotes: '',
                            submissionProofName: `${p.projectCode}_Final_Deliverables.pdf`,
                          });
                        }}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-md"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>Submit Completion</span>
                      </button>
                    )}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 pt-3 border-t border-slate-100 text-xs">
                <div>
                  <div className="text-slate-500">Assigned / Deadline</div>
                  <div className="font-mono-num font-medium text-slate-900 mt-0.5">
                    {p.assignedDate} → {p.deadline}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">Contract Value</div>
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

              {p.reviewFeedback && (
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-md text-xs text-slate-700">
                  <strong>Company Review Note:</strong> {p.reviewFeedback}
                </div>
              )}

              {/* Milestones & Recent Progress History */}
              {p.milestones && p.milestones.length > 0 && (
                <div className="pt-2">
                  <div className="text-xs font-semibold text-slate-800 mb-2 flex items-center gap-1.5">
                    <CheckSquare className="w-3.5 h-3.5 text-blue-700" />
                    <span>Project Milestones</span>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    {p.milestones.map((m) => (
                      <div key={m.id} className="p-3 bg-slate-50 border border-slate-200 rounded text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-slate-900 truncate">{m.title}</span>
                          <span className="font-mono-num text-slate-500">{m.targetPercentage}%</span>
                        </div>
                        <div className="mt-1">
                          <StatusIndicator status={m.status} />
                        </div>
                        <div className="mt-1 text-[11px] font-mono-num text-slate-500">
                          Due: {m.expectedDate}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {p.progressLogs && p.progressLogs.length > 0 && (
                <div className="pt-2">
                  <div className="text-xs font-semibold text-slate-800 mb-1.5">
                    Progress Update History
                  </div>
                  <div className="space-y-1.5 text-xs">
                    {p.progressLogs.slice(0, 3).map((l) => (
                      <div
                        key={l.id}
                        className="flex flex-wrap items-center justify-between gap-2 text-slate-600 bg-slate-50 px-3 py-1.5 rounded"
                      >
                        <span>
                          <strong className="font-mono-num text-slate-900">{l.percentage}%</strong>{' '}
                          ({l.status}) — {l.note}
                        </span>
                        <span className="font-mono-num text-[11px] text-slate-400">
                          {new Date(l.createdAt).toLocaleDateString()}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Update Progress Modal */}
      <Modal
        open={Boolean(progressModal)}
        onClose={() => setProgressModal(null)}
        title={`Update Task Progress · ${progressModal?.projectName ?? ''}`}
      >
        {progressModal && (
          <form onSubmit={handleProgressSave} className="space-y-4">
            <div className="flex items-center gap-2">
              {[25, 50, 75, 100].map((pct) => (
                <button
                  key={pct}
                  type="button"
                  onClick={() =>
                    setProgressForm({
                      ...progressForm,
                      completionPercentage: pct,
                      status: pct === 100 ? 'Under Review' : 'In Progress',
                    })
                  }
                  className={`px-3 py-1.5 text-xs font-mono-num font-semibold rounded border ${
                    progressForm.completionPercentage === pct
                      ? 'bg-blue-700 text-white border-blue-700'
                      : 'bg-white text-slate-700 border-slate-300'
                  }`}
                >
                  {pct}%
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Progress Percentage (%)
                </label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  required
                  value={progressForm.completionPercentage}
                  onChange={(e) =>
                    setProgressForm({
                      ...progressForm,
                      completionPercentage: Number(e.target.value),
                    })
                  }
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md font-mono-num"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Project Status
                </label>
                <select
                  value={progressForm.status}
                  onChange={(e) => setProgressForm({ ...progressForm, status: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
                >
                  <option value="Not Started">Not Started</option>
                  <option value="In Progress">In Progress</option>
                  <option value="Under Review">Under Review</option>
                  <option value="Delayed">Delayed</option>
                </select>
              </div>
            </div>

            {progressModal.milestones && progressModal.milestones.length > 0 && (
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Update Milestone (Optional)
                  </label>
                  <select
                    value={progressForm.milestoneId}
                    onChange={(e) =>
                      setProgressForm({ ...progressForm, milestoneId: e.target.value })
                    }
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md bg-white"
                  >
                    <option value="">None</option>
                    {progressModal.milestones.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.title} ({m.status})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Milestone Status
                  </label>
                  <select
                    value={progressForm.milestoneStatus}
                    onChange={(e) =>
                      setProgressForm({ ...progressForm, milestoneStatus: e.target.value })
                    }
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md bg-white"
                  >
                    <option value="In Progress">In Progress</option>
                    <option value="Completed">Completed</option>
                    <option value="Delayed">Delayed</option>
                  </select>
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Progress Update Note
              </label>
              <textarea
                rows={3}
                required
                value={progressForm.note}
                onChange={(e) => setProgressForm({ ...progressForm, note: e.target.value })}
                placeholder="Describe completed work, field observations, or blockers..."
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Proof / Inspection Document Name (Optional)
              </label>
              <input
                type="text"
                value={progressForm.proofDocument}
                onChange={(e) =>
                  setProgressForm({ ...progressForm, proofDocument: e.target.value })
                }
                placeholder="Milestone_Inspection_Report.pdf"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
              />
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setProgressModal(null)}
                className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-300 rounded-md"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold text-white bg-blue-700 rounded-md"
              >
                Save Progress Update
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Submit Completion Modal */}
      <Modal
        open={Boolean(submitModal)}
        onClose={() => setSubmitModal(null)}
        title={`Submit Completed Work · ${submitModal?.projectName ?? ''}`}
        subtitle="Marks progress 100% Under Review and notifies the hiring company for final approval"
      >
        {submitModal && (
          <form onSubmit={handleSubmitCompletion} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Final Completion Summary Notes
              </label>
              <textarea
                rows={3}
                required
                value={submitForm.submissionNotes}
                onChange={(e) =>
                  setSubmitForm({ ...submitForm, submissionNotes: e.target.value })
                }
                placeholder="Summarize final testing results, site handover details, and warranty notes..."
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Completion Proof Document
              </label>
              <input
                type="text"
                required
                value={submitForm.submissionProofName}
                onChange={(e) =>
                  setSubmitForm({ ...submitForm, submissionProofName: e.target.value })
                }
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setSubmitModal(null)}
                className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-300 rounded-md"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold text-white bg-emerald-700 rounded-md"
              >
                Submit for Company Approval
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
