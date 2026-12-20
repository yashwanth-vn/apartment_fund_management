import React, { useState, useEffect } from 'react';
import { Building2, Plus, Shield, Users, CheckCircle2, AlertTriangle, Trash2, Power, ArrowRight } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { api, apiError } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { CredentialNotice, type Credential } from '../../components/CredentialNotice';
import { Apartment } from '../../types';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { Modal } from '../../components/ui/Modal';
import { Input } from '../../components/ui/Input';

interface PlatformAnalytics {
  total_apartments: number;
  active_apartments: number;
  suspended_apartments: number;
  total_houses: number;
  total_owners: number;
  total_contributions: number;
  total_expenses: number;
}

export const SuperAdminDashboard: React.FC = () => {
  const navigate = useNavigate();
  const { setSuperAdminContext, superAdminContext } = useAuth();
  const [credential, setCredential] = useState<Credential | null>(null);
  const [analytics, setAnalytics] = useState<PlatformAnalytics | null>(null);
  const [apartments, setApartments] = useState<Apartment[]>([]);
  const [loading, setLoading] = useState(true);
  const [isCreateOpen, setIsCreateOpen] = useState(false);

  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [address, setAddress] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [adminName, setAdminName] = useState('');
  const [adminEmail, setAdminEmail] = useState('');
  const [adminPassword, setAdminPassword] = useState('');
  const [creating, setCreating] = useState(false);

  const fetchData = async () => {
    try {
      const [anRes, aptRes] = await Promise.all([
        api.get('/super-admin/analytics'),
        api.get('/super-admin/apartments')
      ]);
      setAnalytics(anRes.data);
      setApartments(aptRes.data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const handleCreateApartment = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    try {
      const res = await api.post('/super-admin/apartments', {
        name,
        code,
        address,
        contact_email: email,
        contact_phone: phone,
        admin_name: adminName,
        admin_email: adminEmail,
        admin_password: adminPassword || undefined
      });
      setIsCreateOpen(false);
      setCredential({
        email: res.data.admin_email,
        password: res.data.temporary_password,
        title: `Admin login for ${res.data.apartment.name}`,
      });
      resetForm();
      fetchData();
    } catch (err) {
      alert(apiError(err, 'Failed to create apartment'));
    } finally {
      setCreating(false);
    }
  };

  const resetForm = () => {
    setName('');
    setCode('');
    setAddress('');
    setEmail('');
    setPhone('');
    setAdminName('');
    setAdminEmail('');
    setAdminPassword('');
  };

  const toggleStatus = async (aptId: number, currentStatus: string) => {
    const nextStatus = currentStatus === 'active' ? 'suspended' : 'active';
    try {
      await api.patch(`/super-admin/apartments/${aptId}/status`, { status: nextStatus });
      fetchData();
    } catch (err) {
      alert(apiError(err, 'Failed to update status'));
    }
  };

  const deleteApartment = async (apt: Apartment) => {
    const typed = prompt(
      `This permanently deletes ${apt.name} and ALL of its houses, users and financial records.\n\nType the apartment code (${apt.code}) to confirm:`
    );
    if (!typed) return;
    try {
      await api.delete(`/super-admin/apartments/${apt.id}`, { data: { confirm_code: typed } });
      if (superAdminContext === apt.id) setSuperAdminContext(null);
      fetchData();
    } catch (err) {
      alert(apiError(err, 'Failed to delete apartment'));
    }
  };

  const manageApartment = (apt: Apartment) => {
    setSuperAdminContext(apt.id);
    navigate('/admin');
  };

  if (loading) {
    return <div className="p-8 text-slate-400 font-medium">Loading Super Admin analytics...</div>;
  }

  return (
    <div className="space-y-8">
      {/* Top Banner */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold text-white tracking-tight flex items-center gap-2">
            <Shield className="text-rose-500" size={24} /> Super Admin Governance Dashboard
          </h2>
          <p className="text-sm text-slate-400 font-medium mt-1">Manage apartments, system tenants, and platform growth</p>
        </div>
        <Button onClick={() => setIsCreateOpen(true)} icon={<Plus size={16} />}>
          Create New Apartment
        </Button>
      </div>

      {/* Analytics Grid */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-5">
        <div className="bg-slate-900 border border-slate-800 p-6 rounded-2xl">
          <div className="flex items-center justify-between text-slate-400 mb-2">
            <span className="text-xs font-semibold uppercase tracking-wider">Total Tenants</span>
            <Building2 size={20} className="text-blue-400" />
          </div>
          <p className="text-3xl font-bold text-white">{analytics?.total_apartments || 0}</p>
          <span className="text-xs text-emerald-400 font-medium mt-1 block">Active Apartments</span>
        </div>

        <div className="bg-slate-900 border border-slate-800 p-6 rounded-2xl">
          <div className="flex items-center justify-between text-slate-400 mb-2">
            <span className="text-xs font-semibold uppercase tracking-wider">Total Units/Houses</span>
            <Users size={20} className="text-purple-400" />
          </div>
          <p className="text-3xl font-bold text-white">{analytics?.total_houses || 0}</p>
          <span className="text-xs text-slate-400 font-medium mt-1 block">Across all apartments</span>
        </div>

        <div className="bg-slate-900 border border-slate-800 p-6 rounded-2xl">
          <div className="flex items-center justify-between text-slate-400 mb-2">
            <span className="text-xs font-semibold uppercase tracking-wider">Platform Contributions</span>
            <CheckCircle2 size={20} className="text-emerald-400" />
          </div>
          <p className="text-3xl font-bold text-white">${analytics?.total_contributions?.toLocaleString() || '0'}</p>
          <span className="text-xs text-emerald-400 font-medium mt-1 block">Total collected</span>
        </div>

        <div className="bg-slate-900 border border-slate-800 p-6 rounded-2xl">
          <div className="flex items-center justify-between text-slate-400 mb-2">
            <span className="text-xs font-semibold uppercase tracking-wider">Platform Expenses</span>
            <AlertTriangle size={20} className="text-amber-400" />
          </div>
          <p className="text-3xl font-bold text-white">${analytics?.total_expenses?.toLocaleString() || '0'}</p>
          <span className="text-xs text-slate-400 font-medium mt-1 block">Total spent</span>
        </div>
      </div>

      {/* Apartments Table */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden">
        <div className="p-6 border-b border-slate-800 flex items-center justify-between">
          <h3 className="text-lg font-semibold text-white">Registered Apartments</h3>
          <span className="text-xs text-slate-400 font-medium">{apartments.length} Tenants</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm text-slate-300">
            <thead className="bg-slate-950/60 text-xs uppercase font-semibold text-slate-400 border-b border-slate-800">
              <tr>
                <th className="px-6 py-4">Apartment Name</th>
                <th className="px-6 py-4">Code</th>
                <th className="px-6 py-4">Contact Email</th>
                <th className="px-6 py-4">Phone</th>
                <th className="px-6 py-4">Status</th>
                <th className="px-6 py-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {apartments.map((apt) => (
                <tr key={apt.id} className="hover:bg-slate-850/50 transition-colors">
                  <td className="px-6 py-4 font-semibold text-white">{apt.name}</td>
                  <td className="px-6 py-4 font-mono text-xs text-blue-400">{apt.code}</td>
                  <td className="px-6 py-4 text-slate-400">{apt.contact_email}</td>
                  <td className="px-6 py-4 text-slate-400">{apt.contact_phone}</td>
                  <td className="px-6 py-4">
                    <Badge variant={apt.status === 'active' ? 'success' : 'danger'}>
                      {apt.status}
                    </Badge>
                  </td>
                  <td className="px-6 py-4 text-right space-x-2 whitespace-nowrap">
                    <Button
                      size="sm"
                      onClick={() => manageApartment(apt)}
                      icon={<ArrowRight size={14} />}
                      disabled={apt.status !== 'active'}
                    >
                      Manage
                    </Button>
                    <Button
                      size="sm"
                      variant={apt.status === 'active' ? 'secondary' : 'primary'}
                      onClick={() => toggleStatus(apt.id, apt.status)}
                      icon={<Power size={14} />}
                    >
                      {apt.status === 'active' ? 'Suspend' : 'Activate'}
                    </Button>
                    <Button
                      size="sm"
                      variant="danger"
                      onClick={() => deleteApartment(apt)}
                      icon={<Trash2 size={14} />}
                    >
                      Delete
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create Apartment Modal */}
      <Modal isOpen={isCreateOpen} onClose={() => setIsCreateOpen(false)} title="Register New Apartment">
        <form onSubmit={handleCreateApartment} className="space-y-4">
          <Input label="Apartment Name" placeholder="Granite Crest Towers" value={name} onChange={(e) => setName(e.target.value)} required />
          <Input label="Apartment Code" placeholder="GRANITE" value={code} onChange={(e) => setCode(e.target.value)} required />
          <Input label="Physical Address" placeholder="450 Park Avenue, NY" value={address} onChange={(e) => setAddress(e.target.value)} required />
          <Input label="Contact Email" type="email" placeholder="contact@granite.com" value={email} onChange={(e) => setEmail(e.target.value)} required />
          <Input label="Contact Phone" placeholder="+1 555-0192" value={phone} onChange={(e) => setPhone(e.target.value)} required />

          <div className="pt-3 border-t border-slate-800">
            <h4 className="text-xs font-bold uppercase tracking-wider text-blue-400 mb-3">Initial Apartment Admin Credentials</h4>
            <div className="space-y-3">
              <Input label="Admin Full Name" placeholder="John Doe" value={adminName} onChange={(e) => setAdminName(e.target.value)} required />
              <Input label="Admin Email" type="email" placeholder="admin@granite.com" value={adminEmail} onChange={(e) => setAdminEmail(e.target.value)} required />
              <Input label="Admin Password (optional)" type="password" placeholder="Leave empty to generate one" value={adminPassword} onChange={(e) => setAdminPassword(e.target.value)} />
              <p className="text-[11px] text-slate-400">The admin will be asked to set their own password at first sign-in.</p>
            </div>
          </div>

          <div className="pt-4 flex justify-end space-x-3">
            <Button variant="secondary" onClick={() => setIsCreateOpen(false)} type="button">Cancel</Button>
            <Button type="submit" disabled={creating}>{creating ? 'Creating...' : 'Create Apartment'}</Button>
          </div>
        </form>
      </Modal>

      <CredentialNotice credential={credential} onClose={() => setCredential(null)} />
    </div>
  );
};
