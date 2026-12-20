import React, { useEffect, useState } from 'react';
import { ScrollText, Search } from 'lucide-react';
import { api } from '../../services/api';
import type { AuditLog } from '../../types';
import { Input } from '../../components/ui/Input';
import { Badge } from '../../components/ui/Badge';

const tone = (action: string): 'danger' | 'warning' | 'info' | 'success' | 'neutral' => {
  if (action.includes('DELETE') || action.includes('REVERSE') || action === 'LOGIN_FAILED') return 'danger';
  if (action.includes('PASSWORD') || action.includes('UPDATE')) return 'warning';
  if (action.includes('CREATE') || action.includes('RECORD') || action.includes('GENERATE')) return 'success';
  if (action === 'LOGIN') return 'neutral';
  return 'info';
};

export const AuditLogView: React.FC = () => {
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [hideLogins, setHideLogins] = useState(true);

  useEffect(() => {
    api.get('/audit-logs', { params: { limit: 500 } })
      .then((res) => setLogs(res.data))
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  const q = search.toLowerCase();
  const shown = logs.filter(
    (l) =>
      (!hideLogins || l.action !== 'LOGIN') &&
      (l.action.toLowerCase().includes(q) || (l.details || '').toLowerCase().includes(q) || (l.user_name || '').toLowerCase().includes(q))
  );

  if (loading) return <div className="p-8 text-slate-400">Loading audit log...</div>;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-white tracking-tight flex items-center gap-2">
          <ScrollText className="text-blue-400" size={24} /> Audit Log
        </h2>
        <p className="text-sm text-slate-400 font-medium">Who did what, and when. Entries cannot be edited or deleted.</p>
      </div>

      <div className="flex flex-wrap items-center gap-4">
        <div className="max-w-md flex-1">
          <Input placeholder="Search action, user or details..." value={search} onChange={(e) => setSearch(e.target.value)} icon={<Search size={16} />} />
        </div>
        <label className="flex items-center gap-2 text-xs text-slate-400">
          <input type="checkbox" checked={hideLogins} onChange={(e) => setHideLogins(e.target.checked)} />
          Hide successful sign-ins
        </label>
      </div>

      <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-xl">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm text-slate-300">
            <thead className="bg-slate-950/60 text-xs uppercase font-semibold text-slate-400 border-b border-slate-800">
              <tr>
                <th className="px-6 py-3.5">When</th>
                <th className="px-6 py-3.5">User</th>
                <th className="px-6 py-3.5">Action</th>
                <th className="px-6 py-3.5">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {shown.length === 0 && (
                <tr><td colSpan={4} className="px-6 py-10 text-center text-slate-500">No matching entries.</td></tr>
              )}
              {shown.map((l) => (
                <tr key={l.id} className="hover:bg-slate-850/50">
                  <td className="px-6 py-3 text-xs text-slate-400 whitespace-nowrap">{new Date(l.timestamp).toLocaleString()}</td>
                  <td className="px-6 py-3 text-white">{l.user_name || '-'}</td>
                  <td className="px-6 py-3"><Badge variant={tone(l.action)}>{l.action.replace(/_/g, ' ')}</Badge></td>
                  <td className="px-6 py-3 text-slate-400 text-xs">{l.details}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
