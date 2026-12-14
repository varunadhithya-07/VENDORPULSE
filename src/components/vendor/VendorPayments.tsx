import React, { useCallback, useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import { apiFetch, exportToCsv, formatCurrency } from '../../lib/api.ts';
import type { PaymentHistoryEntry, PaymentRecord } from '../../types.ts';
import { StatusIndicator } from '../ui/SharedUI.tsx';

export function VendorPayments({
  onToast,
}: {
  onToast: (type: 'success' | 'error', message: string) => void;
}) {
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [history, setHistory] = useState<PaymentHistoryEntry[]>([]);
  const [loading, setLoading] = useState(true);

  const loadPayments = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{
        payments: PaymentRecord[];
        history: PaymentHistoryEntry[];
      }>('/api/vendor/payments');
      setPayments(res.payments);
      setHistory(res.history);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to load payments.');
    } finally {
      setLoading(false);
    }
  }, [onToast]);

  useEffect(() => {
    loadPayments();
  }, [loadPayments]);

  const totalContract = payments.reduce((s, p) => s + p.totalAmount, 0);
  const totalEarned = payments.reduce((s, p) => s + p.amountPaid, 0);
  const totalPending = payments.reduce((s, p) => s + p.amountDue, 0);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="p-4 bg-white border border-slate-200 rounded-lg">
          <div className="text-xs text-slate-500">Total Contracted</div>
          <div className="mt-1 text-xl font-bold font-mono-num text-slate-950">
            {formatCurrency(totalContract)}
          </div>
        </div>
        <div className="p-4 bg-white border border-slate-200 rounded-lg">
          <div className="text-xs text-slate-500">Total Earnings Received</div>
          <div className="mt-1 text-xl font-bold font-mono-num text-emerald-700">
            {formatCurrency(totalEarned)}
          </div>
        </div>
        <div className="p-4 bg-white border border-slate-200 rounded-lg">
          <div className="text-xs text-slate-500">Pending Receivables</div>
          <div className="mt-1 text-xl font-bold font-mono-num text-amber-700">
            {formatCurrency(totalPending)}
          </div>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-slate-950">Project Payment Summary</h2>
            <p className="text-xs text-slate-500">
              Read-only ledger synchronized automatically whenever companies record disbursements.
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              exportToCsv(
                'vendorpulse_vendor_payments.csv',
                payments.map((p) => ({
                  ProjectCode: p.projectCode,
                  Project: p.projectName,
                  Company: p.companyName,
                  TotalAmount: p.totalAmount,
                  AmountPaid: p.amountPaid,
                  AmountDue: p.amountDue,
                  Status: p.paymentStatus,
                  LastPaymentDate: p.lastPaymentDate || '',
                })),
              )
            }
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-300 rounded-md hover:bg-slate-50"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export CSV</span>
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                <th className="py-3 px-4">Project</th>
                <th className="py-3 px-4">Company</th>
                <th className="py-3 px-4 text-right">Contract Total</th>
                <th className="py-3 px-4 text-right">Paid</th>
                <th className="py-3 px-4 text-right">Amount Due</th>
                <th className="py-3 px-4">Last Payment</th>
                <th className="py-3 px-4">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-500">
                    Loading payment records...
                  </td>
                </tr>
              ) : payments.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-500">
                    No payment records yet.
                  </td>
                </tr>
              ) : (
                payments.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-900">{p.projectName}</div>
                      <div className="font-mono-num text-[11px] text-slate-500">
                        {p.projectCode}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-slate-700">{p.companyName}</td>
                    <td className="py-3 px-4 text-right font-mono-num font-semibold text-slate-900">
                      {formatCurrency(p.totalAmount)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono-num text-emerald-700">
                      {formatCurrency(p.amountPaid)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono-num font-semibold text-slate-900">
                      {formatCurrency(p.amountDue)}
                    </td>
                    <td className="py-3 px-4 font-mono-num text-slate-600">
                      {p.lastPaymentDate || '—'}
                    </td>
                    <td className="py-3 px-4">
                      <StatusIndicator status={p.paymentStatus} />
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h3 className="text-sm font-semibold text-slate-950">Payment Receipts History</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                <th className="py-2.5 px-4">Date</th>
                <th className="py-2.5 px-4">Reference</th>
                <th className="py-2.5 px-4">Project</th>
                <th className="py-2.5 px-4">Company</th>
                <th className="py-2.5 px-4">Method</th>
                <th className="py-2.5 px-4 text-right">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {history.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-6 text-center text-slate-500">
                    No receipts recorded yet.
                  </td>
                </tr>
              ) : (
                history.map((h) => (
                  <tr key={h.id} className="hover:bg-slate-50">
                    <td className="py-2.5 px-4 font-mono-num text-slate-600">{h.paymentDate}</td>
                    <td className="py-2.5 px-4 font-mono-num font-medium text-slate-900">
                      {h.transactionReference}
                    </td>
                    <td className="py-2.5 px-4 text-slate-800">{h.projectName}</td>
                    <td className="py-2.5 px-4 text-slate-700">{h.companyName}</td>
                    <td className="py-2.5 px-4 text-slate-600">{h.paymentMethod}</td>
                    <td className="py-2.5 px-4 text-right font-mono-num font-semibold text-emerald-700">
                      {formatCurrency(h.amount)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
