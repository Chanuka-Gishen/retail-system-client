'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  ArrowLeftRight,
  Search,
  RefreshCw,
  Plus,
  X,
  AlertCircle,
  CheckCircle2,
  Eye,
  Smartphone,
  PackagePlus,
  Download,
  Printer,
  Trash2,
  FileText,
} from 'lucide-react';
import { apiClient } from '../../lib/api-client';
import { useAuthStore, useHasMounted } from '../../lib/auth-store';
import { PeriodFilterBar, PeriodPreset } from '../../components/PeriodFilterBar';
import { QuotationCustomerPicker, SelectedQuoteCustomer } from '../../components/QuotationCustomerPicker';
import { Pagination } from '../../components/Pagination';
import { TableSkeleton } from '../../components/TableSkeleton';
import { EmptyState } from '../../components/EmptyState';

export default function TradeInsPage() {
  const router = useRouter();
  const hasMounted = useHasMounted();
  const { isAuthenticated } = useAuthStore();

  const [tradeIns, setTradeIns] = useState<any[]>([]);
  const [summary, setSummary] = useState<{
    totalCount: number;
    totalTradeInValuation: number;
    totalResaleValue: number;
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

  const [branches, setBranches] = useState<Array<{ id: string; name: string; code: string }>>([]);
  const [warehouses, setWarehouses] = useState<Array<{ id: string; name: string; code: string; branchId: string }>>([]);

  // New Trade-In Modal State
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [branchId, setBranchId] = useState('');
  const [warehouseId, setWarehouseId] = useState('');
  const [customer, setCustomer] = useState<SelectedQuoteCustomer | null>(null);

  // Lookup Original Sale / IMEI / SKU
  const [lookupQuery, setLookupQuery] = useState('');
  const [lookupResults, setLookupResults] = useState<{ sales: any[]; variants: any[] }>({ sales: [], variants: [] });
  const [isLookingUp, setIsLookingUp] = useState(false);
  const [originalSaleId, setOriginalSaleId] = useState<string>('');
  const [originalInvoiceRef, setOriginalInvoiceRef] = useState<string>('');
  const [receivedVariantId, setReceivedVariantId] = useState<string>('');

  // Traded-in unit fields
  const [itemName, setItemName] = useState('');
  const [itemCode, setItemCode] = useState('');
  const [imeiNumber, setImeiNumber] = useState('');
  const [serialNumber, setSerialNumber] = useState('');
  const [conditionGrade, setConditionGrade] = useState('GOOD');
  const [conditionNotes, setConditionNotes] = useState('');
  const [originalSoldPrice, setOriginalSoldPrice] = useState('');
  const [tradeInValue, setTradeInValue] = useState('');
  const [resaleSellingPrice, setResaleSellingPrice] = useState('');
  const [createDedicatedUsedItem, setCreateDedicatedUsedItem] = useState(true);

  // Settlement
  const [settlementMode, setSettlementMode] = useState<'APPLY_TO_PURCHASE' | 'ISSUE_CREDIT_NOTE'>('APPLY_TO_PURCHASE');
  const [settlementChannel, setSettlementChannel] = useState<'INVOICE' | 'POS'>('INVOICE');
  const [newProductQuery, setNewProductQuery] = useState('');
  const [newCatalogOptions, setNewCatalogOptions] = useState<any[]>([]);
  const [newItems, setNewItems] = useState<
    Array<{
      variantId: string;
      sku: string;
      name: string;
      quantity: string;
      unitPrice: string;
      imeiNumber: string;
      serialNumber: string;
    }>
  >([]);
  const [extraPayments, setExtraPayments] = useState<
    Array<{ tenderType: 'CASH' | 'CARD' | 'BANK_TRANSFER'; amount: string; referenceNumber: string }>
  >([{ tenderType: 'CASH', amount: '', referenceNumber: '' }]);
  const [tradeNotes, setTradeNotes] = useState('');

  const [createError, setCreateError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // View Modal
  const [viewTradeIn, setViewTradeIn] = useState<any | null>(null);

  useEffect(() => {
    if (!isAuthenticated) {
      router.push('/login');
    }
  }, [isAuthenticated, router]);

  const fetchTradeIns = async () => {
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const params = new URLSearchParams();
      params.set('page', String(page));
      params.set('limit', String(limit));
      if (statusFilter) params.set('status', statusFilter);
      if (period !== 'ALL' && period !== 'CUSTOM') params.set('period', period);
      if (search.trim()) params.set('search', search.trim());

      const res = await apiClient<any>(`/pos/trade-ins?${params.toString()}`);
      setTradeIns(res?.items || []);
      setSummary(res?.summary || null);
      setTotalPages(res?.meta?.totalPages || 1);
      setTotalItems(res?.meta?.total || 0);
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to load trade-ins.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    setPage(1);
  }, [statusFilter, period, search]);

  useEffect(() => {
    if (isAuthenticated) {
      fetchTradeIns();
    }
  }, [isAuthenticated, page, limit, statusFilter, period, search]);

  const loadCreateRefs = async () => {
    try {
      const [brRes, whRes] = await Promise.all([
        branches.length === 0 ? apiClient<any>('/merchant/branches') : Promise.resolve(null),
        warehouses.length === 0 ? apiClient<any>('/merchant/warehouses') : Promise.resolve(null),
      ]);
      if (brRes) {
        const list = Array.isArray(brRes) ? brRes : brRes?.items || [];
        setBranches(list);
        if (!branchId && list[0]?.id) {
          setBranchId(list[0].id);
        }
      }
      if (whRes) {
        const wList = Array.isArray(whRes) ? whRes : whRes?.items || [];
        setWarehouses(wList);
      }
    } catch {
      // ignore
    }
  };

  const handleOpenCreate = () => {
    setCustomer(null);
    setLookupQuery('');
    setLookupResults({ sales: [], variants: [] });
    setOriginalSaleId('');
    setOriginalInvoiceRef('');
    setReceivedVariantId('');
    setItemName('');
    setItemCode('');
    setImeiNumber('');
    setSerialNumber('');
    setConditionGrade('GOOD');
    setConditionNotes('');
    setOriginalSoldPrice('');
    setTradeInValue('');
    setResaleSellingPrice('');
    setCreateDedicatedUsedItem(true);
    setSettlementMode('APPLY_TO_PURCHASE');
    setSettlementChannel('INVOICE');
    setNewProductQuery('');
    setNewItems([]);
    setExtraPayments([{ tenderType: 'CASH', amount: '', referenceNumber: '' }]);
    setTradeNotes('');
    setCreateError(null);
    setIsCreateOpen(true);
    loadCreateRefs();
  };

  // Original Sale / IMEI lookup debounce
  useEffect(() => {
    if (!isCreateOpen) return;
    const clean = lookupQuery.trim();
    if (clean.length < 2) {
      setLookupResults({ sales: [], variants: [] });
      return;
    }
    const t = setTimeout(async () => {
      setIsLookingUp(true);
      try {
        const res = await apiClient<any>(`/pos/trade-ins/lookup?q=${encodeURIComponent(clean)}`);
        setLookupResults({
          sales: res?.sales || [],
          variants: res?.variants || [],
        });
      } catch {
        setLookupResults({ sales: [], variants: [] });
      } finally {
        setIsLookingUp(false);
      }
    }, 250);
    return () => clearTimeout(t);
  }, [lookupQuery, isCreateOpen]);

  // Catalog search for replacement/new device purchase
  useEffect(() => {
    if (!isCreateOpen || settlementMode !== 'APPLY_TO_PURCHASE') return;
    const t = setTimeout(async () => {
      try {
        const res = await apiClient<any>(
          `/catalog/products?page=1&limit=18${newProductQuery.trim() ? `&search=${encodeURIComponent(newProductQuery.trim())}` : ''}`,
        );
        const pList = res?.items || (Array.isArray(res) ? res : []);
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
        setNewCatalogOptions(flat);
      } catch {
        // ignore
      }
    }, 250);
    return () => clearTimeout(t);
  }, [newProductQuery, isCreateOpen, settlementMode]);

  const handleSelectOriginalSaleItem = (sale: any, item: any) => {
    setOriginalSaleId(sale.id);
    setOriginalInvoiceRef(sale.invoiceNumber);
    if (sale.customer) {
      setCustomer({
        id: sale.customer.id,
        code: '',
        name: sale.customer.name,
        phone: sale.customer.phone,
      });
    }
    const v = item.variant;
    if (v?.id) setReceivedVariantId(v.id);
    const title = v?.product?.name
      ? v.variantName && v.variantName !== v.product.name
        ? `${v.product.name} - ${v.variantName}`
        : v.product.name
      : v?.sku || 'Traded Item';
    setItemName(title);
    setItemCode(v?.sku || '');
    setImeiNumber(item.imeiNumber || v?.imeiNumber || '');
    setSerialNumber(item.serialNumber || v?.serialNumber || '');
    const soldPrice = Number(item.unitPrice || 0);
    setOriginalSoldPrice(String(soldPrice));
    if (!tradeInValue && soldPrice > 0) {
      const est = Math.round(soldPrice * 0.6);
      setTradeInValue(String(est));
      setResaleSellingPrice(String(Math.round(soldPrice * 0.72)));
    }
    setLookupResults({ sales: [], variants: [] });
    setLookupQuery('');
  };

  const handleSelectCatalogVariantForTradeIn = (v: any) => {
    setReceivedVariantId(v.id);
    setItemName(v.product?.name || v.variantName || v.sku);
    setItemCode(v.sku || '');
    setImeiNumber(v.imeiNumber || '');
    setSerialNumber(v.serialNumber || '');
    const sp = Number(v.sellingPrice || 0);
    if (sp > 0) {
      setOriginalSoldPrice(String(sp));
      if (!tradeInValue) {
        setTradeInValue(String(Math.round(sp * 0.6)));
        setResaleSellingPrice(String(Math.round(sp * 0.72)));
      }
    }
    setLookupResults({ sales: [], variants: [] });
    setLookupQuery('');
  };

  const handleAddNewPurchaseItem = (opt: any) => {
    setNewItems((prev) => {
      const idx = prev.findIndex((x) => x.variantId === opt.variantId);
      if (idx >= 0) {
        return prev.map((x, i) => (i === idx ? { ...x, quantity: String(Number(x.quantity || 0) + 1) } : x));
      }
      return [
        ...prev,
        {
          variantId: opt.variantId,
          sku: opt.sku,
          name: opt.name,
          quantity: '1',
          unitPrice: String(opt.sellingPrice),
          imeiNumber: opt.imeiNumber || '',
          serialNumber: opt.serialNumber || '',
        },
      ];
    });
  };

  const tradeCalculations = useMemo(() => {
    const valuation = Math.max(0, Number(tradeInValue || 0));
    const newTotal = newItems.reduce(
      (s, it) => s + Math.max(0, Number(it.quantity || 0)) * Math.max(0, Number(it.unitPrice || 0)),
      0,
    );
    const netDifferencePayable = Math.max(0, newTotal - valuation);
    const excessCredit = Math.max(0, valuation - newTotal);
    const cashPaid = extraPayments.reduce((s, p) => s + Math.max(0, Number(p.amount || 0)), 0);
    const remainingInvoiceDue = Math.max(0, netDifferencePayable - cashPaid);
    return { valuation, newTotal, netDifferencePayable, excessCredit, cashPaid, remainingInvoiceDue };
  }, [tradeInValue, newItems, extraPayments]);

  const handleSubmitTradeIn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!branchId) {
      setCreateError('Please select a branch.');
      return;
    }
    if (!itemName.trim()) {
      setCreateError('Traded-in item name is required.');
      return;
    }
    if (tradeCalculations.valuation <= 0) {
      setCreateError('Trade-in valuation must be greater than zero.');
      return;
    }
    if (settlementMode === 'APPLY_TO_PURCHASE' && newItems.length === 0) {
      setCreateError('Select at least one new product to apply the trade-in value toward, or choose Issue Credit Note.');
      return;
    }

    setIsSubmitting(true);
    setCreateError(null);
    try {
      const cleanExtraPayments = extraPayments
        .filter((p) => Number(p.amount) > 0)
        .map((p) => ({
          tenderType: p.tenderType,
          amount: Number(p.amount),
          referenceNumber: p.referenceNumber.trim() || undefined,
        }));

      const payload: any = {
        branchId,
        warehouseId: warehouseId || undefined,
        customerId: customer?.id || undefined,
        originalSaleId: originalSaleId || undefined,
        receivedVariantId: receivedVariantId || undefined,
        createDedicatedUsedItem,
        itemName: itemName.trim(),
        itemCode: itemCode.trim() || undefined,
        imeiNumber: imeiNumber.trim() || undefined,
        serialNumber: serialNumber.trim() || undefined,
        conditionGrade,
        conditionNotes: conditionNotes.trim() || undefined,
        quantity: 1,
        originalSoldPrice: originalSoldPrice ? Number(originalSoldPrice) : undefined,
        tradeInValue: tradeCalculations.valuation,
        resaleSellingPrice: resaleSellingPrice ? Number(resaleSellingPrice) : tradeCalculations.valuation,
        settlementMode,
      };

      if (settlementMode === 'APPLY_TO_PURCHASE') {
        payload.newPurchase = {
          settlementChannel,
          items: newItems.map((it) => ({
            variantId: it.variantId,
            quantity: Number(it.quantity || 1),
            unitPrice: Number(it.unitPrice || 0),
            imeiNumber: it.imeiNumber.trim() || undefined,
            serialNumber: it.serialNumber.trim() || undefined,
          })),
          payments: cleanExtraPayments,
          notes: tradeNotes.trim() || undefined,
        };
      }

      const created = await apiClient<any>('/pos/trade-ins', {
        method: 'POST',
        body: payload,
      });

      setIsCreateOpen(false);
      setSuccessMsg(
        `Trade-In ${created.tradeInNumber} completed! Stocked batch ${created.restockedBatchNo || created.tradeInNumber} @ LKR ${Number(created.tradeInValue).toFixed(2)}.`,
      );
      await fetchTradeIns();
    } catch (err: any) {
      setCreateError(err.message || 'Failed to record trade-in.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDownloadSlip = (ti: any) => {
    const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${ti.tradeInNumber}</title>
<style>body{font-family:Arial,sans-serif;max-width:720px;margin:28px auto;color:#0f172a}
.hdr{display:flex;justify-content:space-between;border-bottom:2px solid #0f172a;padding-bottom:12px}
.box{border:1px solid #cbd5e1;border-radius:8px;padding:12px;margin-top:14px;font-size:12px}</style></head>
<body><div class="hdr"><div><h2>DEVICE TRADE-IN & VALUATION RECEIPT</h2><div>${ti.branch?.name || ''}</div></div>
<div style="text-align:right"><strong>${ti.tradeInNumber}</strong><div>Date: ${new Date(ti.createdAt).toLocaleDateString()}</div><div>Status: ${ti.status}</div></div></div>
<div class="box"><strong>Customer:</strong> ${ti.customer?.name || 'Walk-in'} ${ti.customer?.phone ? `(${ti.customer.phone})` : ''}<br/>
${ti.originalSale?.invoiceNumber ? `<strong>Original Invoice:</strong> ${ti.originalSale.invoiceNumber}<br/>` : ''}
<strong>Traded-In Item:</strong> ${ti.itemName} ${ti.itemCode ? `(${ti.itemCode})` : ''}<br/>
<strong>Identifiers:</strong> ${[ti.imeiNumber && `IMEI: ${ti.imeiNumber}`, ti.serialNumber && `SN: ${ti.serialNumber}`].filter(Boolean).join(' | ') || 'N/A'}<br/>
<strong>Condition:</strong> ${ti.conditionGrade || 'GOOD'} ${ti.conditionNotes ? `— ${ti.conditionNotes}` : ''}<br/>
<strong>Restocked Batch:</strong> ${ti.restockedBatchNo || '-'} @ Cost LKR ${Number(ti.tradeInValue).toFixed(2)} (Resale LKR ${Number(ti.resaleSellingPrice || 0).toFixed(2)})</div>
<div class="box"><strong>Trade-In Valuation Credited:</strong> LKR ${Number(ti.tradeInValue).toFixed(2)}<br/>
${ti.targetSale ? `<strong>Applied to Purchase Invoice:</strong> ${ti.targetSale.invoiceNumber} (Total LKR ${Number(ti.targetSale.totalAmount).toFixed(2)}, Paid LKR ${Number(ti.targetSale.paidAmount).toFixed(2)}, Status: ${ti.targetSale.status})<br/>` : ''}
${ti.creditNote ? `<strong>Issued Credit Note:</strong> ${ti.creditNote.creditNoteNumber} (Remaining LKR ${Number(ti.creditNote.remainingAmount).toFixed(2)})` : ''}
</div></body></html>`;
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${ti.tradeInNumber}.html`;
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
            <ArrowLeftRight className="w-6 h-6 text-violet-400" />
            <span>Device Trade-Ins & Buybacks</span>
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Accept used customer devices into inventory at reduced valuation and deduct value toward upgrades or issue credit notes
          </p>
        </div>

        <div className="flex items-center space-x-2.5">
          <button
            onClick={handleOpenCreate}
            className="px-4 py-2.5 bg-violet-600 hover:bg-violet-500 text-white font-bold rounded-xl text-xs flex items-center space-x-2 transition"
          >
            <Plus className="w-4 h-4" />
            <span>New Trade-In</span>
          </button>
          <button
            onClick={() => fetchTradeIns()}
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

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
          <div className="text-xs text-slate-400 uppercase font-semibold">Total Trade-Ins Processed</div>
          <div className="text-2xl font-black text-white mt-1">{summary?.totalCount ?? tradeIns.length}</div>
        </div>
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
          <div className="text-xs text-slate-400 uppercase font-semibold">Total Valuation Credited</div>
          <div className="text-2xl font-black text-violet-400 mt-1">
            LKR {(summary?.totalTradeInValuation ?? 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
          </div>
        </div>
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
          <div className="text-xs text-slate-400 uppercase font-semibold">Restocked Resale Value</div>
          <div className="text-2xl font-black text-emerald-400 mt-1">
            LKR {(summary?.totalResaleValue ?? 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
          </div>
        </div>
      </div>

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
            placeholder="Search Trade-In #, item name, IMEI, Serial #, or customer..."
            className="w-full bg-slate-900 border border-slate-800 rounded-xl pl-10 pr-8 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-violet-500"
          />
        </div>

        <div className="flex items-center space-x-1.5 overflow-x-auto pb-1 sm:pb-0">
          {['', 'APPLIED', 'CREDITED', 'VALUED', 'CANCELLED'].map((st) => (
            <button
              key={st}
              onClick={() => {
                setStatusFilter(st);
                setPage(1);
              }}
              className={`px-3 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition ${
                statusFilter === st
                  ? 'bg-violet-600 text-white'
                  : 'bg-slate-900 text-slate-400 hover:text-white border border-slate-800'
              }`}
            >
              {st === '' ? 'ALL' : st}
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
                <th className="py-3 px-4">Trade-In #</th>
                <th className="py-3 px-4">Traded Device & Identifiers</th>
                <th className="py-3 px-4">Customer</th>
                <th className="py-3 px-4">Restocked Batch</th>
                <th className="py-3 px-4 text-right">Trade-In Value</th>
                <th className="py-3 px-4 text-right">Resale Price</th>
                <th className="py-3 px-4">Settlement</th>
                <th className="py-3 px-4 text-center">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800 text-slate-200">
              {isLoading ? (
                <TableSkeleton columns={9} rows={5} theme="dark" />
              ) : tradeIns.length === 0 ? (
                <EmptyState
                  colSpan={9}
                  theme="dark"
                  icon={Smartphone}
                  isSearchActive={Boolean(search || statusFilter || period !== 'ALL')}
                  searchQuery={search}
                  title="No trade-ins recorded yet"
                  description="Process your first customer trade-in to restock pre-owned devices and apply credit to upgrades."
                  onResetFilters={() => {
                    setSearch('');
                    setStatusFilter('');
                    setPeriod('ALL');
                    setPage(1);
                  }}
                />
              ) : (
                tradeIns.map((ti) => (
                  <tr key={ti.id} className="hover:bg-slate-850 transition">
                    <td className="py-3 px-4">
                      <div className="font-mono font-bold text-violet-400">{ti.tradeInNumber}</div>
                      <div className="text-[10px] text-slate-500">
                        {new Date(ti.createdAt).toLocaleDateString()}
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-semibold text-white">{ti.itemName}</div>
                      <div className="text-[10px] font-mono text-slate-400">
                        {ti.imeiNumber ? `IMEI: ${ti.imeiNumber}` : ''}
                        {ti.imeiNumber && ti.serialNumber ? ' • ' : ''}
                        {ti.serialNumber ? `SN: ${ti.serialNumber}` : ''}
                      </div>
                      <span className="inline-block mt-0.5 px-1.5 py-0.2 rounded bg-slate-800 border border-slate-700 text-[9px] text-slate-300">
                        {ti.conditionGrade || 'GOOD'}
                      </span>
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-medium text-white">{ti.customer?.name || 'Walk-in'}</div>
                      {ti.customer?.phone && (
                        <div className="text-[10px] text-slate-500">{ti.customer.phone}</div>
                      )}
                    </td>
                    <td className="py-3 px-4 font-mono text-[11px] text-slate-300">
                      <div>{ti.restockedBatchNo || '-'}</div>
                      {ti.receivedVariant?.sku && (
                        <div className="text-[10px] text-emerald-400">{ti.receivedVariant.sku}</div>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right font-bold text-violet-300">
                      LKR {Number(ti.tradeInValue || 0).toFixed(2)}
                    </td>
                    <td className="py-3 px-4 text-right font-bold text-emerald-400">
                      LKR {Number(ti.resaleSellingPrice || 0).toFixed(2)}
                    </td>
                    <td className="py-3 px-4 text-[11px]">
                      {ti.targetSale && (
                        <div className="text-sky-400 font-mono">
                          Inv: {ti.targetSale.invoiceNumber}
                        </div>
                      )}
                      {ti.creditNote && (
                        <div className="text-amber-400 font-mono">
                          CN: {ti.creditNote.creditNoteNumber}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-4 text-center">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          ti.status === 'APPLIED'
                            ? 'bg-emerald-950 text-emerald-300 border border-emerald-800'
                            : ti.status === 'CREDITED'
                            ? 'bg-sky-950 text-sky-300 border border-sky-800'
                            : 'bg-slate-800 text-slate-300 border border-slate-700'
                        }`}
                      >
                        {ti.status}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        onClick={() => setViewTradeIn(ti)}
                        className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg text-xs inline-flex items-center space-x-1"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>Slip</span>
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
          onPageChange={setPage}
          onLimitChange={setLimit}
          isLoading={isLoading}
        />
      </div>

      {/* CREATE TRADE-IN MODAL */}
      {isCreateOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-5xl max-h-[92vh] flex flex-col shadow-2xl overflow-hidden">
            <div className="p-4 border-b border-slate-800 bg-slate-950 flex items-center justify-between">
              <div className="flex items-center space-x-2.5">
                <ArrowLeftRight className="w-5 h-5 text-violet-400" />
                <div>
                  <h2 className="text-base font-bold text-white">Process Device Trade-In</h2>
                  <p className="text-[11px] text-slate-400">
                    Return traded item into inventory at reduced valuation & deduct value toward new device or credit note
                  </p>
                </div>
              </div>
              <button onClick={() => setIsCreateOpen(false)} className="text-slate-400 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitTradeIn} className="flex-1 overflow-y-auto p-5 space-y-5 text-xs">
              {createError && (
                <div className="p-3 bg-rose-950 border border-rose-800 rounded-xl text-rose-300 flex items-center space-x-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{createError}</span>
                </div>
              )}

              {/* Step 1: Optional Lookup by Original Invoice / IMEI / Serial / Mobile */}
              <div className="bg-slate-950 border border-slate-800 rounded-xl p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-violet-300 uppercase text-[11px]">
                    1. Lookup Previously Sold Device (Optional — search Invoice #, IMEI, Serial #, or Phone)
                  </span>
                  {originalInvoiceRef && (
                    <span className="px-2 py-0.5 bg-emerald-950 text-emerald-300 border border-emerald-700 rounded text-[11px] font-mono">
                      Linked Sale: {originalInvoiceRef}
                    </span>
                  )}
                </div>

                <div className="relative">
                  <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={lookupQuery}
                    onChange={(e) => setLookupQuery(e.target.value)}
                    placeholder="Type IMEI, serial #, original invoice INV-..., or customer mobile..."
                    className="w-full bg-slate-900 border border-slate-800 rounded-xl pl-9 pr-3 py-2 text-white"
                  />
                </div>

                {isLookingUp && <div className="text-slate-400 text-[11px]">Searching sales & catalog...</div>}

                {(lookupResults.sales.length > 0 || lookupResults.variants.length > 0) && (
                  <div className="space-y-2 max-h-44 overflow-y-auto border border-slate-800 rounded-xl p-2 bg-slate-900">
                    {lookupResults.sales.map((s) => (
                      <div key={s.id} className="p-2 rounded-lg bg-slate-950 border border-slate-800 space-y-1">
                        <div className="flex justify-between text-[11px] text-slate-400">
                          <span className="font-mono text-sky-400 font-bold">{s.invoiceNumber}</span>
                          <span>{s.customer?.name || 'Walk-in'} ({s.customer?.phone || '-'})</span>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {(s.items || []).map((it: any) => (
                            <button
                              key={it.id}
                              type="button"
                              onClick={() => handleSelectOriginalSaleItem(s, it)}
                              className="px-2.5 py-1 bg-slate-800 hover:bg-violet-900 border border-slate-700 rounded text-[11px] text-white"
                            >
                              Select: {it.variant?.product?.name || it.variant?.sku} (Sold LKR {Number(it.unitPrice).toFixed(0)}
                              {it.imeiNumber ? ` • IMEI ${it.imeiNumber}` : ''})
                            </button>
                          ))}
                        </div>
                      </div>
                    ))}
                    {lookupResults.variants.map((v) => (
                      <button
                        key={v.id}
                        type="button"
                        onClick={() => handleSelectCatalogVariantForTradeIn(v)}
                        className="w-full text-left p-2 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-800 flex justify-between"
                      >
                        <span className="text-white font-semibold">
                          Catalog: {v.product?.name || v.variantName} ({v.sku})
                        </span>
                        <span className="text-emerald-400">Retail LKR {Number(v.sellingPrice || 0).toFixed(0)}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Step 2: Branch, Warehouse & Customer */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="bg-slate-950 border border-slate-800 rounded-xl p-4 space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-400 uppercase mb-1">Branch *</label>
                      <select
                        value={branchId}
                        onChange={(e) => {
                          setBranchId(e.target.value);
                          setWarehouseId('');
                        }}
                        className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-white"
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
                        Restock Warehouse
                      </label>
                      <select
                        value={warehouseId}
                        onChange={(e) => setWarehouseId(e.target.value)}
                        className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-white"
                      >
                        <option value="">Branch Default Warehouse</option>
                        {warehouses
                          .filter((w) => !branchId || w.branchId === branchId)
                          .map((w) => (
                            <option key={w.id} value={w.id}>
                              {w.name} ({w.code})
                            </option>
                          ))}
                      </select>
                    </div>
                  </div>
                  <QuotationCustomerPicker customer={customer} onChange={setCustomer} />
                </div>

                {/* Step 3: Traded Item Specs & Valuation */}
                <div className="bg-slate-950 border border-slate-800 rounded-xl p-4 space-y-3">
                  <div className="font-bold text-white uppercase text-[11px]">
                    2. Traded-In Device Valuation & Stock Re-Entry
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <input
                      type="text"
                      value={itemName}
                      onChange={(e) => setItemName(e.target.value)}
                      placeholder="Device / Product Name *"
                      className="sm:col-span-2 bg-slate-900 border border-slate-800 rounded-lg px-3 py-2 text-white"
                      required
                    />
                    <input
                      type="text"
                      value={imeiNumber}
                      onChange={(e) => setImeiNumber(e.target.value)}
                      placeholder="IMEI Number (optional)"
                      className="bg-slate-900 border border-slate-800 rounded-lg px-3 py-1.5 text-sky-300 font-mono"
                    />
                    <input
                      type="text"
                      value={serialNumber}
                      onChange={(e) => setSerialNumber(e.target.value)}
                      placeholder="Serial Number (optional)"
                      className="bg-slate-900 border border-slate-800 rounded-lg px-3 py-1.5 text-indigo-300 font-mono"
                    />
                    <select
                      value={conditionGrade}
                      onChange={(e) => setConditionGrade(e.target.value)}
                      className="bg-slate-900 border border-slate-800 rounded-lg px-3 py-1.5 text-white"
                    >
                      <option value="EXCELLENT">Condition: EXCELLENT</option>
                      <option value="GOOD">Condition: GOOD</option>
                      <option value="FAIR">Condition: FAIR</option>
                      <option value="DAMAGED">Condition: DAMAGED / PARTS</option>
                    </select>
                    <input
                      type="text"
                      value={conditionNotes}
                      onChange={(e) => setConditionNotes(e.target.value)}
                      placeholder="Battery % / scratch notes..."
                      className="bg-slate-900 border border-slate-800 rounded-lg px-3 py-1.5 text-white"
                    />
                    <div>
                      <label className="block text-[10px] text-slate-400 uppercase mb-0.5">
                        Trade-In Valuation (Reduced Cost LKR) *
                      </label>
                      <input
                        type="number"
                        min="0.01"
                        step="0.01"
                        value={tradeInValue}
                        onChange={(e) => setTradeInValue(e.target.value)}
                        placeholder="e.g. 165000"
                        className="w-full bg-slate-900 border border-violet-700 rounded-lg px-3 py-1.5 text-white font-bold"
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] text-slate-400 uppercase mb-0.5">
                        Target Resale Price (LKR)
                      </label>
                      <input
                        type="number"
                        min="0.01"
                        step="0.01"
                        value={resaleSellingPrice}
                        onChange={(e) => setResaleSellingPrice(e.target.value)}
                        placeholder="e.g. 195000"
                        className="w-full bg-slate-900 border border-slate-800 rounded-lg px-3 py-1.5 text-emerald-400 font-bold"
                      />
                    </div>
                  </div>

                  <label className="inline-flex items-center space-x-2 text-[11px] text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={createDedicatedUsedItem}
                      onChange={(e) => setCreateDedicatedUsedItem(e.target.checked)}
                    />
                    <span>Create dedicated Pre-Owned / Trade-In SKU entry in inventory</span>
                  </label>
                </div>
              </div>

              {/* Step 4: Settlement Mode */}
              <div className="bg-slate-950 border border-slate-800 rounded-xl p-4 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3">
                  <span className="font-bold text-white uppercase text-[11px]">3. Settlement Action</span>
                  <div className="inline-flex bg-slate-900 border border-slate-800 rounded-xl p-0.5">
                    <button
                      type="button"
                      onClick={() => setSettlementMode('APPLY_TO_PURCHASE')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                        settlementMode === 'APPLY_TO_PURCHASE'
                          ? 'bg-violet-600 text-white'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      Apply to New Purchase / Phone Upgrade
                    </button>
                    <button
                      type="button"
                      onClick={() => setSettlementMode('ISSUE_CREDIT_NOTE')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                        settlementMode === 'ISSUE_CREDIT_NOTE'
                          ? 'bg-sky-600 text-white'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      Issue Credit Note for Later
                    </button>
                  </div>
                </div>

                {settlementMode === 'APPLY_TO_PURCHASE' ? (
                  <div className="space-y-4">
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3 items-end">
                      <div className="md:col-span-2">
                        <label className="block text-[11px] text-slate-400 uppercase font-semibold mb-1">
                          Pick Replacement / New Product (Name, SKU, IMEI, SN)
                        </label>
                        <input
                          type="text"
                          value={newProductQuery}
                          onChange={(e) => setNewProductQuery(e.target.value)}
                          placeholder="Search new phone or item..."
                          className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-slate-400 uppercase font-semibold mb-1">
                          Settlement Channel
                        </label>
                        <select
                          value={settlementChannel}
                          onChange={(e) => setSettlementChannel(e.target.value as any)}
                          className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-white"
                        >
                          <option value="INVOICE">Sales Invoice (Supports Partial/Credit)</option>
                          <option value="POS">POS Direct Settlement (Full Paid Only)</option>
                        </select>
                      </div>
                    </div>

                    {newCatalogOptions.length > 0 && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-36 overflow-y-auto">
                        {newCatalogOptions.slice(0, 12).map((opt) => (
                          <button
                            key={opt.variantId}
                            type="button"
                            onClick={() => handleAddNewPurchaseItem(opt)}
                            className="text-left p-2 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 hover:border-emerald-500 flex items-center justify-between gap-2"
                          >
                            <div className="min-w-0">
                              <div className="font-semibold text-white truncate">{opt.name}</div>
                              <div className="text-[10px] font-mono text-slate-400 truncate">
                                {opt.sku}
                                {opt.imeiNumber ? ` • IMEI ${opt.imeiNumber}` : ''}
                              </div>
                            </div>
                            <span className="text-emerald-400 font-bold shrink-0">
                              LKR {opt.sellingPrice.toFixed(0)}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}

                    {newItems.length > 0 && (
                      <div className="space-y-2">
                        {newItems.map((it, idx) => (
                          <div
                            key={it.variantId}
                            className="p-2.5 bg-slate-900 border border-slate-800 rounded-xl flex flex-wrap items-center gap-2"
                          >
                            <div className="flex-1 min-w-[160px]">
                              <div className="font-semibold text-white">{it.name}</div>
                              <div className="text-[10px] font-mono text-slate-400">{it.sku}</div>
                            </div>
                            <input
                              type="text"
                              value={it.imeiNumber}
                              onChange={(e) =>
                                setNewItems((prev) =>
                                  prev.map((row, i) => (i === idx ? { ...row, imeiNumber: e.target.value } : row)),
                                )
                              }
                              placeholder="New IMEI (opt)"
                              className="w-32 bg-slate-950 border border-slate-800 rounded px-2 py-1 text-[11px] text-sky-300"
                            />
                            <input
                              type="number"
                              min="1"
                              step="1"
                              value={it.quantity}
                              onChange={(e) =>
                                setNewItems((prev) =>
                                  prev.map((row, i) => (i === idx ? { ...row, quantity: e.target.value } : row)),
                                )
                              }
                              className="w-16 bg-slate-950 border border-slate-800 rounded px-2 py-1 text-center text-white"
                            />
                            <input
                              type="number"
                              min="0"
                              step="0.01"
                              value={it.unitPrice}
                              onChange={(e) =>
                                setNewItems((prev) =>
                                  prev.map((row, i) => (i === idx ? { ...row, unitPrice: e.target.value } : row)),
                                )
                              }
                              className="w-28 bg-slate-950 border border-slate-800 rounded px-2 py-1 text-right text-white"
                            />
                            <button
                              type="button"
                              onClick={() => setNewItems((prev) => prev.filter((_, i) => i !== idx))}
                              className="text-rose-400 hover:text-rose-300 p-1"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Net Difference Breakdown + Extra Payment */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-slate-800">
                      <div className="space-y-2">
                        <div className="flex justify-between text-slate-300">
                          <span>New Purchase Price:</span>
                          <span className="font-bold">LKR {tradeCalculations.newTotal.toFixed(2)}</span>
                        </div>
                        <div className="flex justify-between text-violet-300">
                          <span>Less Trade-In Valuation Deduction:</span>
                          <span className="font-bold">- LKR {tradeCalculations.valuation.toFixed(2)}</span>
                        </div>
                        <div className="flex justify-between text-sm font-black text-emerald-400 pt-1 border-t border-slate-800">
                          <span>Net Difference Customer Must Pay:</span>
                          <span>LKR {tradeCalculations.netDifferencePayable.toFixed(2)}</span>
                        </div>
                        {tradeCalculations.excessCredit > 0 && (
                          <div className="text-[11px] text-sky-400">
                            Excess LKR {tradeCalculations.excessCredit.toFixed(2)} will automatically issue an open Credit Note!
                          </div>
                        )}
                      </div>

                      <div className="space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-slate-300">
                            Balance Payment ({settlementChannel === 'POS' ? 'Must cover full net difference' : 'Full or Partial'})
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setExtraPayments([
                                {
                                  tenderType: 'CASH',
                                  amount: tradeCalculations.netDifferencePayable.toFixed(2),
                                  referenceNumber: '',
                                },
                              ])
                            }
                            className="text-emerald-400 hover:text-emerald-300 text-[11px] font-semibold"
                          >
                            Fill Net ({tradeCalculations.netDifferencePayable.toFixed(2)})
                          </button>
                        </div>

                        {extraPayments.map((p, idx) => (
                          <div key={idx} className="flex gap-2">
                            <select
                              value={p.tenderType}
                              onChange={(e) =>
                                setExtraPayments((prev) =>
                                  prev.map((row, i) =>
                                    i === idx ? { ...row, tenderType: e.target.value as any } : row,
                                  ),
                                )
                              }
                              className="bg-slate-900 border border-slate-800 rounded-lg px-2 py-1.5 text-white"
                            >
                              <option value="CASH">CASH</option>
                              <option value="CARD">CARD</option>
                              <option value="BANK_TRANSFER">BANK TRANSFER</option>
                            </select>
                            <input
                              type="number"
                              min="0"
                              step="0.01"
                              value={p.amount}
                              onChange={(e) =>
                                setExtraPayments((prev) =>
                                  prev.map((row, i) => (i === idx ? { ...row, amount: e.target.value } : row)),
                                )
                              }
                              placeholder="Amount"
                              className="flex-1 bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1.5 text-white text-right"
                            />
                            <input
                              type="text"
                              value={p.referenceNumber}
                              onChange={(e) =>
                                setExtraPayments((prev) =>
                                  prev.map((row, i) =>
                                    i === idx ? { ...row, referenceNumber: e.target.value } : row,
                                  ),
                                )
                              }
                              placeholder="Ref #"
                              className="w-24 bg-slate-900 border border-slate-800 rounded-lg px-2 py-1.5 text-white"
                            />
                          </div>
                        ))}
                        <input
                          type="text"
                          value={tradeNotes}
                          onChange={(e) => setTradeNotes(e.target.value)}
                          placeholder="Invoice note (optional)"
                          className="w-full bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1.5 text-white"
                        />
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="p-4 rounded-xl bg-sky-950/30 border border-sky-800/50 text-sky-200 space-y-1">
                    <div className="font-bold">
                      A Customer Credit Note of LKR {tradeCalculations.valuation.toFixed(2)} will be issued immediately.
                    </div>
                    <div className="text-[11px] text-sky-300/80">
                      The traded-in unit will also return to warehouse inventory at cost price LKR{' '}
                      {tradeCalculations.valuation.toFixed(2)} ready for resale.
                    </div>
                  </div>
                )}
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsCreateOpen(false)}
                  className="px-4 py-2 bg-slate-800 text-slate-300 rounded-xl font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-5 py-2 bg-violet-600 hover:bg-violet-500 disabled:opacity-50 text-white rounded-xl font-bold flex items-center space-x-2"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>{isSubmitting ? 'Processing...' : 'Complete Trade-In'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* VIEW TRADE-IN SLIP MODAL */}
      {viewTradeIn && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-xl max-h-[90vh] flex flex-col overflow-hidden">
            <div className="p-4 border-b border-slate-800 bg-slate-950 flex items-center justify-between print:hidden">
              <h3 className="text-sm font-bold text-white">{viewTradeIn.tradeInNumber}</h3>
              <button onClick={() => setViewTradeIn(null)} className="text-slate-400 hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-6 bg-white text-slate-900 text-xs space-y-4 overflow-y-auto">
              <div className="flex justify-between border-b pb-3">
                <div>
                  <h2 className="text-lg font-black uppercase">Trade-In Valuation Slip</h2>
                  <div className="text-slate-600">{viewTradeIn.branch?.name}</div>
                </div>
                <div className="text-right">
                  <div className="font-mono font-bold text-base">{viewTradeIn.tradeInNumber}</div>
                  <div>{new Date(viewTradeIn.createdAt).toLocaleDateString()}</div>
                  <div className="font-bold">{viewTradeIn.status}</div>
                </div>
              </div>
              <div className="p-3 bg-slate-50 rounded-lg border space-y-1">
                <div><strong>Customer:</strong> {viewTradeIn.customer?.name || 'Walk-in'} {viewTradeIn.customer?.phone ? `(${viewTradeIn.customer.phone})` : ''}</div>
                <div><strong>Device Received:</strong> {viewTradeIn.itemName}</div>
                {(viewTradeIn.imeiNumber || viewTradeIn.serialNumber) && (
                  <div className="font-mono text-[11px]">
                    {viewTradeIn.imeiNumber ? `IMEI: ${viewTradeIn.imeiNumber} ` : ''}
                    {viewTradeIn.serialNumber ? `SN: ${viewTradeIn.serialNumber}` : ''}
                  </div>
                )}
                <div><strong>Condition:</strong> {viewTradeIn.conditionGrade || 'GOOD'} {viewTradeIn.conditionNotes ? `— ${viewTradeIn.conditionNotes}` : ''}</div>
                <div><strong>Inventory Batch:</strong> {viewTradeIn.restockedBatchNo || '-'}</div>
              </div>
              <div className="p-3 border rounded-lg space-y-1.5">
                <div className="flex justify-between">
                  <span>Trade-In Valuation Credited (Inventory Cost):</span>
                  <strong className="text-violet-700">LKR {Number(viewTradeIn.tradeInValue || 0).toFixed(2)}</strong>
                </div>
                <div className="flex justify-between">
                  <span>Target Resale Selling Price:</span>
                  <strong className="text-emerald-700">LKR {Number(viewTradeIn.resaleSellingPrice || 0).toFixed(2)}</strong>
                </div>
                {viewTradeIn.targetSale && (
                  <div className="flex justify-between pt-1 border-t">
                    <span>Applied to Purchase Invoice ({viewTradeIn.targetSale.invoiceNumber}):</span>
                    <strong>
                      Total LKR {Number(viewTradeIn.targetSale.totalAmount || 0).toFixed(2)} ({viewTradeIn.targetSale.status})
                    </strong>
                  </div>
                )}
                {viewTradeIn.creditNote && (
                  <div className="flex justify-between pt-1 border-t">
                    <span>Credit Note Issued ({viewTradeIn.creditNote.creditNoteNumber}):</span>
                    <strong>Remaining LKR {Number(viewTradeIn.creditNote.remainingAmount || 0).toFixed(2)}</strong>
                  </div>
                )}
              </div>
            </div>
            <div className="p-4 border-t border-slate-800 bg-slate-950 flex justify-end gap-2 print:hidden">
              <button
                onClick={() => handleDownloadSlip(viewTradeIn)}
                className="px-3.5 py-2 bg-slate-800 hover:bg-slate-700 text-white rounded-xl text-xs font-semibold flex items-center space-x-1.5"
              >
                <Download className="w-3.5 h-3.5 text-emerald-400" />
                <span>Download HTML</span>
              </button>
              <button
                onClick={() => window.print()}
                className="px-3.5 py-2 bg-violet-600 hover:bg-violet-500 text-white rounded-xl text-xs font-bold flex items-center space-x-1.5"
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
