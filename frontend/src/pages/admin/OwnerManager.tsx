import React, { useState, useEffect } from 'react';
import { Users, Plus, Home, KeyRound, Power } from 'lucide-react';
import { api, apiError } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { User as OwnerUser } from '../../types';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Badge } from '../../components/ui/Badge';
import { Modal } from '../../components/ui/Modal';
import { CredentialNotice, type Credential } from '../../components/CredentialNotice';

export const OwnerManager: React.FC = () => {
  const { can } = useAuth();
  const canManage = can('users:manage');

  const [owners, setOwners] = useState<OwnerUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [credential, setCredential] = useState<Credential | null>(null);

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [houseNumber, setHouseNumber] = useState('');
  const [block, setBlock] = useState('');
  const [floor, setFloor] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const fetchData = async () => {
    try {
      const res = await api.get('/owners');
      setOwners(res.data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const resetForm = () => {
    setFullName('');
    setEmail('');
    setPhone('');
    setPassword('');
    setHouseNumber('');
    setBlock('');
    setFloor('');
  };

  const handleCreateOwner = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await api.post('/owners', {
        full_name: fullName,
        email,
        phone: phone || undefined,
        password: password || undefined,
        house_number: houseNumber || undefined,
        block: block || undefined,
        floor: floor ? parseInt(floor, 10) : undefined,
      });
      setIsAddModalOpen(false);
      resetForm();
      setCredential({ email: res.data.email, password: res.data.temporary_password, title: 'New owner login' });
      fetchData();
    } catch (err) {
      alert(apiError(err, 'Failed to create owner'));
    } finally {
      setSubmitting(false);
    }
  };

  const toggleStatus = async (o: OwnerUser) => {
    const next = o.status === 'active' ? 'inactive' : 'active';
    if (next === 'inactive' && !confirm(`Deactivate ${o.full_name}? They will no longer be able to sign in.`)) return;
    try {
      await api.patch(`/owners/${o.id}`, { status: next });
      fetchData();
    } catch (err) {
      alert(apiError(err, 'Failed to update owner'));
    }
  };

  const resetPassword = async (o: OwnerUser) => {
    if (!confirm(`Generate a new temporary password for ${o.full_name}?`)) return;
    try {
      const res = await api.post(`/users/${o.id}/reset-password`, {});
      setCredential({ email: o.email, password: res.data.temporary_password, title: 'Password reset' });
      fetchData();
    } catch (err) {
      alert(apiError(err, 'Failed to reset password'));
    }
  };

  if (loading) return <div className="p-8 text-slate-400">Loading House Owners Directory...</div>;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-white tracking-tight flex items-center gap-2">
            <Users className="text-blue-400" size={24} /> House Owners Directory
          </h2>
          <p className="text-sm text-slate-400 font-medium">Resident accounts, assigned houses, and running balances</p>
        </div>
        {canManage && <Button onClick={() => setIsAddModalOpen(true)} icon={<Plus size={16} />}>Add House Owner</Button>}
      </div>

      <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-xl">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm text-slate-300">
            <thead className="bg-slate-950/60 text-xs uppercase font-semibold text-slate-400 border-b border-slate-800">
              <tr>
                <th className="px-6 py-3.5">Owner Name</th>
                <th className="px-6 py-3.5">Email Address</th>
                <th className="px-6 py-3.5">Phone</th>
                <th className="px-6 py-3.5">House #</th>
                <th className="px-6 py-3.5 text-right">Balance</th>
                <th className="px-6 py-3.5">Status</th>
                {canManage && <th className="px-6 py-3.5 text-right">Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {owners.length === 0 && (
                <tr><td colSpan={7} className="px-6 py-10 text-center text-slate-500">No house owners yet.</td></tr>
              )}
              {owners.map((o) => (
                <tr key={o.id} className="hover:bg-slate-850/50">
                  <td className="px-6 py-4 font-bold text-white">{o.full_name}</td>
                  <td className="px-6 py-4 text-slate-400">{o.email}</td>
                  <td className="px-6 py-4 text-slate-400">{o.phone || '-'}</td>
                  <td className="px-6 py-4 font-bold text-blue-400">
                    {o.house_number ? `#${o.house_number}` : <span className="text-slate-500 font-normal">Unassigned</span>}
                  </td>
                  <td className={`px-6 py-4 text-right font-bold ${(o.balance || 0) >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                    ${(o.balance || 0).toFixed(2)}
                  </td>
                  <td className="px-6 py-4 space-x-1">
                    <Badge variant={o.status === 'active' ? 'success' : 'danger'}>{o.status || 'active'}</Badge>
                    {o.must_change_password && <Badge variant="warning">Pending first login</Badge>}
                  </td>
                  {canManage && (
                    <td className="px-6 py-4 text-right whitespace-nowrap">
                      <button onClick={() => resetPassword(o)} className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800" title="Reset password"><KeyRound size={15} /></button>
                      <button onClick={() => toggleStatus(o)} className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-500/10" title={o.status === 'active' ? 'Deactivate' : 'Activate'}><Power size={15} /></button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <Modal isOpen={isAddModalOpen} onClose={() => setIsAddModalOpen(false)} title="Register House Owner Account">
        <form onSubmit={handleCreateOwner} className="space-y-4">
          <Input label="Owner Full Name" placeholder="Sarah Jenkins" value={fullName} onChange={(e) => setFullName(e.target.value)} required />
          <Input label="Email Address (login)" type="email" placeholder="sarah@example.com" value={email} onChange={(e) => setEmail(e.target.value)} required />
          <Input label="Phone Number" placeholder="+91 98765 43210" value={phone} onChange={(e) => setPhone(e.target.value)} />
          <Input label="Initial Password (optional)" type="password" placeholder="Leave empty to generate one" value={password} onChange={(e) => setPassword(e.target.value)} />
          <p className="text-[11px] text-slate-400">The owner will be asked to set their own password at first sign-in.</p>

          <div className="pt-3 border-t border-slate-800">
            <h4 className="text-xs font-bold uppercase tracking-wider text-blue-400 mb-3 flex items-center gap-1">
              <Home size={14} /> House (new or existing unassigned house)
            </h4>
            <div className="space-y-3">
              <Input label="House / Unit Number" placeholder="101" value={houseNumber} onChange={(e) => setHouseNumber(e.target.value)} />
              <div className="grid grid-cols-2 gap-4">
                <Input label="Block (Optional)" placeholder="A" value={block} onChange={(e) => setBlock(e.target.value)} />
                <Input label="Floor (Optional)" type="number" placeholder="1" value={floor} onChange={(e) => setFloor(e.target.value)} />
              </div>
            </div>
          </div>

          <div className="pt-4 flex justify-end space-x-3">
            <Button variant="secondary" onClick={() => setIsAddModalOpen(false)} type="button">Cancel</Button>
            <Button type="submit" disabled={submitting}>{submitting ? 'Registering...' : 'Register Owner'}</Button>
          </div>
        </form>
      </Modal>

      <CredentialNotice credential={credential} onClose={() => setCredential(null)} />
    </div>
  );
};
