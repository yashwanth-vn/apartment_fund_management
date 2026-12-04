import React, { useState, useEffect } from 'react';
import { FolderCog, Plus, Check } from 'lucide-react';
import { api } from '../../services/api';
import { ExpenseCategory } from '../../types';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Badge } from '../../components/ui/Badge';
import { Modal } from '../../components/ui/Modal';

export const CategoryManager: React.FC = () => {
  const [categories, setCategories] = useState<ExpenseCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);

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

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await api.post('/categories', { name, description });
      setIsAddModalOpen(false);
      setName('');
      setDescription('');
      fetchData();
    } catch (err: any) {
      alert(err.response?.data?.detail || 'Failed to create category');
    } finally {
      setSubmitting(false);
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
          <p className="text-sm text-slate-400 font-medium">Dynamic category builder for common apartment expenses</p>
        </div>
        <Button onClick={() => setIsAddModalOpen(true)} icon={<Plus size={16} />}>
          Add Category
        </Button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {categories.map((c) => (
          <div key={c.id} className="bg-slate-900 border border-slate-800 rounded-2xl p-6 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between mb-2">
                <h3 className="text-base font-bold text-white">{c.name}</h3>
                {c.is_default && <Badge variant="neutral">System Default</Badge>}
              </div>
              <p className="text-xs text-slate-400 font-medium">{c.description || 'No description provided.'}</p>
            </div>
          </div>
        ))}
      </div>

      <Modal isOpen={isAddModalOpen} onClose={() => setIsAddModalOpen(false)} title="Create Expense Category">
        <form onSubmit={handleAddCategory} className="space-y-4">
          <Input label="Category Name" placeholder="e.g. Festival & Celebrations" value={name} onChange={(e) => setName(e.target.value)} required />
          <Input label="Description" placeholder="Expenses related to annual festival decorations" value={description} onChange={(e) => setDescription(e.target.value)} />
          <div className="pt-4 flex justify-end space-x-3">
            <Button variant="secondary" onClick={() => setIsAddModalOpen(false)} type="button">Cancel</Button>
            <Button type="submit" disabled={submitting}>{submitting ? 'Creating...' : 'Create Category'}</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
