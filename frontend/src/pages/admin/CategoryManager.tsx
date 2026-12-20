import React, { useState, useEffect } from 'react';
import { FolderCog, Plus, Pencil, Trash2 } from 'lucide-react';
import { api, apiError } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { ExpenseCategory } from '../../types';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Badge } from '../../components/ui/Badge';
import { Modal } from '../../components/ui/Modal';

export const CategoryManager: React.FC = () => {
  const { can } = useAuth();
  const canManage = can('categories:manage');

  const [categories, setCategories] = useState<ExpenseCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ExpenseCategory | null>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const fetchData = async () => {
    try {
      const res = await api.get('/categories');
      setCategories(res.data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const openModal = (c: ExpenseCategory | null) => {
    setEditing(c);
    setName(c?.name || '');
    setDescription(c?.description || '');
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      if (editing) await api.patch(`/categories/${editing.id}`, { name, description });
      else await api.post('/categories', { name, description });
      setModalOpen(false);
      fetchData();
    } catch (err) {
      alert(apiError(err, 'Failed to save category'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (c: ExpenseCategory) => {
    if (!confirm(`Delete category "${c.name}"?`)) return;
    try {
      await api.delete(`/categories/${c.id}`);
      fetchData();
    } catch (err) {
      alert(apiError(err, 'Failed to delete category'));
    }
  };

  if (loading) return <div className="p-8 text-slate-400">Loading Expense Categories...</div>;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-white tracking-tight flex items-center gap-2">
            <FolderCog className="text-purple-400" size={24} /> Expense Categories
          </h2>
          <p className="text-sm text-slate-400 font-medium">Categories used to classify common apartment expenses</p>
        </div>
        {canManage && <Button onClick={() => openModal(null)} icon={<Plus size={16} />}>Add Category</Button>}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {categories.map((c) => (
          <div key={c.id} className="bg-slate-900 border border-slate-800 rounded-2xl p-6 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between mb-2 gap-2">
                <h3 className="text-base font-bold text-white">{c.name}</h3>
                <div className="flex items-center gap-1">
                  {c.is_default && <Badge variant="neutral">Default</Badge>}
                  {canManage && (
                    <>
                      <button onClick={() => openModal(c)} className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800" title="Edit"><Pencil size={14} /></button>
                      <button onClick={() => handleDelete(c)} className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-500/10" title="Delete"><Trash2 size={14} /></button>
                    </>
                  )}
                </div>
              </div>
              <p className="text-xs text-slate-400 font-medium">{c.description || 'No description provided.'}</p>
            </div>
          </div>
        ))}
      </div>

      <Modal isOpen={modalOpen} onClose={() => setModalOpen(false)} title={editing ? 'Edit Category' : 'Create Expense Category'}>
        <form onSubmit={handleSubmit} className="space-y-4">
          <Input label="Category Name" placeholder="e.g. Festival & Celebrations" value={name} onChange={(e) => setName(e.target.value)} required />
          <Input label="Description" placeholder="Annual festival decorations" value={description} onChange={(e) => setDescription(e.target.value)} />
          <div className="pt-4 flex justify-end space-x-3">
            <Button variant="secondary" onClick={() => setModalOpen(false)} type="button">Cancel</Button>
            <Button type="submit" disabled={submitting}>{submitting ? 'Saving...' : editing ? 'Save Changes' : 'Create Category'}</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
