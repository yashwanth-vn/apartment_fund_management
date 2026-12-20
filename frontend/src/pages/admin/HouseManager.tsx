import React, { useState, useEffect } from 'react';
import { Home, Plus, User, Search, Pencil, Trash2 } from 'lucide-react';
import { api, apiError } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { House, User as OwnerUser, OccupancyStatus, HouseStatus } from '../../types';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { Modal } from '../../components/ui/Modal';
import { Input } from '../../components/ui/Input';
import { Select } from '../../components/ui/Select';
import { CredentialNotice, type Credential } from '../../components/CredentialNotice';

interface Form {
  houseNumber: string;
  block: string;
  floor: string;
  ownerId: string;
  occupancy: OccupancyStatus;
  status: HouseStatus;
  createOwner: boolean;
  ownerName: string;
  ownerEmail: string;
  ownerPhone: string;
  ownerPassword: string;
}

const emptyForm = (): Form => ({
  houseNumber: '', block: '', floor: '', ownerId: '', occupancy: 'occupied', status: 'active',
  createOwner: false, ownerName: '', ownerEmail: '', ownerPhone: '', ownerPassword: '',
});

export const HouseManager: React.FC = () => {
  const { can } = useAuth();
  const canManage = can('houses:manage');
  const canCreateUsers = can('users:manage');
  const canSeeOwners = can('users:read');

  const [houses, setHouses] = useState<House[]>([]);
  const [owners, setOwners] = useState<OwnerUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<House | null>(null);
  const [form, setForm] = useState<Form>(emptyForm());
  const [submitting, setSubmitting] = useState(false);
  const [credential, setCredential] = useState<Credential | null>(null);

  const set = <K extends keyof Form>(key: K, value: Form[K]) => setForm((f) => ({ ...f, [key]: value }));

  const fetchData = async () => {
    try {
      const [hRes, oRes] = await Promise.all([
        api.get('/houses'),
        canSeeOwners ? api.get('/owners') : Promise.resolve({ data: [] }),
      ]);
      setHouses(hRes.data);
      setOwners(oRes.data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const openCreate = () => {
    setEditing(null);
    setForm(emptyForm());
    setModalOpen(true);
  };

  const openEdit = (h: House) => {
    setEditing(h);
    setForm({
      ...emptyForm(),
      houseNumber: h.house_number,
      block: h.block || '',
      floor: h.floor != null ? String(h.floor) : '',
      ownerId: h.owner_id ? String(h.owner_id) : '',
      occupancy: h.occupancy_status,
      status: h.status,
    });
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    const base = {
      house_number: form.houseNumber,
      block: form.block || null,
      floor: form.floor ? parseInt(form.floor, 10) : null,
      occupancy_status: form.occupancy,
    };
    try {
      if (editing) {
        await api.patch(`/houses/${editing.id}`, {
          ...base,
          status: form.status,
          owner_id: form.ownerId ? parseInt(form.ownerId, 10) : 0,
        });
      } else {
        const res = await api.post('/houses', {
          ...base,
          owner_id: !form.createOwner && form.ownerId ? parseInt(form.ownerId, 10) : undefined,
          owner_name: form.createOwner ? form.ownerName : undefined,
          owner_email: form.createOwner ? form.ownerEmail : undefined,
          owner_phone: form.createOwner ? form.ownerPhone : undefined,
          owner_password: form.createOwner && form.ownerPassword ? form.ownerPassword : undefined,
        });
        if (res.data.temporary_password) {
          setCredential({ email: res.data.owner_email, password: res.data.temporary_password, title: 'New owner login' });
        }
      }
      setModalOpen(false);
      fetchData();
    } catch (err) {
      alert(apiError(err, 'Failed to save house'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (h: House) => {
    if (!confirm(`Delete house #${h.house_number}? Houses with payment history cannot be deleted; deactivate them instead.`)) return;
    try {
      await api.delete(`/houses/${h.id}`);
      fetchData();
    } catch (err) {
      alert(apiError(err, 'Failed to delete house'));
    }
  };

  // Owners not yet assigned to another house (plus the current one when editing)
  const assignedOwnerIds = new Set(houses.filter((h) => h.id !== editing?.id).map((h) => h.owner_id).filter(Boolean));
  const availableOwners = owners.filter((o) => !assignedOwnerIds.has(o.id));

  const q = search.toLowerCase();
  const filtered = houses.filter(
    (h) => h.house_number.toLowerCase().includes(q) || (h.owner_name || '').toLowerCase().includes(q) || (h.block || '').toLowerCase().includes(q)
  );

  if (loading) return <div className="p-8 text-slate-400">Loading Houses Directory...</div>;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-white tracking-tight flex items-center gap-2">
            <Home className="text-blue-400" size={24} /> Apartment Houses & Units
          </h2>
          <p className="text-sm text-slate-400 font-medium">House registry, owner mappings, and running balances</p>
        </div>
        {canManage && <Button onClick={openCreate} icon={<Plus size={16} />}>Add New House</Button>}
      </div>

      <div className="max-w-md">
        <Input placeholder="Search by house #, owner, or block..." value={search} onChange={(e) => setSearch(e.target.value)} icon={<Search size={16} />} />
      </div>

      {filtered.length === 0 && <p className="text-slate-500 text-sm">No houses found.</p>}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {filtered.map((h) => (
          <div key={h.id} className={`bg-slate-900 border border-slate-800 rounded-2xl p-6 flex flex-col justify-between hover:border-slate-700 transition-all shadow-lg ${h.status === 'inactive' ? 'opacity-60' : ''}`}>
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center space-x-2">
                  <div className="min-w-9 h-9 px-1 rounded-xl bg-blue-500/10 text-blue-400 flex items-center justify-center font-bold text-xs">
                    #{h.house_number}
                  </div>
                  <div>
                    <h3 className="font-bold text-white text-base">Unit #{h.house_number}</h3>
                    <p className="text-xs text-slate-400">Block {h.block || '-'} • Floor {h.floor ?? '-'}</p>
                  </div>
                </div>
                <div className="flex items-center gap-1">
                  {h.status === 'inactive' && <Badge variant="neutral">Inactive</Badge>}
                  <Badge variant={h.balance >= 0 ? 'success' : 'danger'}>{h.balance >= 0 ? 'Credit' : 'Due'}</Badge>
                </div>
              </div>
              <div className="pt-3 border-t border-slate-800/80 space-y-1.5 text-xs text-slate-300">
                <div className="flex items-center justify-between">
                  <span className="text-slate-400 flex items-center gap-1"><User size={13} /> Owner:</span>
                  <span className="font-semibold text-white">{h.owner_name || 'Unassigned'}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">Occupancy:</span>
                  <span className="capitalize text-slate-300 font-medium">{h.occupancy_status}</span>
                </div>
              </div>
            </div>
            <div className="mt-5 pt-4 border-t border-slate-800 flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">Balance</span>
              <div className="flex items-center gap-2">
                <span className={`text-base font-bold ${h.balance >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>${h.balance.toFixed(2)}</span>
                {canManage && (
                  <>
                    <button onClick={() => openEdit(h)} className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800" title="Edit"><Pencil size={14} /></button>
                    <button onClick={() => handleDelete(h)} className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-500/10" title="Delete"><Trash2 size={14} /></button>
                  </>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>

      <Modal isOpen={modalOpen} onClose={() => setModalOpen(false)} title={editing ? `Edit House #${editing.house_number}` : 'Add New House Unit'}>
        <form onSubmit={handleSubmit} className="space-y-4">
          <Input label="House Number" placeholder="104" value={form.houseNumber} onChange={(e) => set('houseNumber', e.target.value)} required />
          <div className="grid grid-cols-2 gap-4">
            <Input label="Block" placeholder="A" value={form.block} onChange={(e) => set('block', e.target.value)} />
            <Input label="Floor Number" type="number" placeholder="1" value={form.floor} onChange={(e) => set('floor', e.target.value)} />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <Select label="Occupancy" value={form.occupancy} onChange={(e) => set('occupancy', e.target.value as OccupancyStatus)}>
              <option value="occupied">Occupied</option>
              <option value="rented">Rented</option>
              <option value="vacant">Vacant</option>
            </Select>
            {editing && (
              <Select label="Status" value={form.status} onChange={(e) => set('status', e.target.value as HouseStatus)}>
                <option value="active">Active (shares expenses)</option>
                <option value="inactive">Inactive (excluded)</option>
              </Select>
            )}
          </div>

          <div className="pt-3 border-t border-slate-800 space-y-3">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold uppercase tracking-wider text-slate-400">Owner Assignment</label>
              {!editing && canCreateUsers && (
                <button type="button" onClick={() => set('createOwner', !form.createOwner)} className="text-xs text-blue-400 font-semibold hover:underline">
                  {form.createOwner ? 'Select Existing Owner' : '+ Create New Owner'}
                </button>
              )}
            </div>
            {form.createOwner && !editing ? (
              <div className="space-y-3 p-3 bg-slate-950/60 rounded-xl border border-slate-800">
                <Input label="Full Name" placeholder="Jane Doe" value={form.ownerName} onChange={(e) => set('ownerName', e.target.value)} required />
                <Input label="Email Address" type="email" placeholder="jane@example.com" value={form.ownerEmail} onChange={(e) => set('ownerEmail', e.target.value)} required />
                <Input label="Phone Number" placeholder="+91 98765 43210" value={form.ownerPhone} onChange={(e) => set('ownerPhone', e.target.value)} />
                <Input label="Initial Password (optional)" type="password" placeholder="Leave empty to generate one" value={form.ownerPassword} onChange={(e) => set('ownerPassword', e.target.value)} />
              </div>
            ) : (
              <Select value={form.ownerId} onChange={(e) => set('ownerId', e.target.value)}>
                <option value="">-- Unassigned --</option>
                {availableOwners.map((o) => <option key={o.id} value={o.id}>{o.full_name} ({o.email})</option>)}
              </Select>
            )}
          </div>

          <div className="pt-4 flex justify-end space-x-3">
            <Button variant="secondary" onClick={() => setModalOpen(false)} type="button">Cancel</Button>
            <Button type="submit" disabled={submitting}>{submitting ? 'Saving...' : editing ? 'Save Changes' : 'Add House'}</Button>
          </div>
        </form>
      </Modal>

      <CredentialNotice credential={credential} onClose={() => setCredential(null)} />
    </div>
  );
};
