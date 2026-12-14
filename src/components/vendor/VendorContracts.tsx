import React, { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, CalendarClock, Download, FileText, Printer } from 'lucide-react';
import { apiFetch, formatCurrency } from '../../lib/api.ts';
import { downloadContractPdf, printOrDownloadContract } from '../../lib/contractPdf.ts';
import type { ContractRecord } from '../../types.ts';
import { Modal, StatusIndicator } from '../ui/SharedUI.tsx';

export function VendorContracts({
  onToast,
}: {
  onToast: (type: 'success' | 'error', message: string) => void;
}) {
  const [contracts, setContracts] = useState<ContractRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [preview, setPreview] = useState<ContractRecord | null>(null);

  const loadContracts = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{ contracts: ContractRecord[] }>('/api/vendor/contracts');
      setContracts(res.contracts);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to load contracts.');
    } finally {
      setLoading(false);
    }
  }, [onToast]);

  useEffect(() => {
    loadContracts();
  }, [loadContracts]);

  const expiring7Days = contracts.filter((c) => c.isExpiringWithin7Days);
  const expired = contracts.filter((c) => c.isExpired);

  return (
    <div className="space-y-5">
      {expiring7Days.length > 0 && (
        <div className="bg-amber-50 border border-amber-300 rounded-lg p-4 space-y-2">
          <div className="flex items-center gap-2 text-sm font-bold text-amber-950">
            <CalendarClock className="w-4 h-4 text-amber-800" />
            <span>Contracts Expiring Within 7 Days ({expiring7Days.length})</span>
          </div>
          {expiring7Days.map((c) => (
            <div key={c.id} className="text-xs text-amber-900">
              Your contract for <strong>{c.title}</strong> ({c.contractCode}) will expire in{' '}
              <strong className="font-mono-num">
                {c.daysRemaining} day{c.daysRemaining === 1 ? '' : 's'}
              </strong>{' '}
              on <span className="font-mono-num">{c.endDate}</span>.
            </div>
          ))}
        </div>
      )}

      {expired.length > 0 && (
        <div className="bg-rose-50 border border-rose-300 rounded-lg p-4 space-y-2">
          <div className="flex items-center gap-2 text-sm font-bold text-rose-950">
            <AlertTriangle className="w-4 h-4 text-rose-800" />
            <span>Expired Contracts ({expired.length})</span>
          </div>
          {expired.map((c) => (
            <div key={c.id} className="text-xs text-rose-900">
              Contract <strong>{c.title}</strong> ({c.contractCode}) expired{' '}
              <strong className="font-mono-num">{Math.abs(c.daysRemaining)} days ago</strong> on{' '}
              <span className="font-mono-num">{c.endDate}</span>.
            </div>
          ))}
        </div>
      )}

      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h2 className="text-sm font-semibold text-slate-950">My Service Contracts</h2>
          <p className="text-xs text-slate-500">
            Read-only view of your active, expiring, completed, and expired company contracts.
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                <th className="py-3 px-4">Contract ID</th>
                <th className="py-3 px-4">Project</th>
                <th className="py-3 px-4">Company</th>
                <th className="py-3 px-4">Period</th>
                <th className="py-3 px-4 text-right">Total Value</th>
                <th className="py-3 px-4 text-right">Paid</th>
                <th className="py-3 px-4 text-right">Due</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Document</th>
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
                    No contracts issued yet.
                  </td>
                </tr>
              ) : (
                contracts.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4 font-mono-num text-slate-700 whitespace-nowrap">
                      {c.contractCode}
                    </td>
                    <td className="py-3 px-4 font-semibold text-slate-900">{c.title}</td>
                    <td className="py-3 px-4 text-slate-700">{c.companyName}</td>
                    <td className="py-3 px-4 font-mono-num text-slate-600 whitespace-nowrap">
                      <div>
                        {c.startDate} → {c.endDate}
                      </div>
                      {c.isExpiringWithin7Days && (
                        <div className="text-[11px] font-semibold text-amber-700">
                          {c.daysRemaining}d remaining
                        </div>
                      )}
                      {c.isExpired && (
                        <div className="text-[11px] font-semibold text-rose-700">Expired</div>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right font-mono-num font-semibold text-slate-900">
                      {formatCurrency(c.totalAmount)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono-num text-emerald-700">
                      {formatCurrency(c.amountPaid)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono-num text-slate-900">
                      {formatCurrency(c.amountDue)}
                    </td>
                    <td className="py-3 px-4">
                      <StatusIndicator status={c.status} />
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => setPreview(c)}
                        className="inline-flex items-center gap-1 text-blue-700 hover:underline font-medium"
                      >
                        <FileText className="w-3.5 h-3.5" />
                        <span>View</span>
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <Modal
        open={Boolean(preview)}
        onClose={() => setPreview(null)}
        title={`Contract Document · ${preview?.contractCode ?? ''}`}
      >
        {preview && (
          <div className="space-y-4 text-xs text-slate-700">
            <div className="p-5 border border-slate-200 rounded-md bg-slate-50 space-y-3">
              <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                <div>
                  <div className="font-display font-bold text-base text-slate-950">
                    {preview.title}
                  </div>
                  <div className="font-mono-num text-slate-500">
                    {preview.contractCode} · {preview.documentName}
                  </div>
                </div>
                <StatusIndicator status={preview.status} />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <span className="text-slate-500">Client Company:</span>{' '}
                  <strong>{preview.companyName}</strong>
                </div>
                <div>
                  <span className="text-slate-500">Contract Dates:</span>{' '}
                  <strong className="font-mono-num">
                    {preview.startDate} → {preview.endDate}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-500">Contract Total:</span>{' '}
                  <strong className="font-mono-num">{formatCurrency(preview.totalAmount)}</strong>
                </div>
                <div>
                  <span className="text-slate-500">Paid / Due:</span>{' '}
                  <strong className="font-mono-num">
                    {formatCurrency(preview.amountPaid)} / {formatCurrency(preview.amountDue)}
                  </strong>
                </div>
              </div>
              <div className="pt-2 border-t border-slate-200">
                <div className="font-semibold text-slate-900 mb-1">Agreement Terms</div>
                <p>{preview.termsSummary || 'Master Service Agreement terms apply.'}</p>
              </div>
            </div>
            <div className="flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  const filename = downloadContractPdf(preview);
                  onToast('success', `Downloaded ${filename}.`);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 rounded-md"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download PDF</span>
              </button>
              <button
                type="button"
                onClick={() => printOrDownloadContract(preview, onToast)}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-slate-950 hover:bg-slate-800 rounded-md"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print Contract</span>
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
