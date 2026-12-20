import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Wallet, CreditCard, Calculator, Bell, Download, Smartphone } from 'lucide-react';
import { api, apiError } from '../../services/api';
import { House, Contribution, Settlement, LedgerEntry, Notice } from '../../types';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { downloadCSV } from '../../services/exportUtils';

export const OwnerDashboard: React.FC = () => {
  const [house, setHouse] = useState<House | null>(null);
  const [contributions, setContributions] = useState<Contribution[]>([]);
  const [settlements, setSettlements] = useState<Settlement[]>([]);
  const [ledgerEntries, setLedgerEntries] = useState<LedgerEntry[]>([]);
  const [notices, setNotices] = useState<Notice[]>([]);
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();

  useEffect(() => {
    const fetchData = async () => {
      try {
        const [hRes, cRes, sRes, lRes, nRes] = await Promise.all([
          api.get('/houses'),
          api.get('/contributions'),
          api.get('/settlements'),
          api.get('/ledger'),
          api.get('/notices')
        ]);
        if (hRes.data.length > 0) setHouse(hRes.data[0]);
        setContributions(cRes.data.slice(0, 5));
        setSettlements(sRes.data.slice(0, 5));
        setLedgerEntries(lRes.data.slice(0, 5));
        setNotices(nRes.data.slice(0, 3));
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, []);

  const downloadStatement = async () => {
    if (!house) return;
    try {
      const res = await api.get(`/reports/owner-statement?house_id=${house.id}`);
      const data = res.data;
      const headers = ['Date', 'Type', 'Description', 'Debit (-)', 'Credit (+)', 'Running Balance'];
      const rows = data.ledger_entries.map((e: any) => [
        new Date(e.date).toLocaleDateString(),
        e.type,
        e.description,
        e.debit > 0 ? e.debit.toFixed(2) : '0.00',
        e.credit > 0 ? e.credit.toFixed(2) : '0.00',
        e.running_balance.toFixed(2)
      ]);
      downloadCSV(`My_House_Statement_Unit_${house.house_number}.csv`, headers, rows);
    } catch (err) {
      alert(apiError(err, 'Failed to download statement'));
    }
  };

  if (loading) return <div className="p-8 text-slate-400">Loading Resident Portal...</div>;

  return (
    <div className="space-y-8">
      {/* Top Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-white tracking-tight">Resident Financial Portal</h2>
          <p className="text-sm text-slate-400 font-medium">Unit #{house?.house_number || 'N/A'} • Personal Balance & Ledger Summary</p>
        </div>
        <div className="flex flex-wrap gap-3">
          <Button variant="success" onClick={() => navigate('/owner/pay')} icon={<Smartphone size={16} />}>
            Pay Now
          </Button>
          <Button variant="secondary" onClick={downloadStatement} icon={<Download size={16} />}>
            Download Statement CSV
          </Button>
        </div>
      </div>

      {/* Balance Stat Card */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <div className="bg-gradient-to-tr from-slate-900 via-slate-900 to-slate-950 border border-slate-800 p-6 rounded-2xl relative overflow-hidden shadow-xl">
          <div className="flex items-center justify-between text-slate-400 mb-2">
            <span className="text-xs font-semibold uppercase tracking-wider">My Current Account Balance</span>
            <div className="p-2 rounded-xl bg-blue-500/10 text-blue-400">
              <Wallet size={20} />
            </div>
          </div>
          <p className={`text-3xl font-extrabold ${(house?.balance || 0) >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
            ${(house?.balance || 0).toFixed(2)}
          </p>
          <div className="mt-2">
            <Badge variant={(house?.balance || 0) >= 0 ? 'success' : 'danger'}>
              {(house?.balance || 0) >= 0 ? 'Available Credit Balance' : 'Pending Amount Due'}
            </Badge>
          </div>
        </div>

        <div className="bg-slate-900 border border-slate-800 p-6 rounded-2xl">
          <div className="flex items-center justify-between text-slate-400 mb-2">
            <span className="text-xs font-semibold uppercase tracking-wider">Recent Contributions</span>
            <CreditCard size={20} className="text-emerald-400" />
          </div>
          <p className="text-3xl font-bold text-white">${contributions.reduce((acc, curr) => acc + curr.amount, 0).toFixed(2)}</p>
          <span className="text-xs text-slate-400 mt-1 block">Total payments credited</span>
        </div>

        <div className="bg-slate-900 border border-slate-800 p-6 rounded-2xl">
          <div className="flex items-center justify-between text-slate-400 mb-2">
            <span className="text-xs font-semibold uppercase tracking-wider">Last Settlement Share</span>
            <Calculator size={20} className="text-amber-400" />
          </div>
          <p className="text-3xl font-bold text-white">
            ${settlements.length > 0 ? settlements[0].per_house_share.toFixed(2) : '0.00'}
          </p>
          <span className="text-xs text-slate-400 mt-1 block">
            {settlements.length > 0 ? settlements[0].settlement_number : 'No settlement yet'}
          </span>
        </div>
      </div>

      {/* Grid: Ledger Activity & Notices */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* My Recent Ledger Entries */}
        <div className="lg:col-span-2 bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-xl">
          <div className="p-6 border-b border-slate-800 flex items-center justify-between">
            <h3 className="text-base font-bold text-white">My Account Activity</h3>
            <span className="text-xs text-slate-400">Unit #{house?.house_number} Ledger</span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm text-slate-300">
              <thead className="bg-slate-950/60 text-xs uppercase font-semibold text-slate-400 border-b border-slate-800">
                <tr>
                  <th className="px-6 py-3.5">Date</th>
                  <th className="px-6 py-3.5">Type</th>
                  <th className="px-6 py-3.5">Description</th>
                  <th className="px-6 py-3.5 text-right">Debit / Credit</th>
                  <th className="px-6 py-3.5 text-right">Balance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {ledgerEntries.map((e) => (
                  <tr key={e.id} className="hover:bg-slate-850/50">
                    <td className="px-6 py-4 text-xs font-mono text-slate-400">{new Date(e.transaction_date).toLocaleDateString()}</td>
                    <td className="px-6 py-4">
                      <Badge variant={e.credit_amount > 0 ? 'success' : 'danger'}>{e.entry_type}</Badge>
                    </td>
                    <td className="px-6 py-4 text-slate-300 font-medium">{e.description}</td>
                    <td className="px-6 py-4 text-right font-bold">
                      {e.credit_amount > 0 ? (
                        <span className="text-emerald-400">+${e.credit_amount.toFixed(2)}</span>
                      ) : (
                        <span className="text-rose-400">-${e.debit_amount.toFixed(2)}</span>
                      )}
                    </td>
                    <td className="px-6 py-4 text-right font-bold text-white">${e.running_balance.toFixed(2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Notices Board Widget */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-4 shadow-xl">
          <div className="flex items-center space-x-2 border-b border-slate-800 pb-4">
            <Bell className="text-blue-400" size={20} />
            <h3 className="text-base font-bold text-white">Apartment Notices</h3>
          </div>

          <div className="space-y-3">
            {notices.map((n) => (
              <div key={n.id} className="p-4 bg-slate-950/60 rounded-xl border border-slate-800/80 space-y-1">
                <h4 className="text-sm font-bold text-white flex items-center gap-1.5">
                  {n.is_pinned && <span className="text-xs bg-blue-500/20 text-blue-400 px-1.5 py-0.5 rounded font-mono">Pinned</span>}
                  {n.title}
                </h4>
                <p className="text-xs text-slate-400 line-clamp-2">{n.content}</p>
                <span className="text-[10px] text-slate-500 block pt-1">{new Date(n.created_at).toLocaleDateString()}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
