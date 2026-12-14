import React, { useCallback, useEffect, useState } from 'react';
import { Pencil, Plus, Trash2, UserCheck, Users } from 'lucide-react';
import { apiFetch, formatCurrency } from '../../lib/api.ts';
import { SERVICE_CATEGORIES, type VendorProfile, type WorkOpportunity } from '../../types.ts';
import { ConfirmDialog, Modal, StatusIndicator } from '../ui/SharedUI.tsx';

export function CompanyWorkList({
  onToast,
  onGoToApplications,
}: {
  onToast: (type: 'success' | 'error', message: string) => void;
  onGoToApplications: () => void;
}) {
  const [workList, setWorkList] = useState<WorkOpportunity[]>([]);
  const [allVendors, setAllVendors] = useState<VendorProfile[]>([]);
  const [loading, setLoading] = useState(true);

  const [createOpen, setCreateOpen] = useState(false);
  const [editWork, setEditWork] = useState<WorkOpportunity | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<WorkOpportunity | null>(null);
  const [assignTarget, setAssignTarget] = useState<WorkOpportunity | null>(null);
  const [selectedVendorIds, setSelectedVendorIds] = useState<number[]>([]);
  const [assignBudget, setAssignBudget] = useState('');

  const [form, setForm] = useState({
    title: '',
    description: '',
    serviceCategory: SERVICE_CATEGORIES[0] as string,
    requiredSkills: '',
    location: '',
    budget: '',
    expectedStartDate: new Date(Date.now() + 5 * 86400000).toISOString().slice(0, 10),
    deadline: new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10),
    priority: 'Medium',
    vendorsRequired: '1',
    additionalRequirements: '',
    attachmentName: '',
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [workRes, vendorRes] = await Promise.all([
        apiFetch<{ workList: WorkOpportunity[] }>('/api/company/work'),
        apiFetch<{ vendors: VendorProfile[] }>('/api/company/vendors?scope=all'),
      ]);
      setWorkList(workRes.workList);
      setAllVendors(vendorRes.vendors);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to load work list.');
    } finally {
      setLoading(false);
    }
  }, [onToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/company/work', {
        method: 'POST',
        body: JSON.stringify({
          ...form,
          budget: Number(form.budget),
          vendorsRequired: Number(form.vendorsRequired || 1),
        }),
      });
      onToast(
        'success',
        `Work "${form.title}" published. Matching ${form.serviceCategory} vendors were notified.`,
      );
      setCreateOpen(false);
      setForm({
        title: '',
        description: '',
        serviceCategory: SERVICE_CATEGORIES[0],
        requiredSkills: '',
        location: '',
        budget: '',
        expectedStartDate: new Date(Date.now() + 5 * 86400000).toISOString().slice(0, 10),
        deadline: new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10),
        priority: 'Medium',
        vendorsRequired: '1',
        additionalRequirements: '',
        attachmentName: '',
      });
      loadData();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to publish work.');
    }
  };

  const handleEditSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editWork) return;
    try {
      await apiFetch(`/api/company/work/${editWork.id}`, {
        method: 'PUT',
        body: JSON.stringify(editWork),
      });
      onToast('success', 'Work opportunity updated.');
      setEditWork(null);
      loadData();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to update work.');
    }
  };

  const handleDeleteConfirm = async () => {
    if (!deleteTarget) return;
    try {
      await apiFetch(`/api/company/work/${deleteTarget.id}`, { method: 'DELETE' });
      onToast('success', 'Work opportunity deleted.');
      setDeleteTarget(null);
      loadData();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to delete work.');
    }
  };

  const handleDirectAssign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignTarget || selectedVendorIds.length === 0) return;
    try {
      await apiFetch(`/api/company/work/${assignTarget.id}/assign`, {
        method: 'POST',
        body: JSON.stringify({
          vendorIds: selectedVendorIds,
          contractAmount: Number(assignBudget || assignTarget.budget),
        }),
      });
      onToast(
        'success',
        `Assigned "${assignTarget.title}" to ${selectedVendorIds.length} vendor(s).`,
      );
      setAssignTarget(null);
      setSelectedVendorIds([]);
      loadData();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to assign vendor.');
    }
  };

  return (
    <div className="space-y-5">
      <div className="bg-white border border-slate-200 rounded-lg p-4 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-sm font-semibold text-slate-950">Company Work List</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Publish scopes for external vendors, manage proposals, or assign contractors directly.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setCreateOpen(true)}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-slate-950 hover:bg-slate-800 rounded-md whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          <span>Publish Work Opportunity</span>
        </button>
      </div>

      {loading ? (
        <div className="h-48 bg-white border border-slate-200 rounded-lg animate-pulse" />
      ) : workList.length === 0 ? (
        <div className="p-10 bg-white border border-slate-200 rounded-lg text-center">
          <p className="text-sm text-slate-600">No work opportunities published yet.</p>
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="mt-4 px-4 py-2 text-xs font-semibold text-white bg-slate-950 rounded-md"
          >
            Publish First Work Scope
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {workList.map((w) => (
            <div
              key={w.id}
              className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-5"
            >
              <div className="space-y-2 flex-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                  <span className="font-mono-num">{w.workCode}</span>
                  <span aria-hidden="true">·</span>
                  <span>{w.serviceCategory}</span>
                  <span aria-hidden="true">·</span>
                  <span>Priority: {w.priority}</span>
                  <span aria-hidden="true">·</span>
                  <StatusIndicator status={w.status} />
                </div>
                <h3 className="text-base font-semibold text-slate-950">{w.title}</h3>
                <p className="text-xs text-slate-600 leading-relaxed max-w-3xl">{w.description}</p>
                <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-slate-600 pt-1">
                  <span>
                    Budget:{' '}
                    <strong className="font-mono-num text-slate-900">
                      {formatCurrency(w.budget)}
                    </strong>
                  </span>
                  <span>
                    Location: <strong>{w.location}</strong>
                  </span>
                  <span>
                    Window:{' '}
                    <strong className="font-mono-num">
                      {w.expectedStartDate} → {w.deadline}
                    </strong>
                  </span>
                  <span>
                    Skills: <strong>{w.requiredSkills}</strong>
                  </span>
                  <span>
                    Vendors Needed: <strong className="font-mono-num">{w.vendorsRequired}</strong>
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={onGoToApplications}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-50 border border-slate-300 rounded-md hover:bg-slate-100 whitespace-nowrap"
                >
                  <Users className="w-3.5 h-3.5" />
                  <span>
                    Applications ({w.applicationCount ?? 0})
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAssignTarget(w);
                    setAssignBudget(String(w.budget));
                    setSelectedVendorIds([]);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-md whitespace-nowrap"
                >
                  <UserCheck className="w-3.5 h-3.5" />
                  <span>Assign Vendor</span>
                </button>
                <button
                  type="button"
                  onClick={() => setEditWork(w)}
                  className="p-2 text-slate-500 hover:text-slate-900 border border-slate-200 rounded-md hover:bg-slate-50"
                  title="Edit work"
                >
                  <Pencil className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setDeleteTarget(w)}
                  className="p-2 text-slate-500 hover:text-rose-700 border border-slate-200 rounded-md hover:bg-slate-50"
                  title="Delete work"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Publish Work Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Publish New Work Opportunity"
        subtitle="Matching registered vendors in the selected category will be alerted automatically"
        maxWidth="max-w-3xl"
      >
        <form onSubmit={handlePublish} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">Work Title</label>
              <input
                type="text"
                required
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder="e.g., Office Building Main Electrical Panel Maintenance"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Required Service Category
              </label>
              <select
                value={form.serviceCategory}
                onChange={(e) => setForm({ ...form, serviceCategory: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
              >
                {SERVICE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Required Skills
              </label>
              <input
                type="text"
                required
                value={form.requiredSkills}
                onChange={(e) => setForm({ ...form, requiredSkills: e.target.value })}
                placeholder="NFPA 70E, Thermal Diagnostics"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Project Location
              </label>
              <input
                type="text"
                required
                value={form.location}
                onChange={(e) => setForm({ ...form, location: e.target.value })}
                placeholder="San Francisco, CA"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Budget ($)</label>
              <input
                type="number"
                required
                min={100}
                value={form.budget}
                onChange={(e) => setForm({ ...form, budget: e.target.value })}
                placeholder="25000"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md font-mono-num"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Expected Starting Date
              </label>
              <input
                type="date"
                required
                value={form.expectedStartDate}
                onChange={(e) => setForm({ ...form, expectedStartDate: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md font-mono-num"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Deadline</label>
              <input
                type="date"
                required
                value={form.deadline}
                onChange={(e) => setForm({ ...form, deadline: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md font-mono-num"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Priority</label>
              <select
                value={form.priority}
                onChange={(e) => setForm({ ...form, priority: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
              >
                <option value="Low">Low</option>
                <option value="Medium">Medium</option>
                <option value="High">High</option>
                <option value="Critical">Critical</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Vendors Required
              </label>
              <input
                type="number"
                min={1}
                max={10}
                required
                value={form.vendorsRequired}
                onChange={(e) => setForm({ ...form, vendorsRequired: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md font-mono-num"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Work Description
            </label>
            <textarea
              rows={3}
              required
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder="Detailed scope of work, deliverables, and site specifications..."
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Additional Requirements
              </label>
              <input
                type="text"
                value={form.additionalRequirements}
                onChange={(e) => setForm({ ...form, additionalRequirements: e.target.value })}
                placeholder="OSHA-30, weekend access window..."
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Attachment Document Name (Optional)
              </label>
              <input
                type="text"
                value={form.attachmentName}
                onChange={(e) => setForm({ ...form, attachmentName: e.target.value })}
                placeholder="Scope_Specification_v1.pdf"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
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
              Publish Work
            </button>
          </div>
        </form>
      </Modal>

      {/* Edit Work Modal */}
      <Modal
        open={Boolean(editWork)}
        onClose={() => setEditWork(null)}
        title={`Edit Work · ${editWork?.workCode ?? ''}`}
      >
        {editWork && (
          <form onSubmit={handleEditSave} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Work Title</label>
              <input
                type="text"
                required
                value={editWork.title}
                onChange={(e) => setEditWork({ ...editWork, title: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Budget ($)</label>
                <input
                  type="number"
                  required
                  value={editWork.budget}
                  onChange={(e) => setEditWork({ ...editWork, budget: Number(e.target.value) })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md font-mono-num"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Deadline</label>
                <input
                  type="date"
                  required
                  value={editWork.deadline}
                  onChange={(e) => setEditWork({ ...editWork, deadline: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md font-mono-num"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Status</label>
                <select
                  value={editWork.status}
                  onChange={(e) => setEditWork({ ...editWork, status: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
                >
                  <option value="Open">Open</option>
                  <option value="Applications Received">Applications Received</option>
                  <option value="Assigned">Assigned</option>
                  <option value="In Progress">In Progress</option>
                  <option value="Completed">Completed</option>
                  <option value="Cancelled">Cancelled</option>
                </select>
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Description</label>
              <textarea
                rows={3}
                required
                value={editWork.description}
                onChange={(e) => setEditWork({ ...editWork, description: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditWork(null)}
                className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-300 rounded-md"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold text-white bg-slate-950 rounded-md"
              >
                Save Changes
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Direct Assign Vendor(s) Modal */}
      <Modal
        open={Boolean(assignTarget)}
        onClose={() => setAssignTarget(null)}
        title={`Assign Vendor(s) · ${assignTarget?.title ?? ''}`}
        subtitle="Select one or multiple vendors to assign directly; projects, contracts, and payment ledgers will be provisioned automatically."
      >
        {assignTarget && (
          <form onSubmit={handleDirectAssign} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Contract Amount per Assignment ($)
              </label>
              <input
                type="number"
                required
                min={100}
                value={assignBudget}
                onChange={(e) => setAssignBudget(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md font-mono-num"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-2">
                Select Vendors ({selectedVendorIds.length} selected)
              </label>
              <div className="max-h-60 overflow-y-auto border border-slate-200 rounded-md divide-y divide-slate-100">
                {allVendors.map((v) => {
                  const checked = selectedVendorIds.includes(v.id);
                  const categoryMatch = v.serviceCategory === assignTarget.serviceCategory;
                  return (
                    <label
                      key={v.id}
                      className="flex items-center justify-between gap-3 p-3 hover:bg-slate-50 cursor-pointer"
                    >
                      <div className="flex items-center gap-3">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) => {
                            if (e.target.checked) {
                              setSelectedVendorIds((prev) => [...prev, v.id]);
                            } else {
                              setSelectedVendorIds((prev) => prev.filter((id) => id !== v.id));
                            }
                          }}
                          className="rounded border-slate-300"
                        />
                        <div>
                          <div className="text-xs font-semibold text-slate-900">
                            {v.vendorName}{' '}
                            {categoryMatch && (
                              <span className="text-[11px] font-medium text-blue-700">
                                · Category Match
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {v.serviceCategory} · Risk: {v.riskLevel} ({v.riskScore})
                          </div>
                        </div>
                      </div>
                    </label>
                  );
                })}
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setAssignTarget(null)}
                className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-300 rounded-md"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={selectedVendorIds.length === 0}
                className="px-4 py-2 text-xs font-semibold text-white bg-blue-700 rounded-md disabled:opacity-50"
              >
                Assign Selected Vendor(s)
              </button>
            </div>
          </form>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Work Opportunity"
        message={`Delete "${deleteTarget?.title}"? Pending applications for this work item will also be removed.`}
        confirmLabel="Delete Work"
        danger
        onConfirm={handleDeleteConfirm}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
