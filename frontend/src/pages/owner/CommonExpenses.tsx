import React, { useState, useEffect } from 'react';
import { Receipt, Paperclip } from 'lucide-react';
import { api } from '../../services/api';
import { Expense } from '../../types';
import { Badge } from '../../components/ui/Badge';

export const CommonExpenses: React.FC = () => {
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get('/expenses')
      .then((res) => setExpenses(res.data))
      .catch((err) => console.error(err))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <div className="p-8 text-slate-400">Loading Common Expenses...</div>;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-white tracking-tight flex items-center gap-2">
          <Receipt className="text-blue-400" size={24} /> Common Apartment Expenses Transparency Log
        </h2>
        <p className="text-sm text-slate-400 font-medium">Full transparency view of shared maintenance costs incurred by the apartment</p>
      </div>

      <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-xl">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm text-slate-300">
            <thead className="bg-slate-950/60 text-xs uppercase font-semibold text-slate-400 border-b border-slate-800">
              <tr>
                <th className="px-6 py-3.5">Category</th>
                <th className="px-6 py-3.5">Description</th>
                <th className="px-6 py-3.5">Vendor / Paid To</th>
                <th className="px-6 py-3.5">Date</th>
                <th className="px-6 py-3.5">Receipt</th>
                <th className="px-6 py-3.5 text-right">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {expenses.map((e) => (
                <tr key={e.id} className="hover:bg-slate-850/50">
                  <td className="px-6 py-4 font-semibold text-blue-400">{e.category_name}</td>
                  <td className="px-6 py-4 font-medium text-white">{e.description}</td>
                  <td className="px-6 py-4 text-slate-400">{e.paid_to}</td>
                  <td className="px-6 py-4 text-slate-400">{e.expense_date}</td>
                  <td className="px-6 py-4">
                    {e.receipt_url ? (
                      <a
                        href={e.receipt_url}
                        target="_blank"
                        rel="noreferrer"
                        className="text-xs text-blue-400 flex items-center gap-1 hover:underline font-medium"
                      >
                        <Paperclip size={12} /> View Receipt
                      </a>
                    ) : (
                      <span className="text-xs text-slate-500">-</span>
                    )}
                  </td>
                  <td className="px-6 py-4 text-right font-bold text-white">${e.amount.toFixed(2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
