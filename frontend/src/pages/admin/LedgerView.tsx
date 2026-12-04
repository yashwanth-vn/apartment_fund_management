import React, { useState, useEffect } from 'react';
import { BookOpen, Search, ArrowUpRight, ArrowDownRight, Filter } from 'lucide-react';
import { api } from '../../services/api';
import { LedgerEntry, House } from '../../types';
import { Badge } from '../../components/ui/Badge';
import { Input } from '../../components/ui/Input';

export const LedgerView: React.FC = () => {
  const [ledgerEntries, setLedgerEntries] = useState<LedgerEntry[]>([]);
  const [houses, setHouses] = useState<House[]>([]);
  const [selectedHouse, setSelectedHouse] = useState<string>('');
  const [loading, setLoading] = useState(true);

  const fetchData = async () => {
    try {
      const url = selectedHouse ? `/ledger?house_id=${selectedHouse}` : '/ledger';
      const [lRes, hRes] = await Promise.all([
        api.get(url),
        api.get('/houses')
      ]);
      setLedgerEntries(lRes.data);
      setHouses(hRes.data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [selectedHouse]);

  if (loading) return <div className="p-8 text-slate-400">Loading Financial Ledger...</div>;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-white tracking-tight flex items-center gap-2">
            <BookOpen className="text-blue-400" size={24} /> Financial Ledger Audit Trail
          </h2>
          <p className="text-sm text-slate-400 font-medium">Immutable double-entry transaction record. Source of truth for all house balances.</p>
        </div>

        {/* House Filter */}
        <div className="w-full sm:w-64">
          <select
            className="w-full bg-slate-900 border border-slate-800 rounded-xl px-4 py-2 text-sm text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
            value={selectedHouse}
            onChange={(e) => setSelectedHouse(e.target.value)}
          >
            <option value="">All Houses</option>
            {houses.map((h) => (
              <option key={h.id} value={h.id}>Unit #{h.house_number} ({h.owner_name || 'No Owner'})</option>
            ))}
          </select>
        </div>
      </div>

      {/* Ledger Table */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-xl">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm text-slate-300">
            <thead className="bg-slate-950/60 text-xs uppercase font-semibold text-slate-400 border-b border-slate-800">
              <tr>
                <th className="px-6 py-3.5">Date & Time</th>
                <th className="px-6 py-3.5">House</th>
                <th className="px-6 py-3.5">Entry Type</th>
                <th className="px-6 py-3.5">Description</th>
                <th className="px-6 py-3.5 text-right">Debit (-)</th>
                <th className="px-6 py-3.5 text-right">Credit (+)</th>
                <th className="px-6 py-3.5 text-right">Running Balance</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {ledgerEntries.map((e) => (
                <tr key={e.id} className="hover:bg-slate-850/50 transition-colors">
                  <td className="px-6 py-4 text-xs font-mono text-slate-400">
                    {new Date(e.transaction_date).toLocaleString()}
                  </td>
                  <td className="px-6 py-4 font-bold text-white">#{e.house_number}</td>
                  <td className="px-6 py-4">
                    <Badge variant={e.credit_amount > 0 ? 'success' : 'danger'}>
                      {e.entry_type}
                    </Badge>
                  </td>
                  <td className="px-6 py-4 text-slate-300 font-medium">{e.description}</td>
                  <td className="px-6 py-4 text-right font-semibold text-rose-400">
                    {e.debit_amount > 0 ? `-$${e.debit_amount.toFixed(2)}` : '-'}
                  </td>
                  <td className="px-6 py-4 text-right font-semibold text-emerald-400">
                    {e.credit_amount > 0 ? `+$${e.credit_amount.toFixed(2)}` : '-'}
                  </td>
                  <td className={`px-6 py-4 text-right font-bold ${e.running_balance >= 0 ? 'text-white' : 'text-rose-400'}`}>
                    ${e.running_balance.toFixed(2)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
