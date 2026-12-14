import React, { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, FileWarning, Plus, RefreshCw } from 'lucide-react';
import { apiFetch } from '../../lib/api.ts';
import type {
  ComplianceDocument,
  IncidentRecord,
  RiskAssessment,
  RiskWeights,
  VendorProfile,
} from '../../types.ts';
import { Modal, StatusIndicator } from '../ui/SharedUI.tsx';

export function CompanyRisk({
  onToast,
}: {
  onToast: (type: 'success' | 'error', message: string) => void;
}) {
  const [data, setData] = useState<{
    assessments: Array<{ vendor: VendorProfile; assessment: RiskAssessment }>;
    incidents: IncidentRecord[];
    documents: ComplianceDocument[];
    weights: RiskWeights;
  } | null>(null);
  const [loading, setLoading] = useState(true);

  const [incidentOpen, setIncidentOpen] = useState(false);
  const [incidentForm, setIncidentForm] = useState({
    vendorId: '',
    severity: 'High',
    title: '',
    description: '',
  });

  const [docOpen, setDocOpen] = useState(false);
  const [docForm, setDocForm] = useState({
    vendorId: '',
    documentType: 'Safety Compliance',
    title: '',
    fileName: '',
    expiryDate: new Date(Date.now() + 90 * 86400000).toISOString().slice(0, 10),
  });

  const loadRisk = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<NonNullable<typeof data>>('/api/company/risk');
      setData(res);
      if (res.assessments.length > 0) {
        setIncidentForm((prev) => ({
          ...prev,
          vendorId: prev.vendorId || String(res.assessments[0].vendor.id),
        }));
        setDocForm((prev) => ({
          ...prev,
          vendorId: prev.vendorId || String(res.assessments[0].vendor.id),
        }));
      }
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to load risk assessment.');
    } finally {
      setLoading(false);
    }
  }, [onToast]);

  useEffect(() => {
    loadRisk();
  }, [loadRisk]);

  const handleRecalculate = async (vendorId: number, name: string) => {
    try {
      await apiFetch(`/api/company/risk/${vendorId}/recalculate`, { method: 'POST' });
      onToast('success', `Risk score recalculated for ${name}.`);
      loadRisk();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Recalculation failed.');
    }
  };

  const handleLogIncident = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/company/incidents', {
        method: 'POST',
        body: JSON.stringify({
          ...incidentForm,
          vendorId: Number(incidentForm.vendorId),
        }),
      });
      onToast('success', 'Incident logged and vendor risk score recalculated.');
      setIncidentOpen(false);
      setIncidentForm((prev) => ({ ...prev, title: '', description: '' }));
      loadRisk();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to log incident.');
    }
  };

  const handleResolveIncident = async (incidentId: number) => {
    try {
      await apiFetch(`/api/company/incidents/${incidentId}/resolve`, { method: 'PUT' });
      onToast('success', 'Incident resolved and vendor risk recalculated.');
      loadRisk();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to resolve incident.');
    }
  };

  const handleAddDocument = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/company/documents', {
        method: 'POST',
        body: JSON.stringify({
          ...docForm,
          vendorId: Number(docForm.vendorId),
        }),
      });
      onToast('success', 'Compliance document recorded and risk updated.');
      setDocOpen(false);
      setDocForm((prev) => ({ ...prev, title: '', fileName: '' }));
      loadRisk();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to add document.');
    }
  };

  if (loading) {
    return <div className="h-64 bg-white border border-slate-200 rounded-lg animate-pulse" />;
  }

  if (!data) return null;

  return (
    <div className="space-y-6">
      {/* Transparent Scoring Policy Header */}
      <div className="bg-white border border-slate-200 rounded-lg p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-sm font-semibold text-slate-950">
            Rule-Based Vendor Risk Assessment Engine (0–100)
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Weights: Delayed Project (+{data.weights.weightDelayedProject}) · Missed Deadline (+
            {data.weights.weightMissedDeadline}) · Low Rating &lt;3.5 (+
            {data.weights.weightLowRating}) · Expired Doc (+{data.weights.weightExpiredDoc}) · Open
            Incident (+{data.weights.weightIncident}) · Stalled Project (+
            {data.weights.weightIncompleteProject})
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setDocOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Compliance Doc</span>
          </button>
          <button
            type="button"
            onClick={() => setIncidentOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-rose-700 hover:bg-rose-800 rounded-md"
          >
            <AlertTriangle className="w-3.5 h-3.5" />
            <span>Log Vendor Incident</span>
          </button>
        </div>
      </div>

      {/* Vendor Risk Breakdown Cards */}
      <div className="space-y-4">
        {data.assessments.map(({ vendor, assessment }) => {
          const scoreColor =
            vendor.riskLevel === 'High Risk'
              ? 'text-rose-700'
              : vendor.riskLevel === 'Medium Risk'
                ? 'text-amber-700'
                : 'text-emerald-700';
          const barColor =
            vendor.riskLevel === 'High Risk'
              ? 'bg-rose-600'
              : vendor.riskLevel === 'Medium Risk'
                ? 'bg-amber-600'
                : 'bg-emerald-600';

          return (
            <div key={vendor.id} className="bg-white border border-slate-200 rounded-lg p-5">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2 text-xs text-slate-500">
                    <span className="font-mono-num">{vendor.vendorCode}</span>
                    <span aria-hidden="true">·</span>
                    <span>{vendor.serviceCategory}</span>
                    <span aria-hidden="true">·</span>
                    <StatusIndicator status={vendor.riskLevel} />
                  </div>
                  <h3 className="mt-1 text-base font-semibold text-slate-950">
                    {vendor.vendorName}
                  </h3>
                </div>

                <div className="flex items-center gap-4">
                  <div className="text-right">
                    <div className="text-[11px] text-slate-500">Risk Index</div>
                    <div className={`text-xl font-bold font-mono-num ${scoreColor}`}>
                      {vendor.riskScore}/100
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRecalculate(vendor.id, vendor.vendorName)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-300 rounded-md hover:bg-slate-50"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Recalculate</span>
                  </button>
                </div>
              </div>

              <div className="mt-3 h-2 bg-slate-100 rounded-sm overflow-hidden">
                <div className={`h-full ${barColor}`} style={{ width: `${vendor.riskScore}%` }} />
              </div>

              <div className="mt-4 grid grid-cols-3 sm:grid-cols-6 gap-2 text-xs font-mono-num">
                <div className="p-2 bg-slate-50 rounded border border-slate-100">
                  <div className="text-[10px] text-slate-500 font-sans">Delayed</div>
                  <div className="font-semibold text-slate-900">
                    {assessment.delayedProjectsCount}
                  </div>
                </div>
                <div className="p-2 bg-slate-50 rounded border border-slate-100">
                  <div className="text-[10px] text-slate-500 font-sans">Missed Deadlines</div>
                  <div className="font-semibold text-slate-900">
                    {assessment.missedDeadlinesCount}
                  </div>
                </div>
                <div className="p-2 bg-slate-50 rounded border border-slate-100">
                  <div className="text-[10px] text-slate-500 font-sans">Low Ratings</div>
                  <div className="font-semibold text-slate-900">{assessment.lowRatingsCount}</div>
                </div>
                <div className="p-2 bg-slate-50 rounded border border-slate-100">
                  <div className="text-[10px] text-slate-500 font-sans">Expired Docs</div>
                  <div className="font-semibold text-slate-900">{assessment.expiredDocsCount}</div>
                </div>
                <div className="p-2 bg-slate-50 rounded border border-slate-100">
                  <div className="text-[10px] text-slate-500 font-sans">Open Incidents</div>
                  <div className="font-semibold text-slate-900">{assessment.incidentsCount}</div>
                </div>
                <div className="p-2 bg-slate-50 rounded border border-slate-100">
                  <div className="text-[10px] text-slate-500 font-sans">Stalled</div>
                  <div className="font-semibold text-slate-900">
                    {assessment.incompleteProjectsCount}
                  </div>
                </div>
              </div>

              <div className="mt-3 text-xs text-slate-700">
                <span className="font-semibold text-slate-900">Score Justification: </span>
                {assessment.reasons.join(' · ')}
              </div>
            </div>
          );
        })}
      </div>

      {/* Incidents & Compliance Documents */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <h3 className="text-sm font-semibold text-slate-950">Service & Safety Incidents</h3>
          <div className="mt-3 divide-y divide-slate-100 text-xs">
            {data.incidents.length === 0 ? (
              <p className="py-6 text-slate-500">No vendor incidents logged.</p>
            ) : (
              data.incidents.map((inc) => (
                <div key={inc.id} className="py-3 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-900">{inc.title}</span>
                    <StatusIndicator status={inc.status} />
                  </div>
                  <div className="text-slate-500">
                    {inc.vendorName} · Severity: {inc.severity} · Reported{' '}
                    <span className="font-mono-num">{inc.reportedAt}</span>
                  </div>
                  <p className="text-slate-700">{inc.description}</p>
                  {inc.status === 'Open' && (
                    <button
                      type="button"
                      onClick={() => handleResolveIncident(inc.id)}
                      className="mt-1 inline-flex items-center gap-1 text-emerald-700 font-semibold hover:underline"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Mark Resolved</span>
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <h3 className="text-sm font-semibold text-slate-950">Vendor Compliance Documents</h3>
          <div className="mt-3 divide-y divide-slate-100 text-xs">
            {data.documents.length === 0 ? (
              <p className="py-6 text-slate-500">No compliance documents tracked yet.</p>
            ) : (
              data.documents.map((doc) => (
                <div key={doc.id} className="py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="font-semibold text-slate-900 truncate flex items-center gap-1.5">
                      <FileWarning className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span>{doc.title}</span>
                    </div>
                    <div className="text-slate-500 mt-0.5">
                      {doc.vendorName} · {doc.documentType} · Expires{' '}
                      <span className="font-mono-num">{doc.expiryDate}</span>
                    </div>
                  </div>
                  <StatusIndicator status={doc.status} />
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Log Incident Modal */}
      <Modal
        open={incidentOpen}
        onClose={() => setIncidentOpen(false)}
        title="Log Vendor Incident"
        subtitle="Logging an open incident immediately recalculates the vendor's risk score"
      >
        <form onSubmit={handleLogIncident} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Vendor</label>
              <select
                required
                value={incidentForm.vendorId}
                onChange={(e) => setIncidentForm({ ...incidentForm, vendorId: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
              >
                {data.assessments.map((a) => (
                  <option key={a.vendor.id} value={a.vendor.id}>
                    {a.vendor.vendorName}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Severity</label>
              <select
                value={incidentForm.severity}
                onChange={(e) => setIncidentForm({ ...incidentForm, severity: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
              >
                <option value="Low">Low</option>
                <option value="Medium">Medium</option>
                <option value="High">High</option>
                <option value="Critical">Critical</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Incident Title</label>
            <input
              type="text"
              required
              value={incidentForm.title}
              onChange={(e) => setIncidentForm({ ...incidentForm, title: e.target.value })}
              placeholder="e.g., SLA breach on emergency outage response"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Description</label>
            <textarea
              rows={3}
              required
              value={incidentForm.description}
              onChange={(e) => setIncidentForm({ ...incidentForm, description: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setIncidentOpen(false)}
              className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-300 rounded-md"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-xs font-semibold text-white bg-rose-700 rounded-md"
            >
              Log Incident
            </button>
          </div>
        </form>
      </Modal>

      {/* Add Compliance Document Modal */}
      <Modal
        open={docOpen}
        onClose={() => setDocOpen(false)}
        title="Track Vendor Compliance Document"
      >
        <form onSubmit={handleAddDocument} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Vendor</label>
              <select
                required
                value={docForm.vendorId}
                onChange={(e) => setDocForm({ ...docForm, vendorId: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
              >
                {data.assessments.map((a) => (
                  <option key={a.vendor.id} value={a.vendor.id}>
                    {a.vendor.vendorName}
                  </option>
                ))}
              </select>
            </div>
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
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Document Title</label>
            <input
              type="text"
              required
              value={docForm.title}
              onChange={(e) => setDocForm({ ...docForm, title: e.target.value })}
              placeholder="General Liability Insurance Certificate"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">File Name</label>
              <input
                type="text"
                value={docForm.fileName}
                onChange={(e) => setDocForm({ ...docForm, fileName: e.target.value })}
                placeholder="Liability_COI_2027.pdf"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
              />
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
              className="px-4 py-2 text-xs font-semibold text-white bg-slate-950 rounded-md"
            >
              Save Document
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
