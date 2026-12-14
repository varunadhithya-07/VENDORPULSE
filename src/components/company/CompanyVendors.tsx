import React, { useCallback, useEffect, useState } from 'react';
import { Download, Eye, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { apiFetch, exportToCsv, formatCurrency } from '../../lib/api.ts';
import {
  SERVICE_CATEGORIES,
  type ComplianceDocument,
  type ContractRecord,
  type IncidentRecord,
  type ProjectRecord,
  type ReviewRecord,
  type RiskAssessment,
  type VendorProfile,
} from '../../types.ts';
import { ConfirmDialog, Modal, StarRatingDisplay, StatusIndicator } from '../ui/SharedUI.tsx';

export function CompanyVendors({
  onToast,
}: {
  onToast: (type: 'success' | 'error', message: string) => void;
}) {
  const [vendors, setVendors] = useState<VendorProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('ALL');
  const [riskLevel, setRiskLevel] = useState('ALL');
  const [scope, setScope] = useState<'associated' | 'all'>('associated');

  const [addOpen, setAddOpen] = useState(false);
  const [editVendor, setEditVendor] = useState<VendorProfile | null>(null);
  const [removeTarget, setRemoveTarget] = useState<VendorProfile | null>(null);
  const [detailData, setDetailData] = useState<{
    vendor: VendorProfile;
    projects: ProjectRecord[];
    contracts: ContractRecord[];
    reviews: ReviewRecord[];
    documents: ComplianceDocument[];
    incidents: IncidentRecord[];
    riskAssessment: RiskAssessment | null;
  } | null>(null);

  const [form, setForm] = useState({
    vendorName: '',
    contactPerson: '',
    email: '',
    phone: '',
    address: '',
    serviceCategory: SERVICE_CATEGORIES[0] as string,
    businessDescription: '',
    status: 'Active',
  });

  const loadVendors = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        search,
        category,
        riskLevel,
        scope,
      });
      const res = await apiFetch<{ vendors: VendorProfile[] }>(
        `/api/company/vendors?${params.toString()}`,
      );
      setVendors(res.vendors);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to load vendors.');
    } finally {
      setLoading(false);
    }
  }, [search, category, riskLevel, scope, onToast]);

  useEffect(() => {
    loadVendors();
  }, [loadVendors]);

  const handleOpenProfile = async (v: VendorProfile) => {
    try {
      const res = await apiFetch<NonNullable<typeof detailData>>(`/api/company/vendors/${v.id}`);
      setDetailData(res);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Could not load vendor history.');
    }
  };

  const handleAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/company/vendors', {
        method: 'POST',
        body: JSON.stringify(form),
      });
      onToast('success', `Vendor "${form.vendorName}" added to your roster.`);
      setAddOpen(false);
      setForm({
        vendorName: '',
        contactPerson: '',
        email: '',
        phone: '',
        address: '',
        serviceCategory: SERVICE_CATEGORIES[0],
        businessDescription: '',
        status: 'Active',
      });
      loadVendors();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to add vendor.');
    }
  };

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editVendor) return;
    try {
      await apiFetch(`/api/company/vendors/${editVendor.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          vendorName: editVendor.vendorName,
          contactPerson: editVendor.contactPerson,
          phone: editVendor.phone,
          address: editVendor.address,
          serviceCategory: editVendor.serviceCategory,
          businessDescription: editVendor.businessDescription,
          status: editVendor.status,
        }),
      });
      onToast('success', 'Vendor details updated.');
      setEditVendor(null);
      loadVendors();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to update vendor.');
    }
  };

  const handleDeleteConfirm = async () => {
    if (!removeTarget) return;
    try {
      await apiFetch(`/api/company/vendors/${removeTarget.id}`, { method: 'DELETE' });
      onToast('success', `Removed ${removeTarget.vendorName} from active roster.`);
      setRemoveTarget(null);
      loadVendors();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to remove vendor.');
    }
  };

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="bg-white border border-slate-200 rounded-lg p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 flex-1 min-w-[260px]">
          <div className="relative flex-1 min-w-[200px] max-w-xs">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, ID, contact, email..."
              className="w-full pl-9 pr-3 py-2 text-xs border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="px-3 py-2 text-xs border border-slate-300 rounded-md bg-white"
          >
            <option value="ALL">All Categories</option>
            {SERVICE_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <select
            value={riskLevel}
            onChange={(e) => setRiskLevel(e.target.value)}
            className="px-3 py-2 text-xs border border-slate-300 rounded-md bg-white"
          >
            <option value="ALL">All Risk Levels</option>
            <option value="Low Risk">Low Risk</option>
            <option value="Medium Risk">Medium Risk</option>
            <option value="High Risk">High Risk</option>
          </select>

          <div className="flex items-center bg-slate-100 p-0.5 rounded-md text-xs">
            <button
              type="button"
              onClick={() => setScope('associated')}
              className={`px-2.5 py-1.5 rounded font-medium ${
                scope === 'associated' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              My Vendors
            </button>
            <button
              type="button"
              onClick={() => setScope('all')}
              className={`px-2.5 py-1.5 rounded font-medium ${
                scope === 'all' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              Platform Directory
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() =>
              exportToCsv(
                'vendorpulse_vendors.csv',
                vendors.map((v) => ({
                  VendorID: v.vendorCode,
                  VendorName: v.vendorName,
                  ContactPerson: v.contactPerson,
                  Email: v.email,
                  Phone: v.phone,
                  Category: v.serviceCategory,
                  AssignedProjects: v.assignedProjectsCount ?? 0,
                  Rating: v.performanceRating,
                  RiskScore: v.riskScore,
                  RiskLevel: v.riskLevel,
                  Status: v.status,
                })),
              )
            }
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export CSV</span>
          </button>
          <button
            type="button"
            onClick={() => setAddOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-slate-950 hover:bg-slate-800 rounded-md whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Vendor</span>
          </button>
        </div>
      </div>

      {/* Vendor Table */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                <th className="py-3 px-3">Vendor ID</th>
                <th className="py-3 px-3">Vendor Name</th>
                <th className="py-3 px-3">Contact Person</th>
                <th className="py-3 px-3">Email</th>
                <th className="py-3 px-3">Phone</th>
                <th className="py-3 px-3">Service Category</th>
                <th className="py-3 px-3 text-right">Assigned Projects</th>
                <th className="py-3 px-3">Rating</th>
                <th className="py-3 px-3">Risk Level</th>
                <th className="py-3 px-3">Status</th>
                <th className="py-3 px-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {loading ? (
                <tr>
                  <td colSpan={11} className="py-8 text-center text-slate-500">
                    Loading vendor records...
                  </td>
                </tr>
              ) : vendors.length === 0 ? (
                <tr>
                  <td colSpan={11} className="py-10 text-center text-slate-500">
                    No vendors matched your current filters. Click &quot;Add Vendor&quot; or switch to
                    Platform Directory.
                  </td>
                </tr>
              ) : (
                vendors.map((v) => (
                  <tr key={v.id} className="hover:bg-slate-50">
                    <td className="py-3 px-3 font-mono-num text-slate-600 whitespace-nowrap">
                      {v.vendorCode}
                    </td>
                    <td className="py-3 px-3 font-semibold text-slate-900">{v.vendorName}</td>
                    <td className="py-3 px-3 text-slate-700">{v.contactPerson}</td>
                    <td className="py-3 px-3 font-mono-num text-slate-600">{v.email}</td>
                    <td className="py-3 px-3 font-mono-num text-slate-600 whitespace-nowrap">
                      {v.phone}
                    </td>
                    <td className="py-3 px-3 text-slate-700">{v.serviceCategory}</td>
                    <td className="py-3 px-3 text-right font-mono-num font-semibold text-slate-900">
                      {v.assignedProjectsCount ?? 0}
                    </td>
                    <td className="py-3 px-3">
                      <StarRatingDisplay rating={v.performanceRating} />
                    </td>
                    <td className="py-3 px-3">
                      <div className="flex items-center gap-1.5">
                        <StatusIndicator status={v.riskLevel} />
                        <span className="text-[11px] font-mono-num text-slate-500">
                          ({v.riskScore})
                        </span>
                      </div>
                    </td>
                    <td className="py-3 px-3">
                      <StatusIndicator status={v.status} />
                    </td>
                    <td className="py-3 px-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        {v.isAssociated && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleOpenProfile(v)}
                              className="p-1.5 text-slate-500 hover:text-blue-700 rounded hover:bg-slate-100"
                              title="View profile & history"
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditVendor(v)}
                              className="p-1.5 text-slate-500 hover:text-slate-900 rounded hover:bg-slate-100"
                              title="Edit vendor"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setRemoveTarget(v)}
                              className="p-1.5 text-slate-500 hover:text-rose-700 rounded hover:bg-slate-100"
                              title="Remove vendor"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </>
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

      {/* Add Vendor Modal */}
      <Modal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        title="Add Vendor to Company Roster"
        subtitle="Onboard a new external vendor or link an existing vendor by email"
      >
        <form onSubmit={handleAddSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Vendor Name</label>
              <input
                type="text"
                required
                value={form.vendorName}
                onChange={(e) => setForm({ ...form, vendorName: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Contact Person
              </label>
              <input
                type="text"
                required
                value={form.contactPerson}
                onChange={(e) => setForm({ ...form, contactPerson: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Email</label>
              <input
                type="email"
                required
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Phone</label>
              <input
                type="tel"
                required
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Service Category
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
              <label className="block text-xs font-medium text-slate-700 mb-1">Status</label>
              <select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
              >
                <option value="Active">Active</option>
                <option value="Under Review">Under Review</option>
                <option value="Inactive">Inactive</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Address</label>
            <input
              type="text"
              required
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Business Description
            </label>
            <textarea
              rows={2}
              value={form.businessDescription}
              onChange={(e) => setForm({ ...form, businessDescription: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setAddOpen(false)}
              className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-300 rounded-md"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-xs font-semibold text-white bg-slate-950 rounded-md"
            >
              Save Vendor
            </button>
          </div>
        </form>
      </Modal>

      {/* Edit Vendor Modal */}
      <Modal
        open={Boolean(editVendor)}
        onClose={() => setEditVendor(null)}
        title={`Edit Vendor · ${editVendor?.vendorCode ?? ''}`}
      >
        {editVendor && (
          <form onSubmit={handleEditSubmit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Vendor Name
                </label>
                <input
                  type="text"
                  required
                  value={editVendor.vendorName}
                  onChange={(e) =>
                    setEditVendor({ ...editVendor, vendorName: e.target.value })
                  }
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Contact Person
                </label>
                <input
                  type="text"
                  required
                  value={editVendor.contactPerson}
                  onChange={(e) =>
                    setEditVendor({ ...editVendor, contactPerson: e.target.value })
                  }
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Phone</label>
                <input
                  type="text"
                  required
                  value={editVendor.phone}
                  onChange={(e) => setEditVendor({ ...editVendor, phone: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Status</label>
                <select
                  value={editVendor.status}
                  onChange={(e) => setEditVendor({ ...editVendor, status: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
                >
                  <option value="Active">Active</option>
                  <option value="Under Review">Under Review</option>
                  <option value="Inactive">Inactive</option>
                  <option value="Suspended">Suspended</option>
                </select>
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Address</label>
              <input
                type="text"
                required
                value={editVendor.address}
                onChange={(e) => setEditVendor({ ...editVendor, address: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditVendor(null)}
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

      {/* Vendor Profile & History Modal */}
      <Modal
        open={Boolean(detailData)}
        onClose={() => setDetailData(null)}
        title={detailData?.vendor.vendorName || 'Vendor Profile'}
        subtitle={
          detailData
            ? `${detailData.vendor.vendorCode} · ${detailData.vendor.serviceCategory} · ${detailData.vendor.email}`
            : ''
        }
        maxWidth="max-w-3xl"
      >
        {detailData && (
          <div className="space-y-6 text-xs">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-3 bg-slate-50 border border-slate-200 rounded">
                <div className="text-slate-500">Status</div>
                <div className="mt-1">
                  <StatusIndicator status={detailData.vendor.status} />
                </div>
              </div>
              <div className="p-3 bg-slate-50 border border-slate-200 rounded">
                <div className="text-slate-500">Risk Score</div>
                <div className="mt-1 font-mono-num font-bold text-slate-900">
                  {detailData.vendor.riskScore}/100 ({detailData.vendor.riskLevel})
                </div>
              </div>
              <div className="p-3 bg-slate-50 border border-slate-200 rounded">
                <div className="text-slate-500">Performance</div>
                <div className="mt-1">
                  <StarRatingDisplay rating={detailData.vendor.performanceRating} />
                </div>
              </div>
              <div className="p-3 bg-slate-50 border border-slate-200 rounded">
                <div className="text-slate-500">Contact</div>
                <div className="mt-1 font-medium text-slate-900">
                  {detailData.vendor.contactPerson}
                </div>
              </div>
            </div>

            <div>
              <div className="font-semibold text-slate-900 mb-1">Business Description</div>
              <p className="text-slate-600 leading-relaxed">
                {detailData.vendor.businessDescription}
              </p>
            </div>

            {detailData.riskAssessment && (
              <div className="p-4 bg-slate-50 border border-slate-200 rounded">
                <div className="font-semibold text-slate-900 mb-2">
                  Latest Risk Assessment Drivers
                </div>
                <ul className="space-y-1 text-slate-700 list-disc pl-4">
                  {detailData.riskAssessment.reasons.map((r, i) => (
                    <li key={i}>{r}</li>
                  ))}
                </ul>
              </div>
            )}

            <div>
              <div className="font-semibold text-slate-900 mb-2">
                Project History ({detailData.projects.length})
              </div>
              {detailData.projects.length === 0 ? (
                <p className="text-slate-500">No project history yet.</p>
              ) : (
                <div className="border border-slate-200 rounded divide-y divide-slate-100">
                  {detailData.projects.map((p) => (
                    <div key={p.id} className="p-3 flex items-center justify-between">
                      <div>
                        <div className="font-medium text-slate-900">{p.projectName}</div>
                        <div className="text-slate-500 font-mono-num">
                          {p.projectCode} · Deadline {p.deadline}
                        </div>
                      </div>
                      <div className="text-right">
                        <StatusIndicator status={p.status} />
                        <div className="font-mono-num text-slate-700 mt-0.5">
                          {formatCurrency(p.contractAmount)}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div>
              <div className="font-semibold text-slate-900 mb-2">
                Reviews Received ({detailData.reviews.length})
              </div>
              {detailData.reviews.length === 0 ? (
                <p className="text-slate-500">No reviews recorded yet.</p>
              ) : (
                <div className="space-y-2">
                  {detailData.reviews.map((rev) => (
                    <div key={rev.id} className="p-3 border border-slate-200 rounded">
                      <div className="flex items-center justify-between">
                        <StarRatingDisplay rating={rev.overallRating} />
                        <span className="font-mono-num text-slate-500">{rev.reviewDate}</span>
                      </div>
                      <p className="mt-1.5 text-slate-700">{rev.feedback}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(removeTarget)}
        title="Remove Vendor from Roster"
        message={`Are you sure you want to remove ${removeTarget?.vendorName}? Vendors with existing project records will be marked Inactive to preserve audit history.`}
        confirmLabel="Remove Vendor"
        danger
        onConfirm={handleDeleteConfirm}
        onCancel={() => setRemoveTarget(null)}
      />
    </div>
  );
}
