import React, { useState, useEffect } from 'react';
import { Receipt, Plus, Paperclip, Pencil, Trash2 } from 'lucide-react';
import { api, apiError, fileUrl } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { Expense, ExpenseCategory } from '../../types';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Select } from '../../components/ui/Select';
import { Badge } from '../../components/ui/Badge';
import { Modal } from '../../components/ui/Modal';
import { ReceiptField } from '../../components/ReceiptField';

const today = () => new Date().toISOString().split('T')[0];

interface FormState {
  categoryId: string;
  description: string;
  amount: string;
  paidTo: string;
  expenseDate: string;
  receiptUrl: string;
  remarks: string;
}

const emptyForm = (): FormState => ({
  categoryId: '', description: '', amount: '', paidTo: '', expenseDate: today(), receiptUrl: '', remarks: '',
});

export const ExpenseManager: React.FC = () => {
  const { can } = useAuth();
  const canCreate = can('expenses:create');
  const canEdit = can('expenses:edit');

  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [categories, setCategories] = useState<ExpenseCategory[]>([]);
  const [statusFilter, setStatusFilter] = useState<'all' | 'unsettled' | 'settled'>('all');
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Expense | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm());
  const [submitting, setSubmitting] = useState(false);

  const set = (key: keyof FormState) => (value: string) => setForm((f) => ({ ...f, [key]: value }));

  const fetchData = async () => {
    try {
      const [eRes, cRes] = await Promise.all([api.get('/expenses'), api.get('/categories')]);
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

  const openCreate = () => {
    setEditing(null);
    setForm(emptyForm());
    setModalOpen(true);
  };

  const openEdit = (e: Expense) => {
    setEditing(e);
    setForm({
      categoryId: String(e.category_id),
      description: e.description,
      amount: String(e.amount),
      paidTo: e.paid_to,
      expenseDate: e.expense_date,
      receiptUrl: e.receipt_url || '',
      remarks: e.remarks || '',
    });
    setModalOpen(true);
  };

  const handleSubmit = async (ev: React.FormEvent) => {
    ev.preventDefault();
    setSubmitting(true);
    const payload = {
      category_id: parseInt(form.categoryId, 10),
      description: form.description,
      amount: form.amount,
      paid_to: form.paidTo,
      expense_date: form.expenseDate,
      receipt_url: form.receiptUrl || null,
      remarks: form.remarks || null,
    };
    try {
      if (editing) await api.patch(`/expenses/${editing.id}`, payload);
      else await api.post('/expenses', payload);
      setModalOpen(false);
      fetchData();
    } catch (err) {
      alert(apiError(err, 'Failed to save expense'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (e: Expense) => {
    if (!confirm(`Delete expense "${e.description}" ($${e.amount.toFixed(2)})?`)) return;
    try {
      await api.delete(`/expenses/${e.id}`);
      fetchData();
    } catch (err) {
      alert(apiError(err, 'Failed to delete expense'));
    }
  };

  const filtered = expenses.filter((e) => statusFilter === 'all' || e.status === statusFilter);
  const count = (s: string) => expenses.filter((e) => e.status === s).length;

  if (loading) return <div className="p-8 text-slate-400">Loading Expense Manager...</div>;

  const tab = (key: typeof statusFilter, label: string, active: string) => (
    <button
      onClick={() => setStatusFilter(key)}
      className={`px-4 py-1.5 rounded-xl text-xs font-semibold transition-all ${statusFilter === key ? active : 'text-slate-400 hover:text-white'}`}
    >
      {label}
    </button>
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-white tracking-tight flex items-center gap-2">
            <Receipt className="text-amber-400" size={24} /> Apartment Expense Tracker
          </h2>
          <p className="text-sm text-slate-400 font-medium">
            Paid common expenses. Unsettled expenses can still be edited; they are divided among houses at the next settlement.
          </p>
        </div>
        {canCreate && (
          <Button onClick={openCreate} icon={<Plus size={16} />}>Log Paid Expense</Button>
        )}
      </div>

      <div className="flex items-center space-x-2 bg-slate-900 border border-slate-800 p-1.5 rounded-2xl w-fit">
        {tab('all', `All Expenses (${expenses.length})`, 'bg-blue-600 text-white shadow')}
        {tab('unsettled', `Paid (Unsettled) (${count('unsettled')})`, 'bg-amber-500/20 text-amber-400 border border-amber-500/30')}
        {tab('settled', `Settled (${count('settled')})`, 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30')}
      </div>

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
                {canEdit && <th className="px-6 py-3.5 text-right">Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {filtered.length === 0 && (
                <tr><td colSpan={8} className="px-6 py-10 text-center text-slate-500">No expenses yet.</td></tr>
              )}
              {filtered.map((e) => (
                <tr key={e.id} className="hover:bg-slate-850/50 transition-colors">
                  <td className="px-6 py-4 font-semibold text-blue-400">{e.category_name}</td>
                  <td className="px-6 py-4 font-medium text-white">{e.description}</td>
                  <td className="px-6 py-4 text-slate-400">{e.paid_to}</td>
                  <td className="px-6 py-4 text-slate-400">{e.expense_date}</td>
                  <td className="px-6 py-4">
                    {e.receipt_url ? (
                      <a href={fileUrl(e.receipt_url)} target="_blank" rel="noreferrer"
                        className="text-xs text-blue-400 flex items-center gap-1 hover:underline font-medium">
                        <Paperclip size={12} /> View
                      </a>
                    ) : <span className="text-xs text-slate-500">-</span>}
                  </td>
                  <td className="px-6 py-4">
                    <Badge variant={e.status === 'unsettled' ? 'warning' : 'success'}>
                      {e.status === 'unsettled' ? 'Paid (Unsettled)' : 'Settled'}
                    </Badge>
                  </td>
                  <td className="px-6 py-4 text-right font-bold text-amber-400">${e.amount.toFixed(2)}</td>
                  {canEdit && (
                    <td className="px-6 py-4 text-right whitespace-nowrap">
                      {e.status === 'unsettled' ? (
                        <div className="inline-flex gap-1">
                          <button onClick={() => openEdit(e)} className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800" title="Edit">
                            <Pencil size={15} />
                          </button>
                          <button onClick={() => handleDelete(e)} className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-500/10" title="Delete">
                            <Trash2 size={15} />
                          </button>
                        </div>
                      ) : <span className="text-[11px] text-slate-500">Locked</span>}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <Modal isOpen={modalOpen} onClose={() => setModalOpen(false)} title={editing ? 'Edit Expense' : 'Log Paid Expense'}>
        <form onSubmit={handleSubmit} className="space-y-4">
          <Select label="Expense Category" value={form.categoryId} onChange={(e) => set('categoryId')(e.target.value)} required>
            <option value="">-- Choose Category --</option>
            {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </Select>
          <Input label="Description" placeholder="Municipal Water Tanker Refill" value={form.description}
            onChange={(e) => set('description')(e.target.value)} required />
          <div className="grid grid-cols-2 gap-4">
            <Input label="Amount Paid ($)" type="number" step="0.01" min="0.01" placeholder="450.00" value={form.amount}
              onChange={(e) => set('amount')(e.target.value)} required />
            <Input label="Paid To / Vendor" placeholder="City Water Board" value={form.paidTo}
              onChange={(e) => set('paidTo')(e.target.value)} required />
          </div>
          <Input label="Payment Date" type="date" value={form.expenseDate} onChange={(e) => set('expenseDate')(e.target.value)} required />
          <ReceiptField value={form.receiptUrl} onChange={set('receiptUrl')} />
          <Input label="Remarks / Notes" placeholder="Invoice #8832" value={form.remarks} onChange={(e) => set('remarks')(e.target.value)} />
          <div className="pt-4 flex justify-end space-x-3">
            <Button variant="secondary" onClick={() => setModalOpen(false)} type="button">Cancel</Button>
            <Button type="submit" disabled={submitting}>{submitting ? 'Saving...' : editing ? 'Save Changes' : 'Record Paid Expense'}</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
