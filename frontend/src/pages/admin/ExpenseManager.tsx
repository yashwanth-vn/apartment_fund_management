import React, { useState, useEffect } from 'react';
import { Receipt, Plus, Paperclip, CheckCircle } from 'lucide-react';
import { api } from '../../services/api';
import { Expense, ExpenseCategory } from '../../types';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Badge } from '../../components/ui/Badge';
import { Modal } from '../../components/ui/Modal';

export const ExpenseManager: React.FC = () => {
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [categories, setCategories] = useState<ExpenseCategory[]>([]);
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [loading, setLoading] = useState(true);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);

  // Form State
  const [categoryId, setCategoryId] = useState('');
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');
  const [paidTo, setPaidTo] = useState('');
  const [expenseDate, setExpenseDate] = useState(new Date().toISOString().split('T')[0]);
  const [receiptUrl, setReceiptUrl] = useState('');
  const [remarks, setRemarks] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const fetchData = async () => {
    try {
      const [eRes, cRes] = await Promise.all([
        api.get('/expenses'),
        api.get('/categories')
      ]);
      setExpenses(eRes.data);
      setCategories(cRes.data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const handleAddExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!categoryId || !amount || !description || !paidTo) {
      alert('Please fill in all required fields');
      return;
    }
    setSubmitting(true);

    try {
      await api.post('/expenses', {
        category_id: parseInt(categoryId, 10),
        description,
        amount: parseFloat(amount),
        paid_to: paidTo,
        expense_date: expenseDate,
        receipt_url: receiptUrl || undefined,
        remarks: remarks || undefined
      });
      setIsAddModalOpen(false);
      resetForm();
      fetchData();
    } catch (err: any) {
      alert(err.response?.data?.detail || 'Failed to record expense');
    } finally {
      setSubmitting(false);
    }
  };

  const resetForm = () => {
    setCategoryId('');
    setDescription('');
    setAmount('');
    setPaidTo('');
    setReceiptUrl('');
    setRemarks('');
  };

  const filteredExpenses = expenses.filter((e) => {
    if (statusFilter === 'unsettled') return e.status === 'unsettled';
    if (statusFilter === 'settled') return e.status === 'settled';
    return true;
  });

  if (loading) return <div className="p-8 text-slate-400">Loading Expense Manager...</div>;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-white tracking-tight flex items-center gap-2">
            <Receipt className="text-amber-400" size={24} /> Apartment Expense Tracker
          </h2>
          <p className="text-sm text-slate-400 font-medium">Record paid common expenses. All recorded expenses are paid out and await settlement division.</p>
        </div>
        <Button onClick={() => setIsAddModalOpen(true)} icon={<Plus size={16} />}>
          Log Paid Expense
        </Button>
      </div>

      {/* Filter Tabs */}
      <div className="flex items-center space-x-2 bg-slate-900 border border-slate-800 p-1.5 rounded-2xl w-fit">
        <button
          onClick={() => setStatusFilter('all')}
          className={`px-4 py-1.5 rounded-xl text-xs font-semibold transition-all ${
            statusFilter === 'all' ? 'bg-blue-600 text-white shadow' : 'text-slate-400 hover:text-white'
          }`}
        >
          All Expenses ({expenses.length})
        </button>
        <button
          onClick={() => setStatusFilter('unsettled')}
          className={`px-4 py-1.5 rounded-xl text-xs font-semibold transition-all ${
            statusFilter === 'unsettled' ? 'bg-amber-500/20 text-amber-400 border border-amber-500/30' : 'text-slate-400 hover:text-white'
          }`}
        >
          Paid (Unsettled) ({expenses.filter((e) => e.status === 'unsettled').length})
        </button>
        <button
          onClick={() => setStatusFilter('settled')}
          className={`px-4 py-1.5 rounded-xl text-xs font-semibold transition-all ${
            statusFilter === 'settled' ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30' : 'text-slate-400 hover:text-white'
          }`}
        >
          Settled & Distributed ({expenses.filter((e) => e.status === 'settled').length})
        </button>
      </div>

      {/* Expense Table */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-xl">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm text-slate-300">
            <thead className="bg-slate-950/60 text-xs uppercase font-semibold text-slate-400 border-b border-slate-800">
              <tr>
                <th className="px-6 py-3.5">Category</th>
                <th className="px-6 py-3.5">Description</th>
                <th className="px-6 py-3.5">Paid To</th>
                <th className="px-6 py-3.5">Date</th>
                <th className="px-6 py-3.5">Receipt</th>
                <th className="px-6 py-3.5">Status</th>
                <th className="px-6 py-3.5 text-right">Amount Paid</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {filteredExpenses.map((e) => (
                <tr key={e.id} className="hover:bg-slate-850/50 transition-colors">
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
                  <td className="px-6 py-4">
                    <Badge variant={e.status === 'unsettled' ? 'warning' : 'success'}>
                      {e.status === 'unsettled' ? 'Paid (Unsettled)' : 'Settled'}
                    </Badge>
                  </td>
                  <td className="px-6 py-4 text-right font-bold text-amber-400">${e.amount.toFixed(2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add Expense Modal */}
      <Modal isOpen={isAddModalOpen} onClose={() => setIsAddModalOpen(false)} title="Log Paid Expense">
        <form onSubmit={handleAddExpense} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
              Expense Category
            </label>
            <select
              className="w-full bg-slate-900/90 border border-slate-800 rounded-xl px-4 py-2.5 text-sm text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              required
            >
              <option value="">-- Choose Category --</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </div>

          <Input
            label="Description"
            placeholder="Municipal Water Tanker Refill"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            required
          />

          <div className="grid grid-cols-2 gap-4">
            <Input
              label="Amount Paid ($)"
              type="number"
              step="0.01"
              placeholder="450.00"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              required
            />
            <Input
              label="Paid To / Vendor"
              placeholder="City Water Board"
              value={paidTo}
              onChange={(e) => setPaidTo(e.target.value)}
              required
            />
          </div>

          <Input
            label="Payment Date"
            type="date"
            value={expenseDate}
            onChange={(e) => setExpenseDate(e.target.value)}
            required
          />

          <Input
            label="Receipt Link / URL (Optional)"
            placeholder="https://..."
            value={receiptUrl}
            onChange={(e) => setReceiptUrl(e.target.value)}
          />

          <Input
            label="Remarks / Notes"
            placeholder="Invoice #8832 attached"
            value={remarks}
            onChange={(e) => setRemarks(e.target.value)}
          />

          <div className="pt-4 flex justify-end space-x-3">
            <Button variant="secondary" onClick={() => setIsAddModalOpen(false)} type="button">Cancel</Button>
            <Button type="submit" disabled={submitting}>{submitting ? 'Saving...' : 'Record Paid Expense'}</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
