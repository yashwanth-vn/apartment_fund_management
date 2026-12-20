import React, { useState, useEffect } from 'react';
import { DollarSign, CreditCard, Receipt, Building2, TrendingUp, ArrowUpRight, Plus, Calculator } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { ResponsiveContainer, PieChart, Pie, Cell, Tooltip } from 'recharts';

import { api } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { DashboardStats, Contribution, Expense } from '../../types';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';

const COLORS = ['#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899', '#6366f1'];

export const AdminDashboard: React.FC = () => {
  const { can } = useAuth();
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [recentContributions, setRecentContributions] = useState<Contribution[]>([]);
  const [recentExpenses, setRecentExpenses] = useState<Expense[]>([]);
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();

  const fetchData = async () => {
    try {
      const [statsRes, contribRes, expRes] = await Promise.all([
        api.get('/reports/dashboard-stats'),
        api.get('/contributions'),
        api.get('/expenses?status_filter=unsettled')
      ]);
      setStats(statsRes.data);
      setRecentContributions(contribRes.data.slice(0, 5));
      setRecentExpenses(expRes.data.slice(0, 5));
    } catch (err) {
      console.error('Dashboard data fetch error:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  if (loading) {
    return <div className="p-8 text-slate-400 font-medium">Loading Dashboard Analytics...</div>;
  }

  return (
    <div className="space-y-8">
      {/* Top Header Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-white tracking-tight">Apartment Financial Dashboard</h2>
          <p className="text-sm text-slate-400 font-medium mt-0.5">Real-time fund metrics, contributions, paid expenses & settlement engine</p>
        </div>
        <div className="flex items-center space-x-3">
          {can('contributions:create') && (
            <Button onClick={() => navigate('/admin/contributions')} icon={<Plus size={16} />}>
              Record Payment
            </Button>
          )}
          {can('settlements:run') && (
            <Button variant="secondary" onClick={() => navigate('/admin/settlement')} icon={<Calculator size={16} />}>
              Run Settlement
            </Button>
          )}
        </div>
      </div>

      {/* Financial Overview Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
        {/* Total Fund Balance */}
        <div className="bg-slate-900 border border-slate-800 p-6 rounded-2xl relative overflow-hidden">
          <div className="flex items-center justify-between text-slate-400 mb-2">
            <span className="text-xs font-semibold uppercase tracking-wider">Current Fund Balance</span>
            <div className="p-2 rounded-xl bg-blue-500/10 text-blue-400">
              <DollarSign size={20} />
            </div>
          </div>
          <p className="text-3xl font-bold text-white">${stats?.current_fund_balance?.toLocaleString() || '0'}</p>
          <div className="flex items-center text-xs text-emerald-400 font-medium mt-2">
            <TrendingUp size={14} className="mr-1" /> Net liquid funds
          </div>
        </div>

        {/* Total Contributions */}
        <div className="bg-slate-900 border border-slate-800 p-6 rounded-2xl relative overflow-hidden">
          <div className="flex items-center justify-between text-slate-400 mb-2">
            <span className="text-xs font-semibold uppercase tracking-wider">Total Contributions</span>
            <div className="p-2 rounded-xl bg-emerald-500/10 text-emerald-400">
              <CreditCard size={20} />
            </div>
          </div>
          <p className="text-3xl font-bold text-emerald-400">${stats?.total_contributions?.toLocaleString() || '0'}</p>
          <div className="flex items-center text-xs text-slate-400 font-medium mt-2">
            <span>Collected from owners</span>
          </div>
        </div>

        {/* Unsettled Expenses */}
        <div className="bg-slate-900 border border-slate-800 p-6 rounded-2xl relative overflow-hidden">
          <div className="flex items-center justify-between text-slate-400 mb-2">
            <span className="text-xs font-semibold uppercase tracking-wider">Unsettled Expenses (Paid)</span>
            <div className="p-2 rounded-xl bg-amber-500/10 text-amber-400">
              <Receipt size={20} />
            </div>
          </div>
          <p className="text-3xl font-bold text-amber-400">${stats?.total_pending_expenses?.toLocaleString() || '0'}</p>
          <div className="flex items-center text-xs text-slate-400 font-medium mt-2">
            <span>Awaiting Settlement Division</span>
          </div>
        </div>

        {/* Active Houses */}
        <div className="bg-slate-900 border border-slate-800 p-6 rounded-2xl relative overflow-hidden">
          <div className="flex items-center justify-between text-slate-400 mb-2">
            <span className="text-xs font-semibold uppercase tracking-wider">Total House Units</span>
            <div className="p-2 rounded-xl bg-purple-500/10 text-purple-400">
              <Building2 size={20} />
            </div>
          </div>
          <p className="text-3xl font-bold text-purple-400">{stats?.total_houses || 0}</p>
          <div className="flex items-center text-xs text-slate-400 font-medium mt-2">
            <span>Active registered units</span>
          </div>
        </div>
      </div>

      {/* Middle Section: Breakdown & Recent Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Category Breakdown Chart */}
        <div className="bg-slate-900 border border-slate-800 p-6 rounded-2xl flex flex-col justify-between">
          <div>
            <h3 className="text-lg font-bold text-white mb-1">Expense Breakdown</h3>
            <p className="text-xs text-slate-400">Distribution across maintenance categories</p>
          </div>

          <div className="h-64 my-4 flex items-center justify-center">
            {stats?.category_breakdown && stats.category_breakdown.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={stats.category_breakdown}
                    dataKey="total"
                    nameKey="category"
                    cx="50%"
                    cy="50%"
                    innerRadius={55}
                    outerRadius={85}
                    paddingAngle={4}
                  >
                    {stats.category_breakdown.map((_, index) => (
                      <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', borderRadius: '12px' }}
                    itemStyle={{ color: '#f8fafc' }}
                  />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <div className="text-xs text-slate-500">No expense records found</div>
            )}
          </div>

          {/* Legend */}
          <div className="space-y-2 max-h-32 overflow-y-auto pr-1">
            {stats?.category_breakdown?.map((cat, idx) => (
              <div key={cat.category} className="flex items-center justify-between text-xs">
                <div className="flex items-center space-x-2">
                  <div className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: COLORS[idx % COLORS.length] }} />
                  <span className="text-slate-300 font-medium">{cat.category}</span>
                </div>
                <span className="text-slate-400 font-semibold">${cat.total.toFixed(2)}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Recent Contributions */}
        <div className="bg-slate-900 border border-slate-800 p-6 rounded-2xl flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-white">Recent Payments</h3>
              <button
                onClick={() => navigate('/admin/contributions')}
                className="text-xs font-semibold text-blue-400 hover:text-blue-300 flex items-center"
              >
                View All <ArrowUpRight size={14} />
              </button>
            </div>

            <div className="space-y-3">
              {recentContributions.length === 0 ? (
                <p className="text-xs text-slate-500 py-4">No recent payments recorded</p>
              ) : (
                recentContributions.map((c) => (
                  <div key={c.id} className="p-3 bg-slate-950/50 border border-slate-800/60 rounded-xl flex items-center justify-between">
                    <div>
                      <p className="text-sm font-bold text-white">House #{c.house_number}</p>
                      <p className="text-xs text-slate-400">{c.owner_name || 'Owner'} • {c.payment_mode.toUpperCase()}</p>
                    </div>
                    <div className="text-right">
                      <p className="text-sm font-bold text-emerald-400">+${c.amount.toFixed(2)}</p>
                      <p className="text-[10px] text-slate-500">{new Date(c.payment_date).toLocaleDateString()}</p>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        {/* Recent Paid Expenses */}
        <div className="bg-slate-900 border border-slate-800 p-6 rounded-2xl flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-white">Unsettled Paid Expenses</h3>
              <button
                onClick={() => navigate('/admin/expenses')}
                className="text-xs font-semibold text-blue-400 hover:text-blue-300 flex items-center"
              >
                View All <ArrowUpRight size={14} />
              </button>
            </div>

            <div className="space-y-3">
              {recentExpenses.length === 0 ? (
                <p className="text-xs text-slate-500 py-4">No unsettled paid expenses</p>
              ) : (
                recentExpenses.map((e) => (
                  <div key={e.id} className="p-3 bg-slate-950/50 border border-slate-800/60 rounded-xl flex items-center justify-between">
                    <div>
                      <p className="text-sm font-bold text-white">{e.description}</p>
                      <p className="text-xs text-slate-400">{e.category_name} • {e.paid_to}</p>
                    </div>
                    <div className="text-right">
                      <p className="text-sm font-bold text-amber-400">${e.amount.toFixed(2)}</p>
                      <Badge variant="warning">Paid</Badge>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
