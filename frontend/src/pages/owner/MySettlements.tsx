import React, { useState, useEffect } from 'react';
import { Calculator } from 'lucide-react';
import { api } from '../../services/api';
import { Settlement } from '../../types';
import { Badge } from '../../components/ui/Badge';

export const MySettlements: React.FC = () => {
  const [settlements, setSettlements] = useState<Settlement[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get('/settlements')
      .then((res) => setSettlements(res.data))
      .catch((err) => console.error(err))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <div className="p-8 text-slate-400">Loading My Settlements...</div>;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-white tracking-tight flex items-center gap-2">
          <Calculator className="text-blue-400" size={24} /> My House Settlement History
        </h2>
        <p className="text-sm text-slate-400 font-medium">Historical expense settlements executed for your apartment</p>
      </div>

      <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-xl">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm text-slate-300">
            <thead className="bg-slate-950/60 text-xs uppercase font-semibold text-slate-400 border-b border-slate-800">
              <tr>
                <th className="px-6 py-3.5">Settlement #</th>
                <th className="px-6 py-3.5">Date</th>
                <th className="px-6 py-3.5">Total Common Expenses</th>
                <th className="px-6 py-3.5">Active Units</th>
                <th className="px-6 py-3.5">My House Share</th>
                <th className="px-6 py-3.5">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {settlements.map((s) => (
                <tr key={s.id} className="hover:bg-slate-850/50">
                  <td className="px-6 py-4 font-mono font-bold text-blue-400">{s.settlement_number}</td>
                  <td className="px-6 py-4 text-slate-400">{new Date(s.settlement_date).toLocaleString()}</td>
                  <td className="px-6 py-4 font-semibold text-white">${s.total_amount.toFixed(2)}</td>
                  <td className="px-6 py-4 text-slate-300">{s.active_houses_count} Units</td>
                  <td className="px-6 py-4 font-bold text-amber-400">${s.per_house_share.toFixed(2)}</td>
                  <td className="px-6 py-4">
                    <Badge variant={s.status === 'completed' ? 'success' : 'danger'}>{s.status}</Badge>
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
