import React, { useState, useEffect } from 'react';
import { FileSpreadsheet, Download, Printer, User, Search, FileText } from 'lucide-react';
import { api } from '../../services/api';
import { House, OwnerStatement } from '../../types';
import { downloadCSV } from '../../services/exportUtils';
import { Button } from '../../components/ui/Button';
import { Modal } from '../../components/ui/Modal';

export const ReportsPage: React.FC = () => {
  const [houses, setHouses] = useState<House[]>([]);
  const [selectedHouseId, setSelectedHouseId] = useState<string>('');
  const [statement, setStatement] = useState<OwnerStatement | null>(null);
  const [loading, setLoading] = useState(false);
  const [isPrintModalOpen, setIsPrintModalOpen] = useState(false);

  useEffect(() => {
    api.get('/houses').then((res) => setHouses(res.data));
  }, []);

  const handleFetchStatement = async (houseId: string) => {
    setSelectedHouseId(houseId);
    if (!houseId) {
      setStatement(null);
      return;
    }
    setLoading(true);
    try {
      const res = await api.get(`/reports/owner-statement?house_id=${houseId}`);
      setStatement(res.data);
    } catch (err) {
      alert('Failed to fetch statement');
    } finally {
      setLoading(false);
    }
  };

  const exportStatementCSV = () => {
    if (!statement) return;
    const headers = ['Date', 'Entry Type', 'Description', 'Debit (-)', 'Credit (+)', 'Running Balance'];
    const rows = statement.ledger_entries.map((e) => [
      new Date(e.date).toLocaleDateString(),
      e.type,
      e.description,
      e.debit > 0 ? e.debit.toFixed(2) : '0.00',
      e.credit > 0 ? e.credit.toFixed(2) : '0.00',
      e.running_balance.toFixed(2)
    ]);
    downloadCSV(`Owner_Statement_Unit_${statement.house_number}.csv`, headers, rows);
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-white tracking-tight flex items-center gap-2">
            <FileSpreadsheet className="text-emerald-400" size={24} /> Financial Reports & Statements
          </h2>
          <p className="text-sm text-slate-400 font-medium">Generate house statements, ledger exports, and downloadable financial reports</p>
        </div>
      </div>

      {/* House Statement Picker */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-4">
        <h3 className="text-base font-bold text-white">Generate Owner Account Statement</h3>
        <div className="flex flex-col sm:flex-row gap-4">
          <div className="flex-1">
            <select
              className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-sm text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
              value={selectedHouseId}
              onChange={(e) => handleFetchStatement(e.target.value)}
            >
              <option value="">-- Choose House Unit --</option>
              {houses.map((h) => (
                <option key={h.id} value={h.id}>
                  Unit #{h.house_number} ({h.owner_name || 'No Owner'})
                </option>
              ))}
            </select>
          </div>
          {statement && (
            <div className="flex space-x-3">
              <Button variant="secondary" onClick={exportStatementCSV} icon={<Download size={16} />}>
                Export CSV
              </Button>
              <Button onClick={() => setIsPrintModalOpen(true)} icon={<Printer size={16} />}>
                Printable PDF Statement
              </Button>
            </div>
          )}
        </div>
      </div>

      {/* Statement Preview */}
      {statement && (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-xl p-6 space-y-6">
          <div className="flex flex-col md:flex-row justify-between border-b border-slate-800 pb-6 gap-4">
            <div>
              <h4 className="text-xl font-bold text-white">Statement for Unit #{statement.house_number}</h4>
              <p className="text-xs text-slate-400 mt-1">Block {statement.block || 'A'} • Floor {statement.floor || 1}</p>
              <p className="text-sm font-semibold text-blue-400 mt-2">Owner: {statement.owner_name} ({statement.owner_email})</p>
            </div>
            <div className="text-right bg-slate-950 p-4 rounded-xl border border-slate-800">
              <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider block">Current Account Balance</span>
              <span className={`text-2xl font-extrabold ${statement.current_balance >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                ${statement.current_balance.toFixed(2)}
              </span>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm text-slate-300">
              <thead className="bg-slate-950/60 text-xs uppercase font-semibold text-slate-400 border-b border-slate-800">
                <tr>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3">Description</th>
                  <th className="px-4 py-3 text-right">Debit (-)</th>
                  <th className="px-4 py-3 text-right">Credit (+)</th>
                  <th className="px-4 py-3 text-right">Running Balance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {statement.ledger_entries.map((e) => (
                  <tr key={e.id} className="hover:bg-slate-850/50">
                    <td className="px-4 py-3 text-xs text-slate-400">{new Date(e.date).toLocaleDateString()}</td>
                    <td className="px-4 py-3 font-semibold capitalize text-slate-300">{e.type}</td>
                    <td className="px-4 py-3 text-slate-300">{e.description}</td>
                    <td className="px-4 py-3 text-right font-semibold text-rose-400">{e.debit > 0 ? `-$${e.debit.toFixed(2)}` : '-'}</td>
                    <td className="px-4 py-3 text-right font-semibold text-emerald-400">{e.credit > 0 ? `+$${e.credit.toFixed(2)}` : '-'}</td>
                    <td className="px-4 py-3 text-right font-bold text-white">${e.running_balance.toFixed(2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Printable Statement Modal */}
      <Modal isOpen={isPrintModalOpen} onClose={() => setIsPrintModalOpen(false)} title="Printable Statement Preview">
        <div className="space-y-4">
          <div className="p-6 bg-white text-slate-900 rounded-xl space-y-4 text-xs font-sans shadow">
            <div className="flex justify-between border-b pb-4">
              <div>
                <h3 className="text-base font-bold uppercase tracking-tight">Apartment Maintenance Statement</h3>
                <p className="text-slate-600">Unit #{statement?.house_number}</p>
              </div>
              <div className="text-right">
                <p className="font-bold">{statement?.owner_name}</p>
                <p className="text-slate-500">{statement?.owner_email}</p>
              </div>
            </div>

            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b font-bold text-slate-700">
                  <th className="py-2">Date</th>
                  <th className="py-2">Description</th>
                  <th className="py-2 text-right">Debit</th>
                  <th className="py-2 text-right">Credit</th>
                  <th className="py-2 text-right">Balance</th>
                </tr>
              </thead>
              <tbody>
                {statement?.ledger_entries.map((e) => (
                  <tr key={e.id} className="border-b">
                    <td className="py-1.5">{new Date(e.date).toLocaleDateString()}</td>
                    <td className="py-1.5">{e.description}</td>
                    <td className="py-1.5 text-right font-medium text-red-600">{e.debit > 0 ? `$${e.debit.toFixed(2)}` : '-'}</td>
                    <td className="py-1.5 text-right font-medium text-green-600">{e.credit > 0 ? `$${e.credit.toFixed(2)}` : '-'}</td>
                    <td className="py-1.5 text-right font-bold">${e.running_balance.toFixed(2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="flex justify-between pt-4 border-t font-bold text-sm">
              <span>Ending Account Balance:</span>
              <span>${statement?.current_balance.toFixed(2)}</span>
            </div>
          </div>

          <div className="flex justify-end space-x-3">
            <Button variant="secondary" onClick={() => setIsPrintModalOpen(false)}>Close</Button>
            <Button onClick={handlePrint} icon={<Printer size={16} />}>Trigger System Print</Button>
          </div>
        </div>
      </Modal>
    </div>
  );
};
