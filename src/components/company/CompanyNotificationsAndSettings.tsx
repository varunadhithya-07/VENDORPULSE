import React, { useCallback, useEffect, useState } from 'react';
import { Bell, CheckCheck } from 'lucide-react';
import { apiFetch } from '../../lib/api.ts';
import {
  INDUSTRIES,
  type AppNotification,
  type CompanyProfile,
  type RiskWeights,
} from '../../types.ts';

export function CompanyNotifications({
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
        '/api/company/notifications',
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
    await apiFetch(`/api/company/notifications/${id}/read`, { method: 'PUT' });
    loadNotifs();
  };

  const markAllRead = async () => {
    await apiFetch('/api/company/notifications/read-all', { method: 'PUT' });
    onToast('success', 'All notifications marked as read.');
    loadNotifs();
  };

  return (
    <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
      <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
        <div>
          <h2 className="text-sm font-semibold text-slate-950">Company Notifications</h2>
          <p className="text-xs text-slate-500">
            Real-time alerts from applications, progress updates, contract expirations, and reviews.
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

export function CompanySettings({
  onToast,
  onCompanyUpdated,
}: {
  onToast: (type: 'success' | 'error', message: string) => void;
  onCompanyUpdated: (company: CompanyProfile) => void;
}) {
  const [company, setCompany] = useState<CompanyProfile | null>(null);
  const [weights, setWeights] = useState<RiskWeights | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    apiFetch<{ company: CompanyProfile; settings: RiskWeights }>('/api/company/settings')
      .then((res) => {
        setCompany(res.company);
        setWeights(res.settings);
      })
      .catch((err) =>
        onToast('error', err instanceof Error ? err.message : 'Failed to load settings.'),
      );
  }, [onToast]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!company || !weights) return;
    setSaving(true);
    try {
      const res = await apiFetch<{ company: CompanyProfile; settings: RiskWeights }>(
        '/api/company/settings',
        {
          method: 'PUT',
          body: JSON.stringify({
            companyName: company.companyName,
            ownerName: company.ownerName,
            phone: company.phone,
            address: company.address,
            industry: company.industry,
            ...weights,
          }),
        },
      );
      setCompany(res.company);
      setWeights(res.settings);
      onCompanyUpdated(res.company);
      onToast(
        'success',
        'Company profile and risk scoring weights saved. Vendor risk scores recalculated.',
      );
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to save settings.');
    } finally {
      setSaving(false);
    }
  };

  if (!company || !weights) {
    return <div className="h-64 bg-white border border-slate-200 rounded-lg animate-pulse" />;
  }

  return (
    <form onSubmit={handleSave} className="space-y-6 max-w-4xl">
      <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
        <div>
          <h2 className="text-sm font-semibold text-slate-950">Company Profile</h2>
          <p className="text-xs text-slate-500">
            Update organization details visible on contracts and work listings.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Company Name</label>
            <input
              type="text"
              required
              value={company.companyName}
              onChange={(e) => setCompany({ ...company, companyName: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Owner Name</label>
            <input
              type="text"
              required
              value={company.ownerName}
              onChange={(e) => setCompany({ ...company, ownerName: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Phone</label>
            <input
              type="text"
              required
              value={company.phone}
              onChange={(e) => setCompany({ ...company, phone: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Industry</label>
            <select
              value={company.industry}
              onChange={(e) => setCompany({ ...company, industry: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
            >
              {INDUSTRIES.map((i) => (
                <option key={i} value={i}>
                  {i}
                </option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-700 mb-1">Address</label>
            <input
              type="text"
              required
              value={company.address}
              onChange={(e) => setCompany({ ...company, address: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
            />
          </div>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
        <div>
          <h2 className="text-sm font-semibold text-slate-950">
            Configurable Risk Scoring & Contract Reminder Rules
          </h2>
          <p className="text-xs text-slate-500">
            Adjust point weights applied by the rule-based risk engine; saving recalculates all
            associated vendor risk profiles immediately.
          </p>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          {[
            { key: 'weightDelayedProject', label: 'Delayed Project (pts)' },
            { key: 'weightMissedDeadline', label: 'Missed Deadline (pts)' },
            { key: 'weightLowRating', label: 'Low Rating <3.5 (pts)' },
            { key: 'weightExpiredDoc', label: 'Expired Doc (pts)' },
            { key: 'weightIncident', label: 'Open Incident (pts)' },
            { key: 'weightIncompleteProject', label: 'Stalled Project (pts)' },
            { key: 'expiryReminderDays', label: 'Expiry Alert Window (days)' },
          ].map((field) => (
            <div key={field.key}>
              <label className="block text-xs font-medium text-slate-700 mb-1">{field.label}</label>
              <input
                type="number"
                min={1}
                max={50}
                required
                value={weights[field.key as keyof RiskWeights]}
                onChange={(e) =>
                  setWeights({
                    ...weights,
                    [field.key]: Number(e.target.value),
                  })
                }
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md font-mono-num"
              />
            </div>
          ))}
        </div>

        <div className="pt-2">
          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2.5 text-xs font-semibold text-white bg-slate-950 hover:bg-slate-800 rounded-md disabled:opacity-60"
          >
            {saving ? 'Saving & Recalculating...' : 'Save Settings & Recalculate Risk'}
          </button>
        </div>
      </div>
    </form>
  );
}
