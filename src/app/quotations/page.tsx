'use client';

import React, { useEffect, useState, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  FileText,
  Plus,
  Search,
  RefreshCw,
  X,
  CheckCircle2,
  AlertCircle,
  Trash2,
  Eye,
  Calendar,
} from 'lucide-react';
import { apiClient } from '../../lib/api-client';
import { useAuthStore } from '../../lib/auth-store';
import { posDb, CachedProduct, CachedVariant, pullCatalogDelta } from '../../lib/pos-db';
import { Pagination } from '../../components/Pagination';
import { TableSkeleton } from '../../components/TableSkeleton';
import { EmptyState } from '../../components/EmptyState';
import {
  QuotationCustomerPicker,
  SelectedQuoteCustomer,
} from '../../components/QuotationCustomerPicker';

interface QuoteDraftLine {
  variantId: string;
  sku: string;
  name: string;
  unit: string;
  catalogPrice: number;
  unitPrice: string;
  quantity: string;
  discountAmount: string;
  notes: string;
}

export default function QuotationsPage() {
  const router = useRouter();
  const { isAuthenticated, branch } = useAuthStore();

  const [quotations, setQuotations] = useState<any[]>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(20);
  const [totalPages, setTotalPages] = useState(1);
  const [totalItems, setTotalItems] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Catalog for Create Quotation Modal
  const [products, setProducts] = useState<CachedProduct[]>([]);
  const [variants, setVariants] = useState<CachedVariant[]>([]);

  // Create Quotation Modal
  const [isBuilderOpen, setIsBuilderOpen] = useState(false);
  const [quoteCustomer, setQuoteCustomer] = useState<SelectedQuoteCustomer | null>(null);
  const [quoteValidUntil, setQuoteValidUntil] = useState(
    new Date(Date.now() + 7 * 86400000).toISOString().split('T')[0],
  );
  const [quoteBillDiscount, setQuoteBillDiscount] = useState('0');
  const [quoteNotes, setQuoteNotes] = useState('');
  const [quoteLines, setQuoteLines] = useState<QuoteDraftLine[]>([]);
  const [variantSearch, setVariantSearch] = useState('');
  const [isSavingQuote, setIsSavingQuote] = useState(false);
  const [builderError, setBuilderError] = useState<string | null>(null);

  useEffect(() => {
    if (!isAuthenticated) {
      router.push('/login');
    }
  }, [isAuthenticated, router]);

  const loadCatalog = async () => {
    try {
      await pullCatalogDelta().catch(() => {});
      setProducts(await posDb.products.toArray());
      setVariants(await posDb.variants.toArray());
    } catch {
      // ignore
    }
  };

  const fetchQuotations = async () => {
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const params = new URLSearchParams();
      params.set('page', String(page));
      params.set('limit', String(limit));
      if (search.trim()) params.set('search', search.trim());
      if (statusFilter) params.set('status', statusFilter);

      const res = await apiClient<any>(`/pos/quotations?${params.toString()}`);
      setQuotations(res?.items || (Array.isArray(res) ? res : []));
      if (res?.meta) {
        setTotalPages(res.meta.totalPages || 1);
        setTotalItems(res.meta.total || 0);
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to load quotation invoices.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (isAuthenticated) {
      loadCatalog();
    }
  }, [isAuthenticated]);

  useEffect(() => {
    if (isAuthenticated) {
      fetchQuotations();
    }
  }, [isAuthenticated, page, limit, statusFilter]);

  const filteredBuilderVariants = useMemo(() => {
    const q = variantSearch.trim().toLowerCase();
    if (!q) return variants.slice(0, 12);
    return variants
      .filter((v) => {
        const prod = products.find((p) => p.id === v.productId);
        return (
          v.sku.toLowerCase().includes(q) ||
          v.variantName.toLowerCase().includes(q) ||
          (prod?.name || '').toLowerCase().includes(q)
        );
      })
      .slice(0, 12);
  }, [variants, products, variantSearch]);

  const openCreateModal = () => {
    setQuoteCustomer(null);
    setQuoteValidUntil(new Date(Date.now() + 7 * 86400000).toISOString().split('T')[0]);
    setQuoteBillDiscount('0');
    setQuoteNotes('');
    setQuoteLines([]);
    setVariantSearch('');
    setBuilderError(null);
    setIsBuilderOpen(true);
  };

  const handleAddVariantToQuote = (v: CachedVariant) => {
    const prod = products.find((p) => p.id === v.productId);
    setQuoteLines((prev) => {
      const idx = prev.findIndex((l) => l.variantId === v.id);
      if (idx >= 0) {
        return prev.map((l, i) =>
          i === idx ? { ...l, quantity: String(Number(l.quantity || 0) + 1) } : l,
        );
      }
      return [
        ...prev,
        {
          variantId: v.id,
          sku: v.sku,
          name: prod?.name || v.variantName,
          unit: prod?.unit || 'PCS',
          catalogPrice: Number(v.sellingPrice || 0),
          unitPrice: String(Number(v.sellingPrice || 0)),
          quantity: '1',
          discountAmount: '0',
          notes: '',
        },
      ];
    });
    setVariantSearch('');
  };

  const quotePreviewTotals = useMemo(() => {
    let sub = 0;
    let itemDisc = 0;
    for (const line of quoteLines) {
      const qty = Math.max(0, Number(line.quantity || 0));
      const price = Math.max(0, Number(line.unitPrice || 0));
      const disc = Math.max(0, Number(line.discountAmount || 0));
      sub += qty * price;
      itemDisc += Math.min(qty * price, disc);
    }
    const billDisc = Math.max(0, Number(quoteBillDiscount || 0));
    const total = Math.max(0, sub - itemDisc - billDisc);
    return {
      subtotal: Math.round(sub * 100) / 100,
      discountTotal: Math.round((itemDisc + billDisc) * 100) / 100,
      grandTotal: Math.round(total * 100) / 100,
    };
  }, [quoteLines, quoteBillDiscount]);

  const handleSaveQuotation = async (e: React.FormEvent) => {
    e.preventDefault();
    setBuilderError(null);
    if (quoteLines.length === 0) {
      setBuilderError('Add at least one item to the quotation.');
      return;
    }

    const itemsPayload = quoteLines.map((l) => ({
      variantId: l.variantId,
      quantity: Number(l.quantity || 0),
      unitPrice: Number(l.unitPrice || 0),
      discountAmount: Number(l.discountAmount || 0),
      notes: l.notes.trim() || undefined,
    }));

    if (itemsPayload.some((i) => i.quantity <= 0 || i.unitPrice < 0)) {
      setBuilderError('All items must have quantity > 0 and unit price >= 0.');
      return;
    }

    setIsSavingQuote(true);
    try {
      const created = await apiClient<any>('/pos/quotations', {
        method: 'POST',
        body: {
          branchId: branch?.id || undefined,
          warehouseId: branch?.defaultWarehouseId || undefined,
          customerId: quoteCustomer?.id || undefined,
          validUntil: quoteValidUntil || undefined,
          discountAmount: Number(quoteBillDiscount || 0),
          notes: quoteNotes.trim() || undefined,
          items: itemsPayload,
        },
      });
      setSuccessMsg(`Quotation ${created.quotationNumber} created!`);
      setIsBuilderOpen(false);
      await fetchQuotations();
    } catch (err: any) {
      setBuilderError(err.message || 'Failed to save quotation.');
    } finally {
      setIsSavingQuote(false);
    }
  };

  const statusBadge = (status: string) => {
    switch (status) {
      case 'OPEN':
        return 'bg-sky-950 text-sky-300 border-sky-800';
      case 'PARTIALLY_CONVERTED':
        return 'bg-amber-950 text-amber-300 border-amber-800';
      case 'CONVERTED':
        return 'bg-emerald-950 text-emerald-300 border-emerald-800';
      case 'CANCELLED':
        return 'bg-rose-950 text-rose-300 border-rose-800';
      default:
        return 'bg-slate-800 text-slate-300 border-slate-700';
    }
  };

  return (
    <div className="flex-1 bg-slate-950 p-6 max-w-7xl mx-auto w-full space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-800 pb-4">
        <div className="flex items-center space-x-3">
          <div className="w-11 h-11 rounded-xl bg-sky-950 border border-sky-800 text-sky-400 flex items-center justify-center">
            <FileText className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-white tracking-tight">Quotation Invoices</h1>
            <p className="text-xs text-slate-400 mt-0.5">
              Create custom-priced price quotes; click any quotation row to view details, print, edit, or convert to sale
            </p>
          </div>
        </div>
        <div className="flex items-center space-x-2.5">
          <button
            type="button"
            onClick={openCreateModal}
            className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold px-4 py-2.5 rounded-xl text-xs sm:text-sm flex items-center space-x-2 transition shadow-sm"
          >
            <Plus className="w-4 h-4" />
            <span>New Quotation Invoice</span>
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="bg-rose-950/70 border border-rose-800 text-rose-200 rounded-xl px-4 py-3 text-sm flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
            <span>{errorMsg}</span>
          </div>
          <button onClick={() => setErrorMsg(null)} className="text-rose-400 hover:text-white text-xs">
            Dismiss
          </button>
        </div>
      )}

      {successMsg && (
        <div className="bg-emerald-950/70 border border-emerald-800 text-emerald-200 rounded-xl px-4 py-3 text-sm flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{successMsg}</span>
          </div>
          <button onClick={() => setSuccessMsg(null)} className="text-emerald-400 hover:text-white text-xs">
            Dismiss
          </button>
        </div>
      )}

      {/* Search & Status Filters */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setPage(1);
            fetchQuotations();
          }}
          className="flex-1 flex space-x-2"
        >
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search quotation # (QUO-...), customer name or mobile..."
              className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-9 pr-4 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
            />
          </div>
          <button
            type="submit"
            className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold border border-slate-700 transition"
          >
            Search
          </button>
        </form>

        <div className="flex items-center space-x-2">
          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-emerald-500"
          >
            <option value="">All Statuses</option>
            <option value="OPEN">Open</option>
            <option value="PARTIALLY_CONVERTED">Partially Converted</option>
            <option value="CONVERTED">Converted to Sale</option>
            <option value="CANCELLED">Cancelled</option>
          </select>

          <button
            type="button"
            onClick={fetchQuotations}
            className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 transition"
            title="Refresh"
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Quotations Table (View Only + Row Click Navigation) */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden">
        {!isLoading && quotations.length === 0 ? (
          <EmptyState
            icon={FileText}
            title="No quotation invoices found"
            description="Create a quotation invoice with custom pricing to share with a customer and convert selected items into a sale later."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-950 text-slate-400 uppercase font-semibold border-b border-slate-800 text-[11px]">
                  <th className="py-3.5 px-4">Quotation #</th>
                  <th className="py-3.5 px-4">Customer</th>
                  <th className="py-3.5 px-4">Items</th>
                  <th className="py-3.5 px-4">Valid Until</th>
                  <th className="py-3.5 px-4">Total (LKR)</th>
                  <th className="py-3.5 px-4">Status</th>
                  <th className="py-3.5 px-4 text-right">View</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800">
                {isLoading ? (
                  <TableSkeleton rows={6} columns={7} theme="dark" />
                ) : (
                  quotations.map((q) => (
                  <tr
                    key={q.id}
                    onClick={() => router.push(`/quotations/${q.id}`)}
                    className="hover:bg-slate-850 transition cursor-pointer group"
                  >
                    <td className="py-3.5 px-4">
                      <div className="font-mono font-bold text-white group-hover:text-emerald-400 transition">
                        {q.quotationNumber}
                      </div>
                      <div className="text-[10px] text-slate-500">
                        {new Date(q.createdAt).toLocaleString()}
                      </div>
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="font-semibold text-white">
                        {q.customer?.name || 'Walk-in Customer'}
                      </div>
                      <div className="text-[10px] text-slate-400 font-mono">
                        {q.customer?.phone || q.customer?.code || 'Walk-in'}
                      </div>
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="text-slate-200 font-semibold">
                        {(q.items || []).length} line(s)
                      </div>
                      {q.convertedSales?.length > 0 && (
                        <div className="text-[10px] text-emerald-400 font-mono">
                          Invoices: {q.convertedSales.map((s: any) => s.invoiceNumber).join(', ')}
                        </div>
                      )}
                    </td>
                    <td className="py-3.5 px-4">
                      {q.validUntil ? (
                        <span className="inline-flex items-center space-x-1 text-slate-300">
                          <Calendar className="w-3 h-3 text-slate-500" />
                          <span>{new Date(q.validUntil).toISOString().slice(0, 10)}</span>
                        </span>
                      ) : (
                        <span className="text-slate-500">No expiry</span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 font-mono font-bold text-emerald-400">
                      LKR{' '}
                      {Number(q.totalAmount || 0).toLocaleString(undefined, {
                        minimumFractionDigits: 2,
                      })}
                    </td>
                    <td className="py-3.5 px-4">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${statusBadge(
                          q.status,
                        )}`}
                      >
                        {q.status.replace('_', ' ')}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-right" onClick={(e) => e.stopPropagation()}>
                      <Link
                        href={`/quotations/${q.id}`}
                        className="inline-flex items-center space-x-1 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-[11px] font-semibold transition"
                      >
                        <Eye className="w-3.5 h-3.5 text-sky-400" />
                        <span>View</span>
                      </Link>
                    </td>
                  </tr>
                ))
                )}
              </tbody>
            </table>
          </div>
        )}

        {totalItems > 0 && (
          <div className="p-4 border-t border-slate-800">
            <Pagination
              currentPage={page}
              totalPages={totalPages}
              totalItems={totalItems}
              limit={limit}
              onPageChange={setPage}
              onLimitChange={(l) => {
                setLimit(l);
                setPage(1);
              }}
            />
          </div>
        )}
      </div>

      {/* CREATE QUOTATION INVOICE MODAL */}
      {isBuilderOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5 overflow-y-auto">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-4xl max-h-[92vh] flex flex-col shadow-2xl overflow-hidden my-auto">
            <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between shrink-0">
              <div className="flex items-center space-x-2.5">
                <FileText className="w-5 h-5 text-sky-400" />
                <div>
                  <h3 className="text-base font-bold text-white">New Quotation Invoice</h3>
                  <p className="text-[11px] text-slate-400">
                    Set custom quoted unit prices per item (does not deduct stock until converted to sale)
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsBuilderOpen(false)}
                className="text-slate-400 hover:text-white p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveQuotation} className="flex-1 overflow-y-auto p-6 space-y-5 text-xs">
              {builderError && (
                <div className="p-3 bg-rose-950 border border-rose-800 rounded-xl text-rose-200 flex items-center space-x-2">
                  <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
                  <span>{builderError}</span>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
                <QuotationCustomerPicker customer={quoteCustomer} onChange={setQuoteCustomer} />

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-300 mb-1">Valid Until</label>
                    <input
                      type="date"
                      value={quoteValidUntil}
                      onChange={(e) => setQuoteValidUntil(e.target.value)}
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-white focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-300 mb-1">Bill Discount (LKR)</label>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={quoteBillDiscount}
                      onChange={(e) => setQuoteBillDiscount(e.target.value)}
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-white font-mono focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                </div>
              </div>

              {/* Add Item Search Picker */}
              <div className="bg-slate-950 border border-slate-800 rounded-xl p-3.5 space-y-2.5">
                <label className="block font-bold text-slate-300 uppercase text-[11px]">
                  Add Items to Quotation
                </label>
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    value={variantSearch}
                    onChange={(e) => setVariantSearch(e.target.value)}
                    placeholder="Search catalog by item name or SKU to add..."
                    className="w-full bg-slate-900 border border-slate-800 rounded-xl pl-9 pr-4 py-2 text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-40 overflow-y-auto pt-1">
                  {filteredBuilderVariants.map((v) => {
                    const prod = products.find((p) => p.id === v.productId);
                    return (
                      <button
                        key={v.id}
                        type="button"
                        onClick={() => handleAddVariantToQuote(v)}
                        className="p-2 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 hover:border-emerald-500 text-left flex items-center justify-between transition"
                      >
                        <div className="min-w-0 pr-2">
                          <div className="font-semibold text-white truncate">
                            {prod?.name || v.variantName}
                          </div>
                          <div className="text-[10px] text-slate-400 font-mono">
                            {v.sku} · LKR {Number(v.sellingPrice).toFixed(2)}
                          </div>
                        </div>
                        <Plus className="w-4 h-4 text-emerald-400 shrink-0" />
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Quoted Items Table (Editable Custom Prices) */}
              <div className="border border-slate-800 rounded-xl overflow-hidden">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-950 text-slate-400 text-[10px] uppercase border-b border-slate-800">
                      <th className="py-2.5 px-3">Item</th>
                      <th className="py-2.5 px-3 w-24">Qty</th>
                      <th className="py-2.5 px-3 w-32">Custom Unit Price (LKR)</th>
                      <th className="py-2.5 px-3 w-28">Line Disc (LKR)</th>
                      <th className="py-2.5 px-3 text-right">Line Total</th>
                      <th className="py-2.5 px-3 w-10"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800 bg-slate-900">
                    {quoteLines.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-6 text-center text-slate-500">
                          No items added yet. Click any catalog item above to add it.
                        </td>
                      </tr>
                    ) : (
                      quoteLines.map((line, idx) => {
                        const lineNet = Math.max(
                          0,
                          Number(line.quantity || 0) * Number(line.unitPrice || 0) -
                            Number(line.discountAmount || 0),
                        );
                        return (
                          <tr key={line.variantId}>
                            <td className="py-2.5 px-3">
                              <div className="font-semibold text-white">{line.name}</div>
                              <div className="text-[10px] text-slate-400 font-mono">
                                {line.sku} · Catalog: LKR {line.catalogPrice.toFixed(2)}
                              </div>
                            </td>
                            <td className="py-2.5 px-3">
                              <input
                                type="number"
                                min="0.001"
                                step="0.001"
                                value={line.quantity}
                                onChange={(e) =>
                                  setQuoteLines((prev) =>
                                    prev.map((l, i) => (i === idx ? { ...l, quantity: e.target.value } : l)),
                                  )
                                }
                                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2 py-1 text-white font-mono"
                              />
                            </td>
                            <td className="py-2.5 px-3">
                              <input
                                type="number"
                                min="0"
                                step="0.01"
                                value={line.unitPrice}
                                onChange={(e) =>
                                  setQuoteLines((prev) =>
                                    prev.map((l, i) =>
                                      i === idx ? { ...l, unitPrice: e.target.value } : l,
                                    ),
                                  )
                                }
                                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2 py-1 text-emerald-400 font-bold font-mono"
                              />
                            </td>
                            <td className="py-2.5 px-3">
                              <input
                                type="number"
                                min="0"
                                step="0.01"
                                value={line.discountAmount}
                                onChange={(e) =>
                                  setQuoteLines((prev) =>
                                    prev.map((l, i) =>
                                      i === idx ? { ...l, discountAmount: e.target.value } : l,
                                    ),
                                  )
                                }
                                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2 py-1 text-amber-300 font-mono"
                              />
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono font-bold text-white">
                              LKR {lineNet.toFixed(2)}
                            </td>
                            <td className="py-2.5 px-3 text-right">
                              <button
                                type="button"
                                onClick={() =>
                                  setQuoteLines((prev) => prev.filter((_, i) => i !== idx))
                                }
                                className="text-slate-500 hover:text-rose-400 p-1"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>

              <div>
                <label className="block font-semibold text-slate-300 mb-1">Notes / Terms</label>
                <textarea
                  rows={2}
                  value={quoteNotes}
                  onChange={(e) => setQuoteNotes(e.target.value)}
                  placeholder="Delivery terms, price lock notes..."
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-white"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4 pt-3 border-t border-slate-800">
                <div className="space-y-0.5">
                  <div className="text-slate-400">
                    Subtotal:{' '}
                    <strong className="text-white font-mono">
                      LKR {quotePreviewTotals.subtotal.toFixed(2)}
                    </strong>{' '}
                    · Discounts:{' '}
                    <strong className="text-amber-400 font-mono">
                      LKR {quotePreviewTotals.discountTotal.toFixed(2)}
                    </strong>
                  </div>
                  <div className="text-base font-black text-emerald-400 font-mono">
                    Quoted Total: LKR {quotePreviewTotals.grandTotal.toFixed(2)}
                  </div>
                </div>
                <div className="flex items-center space-x-2.5">
                  <button
                    type="button"
                    onClick={() => setIsBuilderOpen(false)}
                    className="px-4 py-2.5 rounded-xl border border-slate-700 bg-slate-950 text-slate-300 font-semibold"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSavingQuote || quoteLines.length === 0}
                    className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white font-bold transition"
                  >
                    {isSavingQuote ? 'Saving...' : 'Save Quotation Invoice'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
