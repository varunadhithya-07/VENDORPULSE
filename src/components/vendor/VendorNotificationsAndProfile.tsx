import React, { useCallback, useEffect, useState } from 'react';
import { Bell, CheckCheck, FileText, Plus } from 'lucide-react';
import { apiFetch } from '../../lib/api.ts';
import {
  SERVICE_CATEGORIES,
  type AppNotification,
  type ComplianceDocument,
  type RiskAssessment,
  type VendorProfile,
} from '../../types.ts';
import { Modal, StarRatingDisplay, StatusIndicator } from '../ui/SharedUI.tsx';

export function VendorNotifications({
  onToast,
  onUnreadChange,
}: {
  onToast: (type: 'success' | 'error', message: string) => void;
  onUnreadChange: (count: number) => void;
}) {
  const [items, setItems] = useState<AppNotification[]>([]);
  const [loading, setLoading] = useState(true);

  const loadNotifs = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{ notifications: AppNotification[] }>(
        '/api/vendor/notifications',
      );
      setItems(res.notifications);
      onUnreadChange(res.notifications.filter((n) => !n.isRead).length);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to load notifications.');
    } finally {
      setLoading(false);
    }
  }, [onToast, onUnreadChange]);

  useEffect(() => {
    loadNotifs();
  }, [loadNotifs]);

  const markRead = async (id: number) => {
    await apiFetch(`/api/vendor/notifications/${id}/read`, { method: 'PUT' });
    loadNotifs();
  };

  const markAllRead = async () => {
    await apiFetch('/api/vendor/notifications/read-all', { method: 'PUT' });
    onToast('success', 'All notifications marked read.');
    loadNotifs();
  };

  return (
    <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
      <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
        <div>
          <h2 className="text-sm font-semibold text-slate-950">Vendor Notifications</h2>
          <p className="text-xs text-slate-500">
            Alerts for matching work, application decisions, contract expiry reminders, and
            payments.
          </p>
        </div>
        <button
          type="button"
          onClick={markAllRead}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-300 rounded-md hover:bg-slate-50"
        >
          <CheckCheck className="w-3.5 h-3.5" />
          <span>Mark All Read</span>
        </button>
      </div>

      <div className="divide-y divide-slate-100">
        {loading ? (
          <div className="p-8 text-center text-xs text-slate-500">Loading notifications...</div>
        ) : items.length === 0 ? (
          <div className="p-10 text-center text-xs text-slate-500">No notifications yet.</div>
        ) : (
          items.map((n) => (
            <div
              key={n.id}
              className={`p-4 flex items-start justify-between gap-4 ${
                n.isRead ? 'bg-white' : 'bg-blue-50/40'
              }`}
            >
              <div className="flex items-start gap-3">
                <Bell
                  className={`w-4 h-4 mt-0.5 shrink-0 ${
                    n.isRead ? 'text-slate-400' : 'text-blue-700'
                  }`}
                />
                <div>
                  <div className="text-xs font-semibold text-slate-950">{n.title}</div>
                  <p className="text-xs text-slate-600 mt-0.5">{n.message}</p>
                  <div className="text-[11px] font-mono-num text-slate-400 mt-1">
                    {new Date(n.createdAt).toLocaleString()}
                  </div>
                </div>
              </div>
              {!n.isRead && (
                <button
                  type="button"
                  onClick={() => markRead(n.id)}
                  className="text-xs font-medium text-blue-700 hover:underline whitespace-nowrap shrink-0"
                >
                  Mark read
                </button>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}

export function VendorProfileView({
  onToast,
  onVendorUpdated,
}: {
  onToast: (type: 'success' | 'error', message: string) => void;
  onVendorUpdated: (vendor: VendorProfile) => void;
}) {
  const [vendor, setVendor] = useState<VendorProfile | null>(null);
  const [docs, setDocs] = useState<ComplianceDocument[]>([]);
  const [risk, setRisk] = useState<RiskAssessment | null>(null);
  const [saving, setSaving] = useState(false);

  const [docOpen, setDocOpen] = useState(false);
  const [docForm, setDocForm] = useState({
    documentType: 'Insurance',
    title: '',
    fileName: '',
    expiryDate: new Date(Date.now() + 180 * 86400000).toISOString().slice(0, 10),
  });

  const loadProfile = useCallback(async () => {
    try {
      const res = await apiFetch<{
        vendor: VendorProfile;
        documents: ComplianceDocument[];
        riskAssessment: RiskAssessment | null;
      }>('/api/vendor/profile');
      setVendor(res.vendor);
      setDocs(res.documents);
      setRisk(res.riskAssessment);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to load profile.');
    }
  }, [onToast]);

  useEffect(() => {
    loadProfile();
  }, [loadProfile]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!vendor) return;
    setSaving(true);
    try {
      const res = await apiFetch<{ vendor: VendorProfile }>('/api/vendor/profile', {
        method: 'PUT',
        body: JSON.stringify(vendor),
      });
      setVendor(res.vendor);
      onVendorUpdated(res.vendor);
      onToast('success', 'Vendor profile updated.');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to update profile.');
    } finally {
      setSaving(false);
    }
  };

  const handleUploadDoc = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/vendor/documents', {
        method: 'POST',
        body: JSON.stringify(docForm),
      });
      onToast('success', 'Compliance document uploaded and risk score refreshed.');
      setDocOpen(false);
      setDocForm((prev) => ({ ...prev, title: '', fileName: '' }));
      loadProfile();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to upload document.');
    }
  };

  if (!vendor) {
    return <div className="h-64 bg-white border border-slate-200 rounded-lg animate-pulse" />;
  }

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="p-4 bg-white border border-slate-200 rounded-lg">
          <div className="text-xs text-slate-500">Vendor ID & Status</div>
          <div className="mt-1 flex items-center gap-2">
            <span className="font-mono-num text-sm font-bold text-slate-900">
              {vendor.vendorCode}
            </span>
            <StatusIndicator status={vendor.status} />
          </div>
        </div>
        <div className="p-4 bg-white border border-slate-200 rounded-lg">
          <div className="text-xs text-slate-500">Performance Rating</div>
          <div className="mt-1">
            <StarRatingDisplay rating={vendor.performanceRating} />
          </div>
        </div>
        <div className="p-4 bg-white border border-slate-200 rounded-lg">
          <div className="text-xs text-slate-500">Current Risk Index</div>
          <div className="mt-1 flex items-center gap-2">
            <span className="font-mono-num text-sm font-bold text-slate-900">
              {vendor.riskScore}/100
            </span>
            <StatusIndicator status={vendor.riskLevel} />
          </div>
        </div>
      </div>

      {risk && (
        <div className="p-4 bg-white border border-slate-200 rounded-lg text-xs text-slate-700">
          <span className="font-semibold text-slate-900">Risk Standing Explanation: </span>
          {risk.reasons.join(' · ')}
        </div>
      )}

      <form onSubmit={handleSave} className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
        <h2 className="text-sm font-semibold text-slate-950">Business Profile</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Vendor / Business Name
            </label>
            <input
              type="text"
              required
              value={vendor.vendorName}
              onChange={(e) => setVendor({ ...vendor, vendorName: e.target.value })}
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
              value={vendor.contactPerson}
              onChange={(e) => setVendor({ ...vendor, contactPerson: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Phone</label>
            <input
              type="text"
              required
              value={vendor.phone}
              onChange={(e) => setVendor({ ...vendor, phone: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Service Category
            </label>
            <select
              value={vendor.serviceCategory}
              onChange={(e) => setVendor({ ...vendor, serviceCategory: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
            >
              {SERVICE_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-700 mb-1">Address</label>
            <input
              type="text"
              required
              value={vendor.address}
              onChange={(e) => setVendor({ ...vendor, address: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Business Description
            </label>
            <textarea
              rows={3}
              required
              value={vendor.businessDescription}
              onChange={(e) => setVendor({ ...vendor, businessDescription: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
            />
          </div>
        </div>
        <button
          type="submit"
          disabled={saving}
          className="px-5 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-md disabled:opacity-60"
        >
          {saving ? 'Saving...' : 'Save Profile'}
        </button>
      </form>

      <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-slate-950">Compliance Certificates</h2>
            <p className="text-xs text-slate-500">
              Keep safety permits and insurance certificates current to maintain a Low Risk rating.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setDocOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-slate-950 rounded-md"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Upload Certificate</span>
          </button>
        </div>

        <div className="divide-y divide-slate-100 text-xs">
          {docs.length === 0 ? (
            <p className="py-4 text-slate-500">No compliance documents uploaded yet.</p>
          ) : (
            docs.map((d) => (
              <div key={d.id} className="py-3 flex items-center justify-between gap-3">
                <div>
                  <div className="font-semibold text-slate-900 flex items-center gap-1.5">
                    <FileText className="w-3.5 h-3.5 text-slate-400" />
                    <span>{d.title}</span>
                  </div>
                  <div className="text-slate-500 mt-0.5">
                    {d.documentType} · {d.fileName} · Expires{' '}
                    <span className="font-mono-num">{d.expiryDate}</span>
                  </div>
                </div>
                <StatusIndicator status={d.status} />
              </div>
            ))
          )}
        </div>
      </div>

      <Modal
        open={docOpen}
        onClose={() => setDocOpen(false)}
        title="Upload Compliance Certificate"
      >
        <form onSubmit={handleUploadDoc} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Document Type
              </label>
              <select
                value={docForm.documentType}
                onChange={(e) => setDocForm({ ...docForm, documentType: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
              >
                <option value="Insurance">Insurance</option>
                <option value="Safety Compliance">Safety Compliance</option>
                <option value="ISO Certification">ISO Certification</option>
                <option value="Tax Certificate">Tax Certificate</option>
                <option value="License">License</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Expiry Date</label>
              <input
                type="date"
                required
                value={docForm.expiryDate}
                onChange={(e) => setDocForm({ ...docForm, expiryDate: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md font-mono-num"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Title</label>
            <input
              type="text"
              required
              value={docForm.title}
              onChange={(e) => setDocForm({ ...docForm, title: e.target.value })}
              placeholder="Updated OSHA Safety Permit"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">File Name</label>
            <input
              type="text"
              value={docForm.fileName}
              onChange={(e) => setDocForm({ ...docForm, fileName: e.target.value })}
              placeholder="Safety_Permit_2027.pdf"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setDocOpen(false)}
              className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-300 rounded-md"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-xs font-semibold text-white bg-blue-700 rounded-md"
            >
              Upload Document
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
