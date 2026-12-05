'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  FileMinus,
  Search,
  RefreshCw,
  Plus,
  X,
  AlertCircle,
  CheckCircle2,
  Eye,
  ArrowRightLeft,
  Ban,
  Download,
  Printer,
  Trash2,
  PackageCheck,
} from 'lucide-react';
import { apiClient } from '../../lib/api-client';
import { useAuthStore, useHasMounted } from '../../lib/auth-store';
import { PeriodFilterBar, PeriodPreset } from '../../components/PeriodFilterBar';
import { QuotationCustomerPicker, SelectedQuoteCustomer } from '../../components/QuotationCustomerPicker';
import { Pagination } from '../../components/Pagination';
import { TableSkeleton } from '../../components/TableSkeleton';
import { EmptyState } from '../../components/EmptyState';

interface CreditNoteLineDraft {
  variantId?: string;
  sku?: string;
  description: string;
  imeiNumber: string;
  serialNumber: string;
  quantity: string;
  unitPrice: string;
  restockToInventory: boolean;
}

export default function CreditNotesPage() {
  const router = useRouter();
  const hasMounted = useHasMounted();
  const { isAuthenticated } = useAuthStore();

  const [items, setItems] = useState<any[]>([]);
  const [summary, setSummary] = useState<{
    totalCount: number;
    totalIssued: number;
    totalApplied: number;
    totalRemaining: number;
  } | null>(null);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(20);
  const [totalPages, setTotalPages] = useState(1);
  const [totalItems, setTotalItems] = useState(0);

  const [period, setPeriod] = useState<PeriodPreset>('ALL');
  const [statusFilter, setStatusFilter] = useState('');
  const [search, setSearch] = useState('');

  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Reference lists for Create modal
  const [branches, setBranches] = useState<Array<{ id: string; name: string; code: string }>>([]);
  const [warehouses, setWarehouses] = useState<Array<{ id: string; name: string; code: string; branchId: string }>>([]);

  // Create Modal state
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [cnBranchId, setCnBranchId] = useState('');
  const [cnWarehouseId, setCnWarehouseId] = useState('');
  const [cnCustomer, setCnCustomer] = useState<SelectedQuoteCustomer | null>(null);
  const [cnSourceType, setCnSourceType] = useState('SALES_ADJUSTMENT');
  const [cnReason, setCnReason] = useState('');
  const [cnTaxAmount, setCnTaxAmount] = useState('0');
  const [cnExpiresAt, setCnExpiresAt] = useState('');
  const [cnApplyToSaleId, setCnApplyToSaleId] = useState('');
  const [customerPartialInvoices, setCustomerPartialInvoices] = useState<any[]>([]);
  const [catalogQuery, setCatalogQuery] = useState('');
  const [catalogVariants, setCatalogVariants] = useState<any[]>([]);
  const [cnLines, setCnLines] = useState<CreditNoteLineDraft[]>([
    {
      description: '',
      imeiNumber: '',
      serialNumber: '',
      quantity: '1',
      unitPrice: '0',
      restockToInventory: false,
    },
  ]);
  const [createError, setCreateError] = useState<string | null>(null);
  const [isSubmittingCreate, setIsSubmittingCreate] = useState(false);

  // Apply Credit Note Modal state
  const [applyTargetCn, setApplyTargetCn] = useState<any | null>(null);
  const [eligibleInvoices, setEligibleInvoices] = useState<any[]>([]);
  const [selectedSaleId, setSelectedSaleId] = useState('');
  const [applyAmount, setApplyAmount] = useState('');
  const [applyError, setApplyError] = useState<string | null>(null);
  const [isSubmittingApply, setIsSubmittingApply] = useState(false);

  // View / Print Credit Note Modal
  const [viewCreditNote, setViewCreditNote] = useState<any | null>(null);

  useEffect(() => {
    if (!isAuthenticated) {
      router.push('/login');
    }
  }, [isAuthenticated, router]);

  const fetchCreditNotes = async () => {
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const params = new URLSearchParams();
      params.set('page', String(page));
      params.set('limit', String(limit));
      if (statusFilter) params.set('status', statusFilter);
      if (period !== 'ALL' && period !== 'CUSTOM') params.set('period', period);
      if (search.trim()) params.set('search', search.trim());

      const res = await apiClient<any>(`/sales/credit-notes?${params.toString()}`);
      setItems(res?.items || []);
      setSummary(res?.summary || null);
      setTotalPages(res?.meta?.totalPages || 1);
      setTotalItems(res?.meta?.total || 0);
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to load credit notes.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    setPage(1);
  }, [statusFilter, period, search]);

  useEffect(() => {
    if (isAuthenticated) {
      fetchCreditNotes();
    }
  }, [isAuthenticated, page, limit, statusFilter, period, search]);

  const loadCreateRefs = async (q = '') => {
    try {
      const [brRes, whRes, catRes] = await Promise.all([
        branches.length === 0 ? apiClient<any>('/merchant/branches') : Promise.resolve(null),
        warehouses.length === 0 ? apiClient<any>('/merchant/warehouses') : Promise.resolve(null),
        apiClient<any>(`/catalog/products?page=1&limit=18${q ? `&search=${encodeURIComponent(q)}` : ''}`),
      ]);
      if (brRes) {
        const list = Array.isArray(brRes) ? brRes : brRes?.items || [];
        setBranches(list);
        if (!cnBranchId && list[0]?.id) {
          setCnBranchId(list[0].id);
        }
      }
      if (whRes) {
        const wList = Array.isArray(whRes) ? whRes : whRes?.items || [];
        setWarehouses(wList);
      }
      const pList = catRes?.items || (Array.isArray(catRes) ? catRes : []);
      const flat: any[] = [];
      for (const p of pList) {
        for (const v of p.variants || []) {
          flat.push({
            variantId: v.id,
            sku: v.sku,
            name: v.variantName && v.variantName !== p.name ? `${p.name} - ${v.variantName}` : p.name,
            sellingPrice: Number(v.sellingPrice || 0),
            imeiNumber: v.imeiNumber || '',
            serialNumber: v.serialNumber || '',
          });
        }
      }
      setCatalogVariants(flat);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    if (!isCreateOpen) return;
    const t = setTimeout(() => loadCreateRefs(catalogQuery.trim()), 250);
    return () => clearTimeout(t);
  }, [isCreateOpen, catalogQuery]);

  useEffect(() => {
    if (!isCreateOpen || !cnCustomer?.id) {
      setCustomerPartialInvoices([]);
      setCnApplyToSaleId('');
      return;
    }
    apiClient<any>(`/pos/sales?customerId=${cnCustomer.id}&status=PARTIALLY_PAID&limit=20`)
      .then((res) => setCustomerPartialInvoices(res?.items || []))
      .catch(() => setCustomerPartialInvoices([]));
  }, [isCreateOpen, cnCustomer?.id]);

  const handleOpenCreate = () => {
    setCnCustomer(null);
    setCnSourceType('SALES_ADJUSTMENT');
    setCnReason('');
    setCnTaxAmount('0');
    setCnExpiresAt('');
    setCnApplyToSaleId('');
    setCatalogQuery('');
    setCnLines([
      {
        description: '',
        imeiNumber: '',
        serialNumber: '',
        quantity: '1',
        unitPrice: '0',
        restockToInventory: false,
      },
    ]);
    setCreateError(null);
    setIsCreateOpen(true);
    loadCreateRefs('');
  };

  const handlePickVariantIntoLine = (v: any) => {
    setCnLines((prev) => {
      const emptyIdx = prev.findIndex((l) => !l.description.trim() && !l.variantId);
      const nextLine: CreditNoteLineDraft = {
        variantId: v.variantId,
        sku: v.sku,
        description: v.name,
        imeiNumber: v.imeiNumber || '',
        serialNumber: v.serialNumber || '',
        quantity: '1',
        unitPrice: String(v.sellingPrice || 0),
        restockToInventory: true,
      };
      if (emptyIdx >= 0) {
        return prev.map((l, idx) => (idx === emptyIdx ? nextLine : l));
      }
      return [...prev, nextLine];
    });
  };

  const cnTotals = useMemo(() => {
    const subtotal = cnLines.reduce(
      (sum, l) => sum + Math.max(0, Number(l.quantity || 0)) * Math.max(0, Number(l.unitPrice || 0)),
      0,
    );
    const tax = Math.max(0, Number(cnTaxAmount || 0));
    return { subtotal, tax, total: subtotal + tax };
  }, [cnLines, cnTaxAmount]);

  const handleSubmitCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cnBranchId) {
      setCreateError('Please select a branch.');
      return;
    }
    const validLines = cnLines.filter((l) => l.description.trim() && Number(l.quantity) > 0);
    if (validLines.length === 0) {
      setCreateError('Add at least one credit note line item with a description.');
      return;
    }
    if (cnTotals.total <= 0) {
      setCreateError('Total credit note amount must be greater than zero.');
      return;
    }

    setIsSubmittingCreate(true);
    setCreateError(null);
    try {
      const created = await apiClient<any>('/sales/credit-notes', {
        method: 'POST',
        body: {
          branchId: cnBranchId,
          warehouseId: cnWarehouseId || undefined,
          customerId: cnCustomer?.id || undefined,
          applyToSaleId: cnApplyToSaleId || undefined,
          sourceType: cnSourceType,
          reason: cnReason.trim() || undefined,
          taxAmount: cnTotals.tax,
          expiresAt: cnExpiresAt ? new Date(cnExpiresAt).toISOString() : undefined,
          items: validLines.map((l) => ({
            variantId: l.variantId || undefined,
            description: l.description.trim(),
            imeiNumber: l.imeiNumber.trim() || undefined,
            serialNumber: l.serialNumber.trim() || undefined,
            quantity: Number(l.quantity),
            unitPrice: Number(l.unitPrice),
            restockToInventory: Boolean(l.variantId && l.restockToInventory),
          })),
        },
      });
      setIsCreateOpen(false);
      setSuccessMsg(`Credit Note ${created.creditNoteNumber} issued for LKR ${Number(created.totalAmount).toFixed(2)}.`);
      await fetchCreditNotes();
    } catch (err: any) {
      setCreateError(err.message || 'Failed to issue credit note.');
    } finally {
      setIsSubmittingCreate(false);
    }
  };

  const handleOpenApplyModal = async (cn: any) => {
    setApplyTargetCn(cn);
    setSelectedSaleId('');
    setApplyAmount(String(Number(cn.remainingAmount || 0)));
    setApplyError(null);
    try {
      const qs = new URLSearchParams({ status: 'PARTIALLY_PAID', limit: '30' });
      if (cn.customerId) qs.set('customerId', cn.customerId);
      const res = await apiClient<any>(`/pos/sales?${qs.toString()}`);
      setEligibleInvoices(res?.items || []);
    } catch {
      setEligibleInvoices([]);
    }
  };

  const handleSubmitApply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!applyTargetCn || !selectedSaleId) {
      setApplyError('Please select a partially paid invoice.');
      return;
    }
    setIsSubmittingApply(true);
    setApplyError(null);
    try {
      const updated = await apiClient<any>(`/sales/credit-notes/${applyTargetCn.id}/apply`, {
        method: 'POST',
        body: {
          saleId: selectedSaleId,
          amount: Number(applyAmount) > 0 ? Number(applyAmount) : undefined,
        },
      });
      setApplyTargetCn(null);
      setSuccessMsg(
        `Applied Credit Note ${updated.creditNoteNumber}. Remaining balance: LKR ${Number(updated.remainingAmount).toFixed(2)}.`,
      );
      await fetchCreditNotes();
    } catch (err: any) {
      setApplyError(err.message || 'Failed to apply credit note.');
    } finally {
      setIsSubmittingApply(false);
    }
  };

  const handleVoidCreditNote = async (cn: any) => {
    if (!confirm(`Void Credit Note ${cn.creditNoteNumber}? Only unused credit notes can be voided.`)) {
      return;
    }
    try {
      await apiClient(`/sales/credit-notes/${cn.id}/void`, { method: 'POST', body: {} });
      setSuccessMsg(`Credit Note ${cn.creditNoteNumber} voided.`);
      await fetchCreditNotes();
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to void credit note.');
    }
  };

  const handleDownloadHtml = (cn: any) => {
    const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${cn.creditNoteNumber}</title>
<style>body{font-family:Arial,sans-serif;max-width:720px;margin:28px auto;color:#0f172a}
.hdr{display:flex;justify-content:space-between;border-bottom:2px solid #0f172a;padding-bottom:12px}
table{width:100%;border-collapse:collapse;margin-top:16px}th,td{border-bottom:1px solid #cbd5e1;padding:8px;text-align:left;font-size:12px}
th{background:#f1f5f9}.right{text-align:right}</style></head>
<body><div class="hdr"><div><h2>CREDIT NOTE</h2><div>${cn.branch?.name || ''}</div></div>
<div style="text-align:right"><strong>${cn.creditNoteNumber}</strong><div>Date: ${new Date(cn.issuedAt || cn.createdAt).toLocaleDateString()}</div><div>Status: ${cn.status}</div></div></div>
<p><strong>Customer:</strong> ${cn.customer?.name || 'Walk-in / General'} ${cn.customer?.phone ? `(${cn.customer.phone})` : ''}<br/>
<strong>Source:</strong> ${cn.sourceType}<br/><strong>Reason:</strong> ${cn.reason || '-'}</p>
<table><thead><tr><th>Description</th><th>IMEI / Serial</th><th class="right">Qty</th><th class="right">Unit Price</th><th class="right">Line Total</th></tr></thead>
<tbody>${(cn.items || []).map((it: any) => `<tr><td>${it.description}</td><td>${[it.imeiNumber && `IMEI:${it.imeiNumber}`, it.serialNumber && `SN:${it.serialNumber}`].filter(Boolean).join(' ') || '-'}</td><td class="right">${Number(it.quantity)}</td><td class="right">${Number(it.unitPrice).toFixed(2)}</td><td class="right">${Number(it.lineTotal).toFixed(2)}</td></tr>`).join('')}</tbody></table>
<div style="margin-top:16px;text-align:right"><div><strong>Total Credit: LKR ${Number(cn.totalAmount).toFixed(2)}</strong></div><div>Applied: LKR ${Number(cn.appliedAmount).toFixed(2)}</div><div><strong>Remaining Credit: LKR ${Number(cn.remainingAmount).toFixed(2)}</strong></div></div></body></html>`;
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${cn.creditNoteNumber}.html`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  if (!hasMounted) {
    return null;
  }

  return (
    <div className="flex-1 bg-slate-950 p-6 max-w-7xl mx-auto w-full space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white tracking-tight flex items-center space-x-2">
            <FileMinus className="w-6 h-6 text-sky-400" />
            <span>Sales Credit Notes</span>
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Issue standalone or invoice-linked customer credit notes, restock returned goods, and apply balances to invoices
          </p>
        </div>

        <div className="flex items-center space-x-2.5">
          <button
            onClick={handleOpenCreate}
            className="px-4 py-2.5 bg-sky-600 hover:bg-sky-500 text-white font-bold rounded-xl text-xs flex items-center space-x-2 transition"
          >
            <Plus className="w-4 h-4" />
            <span>Issue Credit Note</span>
          </button>
          <button
            onClick={() => fetchCreditNotes()}
            disabled={isLoading}
            className="p-2.5 bg-slate-900 hover:bg-slate-800 text-slate-300 border border-slate-800 rounded-xl transition"
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="p-3.5 bg-rose-950 border border-rose-800 rounded-xl text-rose-300 text-xs flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
          <button onClick={() => setErrorMsg(null)}>
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {successMsg && (
        <div className="p-3.5 bg-emerald-950 border border-emerald-800 rounded-xl text-emerald-300 text-xs flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
            <span>{successMsg}</span>
          </div>
          <button onClick={() => setSuccessMsg(null)}>
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
          <div className="text-xs text-slate-400 uppercase font-semibold">Credit Notes Issued</div>
          <div className="text-2xl font-black text-white mt-1">{summary?.totalCount ?? items.length}</div>
        </div>
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
          <div className="text-xs text-slate-400 uppercase font-semibold">Total Issued Value</div>
          <div className="text-2xl font-black text-sky-400 mt-1">
            LKR {(summary?.totalIssued ?? 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
          </div>
        </div>
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
          <div className="text-xs text-slate-400 uppercase font-semibold">Applied to Invoices</div>
          <div className="text-2xl font-black text-emerald-400 mt-1">
            LKR {(summary?.totalApplied ?? 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
          </div>
        </div>
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
          <div className="text-xs text-slate-400 uppercase font-semibold">Open Customer Balance</div>
          <div className="text-2xl font-black text-amber-400 mt-1">
            LKR {(summary?.totalRemaining ?? 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
          </div>
        </div>
      </div>

      {/* Period Filter + Search + Status */}
      <PeriodFilterBar
        period={period}
        startDate=""
        endDate=""
        allowCustom={false}
        onChange={(next) => {
          setPeriod(next.period);
          setPage(1);
        }}
      />

      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by CN number (e.g. CN-...), customer name, mobile, or reason..."
            className="w-full bg-slate-900 border border-slate-800 rounded-xl pl-10 pr-8 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-sky-500"
          />
        </div>

        <div className="flex items-center space-x-1.5 overflow-x-auto pb-1 sm:pb-0">
          {['', 'OPEN', 'PARTIALLY_APPLIED', 'APPLIED', 'VOIDED'].map((st) => (
            <button
              key={st}
              onClick={() => {
                setStatusFilter(st);
                setPage(1);
              }}
              className={`px-3 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition ${
                statusFilter === st
                  ? 'bg-sky-600 text-white'
                  : 'bg-slate-900 text-slate-400 hover:text-white border border-slate-800'
              }`}
            >
              {st === '' ? 'ALL' : st.replace(/_/g, ' ')}
            </button>
          ))}
        </div>
      </div>

      {/* Table */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-950 border-b border-slate-800 text-slate-400 uppercase font-semibold">
              <tr>
                <th className="py-3 px-4">Credit Note #</th>
                <th className="py-3 px-4">Issued</th>
                <th className="py-3 px-4">Customer</th>
                <th className="py-3 px-4">Source / Invoice</th>
                <th className="py-3 px-4 text-right">Total Credit</th>
                <th className="py-3 px-4 text-right">Remaining</th>
                <th className="py-3 px-4 text-center">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800 text-slate-200">
              {isLoading ? (
                <TableSkeleton columns={8} rows={5} theme="dark" />
              ) : items.length === 0 ? (
                <EmptyState
                  colSpan={8}
                  theme="dark"
                  icon={FileMinus}
                  isSearchActive={Boolean(search || statusFilter || period !== 'ALL')}
                  searchQuery={search}
                  title="No credit notes found"
                  description="Issue standalone credit notes or create them from trade-ins and sales adjustments."
                  onResetFilters={() => {
                    setSearch('');
                    setStatusFilter('');
                    setPeriod('ALL');
                    setPage(1);
                  }}
                />
              ) : (
                items.map((cn) => {
                  const canApply =
                    (cn.status === 'OPEN' || cn.status === 'PARTIALLY_APPLIED') &&
                    Number(cn.remainingAmount || 0) > 0.009;
                  const canVoid = cn.status === 'OPEN' && Number(cn.appliedAmount || 0) === 0;

                  return (
                    <tr key={cn.id} className="hover:bg-slate-850 transition">
                      <td className="py-3 px-4 font-mono font-bold text-sky-400">
                        {cn.creditNoteNumber}
                      </td>
                      <td className="py-3 px-4 text-slate-300">
                        {new Date(cn.issuedAt || cn.createdAt).toLocaleString()}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-white">{cn.customer?.name || 'General / Walk-in'}</div>
                        {cn.customer?.phone && (
                          <div className="text-[10px] text-slate-500">{cn.customer.phone}</div>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <span className="px-2 py-0.5 rounded bg-slate-800 border border-slate-700 text-[10px] font-semibold text-slate-300">
                          {cn.sourceType}
                        </span>
                        {cn.sale?.invoiceNumber && (
                          <div className="text-[10px] text-slate-400 font-mono mt-0.5">
                            Ref: {cn.sale.invoiceNumber}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right font-bold text-white">
                        LKR {Number(cn.totalAmount || 0).toFixed(2)}
                      </td>
                      <td className="py-3 px-4 text-right font-extrabold text-amber-400">
                        LKR {Number(cn.remainingAmount || 0).toFixed(2)}
                      </td>
                      <td className="py-3 px-4 text-center">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            cn.status === 'OPEN'
                              ? 'bg-sky-950 text-sky-300 border border-sky-800'
                              : cn.status === 'APPLIED'
                              ? 'bg-emerald-950 text-emerald-300 border border-emerald-800'
                              : cn.status === 'PARTIALLY_APPLIED'
                              ? 'bg-amber-950 text-amber-300 border border-amber-800'
                              : 'bg-rose-950 text-rose-300 border border-rose-800'
                          }`}
                        >
                          {cn.status.replace(/_/g, ' ')}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right space-x-1.5 whitespace-nowrap">
                        <button
                          onClick={() => setViewCreditNote(cn)}
                          className="px-2 py-1 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg text-xs inline-flex items-center space-x-1"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>View</span>
                        </button>
                        {canApply && (
                          <button
                            onClick={() => handleOpenApplyModal(cn)}
                            className="px-2 py-1 bg-emerald-950 hover:bg-emerald-900 text-emerald-300 border border-emerald-700 rounded-lg text-xs inline-flex items-center space-x-1"
                          >
                            <ArrowRightLeft className="w-3.5 h-3.5" />
                            <span>Apply</span>
                          </button>
                        )}
                        {canVoid && (
                          <button
                            onClick={() => handleVoidCreditNote(cn)}
                            className="px-2 py-1 bg-rose-950 hover:bg-rose-900 text-rose-300 border border-rose-800 rounded-lg text-xs inline-flex items-center space-x-1"
                          >
                            <Ban className="w-3.5 h-3.5" />
                            <span>Void</span>
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <Pagination
          currentPage={page}
          totalPages={totalPages}
          totalItems={totalItems}
          limit={limit}
          onPageChange={setPage}
          onLimitChange={setLimit}
          isLoading={isLoading}
        />
      </div>

      {/* CREATE CREDIT NOTE MODAL */}
      {isCreateOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-4xl max-h-[92vh] flex flex-col shadow-2xl overflow-hidden">
            <div className="p-4 border-b border-slate-800 bg-slate-950 flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <FileMinus className="w-5 h-5 text-sky-400" />
                <h2 className="text-base font-bold text-white">Issue Sales Credit Note</h2>
              </div>
              <button onClick={() => setIsCreateOpen(false)} className="text-slate-400 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitCreate} className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
              {createError && (
                <div className="p-3 bg-rose-950 border border-rose-800 rounded-xl text-rose-300 flex items-center space-x-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{createError}</span>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-400 uppercase mb-1">Branch *</label>
                  <select
                    value={cnBranchId}
                    onChange={(e) => setCnBranchId(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-white"
                    required
                  >
                    <option value="">Select branch...</option>
                    {branches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name} ({b.code})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-400 uppercase mb-1">
                    Restock Warehouse (if restocking)
                  </label>
                  <select
                    value={cnWarehouseId}
                    onChange={(e) => setCnWarehouseId(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-white"
                  >
                    <option value="">Branch Default Warehouse</option>
                    {warehouses
                      .filter((w) => !cnBranchId || w.branchId === cnBranchId)
                      .map((w) => (
                        <option key={w.id} value={w.id}>
                          {w.name} ({w.code})
                        </option>
                      ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-400 uppercase mb-1">Source Type</label>
                  <select
                    value={cnSourceType}
                    onChange={(e) => setCnSourceType(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-white"
                  >
                    <option value="SALES_ADJUSTMENT">Sales Adjustment / Allowance</option>
                    <option value="RETURN_CREDIT">Returned Merchandise Credit</option>
                    <option value="PRICE_CORRECTION">Price Difference Correction</option>
                    <option value="GOODWILL_CREDIT">Goodwill / Warranty Credit</option>
                  </select>
                </div>
              </div>

              <div className="bg-slate-950 border border-slate-800 rounded-xl p-4 space-y-3">
                <QuotationCustomerPicker customer={cnCustomer} onChange={setCnCustomer} />
                {customerPartialInvoices.length > 0 && (
                  <div>
                    <label className="block text-[11px] font-semibold text-emerald-400 uppercase mb-1">
                      Optional: Immediately Settle Partially Paid Invoice
                    </label>
                    <select
                      value={cnApplyToSaleId}
                      onChange={(e) => setCnApplyToSaleId(e.target.value)}
                      className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-white"
                    >
                      <option value="">Keep credit note OPEN for future use</option>
                      {customerPartialInvoices.map((inv) => {
                        const due = Math.max(0, Number(inv.totalAmount || 0) - Number(inv.paidAmount || 0));
                        return (
                          <option key={inv.id} value={inv.id}>
                            {inv.invoiceNumber} — Balance Due: LKR {due.toFixed(2)}
                          </option>
                        );
                      })}
                    </select>
                  </div>
                )}
              </div>

              {/* Quick Catalog Pick + Custom Lines */}
              <div className="bg-slate-950 border border-slate-800 rounded-xl p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-white uppercase text-[11px]">
                    Credit Line Items (Pick Catalog Item or Enter Custom Allowance)
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setCnLines((prev) => [
                        ...prev,
                        {
                          description: '',
                          imeiNumber: '',
                          serialNumber: '',
                          quantity: '1',
                          unitPrice: '0',
                          restockToInventory: false,
                        },
                      ])
                    }
                    className="text-sky-400 hover:text-sky-300 font-semibold"
                  >
                    + Add Custom Line
                  </button>
                </div>

                <input
                  type="text"
                  value={catalogQuery}
                  onChange={(e) => setCatalogQuery(e.target.value)}
                  placeholder="Optional catalog lookup by product name, SKU, IMEI, or Serial #..."
                  className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-white"
                />

                {catalogVariants.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto">
                    {catalogVariants.slice(0, 10).map((v) => (
                      <button
                        key={v.variantId}
                        type="button"
                        onClick={() => handlePickVariantIntoLine(v)}
                        className="px-2.5 py-1 bg-slate-900 hover:bg-slate-800 border border-slate-800 hover:border-sky-500 rounded-lg text-[11px] text-slate-200"
                      >
                        + {v.name} ({v.sku})
                      </button>
                    ))}
                  </div>
                )}

                <div className="space-y-2">
                  {cnLines.map((line, idx) => (
                    <div key={idx} className="p-3 bg-slate-900 border border-slate-800 rounded-xl space-y-2">
                      <div className="grid grid-cols-1 md:grid-cols-12 gap-2 items-center">
                        <input
                          type="text"
                          value={line.description}
                          onChange={(e) =>
                            setCnLines((prev) =>
                              prev.map((l, i) => (i === idx ? { ...l, description: e.target.value } : l)),
                            )
                          }
                          placeholder="Description / Reason *"
                          className="md:col-span-5 bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-white"
                          required
                        />
                        <input
                          type="number"
                          min="0.001"
                          step="0.001"
                          value={line.quantity}
                          onChange={(e) =>
                            setCnLines((prev) =>
                              prev.map((l, i) => (i === idx ? { ...l, quantity: e.target.value } : l)),
                            )
                          }
                          placeholder="Qty"
                          className="md:col-span-2 bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-right text-white"
                        />
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          value={line.unitPrice}
                          onChange={(e) =>
                            setCnLines((prev) =>
                              prev.map((l, i) => (i === idx ? { ...l, unitPrice: e.target.value } : l)),
                            )
                          }
                          placeholder="Unit Credit (LKR)"
                          className="md:col-span-3 bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-right text-white"
                        />
                        <div className="md:col-span-2 flex items-center justify-end gap-2">
                          <span className="font-bold text-sky-400">
                            {(Number(line.quantity || 0) * Number(line.unitPrice || 0)).toFixed(2)}
                          </span>
                          {cnLines.length > 1 && (
                            <button
                              type="button"
                              onClick={() => setCnLines((prev) => prev.filter((_, i) => i !== idx))}
                              className="text-rose-400 hover:text-rose-300"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-3 text-[11px]">
                        <input
                          type="text"
                          value={line.imeiNumber}
                          onChange={(e) =>
                            setCnLines((prev) =>
                              prev.map((l, i) => (i === idx ? { ...l, imeiNumber: e.target.value } : l)),
                            )
                          }
                          placeholder="IMEI (optional)"
                          className="bg-slate-950 border border-slate-800 rounded px-2 py-1 text-sky-300 w-36"
                        />
                        <input
                          type="text"
                          value={line.serialNumber}
                          onChange={(e) =>
                            setCnLines((prev) =>
                              prev.map((l, i) => (i === idx ? { ...l, serialNumber: e.target.value } : l)),
                            )
                          }
                          placeholder="Serial # (optional)"
                          className="bg-slate-950 border border-slate-800 rounded px-2 py-1 text-indigo-300 w-36"
                        />
                        {line.variantId && (
                          <label className="inline-flex items-center space-x-1.5 text-emerald-300 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={line.restockToInventory}
                              onChange={(e) =>
                                setCnLines((prev) =>
                                  prev.map((l, i) =>
                                    i === idx ? { ...l, restockToInventory: e.target.checked } : l,
                                  ),
                                )
                              }
                            />
                            <PackageCheck className="w-3.5 h-3.5" />
                            <span>Restock qty back to inventory</span>
                          </label>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="block text-[11px] text-slate-400 uppercase mb-1">Tax Adjustment (LKR)</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={cnTaxAmount}
                    onChange={(e) => setCnTaxAmount(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-400 uppercase mb-1">Expiry Date (Optional)</label>
                  <input
                    type="date"
                    value={cnExpiresAt}
                    onChange={(e) => setCnExpiresAt(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-400 uppercase mb-1">Reason / Notes</label>
                  <input
                    type="text"
                    value={cnReason}
                    onChange={(e) => setCnReason(e.target.value)}
                    placeholder="Reason for credit note..."
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-white"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between pt-3 border-t border-slate-800">
                <div className="text-sm font-bold text-white">
                  Total Credit Note Value:{' '}
                  <span className="text-sky-400">LKR {cnTotals.total.toFixed(2)}</span>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setIsCreateOpen(false)}
                    className="px-4 py-2 bg-slate-800 text-slate-300 rounded-xl font-semibold"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmittingCreate}
                    className="px-5 py-2 bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white rounded-xl font-bold"
                  >
                    {isSubmittingCreate ? 'Issuing...' : 'Issue Credit Note'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* APPLY CREDIT NOTE TO INVOICE MODAL */}
      {applyTargetCn && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-lg shadow-2xl overflow-hidden">
            <div className="p-4 border-b border-slate-800 bg-slate-950 flex items-center justify-between">
              <h3 className="text-sm font-bold text-white">
                Apply {applyTargetCn.creditNoteNumber} to Invoice
              </h3>
              <button onClick={() => setApplyTargetCn(null)} className="text-slate-400 hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSubmitApply} className="p-5 space-y-4 text-xs">
              <div className="bg-slate-950 border border-slate-800 rounded-xl p-3 flex justify-between">
                <span className="text-slate-400">Available Credit Balance:</span>
                <span className="font-bold text-amber-400">
                  LKR {Number(applyTargetCn.remainingAmount || 0).toFixed(2)}
                </span>
              </div>

              {applyError && (
                <div className="p-3 bg-rose-950 border border-rose-800 rounded-xl text-rose-300">{applyError}</div>
              )}

              <div>
                <label className="block text-slate-400 uppercase text-[11px] font-semibold mb-1">
                  Target Partially Paid Invoice *
                </label>
                <select
                  value={selectedSaleId}
                  onChange={(e) => {
                    const id = e.target.value;
                    setSelectedSaleId(id);
                    const inv = eligibleInvoices.find((x) => x.id === id);
                    if (inv) {
                      const due = Math.max(0, Number(inv.totalAmount || 0) - Number(inv.paidAmount || 0));
                      setApplyAmount(
                        String(Math.min(Number(applyTargetCn.remainingAmount || 0), due).toFixed(2)),
                      );
                    }
                  }}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-white"
                  required
                >
                  <option value="">Select invoice...</option>
                  {eligibleInvoices.map((inv) => {
                    const due = Math.max(0, Number(inv.totalAmount || 0) - Number(inv.paidAmount || 0));
                    return (
                      <option key={inv.id} value={inv.id}>
                        {inv.invoiceNumber} ({inv.customer?.name || 'Customer'}) — Due LKR {due.toFixed(2)}
                      </option>
                    );
                  })}
                </select>
              </div>

              <div>
                <label className="block text-slate-400 uppercase text-[11px] font-semibold mb-1">
                  Amount to Apply (LKR)
                </label>
                <input
                  type="number"
                  min="0.01"
                  step="0.01"
                  value={applyAmount}
                  onChange={(e) => setApplyAmount(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-white text-right"
                  required
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setApplyTargetCn(null)}
                  className="px-4 py-2 bg-slate-800 text-slate-300 rounded-xl"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingApply}
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl font-bold"
                >
                  {isSubmittingApply ? 'Applying...' : 'Apply Credit'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* VIEW / PRINT CREDIT NOTE MODAL */}
      {viewCreditNote && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden">
            <div className="p-4 border-b border-slate-800 bg-slate-950 flex items-center justify-between print:hidden">
              <h3 className="text-sm font-bold text-white">{viewCreditNote.creditNoteNumber}</h3>
              <button onClick={() => setViewCreditNote(null)} className="text-slate-400 hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-6 overflow-y-auto bg-white text-slate-900 space-y-4 text-xs">
              <div className="flex justify-between border-b pb-3">
                <div>
                  <h2 className="text-lg font-black uppercase">Credit Note</h2>
                  <div className="text-slate-600">{viewCreditNote.branch?.name}</div>
                </div>
                <div className="text-right">
                  <div className="font-mono font-bold text-base">{viewCreditNote.creditNoteNumber}</div>
                  <div>Date: {new Date(viewCreditNote.issuedAt || viewCreditNote.createdAt).toLocaleDateString()}</div>
                  <div>Status: {viewCreditNote.status}</div>
                </div>
              </div>
              <div className="p-3 bg-slate-50 rounded-lg border">
                <div>
                  <strong>Customer:</strong> {viewCreditNote.customer?.name || 'General'}
                </div>
                <div>
                  <strong>Reason:</strong> {viewCreditNote.reason || viewCreditNote.sourceType}
                </div>
              </div>
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-900 text-white text-[10px] uppercase">
                    <th className="p-2">Description</th>
                    <th className="p-2 text-right">Qty</th>
                    <th className="p-2 text-right">Unit Credit</th>
                    <th className="p-2 text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {(viewCreditNote.items || []).map((it: any) => (
                    <tr key={it.id}>
                      <td className="p-2">
                        <div className="font-semibold">{it.description}</div>
                        {(it.imeiNumber || it.serialNumber) && (
                          <div className="text-[10px] font-mono text-slate-500">
                            {it.imeiNumber ? `IMEI: ${it.imeiNumber} ` : ''}
                            {it.serialNumber ? `SN: ${it.serialNumber}` : ''}
                          </div>
                        )}
                      </td>
                      <td className="p-2 text-right">{Number(it.quantity)}</td>
                      <td className="p-2 text-right">{Number(it.unitPrice).toFixed(2)}</td>
                      <td className="p-2 text-right font-bold">{Number(it.lineTotal).toFixed(2)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="w-60 ml-auto space-y-1 pt-2 border-t">
                <div className="flex justify-between font-bold text-sm">
                  <span>Total Credit:</span>
                  <span>LKR {Number(viewCreditNote.totalAmount || 0).toFixed(2)}</span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>Applied:</span>
                  <span>LKR {Number(viewCreditNote.appliedAmount || 0).toFixed(2)}</span>
                </div>
                <div className="flex justify-between font-black text-emerald-700">
                  <span>Remaining:</span>
                  <span>LKR {Number(viewCreditNote.remainingAmount || 0).toFixed(2)}</span>
                </div>
              </div>
            </div>
            <div className="p-4 border-t border-slate-800 bg-slate-950 flex justify-end gap-2 print:hidden">
              <button
                onClick={() => handleDownloadHtml(viewCreditNote)}
                className="px-3.5 py-2 bg-slate-800 hover:bg-slate-700 text-white rounded-xl text-xs font-semibold flex items-center space-x-1.5"
              >
                <Download className="w-3.5 h-3.5 text-emerald-400" />
                <span>Download HTML</span>
              </button>
              <button
                onClick={() => window.print()}
                className="px-3.5 py-2 bg-sky-600 hover:bg-sky-500 text-white rounded-xl text-xs font-bold flex items-center space-x-1.5"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
