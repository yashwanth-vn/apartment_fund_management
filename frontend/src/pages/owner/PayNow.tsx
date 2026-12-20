import React, { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import { Smartphone, QrCode, Copy, Check, Send, Info } from 'lucide-react';
import { api, apiError } from '../../services/api';
import type { Apartment, House, PaymentRequest } from '../../types';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Badge } from '../../components/ui/Badge';
import { buildUpiLink, formatINR, isMobileDevice, STATUS_BADGE, todayISO } from '../../lib/upi';

export const PayNow: React.FC = () => {
  const [house, setHouse] = useState<House | null>(null);
  const [apartment, setApartment] = useState<Apartment | null>(null);
  const [payments, setPayments] = useState<PaymentRequest[]>([]);
  const [loading, setLoading] = useState(true);

  const [mode, setMode] = useState<'full' | 'custom'>('full');
  const [custom, setCustom] = useState('');
  const [qr, setQr] = useState('');
  const [copied, setCopied] = useState(false);

  const [utr, setUtr] = useState('');
  const [paidOn, setPaidOn] = useState(todayISO());
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const load = async () => {
    try {
      const [h, a, p] = await Promise.all([
        api.get('/houses'),
        api.get('/apartments/my-apartment'),
        api.get('/payments'),
      ]);
      setHouse(h.data[0] || null);
      setApartment(a.data);
      setPayments(p.data);
    } catch (err) {
      setMessage({ ok: false, text: apiError(err, 'Could not load payment details') });
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => { load(); }, []);

  const due = house && house.balance < 0 ? Math.round(-house.balance * 100) / 100 : 0;
  useEffect(() => { if (due <= 0) setMode('custom'); }, [due]);

  const amount = mode === 'full' ? due : Number(custom) || 0;
  const validAmount = amount > 0 && amount <= 1_000_000 && /^\d+(\.\d{1,2})?$/.test(String(amount));

  const link = useMemo(() => {
    if (!apartment?.upi_id || !house || !validAmount) return '';
    return buildUpiLink({
      upiId: apartment.upi_id,
      payeeName: apartment.upi_payee_name || apartment.name,
      amount,
      note: `Flat ${house.house_number} maintenance`,
    });
  }, [apartment, house, amount, validAmount]);

  useEffect(() => {
    if (!link) { setQr(''); return; }
    QRCode.toDataURL(link, { width: 240, margin: 1 }).then(setQr).catch(() => setQr(''));
  }, [link]);

  const copyUpi = async () => {
    try {
      await navigator.clipboard.writeText(apartment?.upi_id || '');
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch { /* text is selectable anyway */ }
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validAmount) return;
    setSubmitting(true);
    setMessage(null);
    try {
      await api.post('/payments', { amount: amount.toFixed(2), utr, payment_date: paidOn, note: note || undefined });
      setMessage({ ok: true, text: 'Payment submitted. Your admin will check it and approve it, then your balance updates.' });
      setUtr('');
      setNote('');
      await load();
    } catch (err) {
      setMessage({ ok: false, text: apiError(err, 'Could not submit the payment') });
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) return <div className="p-8 text-slate-400">Loading...</div>;

  if (!house) {
    return <p className="text-slate-400">No house is linked to your account yet. Contact your apartment admin.</p>;
  }

  const mobile = isMobileDevice();

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h2 className="text-2xl font-bold text-white tracking-tight">Pay Maintenance</h2>
        <p className="text-sm text-slate-400 font-medium">Unit #{house.house_number} • Pay by UPI to your apartment</p>
      </div>

      {!apartment?.upi_id ? (
        <div className="p-5 rounded-2xl bg-slate-900 border border-slate-800 text-slate-300 text-sm flex gap-3">
          <Info size={18} className="text-blue-400 shrink-0 mt-0.5" />
          Your apartment has not set up UPI payments yet. Please pay your admin directly, or ask them to add a UPI ID.
        </div>
      ) : (
        <>
          {/* Step 1: amount */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-white">1. Choose the amount</h3>
              <span className="text-xs text-slate-400">
                Amount due: <span className={due > 0 ? 'text-rose-400 font-bold' : 'text-emerald-400 font-bold'}>{formatINR(due)}</span>
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                disabled={due <= 0}
                onClick={() => setMode('full')}
                className={`p-4 rounded-xl border text-left transition disabled:opacity-40 disabled:cursor-not-allowed ${mode === 'full' ? 'border-blue-500 bg-blue-500/10' : 'border-slate-800 bg-slate-950/50 hover:border-slate-700'}`}
              >
                <span className="block text-xs uppercase tracking-wider text-slate-400 font-semibold">Full balance</span>
                <span className="block text-xl font-bold text-white mt-1">{formatINR(due)}</span>
              </button>
              <button
                type="button"
                onClick={() => setMode('custom')}
                className={`p-4 rounded-xl border text-left transition ${mode === 'custom' ? 'border-blue-500 bg-blue-500/10' : 'border-slate-800 bg-slate-950/50 hover:border-slate-700'}`}
              >
                <span className="block text-xs uppercase tracking-wider text-slate-400 font-semibold">Custom amount</span>
                <span className="block text-sm text-slate-300 mt-1">Pay part, or pay in advance</span>
              </button>
            </div>
            {mode === 'custom' && (
              <Input
                label="Amount (₹)"
                type="number"
                inputMode="decimal"
                min="1"
                step="0.01"
                placeholder="1000"
                value={custom}
                onChange={(e) => setCustom(e.target.value)}
              />
            )}
          </div>

          {/* Step 2: pay */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4">
            <h3 className="text-sm font-bold text-white">2. Pay {validAmount ? formatINR(amount) : ''} by UPI</h3>
            <div className="flex flex-col sm:flex-row gap-5 items-center sm:items-start">
              <div className="w-[240px] h-[240px] shrink-0 rounded-xl bg-white flex items-center justify-center overflow-hidden">
                {qr ? <img src={qr} alt="UPI payment QR code" width={240} height={240} /> : (
                  <span className="text-slate-500 text-xs text-center px-6">Enter an amount to see the QR code</span>
                )}
              </div>
              <div className="space-y-3 text-sm text-slate-300 w-full">
                {mobile ? (
                  <a
                    href={link || undefined}
                    aria-disabled={!link}
                    className={`flex items-center justify-center gap-2 w-full px-4 py-3 rounded-xl font-semibold text-white bg-gradient-to-r from-blue-600 to-indigo-600 ${link ? '' : 'opacity-50 pointer-events-none'}`}
                  >
                    <Smartphone size={18} /> Open UPI app and pay
                  </a>
                ) : (
                  <p className="flex items-start gap-2"><QrCode size={18} className="text-blue-400 shrink-0" /> Scan this QR code with GPay, PhonePe, Paytm or any UPI app on your phone.</p>
                )}
                <div className="p-3 rounded-xl bg-slate-950/60 border border-slate-800 space-y-1">
                  <span className="text-xs text-slate-500 block">Paying to</span>
                  <span className="font-semibold text-white block">{apartment.upi_payee_name || apartment.name}</span>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-blue-300 select-all break-all">{apartment.upi_id}</span>
                    <button type="button" onClick={copyUpi} className="p-1 rounded text-slate-400 hover:text-white" title="Copy UPI ID">
                      {copied ? <Check size={14} /> : <Copy size={14} />}
                    </button>
                  </div>
                </div>
                <p className="text-xs text-slate-500">Check the name shown in your UPI app before you enter your PIN.</p>
              </div>
            </div>
          </div>

          {/* Step 3: report */}
          <form onSubmit={submit} className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4">
            <div>
              <h3 className="text-sm font-bold text-white">3. After paying, enter the transaction ID</h3>
              <p className="text-xs text-slate-400 mt-1">
                Find the <b>UPI transaction ID</b> or <b>UTR</b> (usually 12 digits) on the success screen or in your UPI app's history.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Input label="UPI transaction ID / UTR" placeholder="412345678901" value={utr} onChange={(e) => setUtr(e.target.value)} required minLength={6} maxLength={40} />
              <Input label="Paid on" type="date" value={paidOn} max={todayISO()} onChange={(e) => setPaidOn(e.target.value)} required />
            </div>
            <Input label="Note (optional)" placeholder="December maintenance" value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} />
            {message && (
              <div className={`p-3 rounded-xl text-sm border ${message.ok ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-300' : 'bg-rose-500/10 border-rose-500/20 text-rose-300'}`}>
                {message.text}
              </div>
            )}
            <Button type="submit" disabled={submitting || !validAmount || !utr.trim()} icon={<Send size={16} />} fullWidth>
              {submitting ? 'Submitting...' : `I have paid ${validAmount ? formatINR(amount) : ''}`}
            </Button>
          </form>
        </>
      )}

      {/* History */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden">
        <div className="p-5 border-b border-slate-800">
          <h3 className="text-sm font-bold text-white">My UPI payments</h3>
        </div>
        {payments.length === 0 ? (
          <p className="p-5 text-sm text-slate-500">No payments submitted yet.</p>
        ) : (
          <ul className="divide-y divide-slate-800/60">
            {payments.map((p) => (
              <li key={p.id} className="p-4 flex flex-wrap items-center justify-between gap-2 text-sm">
                <div>
                  <span className="font-bold text-white">{formatINR(p.amount)}</span>
                  <span className="text-slate-500 text-xs ml-2">{new Date(p.payment_date).toLocaleDateString()} • UTR {p.utr}</span>
                  {p.status === 'rejected' && p.rejection_reason && (
                    <span className="block text-xs text-rose-300 mt-1">Reason: {p.rejection_reason}</span>
                  )}
                </div>
                <Badge variant={STATUS_BADGE[p.status].variant}>{STATUS_BADGE[p.status].label}</Badge>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
};
