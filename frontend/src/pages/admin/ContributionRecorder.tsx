import React, { useState, useEffect } from 'react';
import { CreditCard, PlusCircle, CheckCircle2, Undo2, Paperclip } from 'lucide-react';
import { api, apiError, fileUrl } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { House, Contribution, PaymentMode } from '../../types';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Select } from '../../components/ui/Select';
import { Badge } from '../../components/ui/Badge';
import { Modal } from '../../components/ui/Modal';
import { ReceiptField } from '../../components/ReceiptField';

const today = () => new Date().toISOString().split('T')[0];

export const ContributionRecorder: React.FC = () => {
  const { can, role } = useAuth();
  const canRecord = can('contributions:create');
  const canReverse = can('contributions:reverse');
  const isOwner = role === 'house_owner';

  const [houses, setHouses] = useState<House[]>([]);
  const [contributions, setContributions] = useState<Contribution[]>([]);
  const [loading, setLoading] = useState(true);

  const [houseId, setHouseId] = useState('');
  const [amount, setAmount] = useState('');
  const [paymentMode, setPaymentMode] = useState<PaymentMode>('upi');
  const [referenceNumber, setReferenceNumber] = useState('');
  const [receiptUrl, setReceiptUrl] = useState('');
  const [paymentDate, setPaymentDate] = useState(today());
  const [remarks, setRemarks] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [reversing, setReversing] = useState<Contribution | null>(null);
  const [reason, setReason] = useState('');

  const fetchData = async () => {
    try {
      const [hRes, cRes] = await Promise.all([api.get('/houses'), api.get('/contributions')]);
      setHouses(hRes.data);
      setContributions(cRes.data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const resetForm = () => {
    setHouseId('');
    setAmount('');
    setPaymentMode('upi');
    setReferenceNumber('');
    setReceiptUrl('');
    setRemarks('');
    setPaymentDate(today());
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await api.post('/contributions', {
        house_id: parseInt(houseId, 10),
        amount,
        payment_mode: paymentMode,
        reference_number: referenceNumber || undefined,
        receipt_url: receiptUrl || undefined,
        payment_date: paymentDate,
        remarks: remarks || undefined,
      });
      resetForm();
      fetchData();
    } catch (err) {
      alert(apiError(err, 'Failed to record contribution'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleReverse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reversing) return;
    try {
      await api.post(`/contributions/${reversing.id}/reverse`, { reason });
      setReversing(null);
      setReason('');
      fetchData();
    } catch (err) {
      alert(apiError(err, 'Failed to reverse contribution'));
    }
  };

  if (loading) return <div className="p-8 text-slate-400">Loading Contributions...</div>;

  return (
    <div className="space-y-8">
      <div>
        <h2 className="text-2xl font-bold text-white tracking-tight flex items-center gap-2">
          <CreditCard className="text-emerald-400" size={24} /> {isOwner ? 'My Contributions' : 'Maintenance Contributions'}
        </h2>
        <p className="text-sm text-slate-400 font-medium mt-0.5">
          {isOwner
            ? 'Payments recorded against your house by the apartment office'
            : 'Record owner maintenance payments; each one is credited to the house ledger'}
        </p>
      </div>

      {canRecord && (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl">
          <h3 className="text-base font-bold text-white mb-4 flex items-center gap-2">
            <PlusCircle size={18} className="text-blue-400" /> Record Maintenance Payment
          </h3>
          <form onSubmit={handleSubmit} className="space-y-5">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              <Select label="House / Unit" value={houseId} onChange={(e) => setHouseId(e.target.value)} required>
                <option value="">-- Choose House --</option>
                {houses.map((h) => (
                  <option key={h.id} value={h.id}>Unit #{h.house_number} ({h.owner_name || 'No Owner'})</option>
                ))}
              </Select>
              <Input label="Amount ($)" type="number" step="0.01" min="0.01" placeholder="500.00" value={amount}
                onChange={(e) => setAmount(e.target.value)} required />
              <Select label="Payment Mode" value={paymentMode} onChange={(e) => setPaymentMode(e.target.value as PaymentMode)}>
                <option value="upi">UPI / Instant Transfer</option>
                <option value="cash">Cash</option>
                <option value="bank_transfer">Bank Transfer (NEFT/IMPS)</option>
                <option value="cheque">Cheque</option>
              </Select>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              <Input label="Reference / Transaction Number" placeholder="UPI99201928 / Cheque #1029" value={referenceNumber}
                onChange={(e) => setReferenceNumber(e.target.value)} />
              <Input label="Payment Date" type="date" value={paymentDate} onChange={(e) => setPaymentDate(e.target.value)} required />
              <ReceiptField value={receiptUrl} onChange={setReceiptUrl} />
            </div>
            <Input label="Remarks / Notes" placeholder="e.g. Monthly maintenance for July" value={remarks}
              onChange={(e) => setRemarks(e.target.value)} />
            <div className="flex justify-end pt-2">
              <Button type="submit" disabled={submitting} icon={<CheckCircle2 size={16} />}>
                {submitting ? 'Recording...' : 'Record Payment & Credit Ledger'}
              </Button>
            </div>
          </form>
        </div>
      )}

      <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-xl">
        <div className="p-6 border-b border-slate-800 flex items-center justify-between">
          <h3 className="text-base font-bold text-white">Contribution History</h3>
          <span className="text-xs text-slate-400">{contributions.length} payments</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm text-slate-300">
            <thead className="bg-slate-950/60 text-xs uppercase font-semibold text-slate-400 border-b border-slate-800">
              <tr>
                <th className="px-6 py-3.5">House</th>
                <th className="px-6 py-3.5">Owner</th>
                <th className="px-6 py-3.5">Mode</th>
                <th className="px-6 py-3.5">Reference #</th>
                <th className="px-6 py-3.5">Date</th>
                <th className="px-6 py-3.5">Remarks</th>
                <th className="px-6 py-3.5 text-right">Amount</th>
                {canReverse && <th className="px-6 py-3.5 text-right">Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {contributions.length === 0 && (
                <tr><td colSpan={8} className="px-6 py-10 text-center text-slate-500">No contributions recorded yet.</td></tr>
              )}
              {contributions.map((c) => {
                const reversed = !!c.reversed_at;
                return (
                  <tr key={c.id} className={`hover:bg-slate-850/50 transition-colors ${reversed ? 'opacity-60' : ''}`}>
                    <td className="px-6 py-4 font-bold text-white">#{c.house_number}</td>
                    <td className="px-6 py-4 text-slate-300">{c.owner_name || 'N/A'}</td>
                    <td className="px-6 py-4">
                      <Badge variant="info">{c.payment_mode}</Badge>
                      {reversed && <Badge variant="danger" className="ml-1">Reversed</Badge>}
                    </td>
                    <td className="px-6 py-4 font-mono text-xs text-slate-400">
                      {c.reference_number || '-'}
                      {c.receipt_url && (
                        <a href={fileUrl(c.receipt_url)} target="_blank" rel="noreferrer" className="ml-2 text-blue-400 inline-flex items-center gap-0.5">
                          <Paperclip size={11} />receipt
                        </a>
                      )}
                    </td>
                    <td className="px-6 py-4 text-slate-400">{c.payment_date}</td>
                    <td className="px-6 py-4 text-slate-400 max-w-xs truncate" title={c.reversal_reason || c.remarks || ''}>
                      {reversed ? `Reversed: ${c.reversal_reason}` : c.remarks || '-'}
                    </td>
                    <td className={`px-6 py-4 text-right font-bold ${reversed ? 'line-through text-slate-500' : 'text-emerald-400'}`}>
                      +${c.amount.toFixed(2)}
                    </td>
                    {canReverse && (
                      <td className="px-6 py-4 text-right">
                        {!reversed && (
                          <button onClick={() => setReversing(c)} className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-500/10" title="Reverse">
                            <Undo2 size={15} />
                          </button>
                        )}
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <Modal isOpen={!!reversing} onClose={() => setReversing(null)} title="Reverse Contribution">
        <form onSubmit={handleReverse} className="space-y-4">
          <p className="text-sm text-slate-300">
            This adds a debit of <b>${reversing?.amount.toFixed(2)}</b> to house #{reversing?.house_number}'s ledger.
            The original entry is kept for the audit trail.
          </p>
          <Input label="Reason" placeholder="e.g. Cheque bounced / recorded twice" value={reason}
            onChange={(e) => setReason(e.target.value)} required />
          <div className="flex justify-end gap-3">
            <Button variant="secondary" type="button" onClick={() => setReversing(null)}>Cancel</Button>
            <Button variant="danger" type="submit">Reverse Contribution</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
