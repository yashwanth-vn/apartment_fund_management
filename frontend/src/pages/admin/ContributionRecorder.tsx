import React, { useState, useEffect } from 'react';
import { CreditCard, PlusCircle, CheckCircle2, ArrowRight } from 'lucide-react';
import { api } from '../../services/api';
import { House, Contribution, PaymentMode } from '../../types';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Badge } from '../../components/ui/Badge';

export const ContributionRecorder: React.FC = () => {
  const [houses, setHouses] = useState<House[]>([]);
  const [contributions, setContributions] = useState<Contribution[]>([]);
  const [loading, setLoading] = useState(true);

  // Form State
  const [houseId, setHouseId] = useState('');
  const [amount, setAmount] = useState('');
  const [paymentMode, setPaymentMode] = useState<PaymentMode>('upi');
  const [referenceNumber, setReferenceNumber] = useState('');
  const [receiptUrl, setReceiptUrl] = useState('');
  const [paymentDate, setPaymentDate] = useState(new Date().toISOString().split('T')[0]);
  const [remarks, setRemarks] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const fetchData = async () => {
    try {
      const [hRes, cRes] = await Promise.all([
        api.get('/houses'),
        api.get('/contributions')
      ]);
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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!houseId || !amount) {
      alert('Please select a house and enter amount');
      return;
    }
    setSubmitting(true);

    try {
      await api.post('/contributions', {
        house_id: parseInt(houseId, 10),
        amount: parseFloat(amount),
        payment_mode: paymentMode,
        reference_number: referenceNumber || undefined,
        receipt_url: receiptUrl || undefined,
        payment_date: paymentDate,
        remarks: remarks || undefined
      });
      resetForm();
      fetchData();
    } catch (err: any) {
      alert(err.response?.data?.detail || 'Failed to record contribution');
    } finally {
      setSubmitting(false);
    }
  };

  const resetForm = () => {
    setHouseId('');
    setAmount('');
    setPaymentMode('upi');
    setReferenceNumber('');
    setReceiptUrl('');
    setRemarks('');
  };

  if (loading) return <div className="p-8 text-slate-400">Loading Contributions Module...</div>;

  return (
    <div className="space-y-8">
      <div>
        <h2 className="text-2xl font-bold text-white tracking-tight flex items-center gap-2">
          <CreditCard className="text-emerald-400" size={24} /> Maintenance Contribution Module
        </h2>
        <p className="text-sm text-slate-400 font-medium mt-0.5">Record owner maintenance payments & automatically update ledger credit entries</p>
      </div>

      {/* Record Contribution Form */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl">
        <h3 className="text-base font-bold text-white mb-4 flex items-center gap-2">
          <PlusCircle size={18} className="text-blue-400" /> Record Maintenance Payment
        </h3>

        <form onSubmit={handleSubmit} className="space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                Select House / Unit
              </label>
              <select
                className="w-full bg-slate-900/90 border border-slate-800 rounded-xl px-4 py-2.5 text-sm text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
                value={houseId}
                onChange={(e) => setHouseId(e.target.value)}
                required
              >
                <option value="">-- Choose House --</option>
                {houses.map((h) => (
                  <option key={h.id} value={h.id}>
                    Unit #{h.house_number} ({h.owner_name || 'No Owner'})
                  </option>
                ))}
              </select>
            </div>

            <Input
              label="Amount ($)"
              type="number"
              step="0.01"
              placeholder="500.00"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              required
            />

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                Payment Mode
              </label>
              <select
                className="w-full bg-slate-900/90 border border-slate-800 rounded-xl px-4 py-2.5 text-sm text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
                value={paymentMode}
                onChange={(e) => setPaymentMode(e.target.value as PaymentMode)}
              >
                <option value="upi">UPI / Instant Transfer</option>
                <option value="cash">Cash</option>
                <option value="bank_transfer">Bank Transfer (NEFT/IMPS)</option>
                <option value="cheque">Cheque</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            <Input
              label="Reference / Transaction Number"
              placeholder="UPI99201928 / Cheque #1029"
              value={referenceNumber}
              onChange={(e) => setReferenceNumber(e.target.value)}
            />

            <Input
              label="Payment Date"
              type="date"
              value={paymentDate}
              onChange={(e) => setPaymentDate(e.target.value)}
              required
            />

            <Input
              label="Receipt Attachment URL (Optional)"
              placeholder="https://..."
              value={receiptUrl}
              onChange={(e) => setReceiptUrl(e.target.value)}
            />
          </div>

          <Input
            label="Remarks / Notes"
            placeholder="e.g. Regular monthly maintenance contribution for July"
            value={remarks}
            onChange={(e) => setRemarks(e.target.value)}
          />

          <div className="flex justify-end pt-2">
            <Button type="submit" disabled={submitting} icon={<CheckCircle2 size={16} />}>
              {submitting ? 'Recording Ledger Credit...' : 'Record Payment & Credit Ledger'}
            </Button>
          </div>
        </form>
      </div>

      {/* Contributions History Table */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-xl">
        <div className="p-6 border-b border-slate-800 flex items-center justify-between">
          <h3 className="text-base font-bold text-white">Recorded Contributions History</h3>
          <span className="text-xs text-slate-400">{contributions.length} Payments Recorded</span>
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
                <th className="px-6 py-3.5 text-right">Credit Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {contributions.map((c) => (
                <tr key={c.id} className="hover:bg-slate-850/50 transition-colors">
                  <td className="px-6 py-4 font-bold text-white">#{c.house_number}</td>
                  <td className="px-6 py-4 text-slate-300">{c.owner_name || 'N/A'}</td>
                  <td className="px-6 py-4">
                    <Badge variant="info">{c.payment_mode}</Badge>
                  </td>
                  <td className="px-6 py-4 font-mono text-xs text-slate-400">{c.reference_number || '-'}</td>
                  <td className="px-6 py-4 text-slate-400">{c.payment_date}</td>
                  <td className="px-6 py-4 text-slate-400 max-w-xs truncate">{c.remarks || '-'}</td>
                  <td className="px-6 py-4 text-right font-bold text-emerald-400">+${c.amount.toFixed(2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
