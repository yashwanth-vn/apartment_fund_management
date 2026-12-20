import React, { useState, useEffect } from 'react';
import { Calculator, Play, RotateCcw, CheckCircle2 } from 'lucide-react';
import { api, apiError } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { SettlementPreview, Settlement } from '../../types';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { Modal } from '../../components/ui/Modal';

export const SettlementEngine: React.FC = () => {
  const { can } = useAuth();
  const canReverse = can('settlements:reverse');
  const [preview, setPreview] = useState<SettlementPreview | null>(null);
  const [settlements, setSettlements] = useState<Settlement[]>([]);
  const [loading, setLoading] = useState(true);
  const [executing, setExecuting] = useState(false);
  const [isPreviewModalOpen, setIsPreviewModalOpen] = useState(false);

  const fetchData = async () => {
    try {
      const [pRes, sRes] = await Promise.all([
        api.get('/settlements/preview'),
        api.get('/settlements')
      ]);
      setPreview(pRes.data);
      setSettlements(sRes.data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const handleConfirmSettlement = async () => {
    if (!preview || preview.pending_expenses_count === 0) return;
    setExecuting(true);
    try {
      await api.post('/settlements/confirm');
      setIsPreviewModalOpen(false);
      fetchData();
    } catch (err) {
      alert(apiError(err, 'Failed to execute settlement'));
    } finally {
      setExecuting(false);
    }
  };

  const handleReverseSettlement = async (settlementId: number) => {
    if (!confirm('Reverse this settlement? Every house that was charged gets an exact refund, and its expenses become unsettled again.')) {
      return;
    }
    try {
      await api.post(`/settlements/${settlementId}/reverse`);
      fetchData();
    } catch (err) {
      alert(apiError(err, 'Failed to reverse settlement'));
    }
  };

  if (loading) return <div className="p-8 text-slate-400">Loading Settlement Engine...</div>;

  return (
    <div className="space-y-8">
      <div>
        <h2 className="text-2xl font-bold text-white tracking-tight flex items-center gap-2">
          <Calculator className="text-blue-400" size={24} /> On-Demand Settlement Engine
        </h2>
        <p className="text-sm text-slate-400 font-medium mt-0.5">
          Settlement is on-demand. Accumulates pending expenses, divides total equally among active houses, and generates debit ledger entries.
        </p>
      </div>

      {/* Current Unsettled Expenses Summary Box */}
      <div className="bg-gradient-to-r from-slate-900 via-slate-900 to-slate-950 border border-slate-800 rounded-3xl p-8 shadow-2xl relative overflow-hidden">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 relative z-10">
          <div className="space-y-2">
            <Badge variant="warning" className="px-3 py-1">On-Demand Calculation</Badge>
            <h3 className="text-2xl font-bold text-white">
              Unsettled Paid Expenses: <span className="text-amber-400">${preview?.total_amount.toFixed(2) || '0.00'}</span>
            </h3>
            <p className="text-sm text-slate-400 max-w-xl">
              {preview?.pending_expenses_count || 0} paid expenses recorded. Ready to divide equally among {preview?.active_houses_count || 0} active houses.
            </p>
          </div>

          <div className="flex flex-col items-end space-y-2">
            <div className="p-4 bg-slate-950/80 border border-slate-800 rounded-2xl text-right min-w-[200px]">
              <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider block">Estimated Share / House</span>
              <span className="text-2xl font-extrabold text-blue-400">${preview?.per_house_share.toFixed(2) || '0.00'}</span>
            </div>

            <Button
              onClick={() => setIsPreviewModalOpen(true)}
              disabled={!preview || preview.pending_expenses_count === 0}
              icon={<Play size={16} />}
              size="lg"
              className="w-full md:w-auto"
            >
              Generate Settlement Preview
            </Button>
          </div>
        </div>
      </div>

      {/* Settlement History Table */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-xl">
        <div className="p-6 border-b border-slate-800 flex items-center justify-between">
          <div>
            <h3 className="text-base font-bold text-white">Settlement Execution History</h3>
            <p className="text-xs text-slate-400 font-medium">Complete record of past settlements with 1-click reversal audit</p>
          </div>
          <span className="text-xs text-slate-400">{settlements.length} Settlements Executed</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm text-slate-300">
            <thead className="bg-slate-950/60 text-xs uppercase font-semibold text-slate-400 border-b border-slate-800">
              <tr>
                <th className="px-6 py-3.5">Settlement #</th>
                <th className="px-6 py-3.5">Date</th>
                <th className="px-6 py-3.5">Total Amount</th>
                <th className="px-6 py-3.5">Active Houses</th>
                <th className="px-6 py-3.5">Share / House</th>
                <th className="px-6 py-3.5">Status</th>
                <th className="px-6 py-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {settlements.map((s) => (
                <tr key={s.id} className="hover:bg-slate-850/50 transition-colors">
                  <td className="px-6 py-4 font-mono font-bold text-blue-400">{s.settlement_number}</td>
                  <td className="px-6 py-4 text-slate-400">{new Date(s.settlement_date).toLocaleString()}</td>
                  <td className="px-6 py-4 font-bold text-white">${s.total_amount.toFixed(2)}</td>
                  <td className="px-6 py-4 text-slate-300">{s.active_houses_count} Units</td>
                  <td className="px-6 py-4 font-semibold text-amber-400">${s.per_house_share.toFixed(2)}</td>
                  <td className="px-6 py-4">
                    <Badge variant={s.status === 'completed' ? 'success' : 'danger'}>
                      {s.status}
                    </Badge>
                  </td>
                  <td className="px-6 py-4 text-right">
                    {s.status === 'completed' && canReverse && (
                      <Button
                        size="sm"
                        variant="danger"
                        onClick={() => handleReverseSettlement(s.id)}
                        icon={<RotateCcw size={14} />}
                      >
                        Reverse Settlement
                      </Button>
                    )}
                    {s.status === 'reversed' && (
                      <span className="text-xs text-rose-400 font-medium">Reversed on {new Date(s.reversed_at || '').toLocaleDateString()}</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Interactive Settlement Preview Modal */}
      <Modal isOpen={isPreviewModalOpen} onClose={() => setIsPreviewModalOpen(false)} title="Settlement Division Preview">
        <div className="space-y-5">
          <div className="p-4 bg-blue-500/10 border border-blue-500/20 rounded-xl space-y-2 text-xs text-blue-300 font-medium">
            <p className="flex items-center gap-1.5 font-bold text-sm text-blue-200">
              <CheckCircle2 size={16} /> Ready to Execute Settlement
            </p>
            <p>Confirming will automatically debit each active house ledger by the exact share amount and update all expenses to SETTLED status.</p>
          </div>

          <div className="space-y-3 bg-slate-950 p-4 rounded-xl border border-slate-800 text-sm">
            <div className="flex justify-between py-1 border-b border-slate-800">
              <span className="text-slate-400">Total Pending Expenses:</span>
              <span className="font-bold text-white">${preview?.total_amount.toFixed(2)}</span>
            </div>
            <div className="flex justify-between py-1 border-b border-slate-800">
              <span className="text-slate-400">Active Houses Count:</span>
              <span className="font-bold text-white">{preview?.active_houses_count} Houses</span>
            </div>
            <div className="flex justify-between py-1 text-base font-bold text-blue-400">
              <span>Debit Per House:</span>
              <span>${preview?.per_house_share.toFixed(2)} / House</span>
            </div>
            {!!preview?.houses_with_extra_cent && (
              <p className="text-[11px] text-slate-400">
                The total doesn't divide evenly, so {preview.houses_with_extra_cent} house(s) pay one extra cent. The debits add up to exactly ${preview.total_amount.toFixed(2)}.
              </p>
            )}
          </div>

          <div className="pt-4 flex justify-end space-x-3">
            <Button variant="secondary" onClick={() => setIsPreviewModalOpen(false)}>Cancel</Button>
            <Button onClick={handleConfirmSettlement} disabled={executing} icon={<Play size={16} />}>
              {executing ? 'Processing Ledger Debits...' : 'Confirm & Execute Settlement'}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
};
