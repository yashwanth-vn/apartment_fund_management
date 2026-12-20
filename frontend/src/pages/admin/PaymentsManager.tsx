import React, { useEffect, useState } from 'react';
import { Smartphone, CheckCircle2, XCircle, Save } from 'lucide-react';
import { api, apiError } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import type { Apartment, PaymentRequest } from '../../types';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Badge } from '../../components/ui/Badge';
import { Modal } from '../../components/ui/Modal';
import { formatINR, STATUS_BADGE } from '../../lib/upi';

export const PaymentsManager: React.FC = () => {
  const { can } = useAuth();
  const canConfigure = can('apartment:update');
  const canReview = can('contributions:create');

  const [apartment, setApartment] = useState<Apartment | null>(null);
  const [payments, setPayments] = useState<PaymentRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'pending' | 'all'>('pending');

  const [upiId, setUpiId] = useState('');
  const [payee, setPayee] = useState('');
  const [saving, setSaving] = useState(false);
  const [settingsMsg, setSettingsMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const [busyId, setBusyId] = useState<number | null>(null);
  const [rejecting, setRejecting] = useState<PaymentRequest | null>(null);
  const [reason, setReason] = useState('');

  const load = async () => {
    try {
      const [a, p] = await Promise.all([api.get('/apartments/my-apartment'), api.get('/payments')]);
      setApartment(a.data);
      setUpiId(a.data.upi_id || '');
      setPayee(a.data.upi_payee_name || '');
      setPayments(p.data);
    } catch (err) {
      alert(apiError(err, 'Could not load payments'));
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => { load(); }, []);

  const saveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSettingsMsg(null);
    try {
      const res = await api.put('/apartments/my-apartment/upi', {
        upi_id: upiId.trim() || null,
        upi_payee_name: payee.trim() || null,
      });
      setApartment(res.data);
      setSettingsMsg({ ok: true, text: res.data.upi_id ? 'Saved. Owners can now pay by UPI.' : 'UPI payments turned off.' });
    } catch (err) {
      setSettingsMsg({ ok: false, text: apiError(err, 'Could not save') });
    } finally {
      setSaving(false);
    }
  };

  const approve = async (p: PaymentRequest) => {
    if (!confirm(`Approve ${formatINR(p.amount)} from house ${p.house_number}?\n\nOnly approve after you see UTR ${p.utr} in your bank or UPI app.`)) return;
    setBusyId(p.id);
    try {
      await api.post(`/payments/${p.id}/approve`);
      await load();
    } catch (err) {
      alert(apiError(err, 'Could not approve'));
    } finally {
      setBusyId(null);
    }
  };

  const reject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejecting) return;
    setBusyId(rejecting.id);
    try {
      await api.post(`/payments/${rejecting.id}/reject`, { reason });
      setRejecting(null);
      setReason('');
      await load();
    } catch (err) {
      alert(apiError(err, 'Could not reject'));
    } finally {
      setBusyId(null);
    }
  };

  if (loading) return <div className="p-8 text-slate-400">Loading...</div>;

  const pending = payments.filter((p) => p.status === 'pending');
  const shown = tab === 'pending' ? pending : payments;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-white tracking-tight flex items-center gap-2">
          <Smartphone className="text-blue-400" size={24} /> UPI Payments
        </h2>
        <p className="text-sm text-slate-400 font-medium">
          Owners pay your UPI ID and report the transaction ID. Approve each payment once you see it in your account.
        </p>
      </div>

      {canConfigure && (
        <form onSubmit={saveSettings} className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4">
          <h3 className="text-sm font-bold text-white">UPI settings</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <Input label="UPI ID owners pay to" placeholder="society@okhdfcbank" value={upiId} onChange={(e) => setUpiId(e.target.value)} />
            <Input label="Payee name (shown to owners)" placeholder={apartment?.name || 'Green Valley Society'} value={payee} onChange={(e) => setPayee(e.target.value)} maxLength={100} />
          </div>
          <p className="text-xs text-slate-500">
            A business or society UPI ID works best; personal UPI IDs can hit limits on larger amounts. Leave the UPI ID empty to turn UPI payments off.
          </p>
          {settingsMsg && (
            <div className={`p-3 rounded-xl text-sm border ${settingsMsg.ok ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-300' : 'bg-rose-500/10 border-rose-500/20 text-rose-300'}`}>
              {settingsMsg.text}
            </div>
          )}
          <Button type="submit" disabled={saving} icon={<Save size={16} />}>{saving ? 'Saving...' : 'Save UPI settings'}</Button>
        </form>
      )}
      {!canConfigure && !apartment?.upi_id && (
        <p className="text-sm text-slate-400">UPI payments are off. The apartment admin can turn them on here.</p>
      )}

      <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden">
        <div className="p-4 border-b border-slate-800 flex gap-2">
          {(['pending', 'all'] as const).map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${tab === t ? 'bg-blue-600 text-white' : 'text-slate-400 hover:bg-slate-800'}`}
            >
              {t === 'pending' ? `Waiting for approval (${pending.length})` : `All (${payments.length})`}
            </button>
          ))}
        </div>
        {shown.length === 0 ? (
          <p className="p-6 text-sm text-slate-500">{tab === 'pending' ? 'Nothing waiting for approval.' : 'No UPI payments yet.'}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm text-slate-300">
              <thead className="bg-slate-950/60 text-xs uppercase font-semibold text-slate-400 border-b border-slate-800">
                <tr>
                  <th className="px-5 py-3">House</th>
                  <th className="px-5 py-3">Amount</th>
                  <th className="px-5 py-3">UTR</th>
                  <th className="px-5 py-3">Paid on</th>
                  <th className="px-5 py-3">Status</th>
                  {canReview && tab === 'pending' && <th className="px-5 py-3 text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {shown.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-850/50 align-top">
                    <td className="px-5 py-3">
                      <span className="font-semibold text-white">#{p.house_number}</span>
                      <span className="block text-xs text-slate-500">{p.submitted_by_name}</span>
                    </td>
                    <td className="px-5 py-3 font-bold text-emerald-400 whitespace-nowrap">{formatINR(p.amount)}</td>
                    <td className="px-5 py-3 font-mono text-xs select-all">
                      {p.utr}
                      {p.note && <span className="block font-sans text-slate-500 mt-1">{p.note}</span>}
                    </td>
                    <td className="px-5 py-3 text-xs whitespace-nowrap">{new Date(p.payment_date).toLocaleDateString()}</td>
                    <td className="px-5 py-3">
                      <Badge variant={STATUS_BADGE[p.status].variant}>{STATUS_BADGE[p.status].label}</Badge>
                      {p.reviewed_by_name && <span className="block text-xs text-slate-500 mt-1">by {p.reviewed_by_name}</span>}
                      {p.rejection_reason && <span className="block text-xs text-rose-300 mt-1">{p.rejection_reason}</span>}
                    </td>
                    {canReview && tab === 'pending' && (
                      <td className="px-5 py-3 text-right whitespace-nowrap space-x-2">
                        <Button size="sm" variant="success" disabled={busyId === p.id} onClick={() => approve(p)} icon={<CheckCircle2 size={14} />}>Approve</Button>
                        <Button size="sm" variant="secondary" disabled={busyId === p.id} onClick={() => { setRejecting(p); setReason(''); }} icon={<XCircle size={14} />}>Reject</Button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Modal isOpen={!!rejecting} onClose={() => setRejecting(null)} title="Reject payment">
        <form onSubmit={reject} className="space-y-4">
          <p className="text-sm text-slate-300">
            {rejecting && <>Reject {formatINR(rejecting.amount)} from house #{rejecting.house_number} (UTR {rejecting.utr})? The owner will see your reason.</>}
          </p>
          <Input label="Reason" placeholder="Payment not received in our account" value={reason} onChange={(e) => setReason(e.target.value)} required />
          <div className="flex justify-end gap-3">
            <Button variant="secondary" type="button" onClick={() => setRejecting(null)}>Cancel</Button>
            <Button variant="danger" type="submit" disabled={!reason.trim() || busyId !== null}>Reject</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
