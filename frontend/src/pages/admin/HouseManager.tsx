import React, { useState, useEffect } from 'react';
import { Home, Plus, User, Search, Building } from 'lucide-react';
import { api } from '../../services/api';
import { House, User as OwnerUser } from '../../types';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { Modal } from '../../components/ui/Modal';
import { Input } from '../../components/ui/Input';

export const HouseManager: React.FC = () => {
  const [houses, setHouses] = useState<House[]>([]);
  const [owners, setOwners] = useState<OwnerUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);

  // Form State
  const [houseNumber, setHouseNumber] = useState('');
  const [block, setBlock] = useState('');
  const [floor, setFloor] = useState('');
  const [ownerId, setOwnerId] = useState<string>('');
  
  // Inline Owner Creation
  const [createOwnerInline, setCreateOwnerInline] = useState(false);
  const [ownerName, setOwnerName] = useState('');
  const [ownerEmail, setOwnerEmail] = useState('');
  const [ownerPhone, setOwnerPhone] = useState('');
  const [ownerPassword, setOwnerPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const fetchData = async () => {
    try {
      const [hRes, oRes] = await Promise.all([
        api.get('/houses'),
        api.get('/owners')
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
  }, []);

  const handleAddHouse = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);

    try {
      await api.post('/houses', {
        house_number: houseNumber,
        block: block || undefined,
        floor: floor ? parseInt(floor, 10) : undefined,
        owner_id: ownerId ? parseInt(ownerId, 10) : undefined,
        owner_name: createOwnerInline ? ownerName : undefined,
        owner_email: createOwnerInline ? ownerEmail : undefined,
        owner_phone: createOwnerInline ? ownerPhone : undefined,
        owner_password: createOwnerInline ? ownerPassword : undefined,
        occupancy_status: 'occupied'
      });
      setIsAddModalOpen(false);
      resetForm();
      fetchData();
    } catch (err: any) {
      alert(err.response?.data?.detail || 'Failed to add house');
    } finally {
      setSubmitting(false);
    }
  };

  const resetForm = () => {
    setHouseNumber('');
    setBlock('');
    setFloor('');
    setOwnerId('');
    setCreateOwnerInline(false);
    setOwnerName('');
    setOwnerEmail('');
    setOwnerPhone('');
    setOwnerPassword('');
  };

  const filteredHouses = houses.filter(
    (h) =>
      h.house_number.toLowerCase().includes(search.toLowerCase()) ||
      (h.owner_name && h.owner_name.toLowerCase().includes(search.toLowerCase())) ||
      (h.block && h.block.toLowerCase().includes(search.toLowerCase()))
  );

  if (loading) return <div className="p-8 text-slate-400">Loading Houses Directory...</div>;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-white tracking-tight flex items-center gap-2">
            <Home className="text-blue-400" size={24} /> Apartment Houses & Units
          </h2>
          <p className="text-sm text-slate-400 font-medium">Manage house registry, owner mappings, and running balances</p>
        </div>
        <Button onClick={() => setIsAddModalOpen(true)} icon={<Plus size={16} />}>
          Add New House
        </Button>
      </div>

      {/* Search Bar */}
      <div className="max-w-md">
        <Input
          placeholder="Search by house #, owner, or block..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          icon={<Search size={16} />}
        />
      </div>

      {/* House Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {filteredHouses.map((h) => (
          <div key={h.id} className="bg-slate-900 border border-slate-800 rounded-2xl p-6 flex flex-col justify-between hover:border-slate-700 transition-all shadow-lg">
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center space-x-2">
                  <div className="w-9 h-9 rounded-xl bg-blue-500/10 text-blue-400 flex items-center justify-center font-bold">
                    #{h.house_number}
                  </div>
                  <div>
                    <h3 className="font-bold text-white text-base">Unit #{h.house_number}</h3>
                    <p className="text-xs text-slate-400">Block {h.block || 'A'} • Floor {h.floor || 1}</p>
                  </div>
                </div>
                <Badge variant={h.balance >= 0 ? 'success' : 'danger'}>
                  {h.balance >= 0 ? 'Credit' : 'Due'}
                </Badge>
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
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">Running Balance</span>
              <span className={`text-base font-bold ${h.balance >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                ${h.balance.toFixed(2)}
              </span>
            </div>
          </div>
        ))}
      </div>

      {/* Add House Modal */}
      <Modal isOpen={isAddModalOpen} onClose={() => setIsAddModalOpen(false)} title="Add New House Unit">
        <form onSubmit={handleAddHouse} className="space-y-4">
          <Input label="House Number" placeholder="104" value={houseNumber} onChange={(e) => setHouseNumber(e.target.value)} required />
          <div className="grid grid-cols-2 gap-4">
            <Input label="Block" placeholder="A" value={block} onChange={(e) => setBlock(e.target.value)} />
            <Input label="Floor Number" type="number" placeholder="1" value={floor} onChange={(e) => setFloor(e.target.value)} />
          </div>

          <div className="pt-3 border-t border-slate-800 space-y-3">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold uppercase tracking-wider text-slate-400">Owner Assignment</label>
              <button
                type="button"
                onClick={() => setCreateOwnerInline(!createOwnerInline)}
                className="text-xs text-blue-400 font-semibold hover:underline"
              >
                {createOwnerInline ? 'Select Existing Owner' : '+ Create New Owner'}
              </button>
            </div>

            {createOwnerInline ? (
              <div className="space-y-3 p-3 bg-slate-950/60 rounded-xl border border-slate-800">
                <Input label="Full Name" placeholder="Jane Doe" value={ownerName} onChange={(e) => setOwnerName(e.target.value)} required />
                <Input label="Email Address" type="email" placeholder="jane@example.com" value={ownerEmail} onChange={(e) => setOwnerEmail(e.target.value)} required />
                <Input label="Phone Number" placeholder="+1 555-0011" value={ownerPhone} onChange={(e) => setOwnerPhone(e.target.value)} />
                <Input label="Login Password" type="password" placeholder="••••••••" value={ownerPassword} onChange={(e) => setOwnerPassword(e.target.value)} required />
              </div>
            ) : (
              <select
                className="w-full bg-slate-900 border border-slate-800 rounded-xl px-4 py-2.5 text-sm text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
                value={ownerId}
                onChange={(e) => setOwnerId(e.target.value)}
              >
                <option value="">-- Unassigned --</option>
                {owners.map((o) => (
                  <option key={o.id} value={o.id}>{o.full_name} ({o.email})</option>
                ))}
              </select>
            )}
          </div>

          <div className="pt-4 flex justify-end space-x-3">
            <Button variant="secondary" onClick={() => setIsAddModalOpen(false)} type="button">Cancel</Button>
            <Button type="submit" disabled={submitting}>{submitting ? 'Saving...' : 'Add House'}</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
