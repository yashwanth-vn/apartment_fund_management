import React, { useState, useEffect } from 'react';
import { Bell, Plus, Pin, Trash2 } from 'lucide-react';
import { api, apiError } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { Notice } from '../../types';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Badge } from '../../components/ui/Badge';
import { Modal } from '../../components/ui/Modal';

export const NoticesManager: React.FC = () => {
  const { can } = useAuth();
  const canManage = can('notices:manage');
  const [notices, setNotices] = useState<Notice[]>([]);
  const [loading, setLoading] = useState(true);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);

  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [isPinned, setIsPinned] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const fetchData = async () => {
    try {
      const res = await api.get('/notices');
      setNotices(res.data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const handleCreateNotice = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await api.post('/notices', { title, content, is_pinned: isPinned });
      setIsAddModalOpen(false);
      setTitle('');
      setContent('');
      setIsPinned(false);
      fetchData();
    } catch (err) {
      alert(apiError(err, 'Failed to create notice'));
    } finally {
      setSubmitting(false);
    }
  };

  const deleteNotice = async (noticeId: number) => {
    if (!confirm('Are you sure you want to delete this notice?')) return;
    try {
      await api.delete(`/notices/${noticeId}`);
      fetchData();
    } catch (err) {
      alert(apiError(err, 'Failed to delete notice'));
    }
  };

  if (loading) return <div className="p-8 text-slate-400">Loading Notice Board...</div>;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-white tracking-tight flex items-center gap-2">
            <Bell className="text-blue-400" size={24} /> Apartment Notice Board
          </h2>
          <p className="text-sm text-slate-400 font-medium">Broadcast announcements, schedules, and meeting notices to residents</p>
        </div>
        {canManage && (
          <Button onClick={() => setIsAddModalOpen(true)} icon={<Plus size={16} />}>
            Create Notice
          </Button>
        )}
      </div>

      <div className="space-y-4">
        {notices.length === 0 && <p className="text-slate-500 text-sm">No notices posted yet.</p>}
        {notices.map((n) => (
          <div
            key={n.id}
            className={`p-6 rounded-2xl border transition-all ${
              n.is_pinned
                ? 'bg-slate-900 border-blue-500/40 shadow-lg shadow-blue-500/10'
                : 'bg-slate-900/80 border-slate-800'
            }`}
          >
            <div className="flex items-start justify-between">
              <div className="space-y-1">
                <div className="flex items-center space-x-2">
                  {n.is_pinned && <Badge variant="info" className="flex items-center gap-1"><Pin size={12} /> Pinned</Badge>}
                  <h3 className="text-lg font-bold text-white">{n.title}</h3>
                </div>
                <p className="text-xs text-slate-400">Posted on {new Date(n.created_at).toLocaleString()}</p>
              </div>

              {canManage && <button
                onClick={() => deleteNotice(n.id)}
                className="text-slate-400 hover:text-rose-400 p-2 rounded-lg hover:bg-slate-800 transition-colors"
                title="Delete Notice"
              >
                <Trash2 size={16} />
              </button>}
            </div>

            <p className="mt-4 text-sm text-slate-300 leading-relaxed whitespace-pre-line bg-slate-950/60 p-4 rounded-xl border border-slate-800/60">
              {n.content}
            </p>
          </div>
        ))}
      </div>

      <Modal isOpen={isAddModalOpen} onClose={() => setIsAddModalOpen(false)} title="Create Apartment Notice">
        <form onSubmit={handleCreateNotice} className="space-y-4">
          <Input label="Notice Title" placeholder="Annual General Body Meeting" value={title} onChange={(e) => setTitle(e.target.value)} required />
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">Notice Content</label>
            <textarea
              className="w-full bg-slate-900/90 border border-slate-800 rounded-xl px-4 py-2.5 text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500 min-h-[120px]"
              placeholder="Enter announcement details..."
              value={content}
              onChange={(e) => setContent(e.target.value)}
              required
            />
          </div>

          <label className="flex items-center space-x-2 cursor-pointer text-xs font-semibold text-slate-300">
            <input
              type="checkbox"
              checked={isPinned}
              onChange={(e) => setIsPinned(e.target.checked)}
              className="rounded bg-slate-900 border-slate-800 text-blue-600 focus:ring-blue-500"
            />
            <span>Pin this notice to top of resident feed</span>
          </label>

          <div className="pt-4 flex justify-end space-x-3">
            <Button variant="secondary" onClick={() => setIsAddModalOpen(false)} type="button">Cancel</Button>
            <Button type="submit" disabled={submitting}>{submitting ? 'Posting...' : 'Post Notice'}</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
