'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  Building2,
  Warehouse,
  MapPin,
  Plus,
  Pencil,
  Lock,
  CheckCircle2,
  AlertCircle,
  ArrowUpRight,
  Phone,
  Search,
  RefreshCw,
  X,
  Star,
} from 'lucide-react';
import { apiClient } from '../../lib/api-client';
import {
  useAuthStore,
  isMerchantOwnerOrSuperAdmin,
  useHasMounted,
} from '../../lib/auth-store';
import { TableSkeleton } from '../../components/TableSkeleton';
import { EmptyState } from '../../components/EmptyState';

interface BranchRecord {
  id: string;
  code: string;
  name: string;
  address?: string | null;
  phone?: string | null;
  isMain: boolean;
  isActive: boolean;
  defaultWarehouseId?: string | null;
  defaultWarehouse?: {
    id: string;
    code: string;
    name: string;
  } | null;
  _count?: {
    posTerminals?: number;
    sales?: number;
  };
}

interface WarehouseRecord {
  id: string;
  code: string;
  name: string;
  address?: string | null;
  phone?: string | null;
  isMain: boolean;
  isActive: boolean;
  _count?: {
    stockBalances?: number;
    inventoryMovements?: number;
  };
}

interface BillingOverviewQuota {
  subscription?: {
    status: string;
    plan?: {
      name: string;
      tier: string;
    } | null;
  } | null;
  quotas?: {
    branches: { current: number; max: number; percentage: number };
    warehouses: { current: number; max: number; percentage: number };
  };
}

export default function LocationsManagementPage() {
  const router = useRouter();
  const mounted = useHasMounted();
  const { user, isAuthenticated } = useAuthStore();
  const isOwner = mounted && isMerchantOwnerOrSuperAdmin(user);

  const [branches, setBranches] = useState<BranchRecord[]>([]);
  const [warehouses, setWarehouses] = useState<WarehouseRecord[]>([]);
  const [billing, setBilling] = useState<BillingOverviewQuota | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<'ALL' | 'BRANCHES' | 'WAREHOUSES'>('ALL');
  const [search, setSearch] = useState('');

  // Store Location (Branch) Modal
  const [isBranchModalOpen, setIsBranchModalOpen] = useState(false);
  const [editingBranch, setEditingBranch] = useState<BranchRecord | null>(null);
  const [branchForm, setBranchForm] = useState({
    code: '',
    name: '',
    address: '',
    phone: '',
    defaultWarehouseId: '',
    isMain: false,
    isActive: true,
  });
  const [branchModalError, setBranchModalError] = useState<string | null>(null);
  const [isSavingBranch, setIsSavingBranch] = useState(false);

  // Warehouse Location Modal
  const [isWarehouseModalOpen, setIsWarehouseModalOpen] = useState(false);
  const [editingWarehouse, setEditingWarehouse] = useState<WarehouseRecord | null>(null);
  const [warehouseForm, setWarehouseForm] = useState({
    code: '',
    name: '',
    address: '',
    phone: '',
    isMain: false,
    isActive: true,
  });
  const [warehouseModalError, setWarehouseModalError] = useState<string | null>(null);
  const [isSavingWarehouse, setIsSavingWarehouse] = useState(false);

  const loadLocations = useCallback(async () => {
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const [branchRes, whRes, billingRes] = await Promise.all([
        apiClient<BranchRecord[] | { items: BranchRecord[] }>('/merchant/branches'),
        apiClient<WarehouseRecord[] | { items: WarehouseRecord[] }>('/merchant/warehouses'),
        apiClient<BillingOverviewQuota>('/merchant/billing/overview').catch(() => null),
      ]);

      const branchList = Array.isArray(branchRes) ? branchRes : branchRes?.items || [];
      const whList = Array.isArray(whRes) ? whRes : whRes?.items || [];

      setBranches(branchList);
      setWarehouses(whList);
      setBilling(billingRes);
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to load store and warehouse locations');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!isAuthenticated) {
      router.push('/login');
      return;
    }
    loadLocations();
  }, [isAuthenticated, router, loadLocations]);

  const branchQuota = billing?.quotas?.branches || {
    current: branches.length,
    max: Math.max(1, branches.length),
    percentage: 100,
  };
  const warehouseQuota = billing?.quotas?.warehouses || {
    current: warehouses.length,
    max: Math.max(1, warehouses.length),
    percentage: 100,
  };

  const planName = billing?.subscription?.plan?.name || 'Current Plan';
  const branchLimitReached = branches.length >= branchQuota.max;
  const warehouseLimitReached = warehouses.length >= warehouseQuota.max;

  const openCreateBranchModal = () => {
    setEditingBranch(null);
    setBranchModalError(null);
    const nextIdx = branches.length + 1;
    setBranchForm({
      code: `BR-${String(nextIdx).padStart(2, '0')}`,
      name: '',
      address: '',
      phone: '',
      defaultWarehouseId: warehouses.find((w) => w.isMain)?.id || warehouses[0]?.id || '',
      isMain: branches.length === 0,
      isActive: true,
    });
    setIsBranchModalOpen(true);
  };

  const openEditBranchModal = (b: BranchRecord) => {
    setEditingBranch(b);
    setBranchModalError(null);
    setBranchForm({
      code: b.code,
      name: b.name,
      address: b.address || '',
      phone: b.phone || '',
      defaultWarehouseId: b.defaultWarehouseId || '',
      isMain: !!b.isMain,
      isActive: b.isActive !== false,
    });
    setIsBranchModalOpen(true);
  };

  const handleSaveBranch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isOwner) return;
    if (!editingBranch && branchForm.code.trim().length < 2) {
      setBranchModalError('Branch code must be at least 2 characters.');
      return;
    }
    if (!branchForm.name.trim()) {
      setBranchModalError('Store name is required.');
      return;
    }
    setIsSavingBranch(true);
    setBranchModalError(null);
    try {
      if (editingBranch) {
        await apiClient(`/merchant/branches/${editingBranch.id}`, {
          method: 'PUT',
          body: JSON.stringify({
            name: branchForm.name.trim(),
            address: branchForm.address.trim(),
            phone: branchForm.phone.trim(),
            defaultWarehouseId: branchForm.defaultWarehouseId || '',
            isMain: branchForm.isMain,
            isActive: branchForm.isActive,
          }),
        });
        setSuccessMsg(`Store location "${branchForm.name.trim()}" updated successfully.`);
      } else {
        await apiClient('/merchant/branches', {
          method: 'POST',
          body: JSON.stringify({
            code: branchForm.code.trim().toUpperCase(),
            name: branchForm.name.trim(),
            address: branchForm.address.trim() || undefined,
            phone: branchForm.phone.trim() || undefined,
            defaultWarehouseId: branchForm.defaultWarehouseId || undefined,
            isMain: branchForm.isMain,
          }),
        });
        setSuccessMsg(`Store location "${branchForm.name.trim()}" created successfully.`);
      }
      setIsBranchModalOpen(false);
      await loadLocations();
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('branchesUpdated'));
      }
    } catch (err: any) {
      setBranchModalError(err.message || 'Failed to save store location');
    } finally {
      setIsSavingBranch(false);
    }
  };

  const openCreateWarehouseModal = () => {
    setEditingWarehouse(null);
    setWarehouseModalError(null);
    const nextIdx = warehouses.length + 1;
    setWarehouseForm({
      code: `WH-${String(nextIdx).padStart(2, '0')}`,
      name: '',
      address: '',
      phone: '',
      isMain: warehouses.length === 0,
      isActive: true,
    });
    setIsWarehouseModalOpen(true);
  };

  const openEditWarehouseModal = (w: WarehouseRecord) => {
    setEditingWarehouse(w);
    setWarehouseModalError(null);
    setWarehouseForm({
      code: w.code,
      name: w.name,
      address: w.address || '',
      phone: w.phone || '',
      isMain: !!w.isMain,
      isActive: w.isActive !== false,
    });
    setIsWarehouseModalOpen(true);
  };

  const handleSaveWarehouse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isOwner) return;
    if (!editingWarehouse && warehouseForm.code.trim().length < 2) {
      setWarehouseModalError('Warehouse code must be at least 2 characters.');
      return;
    }
    if (!warehouseForm.name.trim()) {
      setWarehouseModalError('Warehouse name is required.');
      return;
    }
    setIsSavingWarehouse(true);
    setWarehouseModalError(null);
    try {
      if (editingWarehouse) {
        await apiClient(`/merchant/warehouses/${editingWarehouse.id}`, {
          method: 'PUT',
          body: JSON.stringify({
            name: warehouseForm.name.trim(),
            address: warehouseForm.address.trim(),
            phone: warehouseForm.phone.trim(),
            isMain: warehouseForm.isMain,
            isActive: warehouseForm.isActive,
          }),
        });
        setSuccessMsg(`Warehouse location "${warehouseForm.name.trim()}" updated successfully.`);
      } else {
        await apiClient('/merchant/warehouses', {
          method: 'POST',
          body: JSON.stringify({
            code: warehouseForm.code.trim().toUpperCase(),
            name: warehouseForm.name.trim(),
            address: warehouseForm.address.trim() || undefined,
            phone: warehouseForm.phone.trim() || undefined,
            isMain: warehouseForm.isMain,
          }),
        });
        setSuccessMsg(`Warehouse location "${warehouseForm.name.trim()}" created successfully.`);
      }
      setIsWarehouseModalOpen(false);
      await loadLocations();
    } catch (err: any) {
      setWarehouseModalError(err.message || 'Failed to save warehouse location');
    } finally {
      setIsSavingWarehouse(false);
    }
  };

  const query = search.trim().toLowerCase();
  const filteredBranches = branches.filter(
    (b) =>
      !query ||
      b.name.toLowerCase().includes(query) ||
      b.code.toLowerCase().includes(query) ||
      (b.address || '').toLowerCase().includes(query),
  );
  const filteredWarehouses = warehouses.filter(
    (w) =>
      !query ||
      w.name.toLowerCase().includes(query) ||
      w.code.toLowerCase().includes(query) ||
      (w.address || '').toLowerCase().includes(query),
  );

  return (
    <div className="flex-1 bg-slate-950 p-6 max-w-7xl mx-auto w-full space-y-6 text-slate-100">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 border-b border-slate-800 pb-5">
        <div>
          <div className="flex items-center space-x-2">
            <MapPin className="w-6 h-6 text-emerald-400" />
            <h1 className="text-2xl font-bold text-white tracking-tight">
              Store & Warehouse Locations
            </h1>
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-950 text-emerald-300 border border-emerald-800">
              {planName}
            </span>
          </div>
          <p className="text-slate-400 text-sm mt-1">
            Manage retail store branches and inventory warehouse locations within your subscription limits.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={loadLocations}
            className="px-3 py-2 bg-slate-900 hover:bg-slate-800 border border-slate-800 rounded-xl text-xs font-semibold text-slate-300 flex items-center space-x-1.5 transition"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>

          <Link
            href="/billing"
            className="px-3 py-2 bg-slate-900 hover:bg-slate-800 border border-slate-700 rounded-xl text-xs font-semibold text-teal-300 flex items-center space-x-1.5 transition"
          >
            <span>Plan & Upgrade</span>
            <ArrowUpRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </div>

      {/* Owner Permission Notice */}
      {mounted && !isOwner && (
        <div className="bg-amber-950/60 border border-amber-800/80 text-amber-200 px-4 py-3 rounded-xl flex items-center space-x-3 text-xs">
          <Lock className="w-4 h-4 text-amber-400 shrink-0" />
          <span>
            <strong>View-Only Access:</strong> Only the Merchant Owner or Super Admin can add or edit store branches and warehouse locations.
          </span>
        </div>
      )}

      {errorMsg && (
        <div className="bg-rose-950 border border-rose-800 text-rose-200 px-4 py-3 rounded-xl flex items-center justify-between text-xs">
          <span className="flex items-center space-x-2">
            <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" />
            <span>{errorMsg}</span>
          </span>
          <button onClick={() => setErrorMsg(null)} className="text-rose-400 hover:text-white">
            Dismiss
          </button>
        </div>
      )}

      {successMsg && (
        <div className="bg-emerald-950 border border-emerald-800 text-emerald-200 px-4 py-3 rounded-xl flex items-center justify-between text-xs">
          <span className="flex items-center space-x-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
            <span>{successMsg}</span>
          </span>
          <button onClick={() => setSuccessMsg(null)} className="text-emerald-400 hover:text-white">
            Dismiss
          </button>
        </div>
      )}

      {/* Subscription Quota Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Store Branches Quota Card */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 flex flex-col justify-between space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="flex items-center space-x-2 text-xs font-bold uppercase tracking-wider text-emerald-400">
                <Building2 className="w-4 h-4" />
                <span>Store Locations (Branches)</span>
              </div>
              <div className="mt-2 flex items-baseline space-x-2">
                <span className="text-2xl font-black text-white font-mono">
                  {branches.length}
                </span>
                <span className="text-sm text-slate-400 font-mono">
                  / {branchQuota.max} allowed
                </span>
              </div>
            </div>

            {isOwner && (
              <button
                type="button"
                onClick={openCreateBranchModal}
                disabled={branchLimitReached}
                title={
                  branchLimitReached
                    ? `Store limit (${branchQuota.max}) reached for ${planName}`
                    : 'Add Store Location'
                }
                className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center space-x-1.5 transition ${
                  branchLimitReached
                    ? 'bg-slate-800 text-slate-500 border border-slate-700 cursor-not-allowed'
                    : 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-lg shadow-emerald-900/20'
                }`}
              >
                <Plus className="w-4 h-4" />
                <span>Add Store Location</span>
              </button>
            )}
          </div>

          <div>
            <div className="w-full bg-slate-950 border border-slate-800 h-2.5 rounded-full overflow-hidden">
              <div
                className={`h-full transition-all ${
                  branchLimitReached ? 'bg-amber-500' : 'bg-emerald-500'
                }`}
                style={{
                  width: `${Math.min(100, Math.round((branches.length / Math.max(1, branchQuota.max)) * 100))}%`,
                }}
              />
            </div>
            <div className="flex items-center justify-between text-[11px] text-slate-400 mt-2">
              {branchLimitReached ? (
                <span className="text-amber-300 font-medium">
                  Store limit reached for {planName}.
                </span>
              ) : (
                <span>
                  {Math.max(0, branchQuota.max - branches.length)} store slot(s) remaining
                </span>
              )}
              {branchLimitReached && (
                <Link href="/billing" className="text-emerald-400 hover:text-emerald-300 font-semibold">
                  Upgrade Plan &rarr;
                </Link>
              )}
            </div>
          </div>
        </div>

        {/* Warehouse Quota Card */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 flex flex-col justify-between space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="flex items-center space-x-2 text-xs font-bold uppercase tracking-wider text-teal-400">
                <Warehouse className="w-4 h-4" />
                <span>Warehouse Locations</span>
              </div>
              <div className="mt-2 flex items-baseline space-x-2">
                <span className="text-2xl font-black text-white font-mono">
                  {warehouses.length}
                </span>
                <span className="text-sm text-slate-400 font-mono">
                  / {warehouseQuota.max} allowed
                </span>
              </div>
            </div>

            {isOwner && (
              <button
                type="button"
                onClick={openCreateWarehouseModal}
                disabled={warehouseLimitReached}
                title={
                  warehouseLimitReached
                    ? `Warehouse limit (${warehouseQuota.max}) reached for ${planName}`
                    : 'Add Warehouse Location'
                }
                className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center space-x-1.5 transition ${
                  warehouseLimitReached
                    ? 'bg-slate-800 text-slate-500 border border-slate-700 cursor-not-allowed'
                    : 'bg-teal-600 hover:bg-teal-500 text-white shadow-lg shadow-teal-900/20'
                }`}
              >
                <Plus className="w-4 h-4" />
                <span>Add Warehouse</span>
              </button>
            )}
          </div>

          <div>
            <div className="w-full bg-slate-950 border border-slate-800 h-2.5 rounded-full overflow-hidden">
              <div
                className={`h-full transition-all ${
                  warehouseLimitReached ? 'bg-amber-500' : 'bg-teal-500'
                }`}
                style={{
                  width: `${Math.min(100, Math.round((warehouses.length / Math.max(1, warehouseQuota.max)) * 100))}%`,
                }}
              />
            </div>
            <div className="flex items-center justify-between text-[11px] text-slate-400 mt-2">
              {warehouseLimitReached ? (
                <span className="text-amber-300 font-medium">
                  Warehouse limit reached for {planName}.
                </span>
              ) : (
                <span>
                  {Math.max(0, warehouseQuota.max - warehouses.length)} warehouse slot(s) remaining
                </span>
              )}
              {warehouseLimitReached && (
                <Link href="/billing" className="text-teal-400 hover:text-teal-300 font-semibold">
                  Upgrade Plan &rarr;
                </Link>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Filter & Tabs */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-900 border border-slate-800 p-3 rounded-2xl">
        <div className="flex items-center space-x-1 bg-slate-950 p-1 rounded-xl border border-slate-800">
          {(
            [
              { id: 'ALL', label: `All (${branches.length + warehouses.length})` },
              { id: 'BRANCHES', label: `Store Locations (${branches.length})` },
              { id: 'WAREHOUSES', label: `Warehouses (${warehouses.length})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                activeTab === tab.id
                  ? 'bg-emerald-600 text-white shadow'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, code, or address..."
            className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-9 pr-3 py-1.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
          />
        </div>
      </div>

      {/* Store Locations Section */}
      {(activeTab === 'ALL' || activeTab === 'BRANCHES') && (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
            <div className="flex items-center space-x-2">
              <Building2 className="w-4 h-4 text-emerald-400" />
              <h2 className="text-sm font-bold text-white uppercase tracking-wider">
                Store Locations (Branches)
              </h2>
            </div>
            <span className="text-xs text-slate-400 font-mono">
              {filteredBranches.length} location(s)
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-950 border-b border-slate-800 text-slate-400 uppercase font-semibold">
                <tr>
                  <th className="py-3 px-4">Code</th>
                  <th className="py-3 px-4">Store Name</th>
                  <th className="py-3 px-4">Address & Contact</th>
                  <th className="py-3 px-4">Default Warehouse</th>
                  <th className="py-3 px-4 text-center">Activity</th>
                  <th className="py-3 px-4 text-center">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800 text-slate-200">
                {isLoading ? (
                  <TableSkeleton columns={7} rows={3} theme="dark" />
                ) : filteredBranches.length === 0 ? (
                  <EmptyState
                    colSpan={7}
                    theme="dark"
                    icon={Building2}
                    isSearchActive={!!search}
                    title="No store locations found"
                    description="Add a retail store branch within your subscription plan quota."
                    actionLabel={isOwner && !branchLimitReached ? 'Add Store Location' : undefined}
                    onAction={isOwner && !branchLimitReached ? openCreateBranchModal : undefined}
                  />
                ) : (
                  filteredBranches.map((b) => (
                    <tr key={b.id} className="hover:bg-slate-800/40 transition">
                      <td className="py-3 px-4 font-mono font-bold text-emerald-400">
                        {b.code}
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center space-x-2">
                          <span className="font-semibold text-white">{b.name}</span>
                          {b.isMain && (
                            <span className="inline-flex items-center space-x-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-950 text-emerald-300 border border-emerald-800">
                              <Star className="w-2.5 h-2.5" />
                              <span>Main</span>
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-slate-400">
                        <div className="max-w-xs truncate">{b.address || 'No address set'}</div>
                        {b.phone && (
                          <div className="text-[11px] text-slate-500 flex items-center space-x-1 mt-0.5">
                            <Phone className="w-3 h-3" />
                            <span>{b.phone}</span>
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        {b.defaultWarehouse ? (
                          <span className="px-2 py-1 rounded-lg bg-slate-950 border border-slate-800 text-teal-300 font-mono text-[11px]">
                            {b.defaultWarehouse.name} ({b.defaultWarehouse.code})
                          </span>
                        ) : (
                          <span className="text-slate-500">Unassigned</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-center text-slate-400 font-mono">
                        {b._count?.posTerminals ?? 0} POS &bull; {b._count?.sales ?? 0} Sales
                      </td>
                      <td className="py-3 px-4 text-center">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                            b.isActive !== false
                              ? 'bg-emerald-950 text-emerald-300 border-emerald-800'
                              : 'bg-slate-800 text-slate-400 border-slate-700'
                          }`}
                        >
                          {b.isActive !== false ? 'ACTIVE' : 'INACTIVE'}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right">
                        {isOwner ? (
                          <button
                            type="button"
                            onClick={() => openEditBranchModal(b)}
                            className="px-2.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 rounded-lg text-xs font-medium inline-flex items-center space-x-1 transition"
                          >
                            <Pencil className="w-3 h-3" />
                            <span>Edit</span>
                          </button>
                        ) : (
                          <span className="text-[11px] text-slate-500">Owner Only</span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Warehouse Locations Section */}
      {(activeTab === 'ALL' || activeTab === 'WAREHOUSES') && (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
            <div className="flex items-center space-x-2">
              <Warehouse className="w-4 h-4 text-teal-400" />
              <h2 className="text-sm font-bold text-white uppercase tracking-wider">
                Warehouse Locations
              </h2>
            </div>
            <span className="text-xs text-slate-400 font-mono">
              {filteredWarehouses.length} warehouse(s)
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-950 border-b border-slate-800 text-slate-400 uppercase font-semibold">
                <tr>
                  <th className="py-3 px-4">Code</th>
                  <th className="py-3 px-4">Warehouse Name</th>
                  <th className="py-3 px-4">Address & Contact</th>
                  <th className="py-3 px-4 text-center">Inventory Activity</th>
                  <th className="py-3 px-4 text-center">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800 text-slate-200">
                {isLoading ? (
                  <TableSkeleton columns={6} rows={3} theme="dark" />
                ) : filteredWarehouses.length === 0 ? (
                  <EmptyState
                    colSpan={6}
                    theme="dark"
                    icon={Warehouse}
                    isSearchActive={!!search}
                    title="No warehouse locations found"
                    description="Add an inventory warehouse within your subscription plan quota."
                    actionLabel={isOwner && !warehouseLimitReached ? 'Add Warehouse' : undefined}
                    onAction={isOwner && !warehouseLimitReached ? openCreateWarehouseModal : undefined}
                  />
                ) : (
                  filteredWarehouses.map((w) => (
                    <tr key={w.id} className="hover:bg-slate-800/40 transition">
                      <td className="py-3 px-4 font-mono font-bold text-teal-400">
                        {w.code}
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center space-x-2">
                          <span className="font-semibold text-white">{w.name}</span>
                          {w.isMain && (
                            <span className="inline-flex items-center space-x-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-teal-950 text-teal-300 border border-teal-800">
                              <Star className="w-2.5 h-2.5" />
                              <span>Main Depot</span>
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-slate-400">
                        <div className="max-w-xs truncate">{w.address || 'No address set'}</div>
                        {w.phone && (
                          <div className="text-[11px] text-slate-500 flex items-center space-x-1 mt-0.5">
                            <Phone className="w-3 h-3" />
                            <span>{w.phone}</span>
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 text-center text-slate-400 font-mono">
                        {w._count?.stockBalances ?? 0} SKUs &bull; {w._count?.inventoryMovements ?? 0} Moves
                      </td>
                      <td className="py-3 px-4 text-center">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                            w.isActive !== false
                              ? 'bg-emerald-950 text-emerald-300 border-emerald-800'
                              : 'bg-slate-800 text-slate-400 border-slate-700'
                          }`}
                        >
                          {w.isActive !== false ? 'ACTIVE' : 'INACTIVE'}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right">
                        {isOwner ? (
                          <button
                            type="button"
                            onClick={() => openEditWarehouseModal(w)}
                            className="px-2.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 rounded-lg text-xs font-medium inline-flex items-center space-x-1 transition"
                          >
                            <Pencil className="w-3 h-3" />
                            <span>Edit</span>
                          </button>
                        ) : (
                          <span className="text-[11px] text-slate-500">Owner Only</span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Add / Edit Store Location Modal */}
      {isBranchModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-lg p-6 space-y-5 shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <div className="flex items-center space-x-2">
                <Building2 className="w-5 h-5 text-emerald-400" />
                <h2 className="text-base font-bold text-white">
                  {editingBranch ? `Edit Store Location (${editingBranch.code})` : 'Add Store Location'}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setIsBranchModalOpen(false)}
                className="text-slate-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {!editingBranch && (
              <div className="bg-slate-950 border border-slate-800 px-3.5 py-2.5 rounded-xl text-xs text-slate-300 flex items-center justify-between">
                <span>Subscription Store Quota ({planName})</span>
                <span className="font-mono font-bold text-emerald-400">
                  {branches.length} / {branchQuota.max} used
                </span>
              </div>
            )}

            {branchModalError && (
              <div className="bg-rose-950 border border-rose-800 text-rose-200 px-3.5 py-2.5 rounded-xl text-xs flex items-start space-x-2">
                <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <div>{branchModalError}</div>
                  {branchModalError.toLowerCase().includes('upgrade') && (
                    <Link href="/billing" className="text-emerald-300 underline font-semibold inline-block">
                      Go to Subscription & Billing to upgrade
                    </Link>
                  )}
                </div>
              </div>
            )}

            <form onSubmit={handleSaveBranch} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Branch Code *
                  </label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    disabled={!!editingBranch}
                    value={branchForm.code}
                    onChange={(e) =>
                      setBranchForm({ ...branchForm, code: e.target.value.toUpperCase() })
                    }
                    placeholder="BR-KANDY-01"
                    className={`w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-xs text-white focus:outline-none focus:border-emerald-500 font-mono ${
                      editingBranch ? 'opacity-60 cursor-not-allowed' : ''
                    }`}
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Store Name *
                  </label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    value={branchForm.name}
                    onChange={(e) => setBranchForm({ ...branchForm, name: e.target.value })}
                    placeholder="Kandy City Center Store"
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-xs text-white focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Default Linked Warehouse
                </label>
                <select
                  value={branchForm.defaultWarehouseId}
                  onChange={(e) =>
                    setBranchForm({ ...branchForm, defaultWarehouseId: e.target.value })
                  }
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-xs text-white focus:outline-none focus:border-emerald-500"
                >
                  <option value="">-- No Default Warehouse --</option>
                  {warehouses.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name} ({w.code})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Phone Number
                  </label>
                  <input
                    type="text"
                    value={branchForm.phone}
                    onChange={(e) => setBranchForm({ ...branchForm, phone: e.target.value })}
                    placeholder="0812233445"
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-xs text-white focus:outline-none focus:border-emerald-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Street Address
                  </label>
                  <input
                    type="text"
                    value={branchForm.address}
                    onChange={(e) => setBranchForm({ ...branchForm, address: e.target.value })}
                    placeholder="5 Dalada Veediya, Kandy"
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-xs text-white focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-5 pt-1">
                <label className="flex items-center space-x-2 text-xs text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={branchForm.isMain}
                    onChange={(e) => setBranchForm({ ...branchForm, isMain: e.target.checked })}
                    className="rounded border-slate-700 bg-slate-950 text-emerald-500 focus:ring-emerald-500"
                  />
                  <span>Set as Primary Store Location</span>
                </label>

                {editingBranch && (
                  <label className="flex items-center space-x-2 text-xs text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={branchForm.isActive}
                      onChange={(e) =>
                        setBranchForm({ ...branchForm, isActive: e.target.checked })
                      }
                      className="rounded border-slate-700 bg-slate-950 text-emerald-500 focus:ring-emerald-500"
                    />
                    <span>Active</span>
                  </label>
                )}
              </div>

              <div className="flex justify-end space-x-3 pt-4 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsBranchModalOpen(false)}
                  className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-xs font-semibold transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingBranch}
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white rounded-xl text-xs font-bold transition"
                >
                  {isSavingBranch
                    ? 'Saving...'
                    : editingBranch
                    ? 'Save Store Changes'
                    : 'Create Store Location'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add / Edit Warehouse Location Modal */}
      {isWarehouseModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-lg p-6 space-y-5 shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <div className="flex items-center space-x-2">
                <Warehouse className="w-5 h-5 text-teal-400" />
                <h2 className="text-base font-bold text-white">
                  {editingWarehouse
                    ? `Edit Warehouse Location (${editingWarehouse.code})`
                    : 'Add Warehouse Location'}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setIsWarehouseModalOpen(false)}
                className="text-slate-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {!editingWarehouse && (
              <div className="bg-slate-950 border border-slate-800 px-3.5 py-2.5 rounded-xl text-xs text-slate-300 flex items-center justify-between">
                <span>Subscription Warehouse Quota ({planName})</span>
                <span className="font-mono font-bold text-teal-400">
                  {warehouses.length} / {warehouseQuota.max} used
                </span>
              </div>
            )}

            {warehouseModalError && (
              <div className="bg-rose-950 border border-rose-800 text-rose-200 px-3.5 py-2.5 rounded-xl text-xs flex items-start space-x-2">
                <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <div>{warehouseModalError}</div>
                  {warehouseModalError.toLowerCase().includes('upgrade') && (
                    <Link href="/billing" className="text-teal-300 underline font-semibold inline-block">
                      Go to Subscription & Billing to upgrade
                    </Link>
                  )}
                </div>
              </div>
            )}

            <form onSubmit={handleSaveWarehouse} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Warehouse Code *
                  </label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    disabled={!!editingWarehouse}
                    value={warehouseForm.code}
                    onChange={(e) =>
                      setWarehouseForm({
                        ...warehouseForm,
                        code: e.target.value.toUpperCase(),
                      })
                    }
                    placeholder="WH-KANDY-01"
                    className={`w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-xs text-white focus:outline-none focus:border-teal-500 font-mono ${
                      editingWarehouse ? 'opacity-60 cursor-not-allowed' : ''
                    }`}
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Warehouse Name *
                  </label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    value={warehouseForm.name}
                    onChange={(e) =>
                      setWarehouseForm({ ...warehouseForm, name: e.target.value })
                    }
                    placeholder="Kandy Regional Depot"
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-xs text-white focus:outline-none focus:border-teal-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Phone Number
                  </label>
                  <input
                    type="text"
                    value={warehouseForm.phone}
                    onChange={(e) =>
                      setWarehouseForm({ ...warehouseForm, phone: e.target.value })
                    }
                    placeholder="0812345678"
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-xs text-white focus:outline-none focus:border-teal-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Address
                  </label>
                  <input
                    type="text"
                    value={warehouseForm.address}
                    onChange={(e) =>
                      setWarehouseForm({ ...warehouseForm, address: e.target.value })
                    }
                    placeholder="10 Tennekumbura Industrial Park"
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-xs text-white focus:outline-none focus:border-teal-500"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-5 pt-1">
                <label className="flex items-center space-x-2 text-xs text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={warehouseForm.isMain}
                    onChange={(e) =>
                      setWarehouseForm({ ...warehouseForm, isMain: e.target.checked })
                    }
                    className="rounded border-slate-700 bg-slate-950 text-teal-500 focus:ring-teal-500"
                  />
                  <span>Set as Main Warehouse Depot</span>
                </label>

                {editingWarehouse && (
                  <label className="flex items-center space-x-2 text-xs text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={warehouseForm.isActive}
                      onChange={(e) =>
                        setWarehouseForm({ ...warehouseForm, isActive: e.target.checked })
                      }
                      className="rounded border-slate-700 bg-slate-950 text-teal-500 focus:ring-teal-500"
                    />
                    <span>Active</span>
                  </label>
                )}
              </div>

              <div className="flex justify-end space-x-3 pt-4 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsWarehouseModalOpen(false)}
                  className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-xs font-semibold transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingWarehouse}
                  className="px-4 py-2 bg-teal-600 hover:bg-teal-500 disabled:opacity-50 text-white rounded-xl text-xs font-bold transition"
                >
                  {isSavingWarehouse
                    ? 'Saving...'
                    : editingWarehouse
                    ? 'Save Warehouse Changes'
                    : 'Create Warehouse Location'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
