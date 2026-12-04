import React, { useState, useEffect } from 'react';
import { Users, Plus, Home } from 'lucide-react';
import { api } from '../../services/api';
import { User as OwnerUser } from '../../types';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Badge } from '../../components/ui/Badge';
import { Modal } from '../../components/ui/Modal';

export const OwnerManager: React.FC = () => {
  const [owners, setOwners] = useState<OwnerUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);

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

  const handleCreateOwner = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await api.post('/owners', {
        full_name: fullName,
        email,
        phone: phone || undefined,
        password,
        house_number: houseNumber || undefined,
        block: block || undefined,
        floor: floor ? parseInt(floor, 10) : undefined
      });
      setIsAddModalOpen(false);
      resetForm();
      fetchData();
    } catch (err: any) {
      alert(err.response?.data?.detail || 'Failed to create owner');
    } finally {
      setSubmitting(false);
    }
  };

  const resetForm = () => {
    setFullName('');
    setEmail('');
    setPhone('');
    setPassword('');
    setHouseNumber('');
    setBlock('');
    setFloor('');
  };

  if (loading) return <div className="p-8 text-slate-400">Loading House Owners Directory...</div>;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-white tracking-tight flex items-center gap-2">
            <Users className="text-blue-400" size={24} /> House Owners Directory
          </h2>
          <p className="text-sm text-slate-400 font-medium">Manage resident accounts, assigned houses, and running balances</p>
        </div>
        <Button onClick={() => setIsAddModalOpen(true)} icon={<Plus size={16} />}>
          Add House Owner
        </Button>
      </div>

      <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-xl">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm text-slate-300">
            <thead className="bg-slate-950/60 text-xs uppercase font-semibold text-slate-400 border-b border-slate-800">
              <tr>
                <th className="px-6 py-3.5">Owner Name</th>
                <th className="px-6 py-3.5">Email Address</th>
                <th className="px-6 py-3.5">Phone</th>
                <th className="px-6 py-3.5">Assigned House #</th>
                <th className="px-6 py-3.5 text-right">Running Balance</th>
                <th className="px-6 py-3.5">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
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
                  <td className="px-6 py-4">
                    <Badge variant={o.status === 'active' ? 'success' : 'danger'}>{o.status || 'active'}</Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <Modal isOpen={isAddModalOpen} onClose={() => setIsAddModalOpen(false)} title="Register House Owner Account">
        <form onSubmit={handleCreateOwner} className="space-y-4">
          <Input label="Owner Full Name" placeholder="Sarah Jenkins" value={fullName} onChange={(e) => setFullName(e.target.value)} required />
          <Input label="Email Address" type="email" placeholder="sarah@example.com" value={email} onChange={(e) => setEmail(e.target.value)} required />
          <Input label="Phone Number" placeholder="+1 555-0192" value={phone} onChange={(e) => setPhone(e.target.value)} />
          <Input label="Initial Password" type="password" placeholder="••••••••" value={password} onChange={(e) => setPassword(e.target.value)} required />

          <div className="pt-3 border-t border-slate-800">
            <h4 className="text-xs font-bold uppercase tracking-wider text-blue-400 mb-3 flex items-center gap-1">
              <Home size={14} /> Assigned House Unit Details
            </h4>
            <div className="space-y-3">
              <Input label="House / Unit Number" placeholder="101" value={houseNumber} onChange={(e) => setHouseNumber(e.target.value)} required />
              <div className="grid grid-cols-2 gap-4">
                <Input label="Block (Optional)" placeholder="A" value={block} onChange={(e) => setBlock(e.target.value)} />
                <Input label="Floor (Optional)" type="number" placeholder="1" value={floor} onChange={(e) => setFloor(e.target.value)} />
              </div>
            </div>
          </div>

          <div className="pt-4 flex justify-end space-x-3">
            <Button variant="secondary" onClick={() => setIsAddModalOpen(false)} type="button">Cancel</Button>
            <Button type="submit" disabled={submitting}>{submitting ? 'Registering...' : 'Register Owner & Create House'}</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
