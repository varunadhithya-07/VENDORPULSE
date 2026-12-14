import React, { useCallback, useEffect, useState } from 'react';
import { Ban, Download, FileText, Pencil, Plus, Printer } from 'lucide-react';
import { apiFetch, formatCurrency } from '../../lib/api.ts';
import { downloadContractPdf, printOrDownloadContract } from '../../lib/contractPdf.ts';
import type { ContractRecord, ProjectRecord } from '../../types.ts';
import { ConfirmDialog, Modal, StatusIndicator } from '../ui/SharedUI.tsx';

export function CompanyContracts({
  onToast,
}: {
  onToast: (type: 'success' | 'error', message: string) => void;
}) {
  const [contracts, setContracts] = useState<ContractRecord[]>([]);
  const [projects, setProjects] = useState<ProjectRecord[]>([]);
  const [loading, setLoading] = useState(true);

  const [createOpen, setCreateOpen] = useState(false);
  const [editContract, setEditContract] = useState<ContractRecord | null>(null);
  const [terminateTarget, setTerminateTarget] = useState<ContractRecord | null>(null);
  const [previewContract, setPreviewContract] = useState<ContractRecord | null>(null);

  const [form, setForm] = useState({
    projectId: '',
    title: '',
    startDate: new Date().toISOString().slice(0, 10),
    endDate: new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10),
    totalAmount: '',
    documentName: 'Master_Service_Agreement.pdf',
    termsSummary: '',
  });

  const loadContracts = useCallback(async () => {
    setLoading(true);
    try {
      const [ctrRes, projRes] = await Promise.all([
        apiFetch<{ contracts: ContractRecord[] }>('/api/company/contracts'),
        apiFetch<{ projects: ProjectRecord[] }>('/api/company/projects'),
      ]);
      setContracts(ctrRes.contracts);
      setProjects(projRes.projects);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to load contracts.');
    } finally {
      setLoading(false);
    }
  }, [onToast]);

  useEffect(() => {
    loadContracts();
  }, [loadContracts]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/company/contracts', {
        method: 'POST',
        body: JSON.stringify({
          ...form,
          projectId: Number(form.projectId),
          totalAmount: Number(form.totalAmount),
        }),
      });
      onToast('success', 'Contract created and synced with expiry tracker.');
      setCreateOpen(false);
      loadContracts();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to create contract.');
    }
  };

  const handleEditSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editContract) return;
    try {
      await apiFetch(`/api/company/contracts/${editContract.id}`, {
        method: 'PUT',
        body: JSON.stringify(editContract),
      });
      onToast('success', 'Contract updated and amount due recalculated.');
      setEditContract(null);
      loadContracts();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to update contract.');
    }
  };

  const handleTerminateConfirm = async () => {
    if (!terminateTarget) return;
    try {
      await apiFetch(`/api/company/contracts/${terminateTarget.id}/terminate`, {
        method: 'POST',
      });
      onToast('success', `Contract ${terminateTarget.contractCode} terminated.`);
      setTerminateTarget(null);
      loadContracts();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to terminate contract.');
    }
  };

  return (
    <div className="space-y-5">
      <div className="bg-white border border-slate-200 rounded-lg p-4 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-sm font-semibold text-slate-950">Contract Management</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Automatic balance calculation (Amount Due = Total - Paid) and 7-day expiry tracking.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            if (projects.length > 0) {
              setForm((prev) => ({
                ...prev,
                projectId: String(projects[0].id),
                title: projects[0].projectName,
                totalAmount: String(projects[0].contractAmount),
                endDate: projects[0].deadline,
              }));
            }
            setCreateOpen(true);
          }}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-slate-950 hover:bg-slate-800 rounded-md whitespace-nowrap"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Create Contract</span>
        </button>
      </div>

      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                <th className="py-3 px-3">Contract ID</th>
                <th className="py-3 px-3">Project / Title</th>
                <th className="py-3 px-3">Vendor</th>
                <th className="py-3 px-3">Start → End</th>
                <th className="py-3 px-3 text-right">Total Amount</th>
                <th className="py-3 px-3 text-right">Paid</th>
                <th className="py-3 px-3 text-right">Amount Due</th>
                <th className="py-3 px-3">Status</th>
                <th className="py-3 px-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {loading ? (
                <tr>
                  <td colSpan={9} className="py-8 text-center text-slate-500">
                    Loading contracts...
                  </td>
                </tr>
              ) : contracts.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-10 text-center text-slate-500">
                    No contracts found.
                  </td>
                </tr>
              ) : (
                contracts.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50">
                    <td className="py-3 px-3 font-mono-num text-slate-700 whitespace-nowrap">
                      {c.contractCode}
                    </td>
                    <td className="py-3 px-3 font-medium text-slate-900">
                      <div>{c.title}</div>
                      <div className="text-[11px] font-mono-num text-slate-500">
                        {c.documentName}
                      </div>
                    </td>
                    <td className="py-3 px-3 text-slate-700">{c.vendorName}</td>
                    <td className="py-3 px-3 font-mono-num text-slate-600 whitespace-nowrap">
                      <div>
                        {c.startDate} → {c.endDate}
                      </div>
                      {c.isExpiringWithin7Days && (
                        <div className="text-[11px] font-semibold text-amber-700">
                          Expires in {c.daysRemaining}d
                        </div>
                      )}
                      {c.isExpired && (
                        <div className="text-[11px] font-semibold text-rose-700">
                          Expired {Math.abs(c.daysRemaining)}d ago
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-3 text-right font-mono-num font-semibold text-slate-900">
                      {formatCurrency(c.totalAmount)}
                    </td>
                    <td className="py-3 px-3 text-right font-mono-num text-emerald-700">
                      {formatCurrency(c.amountPaid)}
                    </td>
                    <td className="py-3 px-3 text-right font-mono-num font-semibold text-slate-900">
                      {formatCurrency(c.amountDue)}
                    </td>
                    <td className="py-3 px-3">
                      <StatusIndicator status={c.status} />
                    </td>
                    <td className="py-3 px-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setPreviewContract(c)}
                          className="p-1.5 text-slate-500 hover:text-blue-700 rounded hover:bg-slate-100"
                          title="View contract summary"
                        >
                          <FileText className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditContract(c)}
                          className="p-1.5 text-slate-500 hover:text-slate-900 rounded hover:bg-slate-100"
                          title="Edit contract"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        {c.status !== 'Terminated' && (
                          <button
                            type="button"
                            onClick={() => setTerminateTarget(c)}
                            className="p-1.5 text-slate-500 hover:text-rose-700 rounded hover:bg-slate-100"
                            title="Terminate contract"
                          >
                            <Ban className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create Contract Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create New Contract"
      >
        <form onSubmit={handleCreate} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Assigned Project
            </label>
            <select
              required
              value={form.projectId}
              onChange={(e) => {
                const p = projects.find((pr) => pr.id === Number(e.target.value));
                setForm({
                  ...form,
                  projectId: e.target.value,
                  title: p ? p.projectName : form.title,
                  totalAmount: p ? String(p.contractAmount) : form.totalAmount,
                  endDate: p ? p.deadline : form.endDate,
                });
              }}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
            >
              <option value="">Select project...</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.projectCode} — {p.projectName} ({p.vendor?.vendorName})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Contract Title
            </label>
            <input
              type="text"
              required
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
            />
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Start Date</label>
              <input
                type="date"
                required
                value={form.startDate}
                onChange={(e) => setForm({ ...form, startDate: e.target.value })}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md font-mono-num"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">End Date</label>
              <input
                type="date"
                required
                value={form.endDate}
                onChange={(e) => setForm({ ...form, endDate: e.target.value })}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md font-mono-num"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Total Amount ($)
              </label>
              <input
                type="number"
                required
                min={1}
                value={form.totalAmount}
                onChange={(e) => setForm({ ...form, totalAmount: e.target.value })}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md font-mono-num"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Contract Document Filename
            </label>
            <input
              type="text"
              required
              value={form.documentName}
              onChange={(e) => setForm({ ...form, documentName: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Terms Summary</label>
            <textarea
              rows={2}
              value={form.termsSummary}
              onChange={(e) => setForm({ ...form, termsSummary: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-300 rounded-md"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-xs font-semibold text-white bg-slate-950 rounded-md"
            >
              Create Contract
            </button>
          </div>
        </form>
      </Modal>

      {/* Edit Contract Modal */}
      <Modal
        open={Boolean(editContract)}
        onClose={() => setEditContract(null)}
        title={`Edit Contract · ${editContract?.contractCode ?? ''}`}
      >
        {editContract && (
          <form onSubmit={handleEditSave} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Title</label>
              <input
                type="text"
                required
                value={editContract.title}
                onChange={(e) => setEditContract({ ...editContract, title: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
              />
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Start Date</label>
                <input
                  type="date"
                  required
                  value={editContract.startDate}
                  onChange={(e) =>
                    setEditContract({ ...editContract, startDate: e.target.value })
                  }
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md font-mono-num"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">End Date</label>
                <input
                  type="date"
                  required
                  value={editContract.endDate}
                  onChange={(e) =>
                    setEditContract({ ...editContract, endDate: e.target.value })
                  }
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md font-mono-num"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Total Amount ($)
                </label>
                <input
                  type="number"
                  required
                  value={editContract.totalAmount}
                  onChange={(e) =>
                    setEditContract({ ...editContract, totalAmount: Number(e.target.value) })
                  }
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md font-mono-num"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Terms Summary
              </label>
              <textarea
                rows={2}
                value={editContract.termsSummary}
                onChange={(e) =>
                  setEditContract({ ...editContract, termsSummary: e.target.value })
                }
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditContract(null)}
                className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-300 rounded-md"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold text-white bg-slate-950 rounded-md"
              >
                Save Contract
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Printable Contract Document Summary Modal */}
      <Modal
        open={Boolean(previewContract)}
        onClose={() => setPreviewContract(null)}
        title={`Agreement Summary · ${previewContract?.contractCode ?? ''}`}
      >
        {previewContract && (
          <div className="space-y-4 text-xs text-slate-700">
            <div className="p-5 border border-slate-200 rounded-md bg-slate-50 space-y-3">
              <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                <div>
                  <div className="font-display font-bold text-base text-slate-950">
                    {previewContract.title}
                  </div>
                  <div className="font-mono-num text-slate-500">
                    {previewContract.contractCode} · Document: {previewContract.documentName}
                  </div>
                </div>
                <StatusIndicator status={previewContract.status} />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <span className="text-slate-500">Company:</span>{' '}
                  <strong>{previewContract.companyName}</strong>
                </div>
                <div>
                  <span className="text-slate-500">Vendor:</span>{' '}
                  <strong>{previewContract.vendorName}</strong>
                </div>
                <div>
                  <span className="text-slate-500">Effective Period:</span>{' '}
                  <strong className="font-mono-num">
                    {previewContract.startDate} to {previewContract.endDate}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-500">Total / Paid / Due:</span>{' '}
                  <strong className="font-mono-num">
                    {formatCurrency(previewContract.totalAmount)} /{' '}
                    {formatCurrency(previewContract.amountPaid)} /{' '}
                    {formatCurrency(previewContract.amountDue)}
                  </strong>
                </div>
              </div>

              <div className="pt-2 border-t border-slate-200">
                <div className="font-semibold text-slate-900 mb-1">Key Contractual Terms</div>
                <p>{previewContract.termsSummary || 'Standard Master Service Agreement terms apply.'}</p>
              </div>
            </div>
            <div className="flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  const filename = downloadContractPdf(previewContract);
                  onToast('success', `Downloaded ${filename}.`);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 rounded-md"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download PDF</span>
              </button>
              <button
                type="button"
                onClick={() => printOrDownloadContract(previewContract, onToast)}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-slate-950 hover:bg-slate-800 rounded-md"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print Agreement</span>
              </button>
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(terminateTarget)}
        title="Terminate Contract"
        message={`Terminate contract ${terminateTarget?.contractCode} (${terminateTarget?.title}) with ${terminateTarget?.vendorName}? The vendor will be notified immediately.`}
        confirmLabel="Terminate Contract"
        danger
        onConfirm={handleTerminateConfirm}
        onCancel={() => setTerminateTarget(null)}
      />
    </div>
  );
}
