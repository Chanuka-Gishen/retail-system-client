'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  PackageCheck,
  Plus,
  Search,
  RefreshCw,
  X,
  CheckCircle2,
  AlertCircle,
  Printer,
  Trash2,
  ShieldCheck,
  Gift,
  Package,
  Ban,
} from 'lucide-react';
import { apiClient } from '../../../lib/api-client';
import { useAuthStore } from '../../../lib/auth-store';
import { Pagination } from '../../../components/Pagination';
import { TableSkeleton } from '../../../components/TableSkeleton';
import { EmptyState } from '../../../components/EmptyState';

interface GrnFormLine {
  variantId: string;
  receiveUnitType: 'PIECES' | 'CARTONS';
  cartonsReceived: number;
  piecesPerCarton: number;
  loosePiecesReceived: number;
  orderedQuantity: number;
  quantityReceived: number;
  acceptedQuantity: number;
  damagedQuantity: number;
  rejectedQuantity: number;
  freeQuantity: number;
  unitCost: number;
  discountAmount: number;
  taxAmount: number;
  batchNumber: string;
  serialNumber: string;
  expiryDate: string;
}

export default function GoodsReceivedNotePage() {
  const router = useRouter();
  const { isAuthenticated } = useAuthStore();
  const poPreloadedRef = useRef<string | null>(null);

  const [grns, setGrns] = useState<any[]>([]);
  const [suppliers, setSuppliers] = useState<any[]>([]);
  const [warehouses, setWarehouses] = useState<any[]>([]);
  const [purchaseOrders, setPurchaseOrders] = useState<any[]>([]);
  const [variants, setVariants] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [modalError, setModalError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Filters
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [supplierFilter, setSupplierFilter] = useState('');

  // Pagination State
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(20);
  const [totalPages, setTotalPages] = useState(1);
  const [totalItems, setTotalItems] = useState(0);

  // Modals
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [selectedGRN, setSelectedGRN] = useState<any>(null);

  const buildEmptyLine = (firstVar?: any): GrnFormLine => {
    const pcsPerCtn = Math.max(1, Number(firstVar?.piecesPerCarton || firstVar?.product?.piecesPerCarton || 1));
    return {
      variantId: firstVar?.id || '',
      receiveUnitType: pcsPerCtn > 1 ? 'CARTONS' : 'PIECES',
      cartonsReceived: pcsPerCtn > 1 ? 1 : 0,
      piecesPerCarton: pcsPerCtn,
      loosePiecesReceived: pcsPerCtn > 1 ? 0 : 10,
      orderedQuantity: pcsPerCtn > 1 ? pcsPerCtn : 10,
      quantityReceived: pcsPerCtn > 1 ? pcsPerCtn : 10,
      acceptedQuantity: pcsPerCtn > 1 ? pcsPerCtn : 10,
      damagedQuantity: 0,
      rejectedQuantity: 0,
      freeQuantity: 0,
      unitCost: Number(firstVar?.costPrice || 0),
      discountAmount: 0,
      taxAmount: 0,
      batchNumber: '',
      serialNumber: '',
      expiryDate: '',
    };
  };

  // Form State
  const [newGRN, setNewGRN] = useState<{
    supplierId: string;
    warehouseId: string;
    purchaseOrderId: string;
    deliveryNoteNumber: string;
    supplierInvoiceRef: string;
    vehicleReference: string;
    landedCosts: number;
    remarks: string;
    items: GrnFormLine[];
  }>({
    supplierId: '',
    warehouseId: '',
    purchaseOrderId: '',
    deliveryNoteNumber: '',
    supplierInvoiceRef: '',
    vehicleReference: '',
    landedCosts: 0,
    remarks: '',
    items: [buildEmptyLine()],
  });

  useEffect(() => {
    if (!isAuthenticated) router.push('/login');
  }, [isAuthenticated, router]);

  // Load Data
  const loadData = async () => {
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const q = new URLSearchParams();
      q.append('page', page.toString());
      q.append('limit', limit.toString());
      if (search) q.append('search', search);
      if (statusFilter) q.append('status', statusFilter);
      if (supplierFilter) q.append('supplierId', supplierFilter);

      const [grnRes, supRes, whRes, poRes, varRes] = await Promise.all([
        apiClient<any>(`/purchasing/grn?${q.toString()}`),
        apiClient<any>('/purchasing/suppliers?limit=100'),
        apiClient<any>('/merchant/warehouses').catch(() => []),
        apiClient<any>('/purchasing/orders?limit=100').catch(() => ({ items: [] })),
        apiClient<any>('/catalog/variants?limit=500').catch(() => ({ items: [] })),
      ]);

      const supList = supRes?.items || (Array.isArray(supRes) ? supRes : []);
      const whList = Array.isArray(whRes) ? whRes : whRes?.items || [];
      const varList = varRes?.items || (Array.isArray(varRes) ? varRes : []);
      const poList = poRes?.items || (Array.isArray(poRes) ? poRes : []);

      setGrns(grnRes?.items || []);
      setTotalPages(grnRes?.meta?.totalPages || 1);
      setTotalItems(grnRes?.meta?.total || 0);
      setSuppliers(supList);
      setWarehouses(whList);
      setPurchaseOrders(poList);
      setVariants(varList);

      setNewGRN((prev) => ({
        ...prev,
        supplierId: prev.supplierId || supList[0]?.id || '',
        warehouseId: prev.warehouseId || whList[0]?.id || '',
      }));
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to load GRNs');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (isAuthenticated) loadData();
  }, [isAuthenticated, page, limit, search, statusFilter, supplierFilter]);

  // Check URL query parameters for poId pre-fill once
  useEffect(() => {
    if (typeof window !== 'undefined' && isAuthenticated) {
      const params = new URLSearchParams(window.location.search);
      const poId = params.get('poId');
      if (poId && poPreloadedRef.current !== poId) {
        poPreloadedRef.current = poId;
        handleSelectPOForReceiving(poId);
      }
    }
  }, [isAuthenticated]);

  // When PO is selected in receiving form, auto-fill items including carton & free qty!
  const handleSelectPOForReceiving = async (poId: string) => {
    if (!poId) {
      setNewGRN((prev) => ({ ...prev, purchaseOrderId: '' }));
      return;
    }

    try {
      setModalError(null);
      const po = await apiClient<any>(`/purchasing/orders/${poId}`);
      if (po) {
        const prefilledItems: GrnFormLine[] = (po.items || []).map((pi: any) => {
          const remainingQty = Math.max(0, Number(pi.quantityOrdered) - Number(pi.quantityReceived || 0));
          const pcsPerCtn = Math.max(
            1,
            Number(pi.variant?.piecesPerCarton || pi.variant?.product?.piecesPerCarton || 1),
          );
          const isWholeCartons = pcsPerCtn > 1 && remainingQty >= pcsPerCtn;
          const cartons = isWholeCartons ? Math.floor(remainingQty / pcsPerCtn) : 0;
          const loose = isWholeCartons ? remainingQty % pcsPerCtn : remainingQty;

          return {
            variantId: pi.variantId,
            receiveUnitType: isWholeCartons ? 'CARTONS' : 'PIECES',
            cartonsReceived: cartons,
            piecesPerCarton: pcsPerCtn,
            loosePiecesReceived: loose,
            orderedQuantity: Number(pi.quantityOrdered),
            quantityReceived: remainingQty,
            acceptedQuantity: remainingQty,
            damagedQuantity: 0,
            rejectedQuantity: 0,
            freeQuantity: Number(pi.freeQuantity || 0),
            unitCost: Number(pi.unitCost || 0),
            discountAmount: Number(pi.discountAmount || 0),
            taxAmount: Number(pi.taxAmount || 0),
            batchNumber: '',
            serialNumber: '',
            expiryDate: '',
          };
        });

        setNewGRN((prev) => ({
          ...prev,
          supplierId: po.supplierId,
          warehouseId: po.warehouseId,
          purchaseOrderId: po.id,
          items: prefilledItems.length > 0 ? prefilledItems : prev.items,
        }));
        setIsCreateModalOpen(true);
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to load Purchase Order items');
    }
  };

  const updateLine = (idx: number, field: string, val: any) => {
    const updated = [...newGRN.items];
    const line = { ...updated[idx], [field]: val };

    // Auto-fill unitCost & piecesPerCarton when variant changes
    if (field === 'variantId') {
      const selectedVar = variants.find((v) => v.id === val);
      if (selectedVar) {
        const pcsPerCtn = Math.max(1, Number(selectedVar.piecesPerCarton || selectedVar.product?.piecesPerCarton || 1));
        line.piecesPerCarton = pcsPerCtn;
        line.unitCost = Number(selectedVar.costPrice || 0);
        if (pcsPerCtn > 1) {
          line.receiveUnitType = 'CARTONS';
          line.cartonsReceived = 1;
          line.loosePiecesReceived = 0;
          line.quantityReceived = pcsPerCtn;
          line.acceptedQuantity = Math.max(0, pcsPerCtn - line.damagedQuantity - line.rejectedQuantity);
        } else {
          line.receiveUnitType = 'PIECES';
          line.cartonsReceived = 0;
          line.quantityReceived = line.quantityReceived || 1;
          line.acceptedQuantity = Math.max(0, line.quantityReceived - line.damagedQuantity - line.rejectedQuantity);
        }
      }
    }

    // Switching receiving mode between CARTONS and PIECES
    if (field === 'receiveUnitType') {
      if (val === 'CARTONS') {
        const pcsPerCtn = Math.max(1, Number(line.piecesPerCarton || 1));
        line.cartonsReceived = Math.floor(Number(line.quantityReceived || 0) / pcsPerCtn);
        line.loosePiecesReceived = Number(line.quantityReceived || 0) % pcsPerCtn;
      } else {
        line.cartonsReceived = 0;
        line.loosePiecesReceived = Number(line.quantityReceived || 0);
      }
    }

    // Recompute total received pieces when cartons, pcs/ctn, or loose pieces change
    if (
      line.receiveUnitType === 'CARTONS' &&
      (field === 'cartonsReceived' || field === 'piecesPerCarton' || field === 'loosePiecesReceived')
    ) {
      const cartons = Math.max(0, Number(line.cartonsReceived || 0));
      const pcsPerCtn = Math.max(1, Number(line.piecesPerCarton || 1));
      const loose = Math.max(0, Number(line.loosePiecesReceived || 0));
      const totalPcs = Math.round((cartons * pcsPerCtn + loose) * 1000) / 1000;
      line.quantityReceived = totalPcs;
      line.acceptedQuantity = Math.max(0, totalPcs - Number(line.damagedQuantity || 0) - Number(line.rejectedQuantity || 0));
    }

    // Auto-balance accepted = received - damaged - rejected
    if (field === 'quantityReceived' || field === 'damagedQuantity' || field === 'rejectedQuantity') {
      const recv = Math.max(0, Number(line.quantityReceived || 0));
      const dmg = Math.max(0, Number(line.damagedQuantity || 0));
      const rej = Math.max(0, Number(line.rejectedQuantity || 0));
      if (line.receiveUnitType === 'PIECES' && field === 'quantityReceived') {
        line.loosePiecesReceived = recv;
      }
      line.acceptedQuantity = Math.max(0, recv - dmg - rej);
    }

    updated[idx] = line;
    setNewGRN({ ...newGRN, items: updated });
  };

  const addLine = () => {
    setNewGRN({
      ...newGRN,
      items: [...newGRN.items, buildEmptyLine(variants[0])],
    });
  };

  const removeLine = (idx: number) => {
    if (newGRN.items.length === 1) return;
    setNewGRN({ ...newGRN, items: newGRN.items.filter((_, i) => i !== idx) });
  };

  // Submit GRN (Draft)
  const handleCreateGRN = async (e: React.FormEvent) => {
    e.preventDefault();
    setModalError(null);
    setErrorMsg(null);

    if (!newGRN.supplierId || !newGRN.warehouseId) {
      setModalError('Please select both Supplier and Destination Warehouse.');
      return;
    }

    for (const item of newGRN.items) {
      if (!item.variantId) {
        setModalError('Please select an Item / Variant for all rows.');
        return;
      }
      if (Number(item.quantityReceived || 0) <= 0 && Number(item.freeQuantity || 0) <= 0) {
        setModalError('Each item must have received quantity or free quantity greater than 0.');
        return;
      }
    }

    setIsSubmitting(true);
    try {
      await apiClient('/purchasing/grn', {
        method: 'POST',
        body: JSON.stringify(newGRN),
      });
      setSuccessMsg('Goods Received Note created in DRAFT!');
      setIsCreateModalOpen(false);
      loadData();
    } catch (err: any) {
      setModalError(err.message || 'Failed to create GRN');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Post GRN (Atomic stock in)
  const handlePostGRN = async (id: string) => {
    if (!confirm('Post GRN? This will update warehouse inventory balances (accepted + free pieces) and weighted-average costing.')) {
      return;
    }
    try {
      await apiClient(`/purchasing/grn/${id}/post`, { method: 'POST' });
      setSuccessMsg('GRN posted successfully! Stock levels updated.');
      loadData();
      if (selectedGRN) setSelectedGRN(null);
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to post GRN');
    }
  };

  // Cancel Draft GRN
  const handleCancelGRN = async (id: string) => {
    if (!confirm('Cancel this DRAFT GRN?')) return;
    try {
      await apiClient(`/purchasing/grn/${id}/cancel`, { method: 'POST' });
      setSuccessMsg('Draft GRN cancelled.');
      loadData();
      if (selectedGRN) setSelectedGRN(null);
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to cancel GRN');
    }
  };

  const grnPayableTotal =
    newGRN.items.reduce((sum, l) => {
      const lineTotal = Math.max(0, Number(l.acceptedQuantity || 0) * Number(l.unitCost || 0) - Number(l.discountAmount || 0) + Number(l.taxAmount || 0));
      return sum + lineTotal;
    }, 0) + Number(newGRN.landedCosts || 0);

  return (
    <div className="flex-1 bg-slate-950 p-6 max-w-7xl mx-auto w-full space-y-6 text-slate-100">
      {/* Title & Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white tracking-tight flex items-center gap-2">
            <PackageCheck className="w-7 h-7 text-emerald-400" />
            Goods Received Notes (GRN)
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Receive cartons or loose pieces, record free supplier bonus quantities, inspect damaged items, and post to inventory
          </p>
        </div>

        <button
          onClick={() => {
            setModalError(null);
            setIsCreateModalOpen(true);
          }}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-sm text-white bg-emerald-600 rounded-xl hover:bg-emerald-500 transition font-bold"
        >
          <Plus className="w-4 h-4" />
          Receive Goods (New GRN)
        </button>
      </div>

      {/* Notifications */}
      {errorMsg && (
        <div className="p-4 bg-rose-950 border border-rose-800 rounded-xl text-sm text-rose-300 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-400" />
            <span>{errorMsg}</span>
          </div>
          <button onClick={() => setErrorMsg(null)} className="text-rose-400 hover:text-white">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {successMsg && (
        <div className="p-4 bg-emerald-950 border border-emerald-800 rounded-xl text-sm text-emerald-300 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
            <span>{successMsg}</span>
          </div>
          <button onClick={() => setSuccessMsg(null)} className="text-emerald-400 hover:text-white">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Top Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-slate-900 p-4 rounded-xl border border-slate-800 shadow-sm">
          <div className="text-xs font-semibold uppercase text-slate-400">Total Notes</div>
          <div className="mt-1 text-2xl font-bold text-white">{totalItems}</div>
        </div>
        <div className="bg-slate-900 p-4 rounded-xl border border-slate-800 shadow-sm">
          <div className="text-xs font-semibold uppercase text-emerald-400">Posted GRNs</div>
          <div className="mt-1 text-2xl font-bold text-emerald-400">
            {grns.filter((g) => g.status === 'POSTED').length}
          </div>
        </div>
        <div className="bg-slate-900 p-4 rounded-xl border border-slate-800 shadow-sm">
          <div className="text-xs font-semibold uppercase text-amber-400">Pending Drafts</div>
          <div className="mt-1 text-2xl font-bold text-amber-400">
            {grns.filter((g) => g.status === 'DRAFT').length}
          </div>
        </div>
        <div className="bg-slate-900 p-4 rounded-xl border border-slate-800 shadow-sm">
          <div className="text-xs font-semibold uppercase text-emerald-400">Total Value Received</div>
          <div className="mt-1 text-xl font-bold text-white truncate">
            LKR {grns.reduce((sum, g) => sum + Number(g.totalAmount || 0), 0).toLocaleString()}
          </div>
        </div>
      </div>

      {/* Search and Filters */}
      <div className="bg-slate-900 p-4 rounded-xl border border-slate-800 shadow-sm flex flex-col sm:flex-row gap-3 items-center justify-between">
        <div className="relative flex-1 w-full">
          <Search className="w-4 h-4 absolute left-3 top-3 text-slate-400" />
          <input
            type="text"
            placeholder="Search GRN #, delivery note, supplier, or invoice ref..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            className="w-full pl-9 pr-4 py-2 bg-slate-950 border border-slate-800 rounded-xl text-sm text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
          />
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <select
            value={supplierFilter}
            onChange={(e) => {
              setSupplierFilter(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-sm text-white focus:outline-none focus:border-emerald-500"
          >
            <option value="">All Suppliers</option>
            {suppliers.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-sm text-white focus:outline-none focus:border-emerald-500"
          >
            <option value="">All Statuses</option>
            <option value="DRAFT">Draft</option>
            <option value="POSTED">Posted</option>
            <option value="CANCELLED">Cancelled</option>
          </select>

          <button
            onClick={loadData}
            title="Refresh"
            className="p-2 bg-slate-950 border border-slate-800 rounded-xl hover:bg-slate-800 text-slate-300 hover:text-white transition"
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* GRN Table */}
      <div className="bg-slate-900 rounded-xl border border-slate-800 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm text-slate-300">
            <thead className="bg-slate-950 text-xs font-semibold uppercase text-slate-400 border-b border-slate-800">
              <tr>
                <th className="px-4 py-3.5">GRN Number</th>
                <th className="px-4 py-3.5">Supplier</th>
                <th className="px-4 py-3.5">PO Ref</th>
                <th className="px-4 py-3.5">Delivery Note / Invoice</th>
                <th className="px-4 py-3.5 text-right">Total Payable</th>
                <th className="px-4 py-3.5">Status</th>
                <th className="px-4 py-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {isLoading ? (
                <TableSkeleton columns={7} rows={6} theme="dark" />
              ) : grns.length === 0 ? (
                <EmptyState
                  colSpan={7}
                  theme="dark"
                  icon={PackageCheck}
                  isSearchActive={Boolean(search || statusFilter || supplierFilter)}
                  searchQuery={search}
                  title={search || statusFilter || supplierFilter ? 'No goods receipts match your filters' : 'No Goods Received Notes'}
                  description={
                    search || statusFilter || supplierFilter
                      ? 'No Goods Received Notes match your active filter criteria. Try clearing search filters.'
                      : 'Record physical deliveries from suppliers in cartons or pieces, include free bonus quantities, and post goods to warehouse inventory.'
                  }
                  onResetFilters={() => {
                    setSearch('');
                    setStatusFilter('');
                    setSupplierFilter('');
                    setPage(1);
                  }}
                  actionLabel="Inspect Delivery (New GRN)"
                  onAction={() => setIsCreateModalOpen(true)}
                />
              ) : (
                grns.map((grn) => (
                  <tr key={grn.id} className="hover:bg-slate-850 transition">
                    <td className="px-4 py-3.5 font-bold text-emerald-400">
                      {grn.grnNumber}
                      <div className="text-[10px] text-slate-500 font-normal">
                        {new Date(grn.receivedAt).toLocaleDateString()}
                      </div>
                    </td>
                    <td className="px-4 py-3.5 font-medium text-slate-100">
                      {grn.supplier?.name}
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-300">
                      {grn.purchaseOrder ? (
                        <span className="font-mono bg-slate-800 text-slate-300 border border-slate-700 px-1.5 py-0.5 rounded">
                          {grn.purchaseOrder.poNumber}
                        </span>
                      ) : (
                        <span className="text-slate-500">Direct Receiving</span>
                      )}
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-300">
                      <div>DN: {grn.deliveryNoteNumber || '—'}</div>
                      <div className="text-slate-500">Inv: {grn.supplierInvoiceRef || '—'}</div>
                    </td>
                    <td className="px-4 py-3.5 text-right font-bold text-white">
                      LKR {Number(grn.totalAmount).toLocaleString('en-US', { minimumFractionDigits: 2 })}
                    </td>
                    <td className="px-4 py-3.5">
                      <span
                        className={`inline-flex px-2 py-0.5 rounded-full text-xs font-medium border ${
                          grn.status === 'POSTED'
                            ? 'bg-emerald-950 text-emerald-400 border-emerald-800'
                            : grn.status === 'CANCELLED'
                            ? 'bg-rose-950 text-rose-400 border-rose-800'
                            : 'bg-amber-950 text-amber-400 border-amber-800'
                        }`}
                      >
                        {grn.status}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-right space-x-1.5 whitespace-nowrap">
                      {grn.status === 'DRAFT' && (
                        <>
                          <button
                            onClick={() => handlePostGRN(grn.id)}
                            className="px-2.5 py-1 text-xs font-medium text-emerald-300 bg-emerald-950 hover:bg-emerald-900 border border-emerald-800 rounded-lg transition inline-flex items-center gap-1"
                          >
                            <ShieldCheck className="w-3.5 h-3.5" />
                            Post to Stock
                          </button>
                          <button
                            onClick={() => handleCancelGRN(grn.id)}
                            className="px-2 py-1 text-xs font-medium text-rose-300 bg-rose-950 hover:bg-rose-900 border border-rose-800 rounded-lg transition inline-flex items-center gap-1"
                            title="Cancel Draft GRN"
                          >
                            <Ban className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}
                      <button
                        onClick={async () => {
                          const details = await apiClient(`/purchasing/grn/${grn.id}`);
                          setSelectedGRN(details);
                        }}
                        className="px-2.5 py-1 text-xs text-slate-300 hover:text-white bg-slate-850 hover:bg-slate-800 border border-slate-700 rounded-lg transition"
                      >
                        View Slip
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <Pagination
          currentPage={page}
          totalPages={totalPages}
          totalItems={totalItems}
          limit={limit}
          onPageChange={(p) => setPage(p)}
          onLimitChange={(l) => {
            setLimit(l);
            setPage(1);
          }}
          isLoading={isLoading}
        />
      </div>

      {/* New GRN Modal */}
      {isCreateModalOpen && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-950/90 flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl max-w-6xl w-full p-6 space-y-4 max-h-[92vh] overflow-y-auto text-slate-100">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div>
                <h3 className="text-lg font-bold text-white flex items-center gap-2">
                  <PackageCheck className="w-5 h-5 text-emerald-400" />
                  Goods Receiving Inspection (New GRN)
                </h3>
                <p className="text-[11px] text-slate-400">
                  Receive items in Cartons (automatically unpacked into pieces) or Pieces directly, plus any free supplier bonus units.
                </p>
              </div>
              <button
                onClick={() => setIsCreateModalOpen(false)}
                className="text-slate-400 hover:text-white transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {modalError && (
              <div className="p-3 bg-rose-950 border border-rose-800 rounded-xl text-rose-300 text-xs flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
                  <span>{modalError}</span>
                </div>
                <button onClick={() => setModalError(null)}>
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            <form onSubmit={handleCreateGRN} className="space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-slate-300 font-medium mb-1">Select Supplier *</label>
                  <select
                    required
                    value={newGRN.supplierId}
                    onChange={(e) => setNewGRN({ ...newGRN, supplierId: e.target.value })}
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2 text-sm text-white focus:outline-none focus:border-emerald-500"
                  >
                    <option value="">Select Supplier</option>
                    {suppliers.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({s.code})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-slate-300 font-medium mb-1">Destination Warehouse *</label>
                  <select
                    required
                    value={newGRN.warehouseId}
                    onChange={(e) => setNewGRN({ ...newGRN, warehouseId: e.target.value })}
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2 text-sm text-white focus:outline-none focus:border-emerald-500"
                  >
                    <option value="">Select Warehouse</option>
                    {warehouses.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.name} ({w.code})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-slate-300 font-medium mb-1">Link Purchase Order (Optional)</label>
                  <select
                    value={newGRN.purchaseOrderId}
                    onChange={(e) => handleSelectPOForReceiving(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2 text-sm text-white focus:outline-none focus:border-emerald-500"
                  >
                    <option value="">Direct Receiving (No PO)</option>
                    {purchaseOrders
                      .filter(
                        (p) =>
                          p.status === 'APPROVED' ||
                          p.status === 'ISSUED' ||
                          p.status === 'PARTIALLY_RECEIVED',
                      )
                      .map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.poNumber} - {p.supplier?.name} ({p.status})
                        </option>
                      ))}
                  </select>
                </div>

                <div>
                  <label className="block text-slate-300 font-medium mb-1">Delivery Note #</label>
                  <input
                    type="text"
                    value={newGRN.deliveryNoteNumber}
                    onChange={(e) => setNewGRN({ ...newGRN, deliveryNoteNumber: e.target.value })}
                    placeholder="e.g. DN-19828"
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2 text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
                  />
                </div>

                <div>
                  <label className="block text-slate-300 font-medium mb-1">Supplier Invoice Ref</label>
                  <input
                    type="text"
                    value={newGRN.supplierInvoiceRef}
                    onChange={(e) => setNewGRN({ ...newGRN, supplierInvoiceRef: e.target.value })}
                    placeholder="e.g. INV-99011"
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2 text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
                  />
                </div>

                <div>
                  <label className="block text-slate-300 font-medium mb-1">Landed Costs / Freight (LKR)</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={newGRN.landedCosts}
                    onChange={(e) => setNewGRN({ ...newGRN, landedCosts: Number(e.target.value) })}
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2 text-white focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              {/* Items Grid */}
              <div className="border border-slate-800 rounded-xl p-4 bg-slate-950 space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold uppercase text-slate-300">
                    Received Items Inspection (Cartons / Pieces + Free Quantity)
                  </h4>
                  <button
                    type="button"
                    onClick={addLine}
                    className="text-xs text-emerald-400 hover:text-emerald-300 font-bold"
                  >
                    + Add Item Line
                  </button>
                </div>

                <div className="space-y-3">
                  {newGRN.items.map((line, idx) => {
                    const totalStockIn = Number(line.acceptedQuantity || 0) + Number(line.freeQuantity || 0);
                    const linePayable = Math.max(
                      0,
                      Number(line.acceptedQuantity || 0) * Number(line.unitCost || 0) -
                        Number(line.discountAmount || 0) +
                        Number(line.taxAmount || 0),
                    );

                    return (
                      <div
                        key={idx}
                        className="bg-slate-900 border border-slate-800 rounded-xl p-3 space-y-3"
                      >
                        {/* Top Row: Item + Mode + Batch + Delete */}
                        <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-end">
                          <div className="md:col-span-5">
                            <label className="block text-[10px] font-semibold uppercase text-slate-400 mb-1">
                              Item / Variant *
                            </label>
                            <select
                              required
                              value={line.variantId}
                              onChange={(e) => updateLine(idx, 'variantId', e.target.value)}
                              className="w-full bg-slate-950 border border-slate-800 text-white rounded-lg p-2 focus:outline-none focus:border-emerald-500"
                            >
                              <option value="">Select Item / Variant</option>
                              {variants.map((v) => (
                                <option key={v.id} value={v.id}>
                                  {v.productName || v.variantName} ({v.sku}) — {v.piecesPerCarton || 1} pcs/ctn
                                </option>
                              ))}
                            </select>
                          </div>

                          <div className="md:col-span-3">
                            <label className="block text-[10px] font-semibold uppercase text-slate-400 mb-1">
                              Receiving Mode
                            </label>
                            <div className="grid grid-cols-2 bg-slate-950 border border-slate-800 rounded-lg p-0.5">
                              <button
                                type="button"
                                onClick={() => updateLine(idx, 'receiveUnitType', 'CARTONS')}
                                className={`py-1.5 rounded-md text-[11px] font-bold flex items-center justify-center gap-1 transition ${
                                  line.receiveUnitType === 'CARTONS'
                                    ? 'bg-indigo-600 text-white'
                                    : 'text-slate-400 hover:text-white'
                                }`}
                              >
                                <Package className="w-3 h-3" />
                                Cartons
                              </button>
                              <button
                                type="button"
                                onClick={() => updateLine(idx, 'receiveUnitType', 'PIECES')}
                                className={`py-1.5 rounded-md text-[11px] font-bold transition ${
                                  line.receiveUnitType === 'PIECES'
                                    ? 'bg-emerald-600 text-white'
                                    : 'text-slate-400 hover:text-white'
                                }`}
                              >
                                Pieces Only
                              </button>
                            </div>
                          </div>

                          <div className="md:col-span-3">
                            <label className="block text-[10px] font-semibold uppercase text-slate-400 mb-1">
                              Batch # (Optional)
                            </label>
                            <input
                              type="text"
                              value={line.batchNumber}
                              onChange={(e) => updateLine(idx, 'batchNumber', e.target.value)}
                              placeholder="BATCH-001"
                              className="w-full bg-slate-950 border border-slate-800 text-white rounded-lg p-2 uppercase font-mono focus:outline-none focus:border-emerald-500"
                            />
                          </div>

                          <div className="md:col-span-1 flex justify-end">
                            <button
                              type="button"
                              onClick={() => removeLine(idx)}
                              className="p-2 text-rose-400 hover:text-rose-300 bg-slate-950 border border-slate-800 rounded-lg transition"
                              title="Remove item line"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>

                        {/* Bottom Row: Quantities (Cartons/Pieces) + Free + Damaged + Accepted + Cost */}
                        <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-8 gap-2.5 items-end">
                          {line.receiveUnitType === 'CARTONS' ? (
                            <>
                              <div>
                                <label className="block text-[10px] font-semibold text-indigo-300 mb-1">
                                  Cartons
                                </label>
                                <input
                                  type="number"
                                  min="0"
                                  step="0.001"
                                  value={line.cartonsReceived}
                                  onChange={(e) =>
                                    updateLine(idx, 'cartonsReceived', Number(e.target.value))
                                  }
                                  className="w-full bg-slate-950 border border-indigo-700 text-white rounded-lg p-1.5 text-center font-bold focus:outline-none focus:border-indigo-400"
                                />
                              </div>
                              <div>
                                <label className="block text-[10px] font-semibold text-indigo-300 mb-1">
                                  Pcs / Carton
                                </label>
                                <input
                                  type="number"
                                  min="1"
                                  step="1"
                                  value={line.piecesPerCarton}
                                  onChange={(e) =>
                                    updateLine(idx, 'piecesPerCarton', Math.max(1, Number(e.target.value)))
                                  }
                                  className="w-full bg-slate-950 border border-indigo-700 text-white rounded-lg p-1.5 text-center font-bold focus:outline-none focus:border-indigo-400"
                                />
                              </div>
                              <div>
                                <label className="block text-[10px] font-semibold text-slate-400 mb-1">
                                  + Loose Pcs
                                </label>
                                <input
                                  type="number"
                                  min="0"
                                  step="0.001"
                                  value={line.loosePiecesReceived}
                                  onChange={(e) =>
                                    updateLine(idx, 'loosePiecesReceived', Number(e.target.value))
                                  }
                                  className="w-full bg-slate-950 border border-slate-700 text-white rounded-lg p-1.5 text-center focus:outline-none focus:border-emerald-500"
                                />
                              </div>
                              <div>
                                <label className="block text-[10px] font-semibold text-slate-400 mb-1">
                                  Total Paid Pcs
                                </label>
                                <div className="w-full bg-slate-950/60 border border-slate-800 text-slate-200 rounded-lg p-1.5 text-center font-mono font-bold">
                                  {Number(line.quantityReceived)}
                                </div>
                              </div>
                            </>
                          ) : (
                            <>
                              <div>
                                <label className="block text-[10px] font-semibold text-slate-400 mb-1">
                                  Ordered (Pcs)
                                </label>
                                <input
                                  type="number"
                                  min="0"
                                  value={line.orderedQuantity}
                                  onChange={(e) =>
                                    updateLine(idx, 'orderedQuantity', Number(e.target.value))
                                  }
                                  className="w-full bg-slate-950 border border-slate-800 text-slate-300 rounded-lg p-1.5 text-center focus:outline-none focus:border-emerald-500"
                                />
                              </div>
                              <div className="md:col-span-3">
                                <label className="block text-[10px] font-semibold text-emerald-300 mb-1">
                                  Delivered Paid Qty (Pieces) *
                                </label>
                                <input
                                  type="number"
                                  min="0"
                                  step="0.001"
                                  value={line.quantityReceived}
                                  onChange={(e) =>
                                    updateLine(idx, 'quantityReceived', Number(e.target.value))
                                  }
                                  className="w-full bg-slate-950 border border-slate-700 text-white rounded-lg p-1.5 text-center font-bold focus:outline-none focus:border-emerald-500"
                                />
                              </div>
                            </>
                          )}

                          <div>
                            <label className="block text-[10px] font-semibold text-amber-400 mb-1">
                              Damaged (Pcs)
                            </label>
                            <input
                              type="number"
                              min="0"
                              step="0.001"
                              value={line.damagedQuantity}
                              onChange={(e) =>
                                updateLine(idx, 'damagedQuantity', Number(e.target.value))
                              }
                              className="w-full border border-amber-700 bg-amber-950/50 text-amber-300 rounded-lg p-1.5 text-center focus:outline-none focus:border-amber-500"
                            />
                          </div>

                          <div>
                            <label className="block text-[10px] font-semibold text-cyan-300 mb-1 flex items-center gap-1">
                              <Gift className="w-3 h-3 text-cyan-400" />
                              Free Qty (Pcs)
                            </label>
                            <input
                              type="number"
                              min="0"
                              step="0.001"
                              value={line.freeQuantity}
                              onChange={(e) =>
                                updateLine(idx, 'freeQuantity', Number(e.target.value))
                              }
                              placeholder="0"
                              className="w-full border border-cyan-700 bg-cyan-950/40 text-cyan-300 rounded-lg p-1.5 text-center font-bold focus:outline-none focus:border-cyan-400"
                            />
                          </div>

                          <div>
                            <label className="block text-[10px] font-semibold text-slate-300 mb-1">
                              Unit Cost / Pc (LKR)
                            </label>
                            <input
                              type="number"
                              min="0"
                              step="0.01"
                              value={line.unitCost}
                              onChange={(e) =>
                                updateLine(idx, 'unitCost', Number(e.target.value))
                              }
                              className="w-full bg-slate-950 border border-slate-700 text-white rounded-lg p-1.5 text-right font-mono focus:outline-none focus:border-emerald-500"
                            />
                          </div>

                          <div className="bg-slate-950 border border-slate-800 rounded-lg p-1.5 text-right">
                            <div className="text-[10px] text-emerald-400 font-bold">
                              Stock In: {totalStockIn} pcs
                            </div>
                            <div className="text-[11px] font-bold text-white">
                              LKR {linePayable.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-slate-800">
                <div className="text-xs text-slate-400">
                  Estimated Payable Total:{' '}
                  <span className="text-base font-black text-emerald-400 ml-1">
                    LKR {grnPayableTotal.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                  </span>
                  <span className="ml-2 text-[11px] text-slate-500">(Free bonus units add to stock at LKR 0.00)</span>
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setIsCreateModalOpen(false)}
                    className="px-4 py-2 border border-slate-700 rounded-lg text-slate-300 hover:bg-slate-800 transition"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white rounded-lg font-medium transition shadow-sm shadow-emerald-600/20"
                  >
                    {isSubmitting ? 'Saving...' : 'Save Draft GRN'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Printable GRN Slip Modal */}
      {selectedGRN && (
        <div className="fixed inset-0 z-50 bg-slate-950/90 flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl max-w-4xl w-full p-6 space-y-4 max-h-[90vh] overflow-y-auto text-slate-100">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div>
                <div className="text-xs font-mono font-bold text-emerald-400">{selectedGRN.grnNumber}</div>
                <h3 className="text-lg font-bold text-white">Goods Received Inspection Slip</h3>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => window.print()}
                  className="px-3 py-1.5 text-xs border border-slate-700 rounded-lg text-slate-300 flex items-center gap-1 hover:bg-slate-800 hover:text-white transition"
                >
                  <Printer className="w-3.5 h-3.5" /> Print
                </button>
                <button onClick={() => setSelectedGRN(null)} className="text-slate-400 hover:text-white transition">
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3 text-xs bg-slate-950 border border-slate-800 p-3 rounded-lg">
              <div>
                <span className="text-slate-400">Supplier:</span>
                <p className="font-semibold text-slate-200">{selectedGRN.supplier?.name}</p>
              </div>
              <div>
                <span className="text-slate-400">Warehouse:</span>
                <p className="font-semibold text-slate-200">{selectedGRN.warehouse?.name}</p>
              </div>
              <div>
                <span className="text-slate-400">Received Date:</span>
                <p className="font-semibold text-slate-200">
                  {new Date(selectedGRN.receivedAt).toLocaleDateString()}
                </p>
              </div>
            </div>

            <div className="border border-slate-800 rounded-lg overflow-hidden bg-slate-950">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-950 border-b border-slate-800 text-slate-400">
                  <tr>
                    <th className="p-2.5">Item Variant</th>
                    <th className="p-2.5">Packaging / Batch</th>
                    <th className="p-2.5 text-center">Delivered</th>
                    <th className="p-2.5 text-center text-emerald-400">Accepted</th>
                    <th className="p-2.5 text-center text-cyan-400">Free</th>
                    <th className="p-2.5 text-center text-amber-400">Damaged</th>
                    <th className="p-2.5 text-right">Unit Cost</th>
                    <th className="p-2.5 text-right">Line Payable</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800 text-slate-300">
                  {selectedGRN.items?.map((item: any) => (
                    <tr key={item.id} className="hover:bg-slate-800 transition">
                      <td className="p-2.5 font-medium text-slate-100">
                        {item.variant?.product?.name} ({item.variant?.sku})
                      </td>
                      <td className="p-2.5 font-mono text-[10px] text-slate-400">
                        {item.receiveUnitType === 'CARTONS' ? (
                          <div className="text-indigo-300">
                            {Number(item.cartonsReceived)} ctn × {item.piecesPerCarton} pcs
                            {Number(item.loosePiecesReceived) > 0
                              ? ` + ${Number(item.loosePiecesReceived)} pcs`
                              : ''}
                          </div>
                        ) : (
                          <div>Pieces Only</div>
                        )}
                        {item.batchNumber && <div>Batch: {item.batchNumber}</div>}
                      </td>
                      <td className="p-2.5 text-center">{Number(item.quantityReceived)} pcs</td>
                      <td className="p-2.5 text-center font-bold text-emerald-400">
                        {Number(item.acceptedQuantity)} pcs
                      </td>
                      <td className="p-2.5 text-center font-bold text-cyan-400">
                        +{Number(item.freeQuantity || 0)} pcs
                      </td>
                      <td className="p-2.5 text-center font-bold text-amber-400">
                        {Number(item.damagedQuantity)}
                      </td>
                      <td className="p-2.5 text-right">LKR {Number(item.unitCost).toLocaleString()}</td>
                      <td className="p-2.5 text-right font-bold text-white">
                        LKR {Number(item.lineTotal).toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex justify-between items-center pt-3 border-t border-slate-800 text-xs">
              <div className="text-slate-400">
                Status: <span className="font-bold text-emerald-400">{selectedGRN.status}</span>
              </div>
              <div className="text-base font-bold text-white">
                Grand Total Payable: LKR {Number(selectedGRN.totalAmount).toLocaleString()}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
