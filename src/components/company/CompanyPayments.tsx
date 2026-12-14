import React, { useCallback, useEffect, useState } from 'react';
import { CreditCard, Download } from 'lucide-react';
import { apiFetch, exportToCsv, formatCurrency } from '../../lib/api.ts';
import type { PaymentHistoryEntry, PaymentRecord } from '../../types.ts';
import { Modal, StatusIndicator } from '../ui/SharedUI.tsx';

export function CompanyPayments({
  onToast,
}: {
  onToast: (type: 'success' | 'error', message: string) => void;
}) {
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [history, setHistory] = useState<PaymentHistoryEntry[]>([]);
  const [loading, setLoading] = useState(true);

  const [recordTarget, setRecordTarget] = useState<PaymentRecord | null>(null);
  const [payForm, setPayForm] = useState({
    amount: '',
    paymentDate: new Date().toISOString().slice(0, 10),
    paymentMethod: 'Corporate ACH',
    transactionReference: '',
    notes: '',
  });

  const loadPayments = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{
        payments: PaymentRecord[];
        history: PaymentHistoryEntry[];
      }>('/api/company/payments');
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

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!recordTarget) return;
    try {
      await apiFetch(`/api/company/payments/${recordTarget.projectId}/record`, {
        method: 'POST',
        body: JSON.stringify({
          ...payForm,
          amount: Number(payForm.amount),
        }),
      });
      onToast(
        'success',
        `Payment of ${formatCurrency(Number(payForm.amount))} recorded. Vendor balance updated.`,
      );
      setRecordTarget(null);
      loadPayments();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to record payment.');
    }
  };

  const totalContracted = payments.reduce((s, p) => s + p.totalAmount, 0);
  const totalPaid = payments.reduce((s, p) => s + p.amountPaid, 0);
  const totalDue = payments.reduce((s, p) => s + p.amountDue, 0);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="p-4 bg-white border border-slate-200 rounded-lg">
          <div className="text-xs text-slate-500">Total Contracted Value</div>
          <div className="mt-1 text-xl font-bold font-mono-num text-slate-950">
            {formatCurrency(totalContracted)}
          </div>
        </div>
        <div className="p-4 bg-white border border-slate-200 rounded-lg">
          <div className="text-xs text-slate-500">Total Disbursed</div>
          <div className="mt-1 text-xl font-bold font-mono-num text-emerald-700">
            {formatCurrency(totalPaid)}
          </div>
        </div>
        <div className="p-4 bg-white border border-slate-200 rounded-lg">
          <div className="text-xs text-slate-500">Total Balance Due</div>
          <div className="mt-1 text-xl font-bold font-mono-num text-amber-700">
            {formatCurrency(totalDue)}
          </div>
        </div>
      </div>

      {/* Project Payment Ledgers */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-slate-950">Project Payment Ledgers</h2>
            <p className="text-xs text-slate-500">
              Record milestone payments; remaining due recalculates automatically across contracts
              and vendor views.
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              exportToCsv(
                'vendorpulse_company_payments.csv',
                payments.map((p) => ({
                  ProjectCode: p.projectCode,
                  Project: p.projectName,
                  Vendor: p.vendorName,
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
                <th className="py-3 px-4">Vendor</th>
                <th className="py-3 px-4 text-right">Contract Total</th>
                <th className="py-3 px-4 text-right">Amount Paid</th>
                <th className="py-3 px-4 text-right">Amount Due</th>
                <th className="py-3 px-4">Last Payment</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {loading ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-slate-500">
                    Loading payment ledgers...
                  </td>
                </tr>
              ) : payments.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-slate-500">
                    No project payment ledgers created yet.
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
                    <td className="py-3 px-4 text-slate-700">{p.vendorName}</td>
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
                    <td className="py-3 px-4 text-right">
                      {p.amountDue > 0 ? (
                        <button
                          type="button"
                          onClick={() => {
                            setRecordTarget(p);
                            setPayForm({
                              amount: String(p.amountDue),
                              paymentDate: new Date().toISOString().slice(0, 10),
                              paymentMethod: 'Corporate ACH',
                              transactionReference: `ACH-${Math.floor(100000 + Math.random() * 900000)}`,
                              notes: 'Milestone settlement',
                            });
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-slate-950 hover:bg-slate-800 rounded-md whitespace-nowrap"
                        >
                          <CreditCard className="w-3.5 h-3.5" />
                          <span>Record Payment</span>
                        </button>
                      ) : (
                        <span className="text-[11px] text-emerald-700 font-medium">Settled</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Payment History Table */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h3 className="text-sm font-semibold text-slate-950">Payment Transaction History</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                <th className="py-2.5 px-4">Date</th>
                <th className="py-2.5 px-4">Reference</th>
                <th className="py-2.5 px-4">Project</th>
                <th className="py-2.5 px-4">Vendor</th>
                <th className="py-2.5 px-4">Method</th>
                <th className="py-2.5 px-4">Notes</th>
                <th className="py-2.5 px-4 text-right">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {history.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-6 text-center text-slate-500">
                    No payment transactions recorded yet.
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
                    <td className="py-2.5 px-4 text-slate-700">{h.vendorName}</td>
                    <td className="py-2.5 px-4 text-slate-600">{h.paymentMethod}</td>
                    <td className="py-2.5 px-4 text-slate-500">{h.notes || '—'}</td>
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

      {/* Record Payment Modal */}
      <Modal
        open={Boolean(recordTarget)}
        onClose={() => setRecordTarget(null)}
        title={`Record Payment · ${recordTarget?.projectName ?? ''}`}
        subtitle={
          recordTarget
            ? `Vendor: ${recordTarget.vendorName} · Remaining Balance Due: ${formatCurrency(recordTarget.amountDue)}`
            : ''
        }
      >
        {recordTarget && (
          <form onSubmit={handleRecordPayment} className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Payment Amount ($)
                </label>
                <input
                  type="number"
                  required
                  min={1}
                  max={recordTarget.amountDue}
                  step="0.01"
                  value={payForm.amount}
                  onChange={(e) => setPayForm({ ...payForm, amount: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md font-mono-num"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Payment Date
                </label>
                <input
                  type="date"
                  required
                  value={payForm.paymentDate}
                  onChange={(e) => setPayForm({ ...payForm, paymentDate: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md font-mono-num"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Payment Method
                </label>
                <select
                  value={payForm.paymentMethod}
                  onChange={(e) => setPayForm({ ...payForm, paymentMethod: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
                >
                  <option value="Corporate ACH">Corporate ACH</option>
                  <option value="Wire Transfer">Wire Transfer</option>
                  <option value="Corporate Check">Corporate Check</option>
                  <option value="Virtual Card Settlement">Virtual Card Settlement</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Transaction Reference
                </label>
                <input
                  type="text"
                  required
                  value={payForm.transactionReference}
                  onChange={(e) =>
                    setPayForm({ ...payForm, transactionReference: e.target.value })
                  }
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md font-mono-num"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Notes</label>
              <input
                type="text"
                value={payForm.notes}
                onChange={(e) => setPayForm({ ...payForm, notes: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setRecordTarget(null)}
                className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-300 rounded-md"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold text-white bg-slate-950 rounded-md"
              >
                Confirm Payment
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
