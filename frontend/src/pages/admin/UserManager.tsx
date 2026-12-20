import React, { useEffect, useState } from 'react';
import { UserCog, Plus, KeyRound, Power, Pencil, ShieldCheck } from 'lucide-react';
import { api, apiError } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import type { ManagedUser, UserCredential, UserRole } from '../../types';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Select } from '../../components/ui/Select';
import { Badge } from '../../components/ui/Badge';
import { Modal } from '../../components/ui/Modal';
import { CredentialNotice, type Credential } from '../../components/CredentialNotice';
import { MANAGEABLE_ROLES, ROLE_BADGE, ROLE_DESCRIPTIONS, ROLE_LABELS } from '../../lib/permissions';

export const UserManager: React.FC = () => {
  const { can, role: myRole, user: me } = useAuth();
  const canManage = can('users:manage');
  const assignable: UserRole[] = (myRole && MANAGEABLE_ROLES[myRole]) || [];

  const [users, setUsers] = useState<ManagedUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [roleFilter, setRoleFilter] = useState<UserRole | 'all'>('all');
  const [credential, setCredential] = useState<Credential | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ManagedUser | null>(null);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [role, setRole] = useState<UserRole>('viewer');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const fetchData = async () => {
    try {
      const res = await api.get('/users');
      setUsers(res.data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const openModal = (u: ManagedUser | null) => {
    setEditing(u);
    setFullName(u?.full_name || '');
    setEmail(u?.email || '');
    setPhone(u?.phone || '');
    setRole(u?.role || assignable.find((r) => r === 'viewer') || assignable[0] || 'viewer');
    setPassword('');
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      if (editing) {
        await api.patch(`/users/${editing.id}`, { full_name: fullName, phone: phone || null, role });
      } else {
        const res = await api.post<UserCredential>('/users', {
          full_name: fullName, email, phone: phone || undefined, role, password: password || undefined,
        });
        setCredential({ email: res.data.user.email, password: res.data.temporary_password, title: `New ${ROLE_LABELS[role]} login` });
      }
      setModalOpen(false);
      fetchData();
    } catch (err) {
      alert(apiError(err, 'Failed to save user'));
    } finally {
      setSubmitting(false);
    }
  };

  const toggleStatus = async (u: ManagedUser) => {
    const next = u.status === 'active' ? 'inactive' : 'active';
    if (next === 'inactive' && !confirm(`Deactivate ${u.full_name}? They will be signed out and unable to sign in.`)) return;
    try {
      await api.patch(`/users/${u.id}`, { status: next });
      fetchData();
    } catch (err) {
      alert(apiError(err, 'Failed to update user'));
    }
  };

  const resetPassword = async (u: ManagedUser) => {
    if (!confirm(`Generate a new temporary password for ${u.full_name}?`)) return;
    try {
      const res = await api.post<UserCredential>(`/users/${u.id}/reset-password`, {});
      setCredential({ email: u.email, password: res.data.temporary_password, title: 'Password reset' });
      fetchData();
    } catch (err) {
      alert(apiError(err, 'Failed to reset password'));
    }
  };

  const manageable = (u: ManagedUser) => canManage && u.id !== me?.id && assignable.includes(u.role);
  const shown = users.filter((u) => roleFilter === 'all' || u.role === roleFilter);

  if (loading) return <div className="p-8 text-slate-400">Loading users...</div>;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-white tracking-tight flex items-center gap-2">
            <UserCog className="text-blue-400" size={24} /> Users & Roles
          </h2>
          <p className="text-sm text-slate-400 font-medium">
            Every login is created here by an administrator. New users must set their own password at first sign-in.
          </p>
        </div>
        {canManage && assignable.length > 0 && (
          <Button onClick={() => openModal(null)} icon={<Plus size={16} />}>Create User</Button>
        )}
      </div>

      {/* Role guide */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
        {(['apartment_admin', 'treasurer', 'viewer', 'house_owner'] as UserRole[]).map((r) => (
          <div key={r} className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-1.5">
            <div className="flex items-center gap-2">
              <ShieldCheck size={14} className="text-blue-400" />
              <Badge variant={ROLE_BADGE[r]}>{ROLE_LABELS[r]}</Badge>
              <span className="text-[11px] text-slate-500 ml-auto">{users.filter((u) => u.role === r).length}</span>
            </div>
            <p className="text-[11px] text-slate-400 leading-relaxed">{ROLE_DESCRIPTIONS[r]}</p>
          </div>
        ))}
      </div>

      <div className="max-w-xs">
        <Select value={roleFilter} onChange={(e) => setRoleFilter(e.target.value as UserRole | 'all')}>
          <option value="all">All roles ({users.length})</option>
          {(['apartment_admin', 'treasurer', 'viewer', 'house_owner'] as UserRole[]).map((r) => (
            <option key={r} value={r}>{ROLE_LABELS[r]}</option>
          ))}
        </Select>
      </div>

      <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-xl">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm text-slate-300">
            <thead className="bg-slate-950/60 text-xs uppercase font-semibold text-slate-400 border-b border-slate-800">
              <tr>
                <th className="px-6 py-3.5">Name</th>
                <th className="px-6 py-3.5">Email</th>
                <th className="px-6 py-3.5">Role</th>
                <th className="px-6 py-3.5">House</th>
                <th className="px-6 py-3.5">Status</th>
                <th className="px-6 py-3.5">Last sign-in</th>
                {canManage && <th className="px-6 py-3.5 text-right">Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {shown.map((u) => (
                <tr key={u.id} className="hover:bg-slate-850/50">
                  <td className="px-6 py-4 font-bold text-white">{u.full_name}{u.id === me?.id && <span className="text-xs text-slate-500 font-normal"> (you)</span>}</td>
                  <td className="px-6 py-4 text-slate-400">{u.email}</td>
                  <td className="px-6 py-4"><Badge variant={ROLE_BADGE[u.role]}>{ROLE_LABELS[u.role]}</Badge></td>
                  <td className="px-6 py-4 text-slate-400">{u.house_number ? `#${u.house_number}` : '-'}</td>
                  <td className="px-6 py-4 space-x-1">
                    <Badge variant={u.status === 'active' ? 'success' : 'danger'}>{u.status}</Badge>
                    {u.must_change_password && <Badge variant="warning">Pending first login</Badge>}
                  </td>
                  <td className="px-6 py-4 text-slate-400 text-xs">{u.last_login_at ? new Date(u.last_login_at).toLocaleString() : 'Never'}</td>
                  {canManage && (
                    <td className="px-6 py-4 text-right whitespace-nowrap">
                      {manageable(u) ? (
                        <>
                          <button onClick={() => openModal(u)} className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800" title="Edit"><Pencil size={15} /></button>
                          <button onClick={() => resetPassword(u)} className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800" title="Reset password"><KeyRound size={15} /></button>
                          <button onClick={() => toggleStatus(u)} className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-500/10" title={u.status === 'active' ? 'Deactivate' : 'Activate'}><Power size={15} /></button>
                        </>
                      ) : <span className="text-[11px] text-slate-500">-</span>}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <Modal isOpen={modalOpen} onClose={() => setModalOpen(false)} title={editing ? `Edit ${editing.full_name}` : 'Create User'}>
        <form onSubmit={handleSubmit} className="space-y-4">
          <Input label="Full Name" value={fullName} onChange={(e) => setFullName(e.target.value)} required />
          <Input label="Email (login)" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required disabled={!!editing} />
          <Input label="Phone" value={phone} onChange={(e) => setPhone(e.target.value)} />
          <Select label="Role" value={role} onChange={(e) => setRole(e.target.value as UserRole)}>
            {assignable.map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}
          </Select>
          <p className="text-[11px] text-slate-400">{ROLE_DESCRIPTIONS[role]}</p>
          {role === 'house_owner' && !editing && (
            <p className="text-[11px] text-amber-300">Tip: assign the owner's house from the Houses page after creating the account.</p>
          )}
          {!editing && (
            <>
              <Input label="Initial Password (optional)" type="password" placeholder="Leave empty to generate one" value={password} onChange={(e) => setPassword(e.target.value)} />
              <p className="text-[11px] text-slate-400">At least 8 characters with a letter and a number. The user must change it at first sign-in.</p>
            </>
          )}
          <div className="pt-4 flex justify-end space-x-3">
            <Button variant="secondary" onClick={() => setModalOpen(false)} type="button">Cancel</Button>
            <Button type="submit" disabled={submitting}>{submitting ? 'Saving...' : editing ? 'Save Changes' : 'Create User'}</Button>
          </div>
        </form>
      </Modal>

      <CredentialNotice credential={credential} onClose={() => setCredential(null)} />
    </div>
  );
};
