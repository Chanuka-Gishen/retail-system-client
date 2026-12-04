'use client';

import React, { useEffect, useState, useMemo } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  ArrowLeft,
  FileText,
  Printer,
  Edit3,
  ShoppingCart,
  Ban,
  CheckCircle2,
  AlertCircle,
  Search,
  Plus,
  Trash2,
  Check,
  ArrowRight,
  X,
  Calendar,
} from 'lucide-react';
import { apiClient } from '../../../lib/api-client';
import { useAuthStore } from '../../../lib/auth-store';
import { usePosCartStore, CartLineItem } from '../../../lib/pos-cart-store';
import { posDb, CachedProduct, CachedVariant, pullCatalogDelta } from '../../../lib/pos-db';
import {
  QuotationCustomerPicker,
  SelectedQuoteCustomer,
} from '../../../components/QuotationCustomerPicker';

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

interface ConvertLineState {
  quotationItemId: string;
  variantId: string;
  sku: string;
  name: string;
  unit: string;
  quotedQty: number;
  convertedQty: number;
  remainingQty: number;
  selected: boolean;
  quantity: string;
  unitPrice: string;
  discountAmount: number;
  taxRate: number;
  isInclusiveTax: boolean;
}

export default function QuotationDetailPage() {
  const params = useParams();
  const quotationId = params?.id as string;
  const router = useRouter();
  const { isAuthenticated, branch, cashSessionId, posTerminalId } = useAuthStore();
  const cart = usePosCartStore();

  const [quotation, setQuotation] = useState<any | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Catalog for Editing
  const [products, setProducts] = useState<CachedProduct[]>([]);
  const [variants, setVariants] = useState<CachedVariant[]>([]);

  // Edit Quotation Modal
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [editCustomer, setEditCustomer] = useState<SelectedQuoteCustomer | null>(null);
  const [editValidUntil, setEditValidUntil] = useState('');
  const [editBillDiscount, setEditBillDiscount] = useState('0');
  const [editNotes, setEditNotes] = useState('');
  const [editLines, setEditLines] = useState<QuoteDraftLine[]>([]);
  const [variantSearch, setVariantSearch] = useState('');
  const [isSavingEdit, setIsSavingEdit] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  // Convert to Sale Modal (Item-Selective)
  const [isConvertOpen, setIsConvertOpen] = useState(false);
  const [convertLines, setConvertLines] = useState<ConvertLineState[]>([]);
  const [convertBillDiscount, setConvertBillDiscount] = useState('0');
  const [convertTenderType, setConvertTenderType] = useState<'CASH' | 'CARD' | 'CREDIT'>('CASH');
  const [convertCardRef, setConvertCardRef] = useState('');
  const [isConverting, setIsConverting] = useState(false);
  const [convertError, setConvertError] = useState<string | null>(null);

  useEffect(() => {
    if (!isAuthenticated) {
      router.push('/login');
    }
  }, [isAuthenticated, router]);

  const loadQuotation = async () => {
    if (!quotationId) return;
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const data = await apiClient<any>(`/pos/quotations/${quotationId}`);
      setQuotation(data);
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to load quotation details.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (isAuthenticated && quotationId) {
      loadQuotation();
      pullCatalogDelta()
        .then(async () => {
          setProducts(await posDb.products.toArray());
          setVariants(await posDb.variants.toArray());
        })
        .catch(() => {});
    }
  }, [isAuthenticated, quotationId]);

  const filteredEditVariants = useMemo(() => {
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

  const openEditModal = () => {
    if (!quotation) return;
    setEditCustomer(
      quotation.customer
        ? {
            id: quotation.customer.id,
            code: quotation.customer.code,
            name: quotation.customer.name,
            phone: quotation.customer.phone,
          }
        : null,
    );
    setEditValidUntil(
      quotation.validUntil ? new Date(quotation.validUntil).toISOString().split('T')[0] : '',
    );
    const itemDiscSum = (quotation.items || []).reduce(
      (s: number, i: any) => s + Number(i.discountAmount || 0),
      0,
    );
    const billDisc = Math.max(0, Number(quotation.discountAmount || 0) - itemDiscSum);
    setEditBillDiscount(billDisc.toFixed(2));
    setEditNotes(quotation.notes || '');
    setEditLines(
      (quotation.items || []).map((i: any) => ({
        variantId: i.variantId,
        sku: i.variant?.sku || '',
        name: i.variant?.product?.name || i.variant?.variantName || 'Item',
        unit: i.variant?.product?.unit || 'PCS',
        catalogPrice: Number(i.variant?.sellingPrice || i.unitPrice || 0),
        unitPrice: String(Number(i.unitPrice || 0)),
        quantity: String(Number(i.quantity || 1)),
        discountAmount: String(Number(i.discountAmount || 0)),
        notes: i.notes || '',
      })),
    );
    setVariantSearch('');
    setEditError(null);
    setIsEditOpen(true);
  };

  const handleAddVariantToEdit = (v: CachedVariant) => {
    const prod = products.find((p) => p.id === v.productId);
    setEditLines((prev) => {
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

  const editPreviewTotals = useMemo(() => {
    let sub = 0;
    let itemDisc = 0;
    for (const line of editLines) {
      const qty = Math.max(0, Number(line.quantity || 0));
      const price = Math.max(0, Number(line.unitPrice || 0));
      const disc = Math.max(0, Number(line.discountAmount || 0));
      sub += qty * price;
      itemDisc += Math.min(qty * price, disc);
    }
    const billDisc = Math.max(0, Number(editBillDiscount || 0));
    const total = Math.max(0, sub - itemDisc - billDisc);
    return {
      subtotal: Math.round(sub * 100) / 100,
      discountTotal: Math.round((itemDisc + billDisc) * 100) / 100,
      grandTotal: Math.round(total * 100) / 100,
    };
  }, [editLines, editBillDiscount]);

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quotation) return;
    setEditError(null);
    if (editLines.length === 0) {
      setEditError('Add at least one item to the quotation.');
      return;
    }

    const itemsPayload = editLines.map((l) => ({
      variantId: l.variantId,
      quantity: Number(l.quantity || 0),
      unitPrice: Number(l.unitPrice || 0),
      discountAmount: Number(l.discountAmount || 0),
      notes: l.notes.trim() || undefined,
    }));

    if (itemsPayload.some((i) => i.quantity <= 0 || i.unitPrice < 0)) {
      setEditError('All items must have quantity > 0 and unit price >= 0.');
      return;
    }

    setIsSavingEdit(true);
    try {
      const updated = await apiClient<any>(`/pos/quotations/${quotation.id}`, {
        method: 'PUT',
        body: {
          customerId: editCustomer?.id || null,
          validUntil: editValidUntil || null,
          discountAmount: Number(editBillDiscount || 0),
          notes: editNotes.trim(),
          items: itemsPayload,
        },
      });
      setQuotation(updated);
      setIsEditOpen(false);
      setSuccessMsg(`Quotation ${updated.quotationNumber} updated.`);
    } catch (err: any) {
      setEditError(err.message || 'Failed to update quotation.');
    } finally {
      setIsSavingEdit(false);
    }
  };

  const openConvertModal = () => {
    if (!quotation) return;
    setConvertError(null);
    setConvertTenderType('CASH');
    setConvertCardRef('');

    const itemDiscSum = (quotation.items || []).reduce(
      (s: number, i: any) => s + Number(i.discountAmount || 0),
      0,
    );
    const remainingBillDisc =
      quotation.status === 'OPEN'
        ? Math.max(0, Number(quotation.discountAmount || 0) - itemDiscSum)
        : 0;
    setConvertBillDiscount(remainingBillDisc.toFixed(2));

    const lines: ConvertLineState[] = (quotation.items || []).map((i: any) => {
      const quotedQty = Number(i.quantity || 0);
      const convertedQty = Number(i.convertedQuantity || 0);
      const remainingQty = Math.max(0, Math.round((quotedQty - convertedQty) * 1000) / 1000);
      const taxRate = Number(i.variant?.product?.taxProfile?.ratePercentage || 0);
      const isInclusiveTax = i.variant?.product?.taxProfile
        ? Boolean(i.variant.product.taxProfile.isInclusive)
        : true;
      return {
        quotationItemId: i.id,
        variantId: i.variantId,
        sku: i.variant?.sku || '',
        name: i.variant?.product?.name || i.variant?.variantName || 'Item',
        unit: i.variant?.product?.unit || 'PCS',
        quotedQty,
        convertedQty,
        remainingQty,
        selected: remainingQty > 0,
        quantity: remainingQty > 0 ? String(remainingQty) : '0',
        unitPrice: String(Number(i.unitPrice || 0)),
        discountAmount: Number(i.discountAmount || 0),
        taxRate,
        isInclusiveTax,
      };
    });
    setConvertLines(lines);
    setIsConvertOpen(true);
  };

  const convertSelectedSummary = useMemo(() => {
    let subtotal = 0;
    let taxTotal = 0;
    let lineDiscTotal = 0;
    let selectedCount = 0;

    for (const line of convertLines) {
      if (!line.selected || line.remainingQty <= 0) continue;
      const qty = Math.min(line.remainingQty, Math.max(0, Number(line.quantity || 0)));
      if (qty <= 0) continue;
      selectedCount++;
      const price = Math.max(0, Number(line.unitPrice || 0));
      const gross = Math.round(qty * price * 100) / 100;
      const disc = Math.round(line.discountAmount * (qty / (line.quotedQty || 1)) * 100) / 100;
      const net = Math.max(0, Math.round((gross - disc) * 100) / 100);
      let tax = 0;
      if (line.taxRate > 0) {
        tax = line.isInclusiveTax ? net - net / (1 + line.taxRate / 100) : net * (line.taxRate / 100);
      }
      subtotal += gross;
      lineDiscTotal += disc;
      taxTotal += Math.round(tax * 100) / 100;
    }

    const billDisc = Math.max(0, Number(convertBillDiscount || 0));
    const exclusiveTax = convertLines.some((l) => l.selected && !l.isInclusiveTax) ? taxTotal : 0;
    const totalDue = Math.max(
      0,
      Math.round((subtotal - lineDiscTotal + exclusiveTax - billDisc) * 100) / 100,
    );

    return {
      selectedCount,
      subtotal: Math.round(subtotal * 100) / 100,
      discountTotal: Math.round((lineDiscTotal + billDisc) * 100) / 100,
      taxTotal: Math.round(taxTotal * 100) / 100,
      totalDue,
    };
  }, [convertLines, convertBillDiscount]);

  const handleLoadSelectedToPos = async () => {
    if (!quotation) return;
    setConvertError(null);
    const chosen = convertLines.filter(
      (l) => l.selected && l.remainingQty > 0 && Number(l.quantity || 0) > 0,
    );
    if (chosen.length === 0) {
      setConvertError('Select at least one item with quantity > 0 to convert into sale.');
      return;
    }

    await pullCatalogDelta().catch(() => {});
    const cachedVars = await posDb.variants.toArray();
    const cachedProds = await posDb.products.toArray();

    const cartItems: CartLineItem[] = chosen.map((line) => {
      const qty = Math.min(line.remainingQty, Math.max(0, Number(line.quantity)));
      const price = Math.max(0, Number(line.unitPrice || 0));
      const disc = Math.round(line.discountAmount * (qty / (line.quotedQty || 1)) * 100) / 100;
      const gross = Math.round(qty * price * 100) / 100;
      const net = Math.max(0, Math.round((gross - disc) * 100) / 100);
      let tax = 0;
      if (line.taxRate > 0) {
        tax = line.isInclusiveTax ? net - net / (1 + line.taxRate / 100) : net * (line.taxRate / 100);
      }

      const matchedVar: CachedVariant = cachedVars.find((v) => v.id === line.variantId) || {
        id: line.variantId,
        productId: line.variantId,
        sku: line.sku,
        variantName: line.name,
        costPrice: 0,
        sellingPrice: price,
      };
      const matchedProd: CachedProduct = cachedProds.find((p) => p.id === matchedVar.productId) || {
        id: matchedVar.productId,
        code: line.sku,
        name: line.name,
        unit: line.unit,
        taxRate: line.taxRate,
        isInclusiveTax: line.isInclusiveTax,
      };

      return {
        variant: matchedVar,
        product: matchedProd,
        quantity: qty,
        unitPrice: price,
        discountAmount: disc,
        taxAmount: Math.round(tax * 100) / 100,
        lineTotal: Math.round((net + (line.isInclusiveTax ? 0 : tax)) * 100) / 100,
        quotationItemId: line.quotationItemId,
      };
    });

    const custObj = quotation.customer
      ? {
          id: quotation.customer.id,
          code: quotation.customer.code,
          name: quotation.customer.name,
          phone: quotation.customer.phone,
          loyaltyPoints: Number(quotation.customer.loyaltyPoints || 0),
          creditLimit: Number(quotation.customer.creditLimit || 0),
          outstandingBalance: Number(quotation.customer.outstandingBalance || 0),
        }
      : null;

    cart.loadQuotationIntoCart({
      quotationId: quotation.id,
      quotationNumber: quotation.quotationNumber,
      customer: custObj,
      cartDiscountAmount: Math.max(0, Number(convertBillDiscount || 0)),
      items: cartItems,
    });

    setIsConvertOpen(false);
    router.push('/pos');
  };

  const handleInstantConvertToSale = async () => {
    if (!quotation) return;
    setConvertError(null);
    const chosen = convertLines.filter(
      (l) => l.selected && l.remainingQty > 0 && Number(l.quantity || 0) > 0,
    );
    if (chosen.length === 0) {
      setConvertError('Select at least one item with quantity > 0 to convert into sale.');
      return;
    }

    if (convertTenderType === 'CREDIT' && !quotation.customerId) {
      setConvertError('Customer Credit requires a registered customer on the quotation.');
      return;
    }

    setIsConverting(true);
    try {
      const res = await apiClient<any>(`/pos/quotations/${quotation.id}/convert`, {
        method: 'POST',
        body: {
          branchId: branch?.id || quotation.branchId,
          warehouseId: branch?.defaultWarehouseId || quotation.warehouseId || undefined,
          posTerminalId: posTerminalId || undefined,
          cashSessionId: cashSessionId || undefined,
          cartDiscountAmount: Math.max(0, Number(convertBillDiscount || 0)),
          items: chosen.map((l) => ({
            quotationItemId: l.quotationItemId,
            quantity: Math.min(l.remainingQty, Number(l.quantity)),
            unitPrice: Number(l.unitPrice),
            discountAmount:
              Math.round(
                l.discountAmount *
                  (Math.min(l.remainingQty, Number(l.quantity)) / (l.quotedQty || 1)) *
                  100,
              ) / 100,
          })),
          payments: [
            {
              tenderType: convertTenderType,
              amount: convertSelectedSummary.totalDue,
              referenceNumber:
                convertTenderType === 'CARD' ? convertCardRef.trim() || undefined : undefined,
            },
          ],
        },
      });

      setIsConvertOpen(false);
      setSuccessMsg(
        `Converted selected items from ${quotation.quotationNumber} into Sale ${res?.sale?.invoiceNumber}!`,
      );
      if (res?.quotation) {
        setQuotation(res.quotation);
      } else {
        await loadQuotation();
      }
    } catch (err: any) {
      setConvertError(err.message || 'Failed to convert quotation to sale.');
    } finally {
      setIsConverting(false);
    }
  };

  const handleCancelQuotation = async () => {
    if (!quotation) return;
    if (!confirm(`Cancel quotation ${quotation.quotationNumber}?`)) return;
    try {
      const updated = await apiClient<any>(`/pos/quotations/${quotation.id}/cancel`, {
        method: 'POST',
      });
      setQuotation(updated);
      setSuccessMsg(`Quotation ${quotation.quotationNumber} cancelled.`);
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to cancel quotation.');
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

  if (isLoading) {
    return (
      <div className="flex-1 bg-slate-950 p-6 max-w-5xl mx-auto w-full text-slate-400 text-sm">
        Loading quotation invoice...
      </div>
    );
  }

  if (!quotation) {
    return (
      <div className="flex-1 bg-slate-950 p-6 max-w-5xl mx-auto w-full space-y-4">
        <Link
          href="/quotations"
          className="inline-flex items-center space-x-2 text-xs text-slate-400 hover:text-white"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Quotations</span>
        </Link>
        <div className="bg-rose-950/60 border border-rose-800 rounded-xl p-4 text-rose-200 text-sm">
          {errorMsg || 'Quotation not found.'}
        </div>
      </div>
    );
  }

  const canConvert = quotation.status === 'OPEN' || quotation.status === 'PARTIALLY_CONVERTED';
  const canEdit =
    quotation.status === 'OPEN' &&
    !(quotation.items || []).some((i: any) => Number(i.convertedQuantity || 0) > 0);
  const canCancel = quotation.status !== 'CONVERTED' && quotation.status !== 'CANCELLED';

  return (
    <div className="flex-1 bg-slate-950 p-6 max-w-5xl mx-auto w-full space-y-6">
      {/* Top Action Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-800 pb-4 print:hidden">
        <div className="flex items-center space-x-3">
          <Link
            href="/quotations"
            className="p-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300 transition"
            title="Back to Quotations"
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <div>
            <div className="flex items-center space-x-2.5">
              <h1 className="text-xl sm:text-2xl font-bold text-white font-mono">
                {quotation.quotationNumber}
              </h1>
              <span
                className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${statusBadge(
                  quotation.status,
                )}`}
              >
                {quotation.status.replace('_', ' ')}
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              Created {new Date(quotation.createdAt).toLocaleString()} · Branch:{' '}
              {quotation.branch?.name || 'Main Branch'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => window.print()}
            className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs font-bold flex items-center space-x-1.5 transition"
          >
            <Printer className="w-4 h-4" />
            <span>Print</span>
          </button>

          {canEdit && (
            <button
              type="button"
              onClick={openEditModal}
              className="px-3.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold flex items-center space-x-1.5 transition"
            >
              <Edit3 className="w-4 h-4" />
              <span>Edit Quotation</span>
            </button>
          )}

          {canConvert && (
            <button
              type="button"
              onClick={openConvertModal}
              className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center space-x-1.5 shadow-sm transition"
            >
              <ShoppingCart className="w-4 h-4" />
              <span>Convert to Sale</span>
            </button>
          )}

          {canCancel && (
            <button
              type="button"
              onClick={handleCancelQuotation}
              className="px-3.5 py-2 rounded-xl bg-rose-950/60 hover:bg-rose-900 text-rose-300 border border-rose-800 text-xs font-bold flex items-center space-x-1.5 transition"
            >
              <Ban className="w-4 h-4" />
              <span>Cancel Quote</span>
            </button>
          )}
        </div>
      </div>

      {errorMsg && (
        <div className="bg-rose-950/70 border border-rose-800 text-rose-200 rounded-xl px-4 py-3 text-sm flex items-center justify-between print:hidden">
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
        <div className="bg-emerald-950/70 border border-emerald-800 text-emerald-200 rounded-xl px-4 py-3 text-sm flex items-center justify-between print:hidden">
          <div className="flex items-center space-x-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{successMsg}</span>
          </div>
          <button
            onClick={() => setSuccessMsg(null)}
            className="text-emerald-400 hover:text-white text-xs"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Printable Quotation Invoice Sheet */}
      <div className="printable-a4-area bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 border-b border-slate-800 pb-5 text-xs">
          <div className="bg-slate-950 border border-slate-800 rounded-xl p-4 space-y-1">
            <div className="text-[10px] uppercase font-bold text-slate-400">Customer</div>
            <div className="text-sm font-bold text-white">
              {quotation.customer?.name || 'Walk-in Customer'}
            </div>
            <div className="text-slate-400 font-mono">
              {quotation.customer?.phone || quotation.customer?.code || 'No phone provided'}
            </div>
          </div>

          <div className="bg-slate-950 border border-slate-800 rounded-xl p-4 space-y-1">
            <div className="text-[10px] uppercase font-bold text-slate-400">Quotation Validity</div>
            <div className="text-sm font-bold text-white flex items-center space-x-1.5">
              <Calendar className="w-4 h-4 text-sky-400" />
              <span>
                {quotation.validUntil
                  ? new Date(quotation.validUntil).toISOString().slice(0, 10)
                  : 'No Expiry'}
              </span>
            </div>
            <div className="text-slate-400">
              Prepared by:{' '}
              {quotation.createdBy
                ? `${quotation.createdBy.firstName} ${quotation.createdBy.lastName}`
                : 'Staff'}
            </div>
          </div>

          <div className="bg-slate-950 border border-slate-800 rounded-xl p-4 space-y-1">
            <div className="text-[10px] uppercase font-bold text-slate-400">Quoted Total</div>
            <div className="text-2xl font-black text-emerald-400 font-mono">
              LKR {Number(quotation.totalAmount || 0).toFixed(2)}
            </div>
            {quotation.convertedSales?.length > 0 && (
              <div className="text-[11px] text-emerald-300 font-mono">
                Converted: {quotation.convertedSales.map((s: any) => s.invoiceNumber).join(', ')}
              </div>
            )}
          </div>
        </div>

        {/* Quoted Line Items Table */}
        <div className="border border-slate-800 rounded-xl overflow-hidden">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-950 text-slate-400 uppercase text-[11px] border-b border-slate-800">
                <th className="py-3 px-4">Item</th>
                <th className="py-3 px-4 text-right">Quoted Qty</th>
                <th className="py-3 px-4 text-right">Converted</th>
                <th className="py-3 px-4 text-right">Custom Unit Price</th>
                <th className="py-3 px-4 text-right">Discount</th>
                <th className="py-3 px-4 text-right">Line Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {(quotation.items || []).map((item: any) => {
                const qQty = Number(item.quantity || 0);
                const cQty = Number(item.convertedQuantity || 0);
                const remQty = Math.max(0, Math.round((qQty - cQty) * 1000) / 1000);
                return (
                  <tr key={item.id}>
                    <td className="py-3 px-4">
                      <div className="font-semibold text-white">
                        {item.variant?.product?.name || item.variant?.variantName}
                      </div>
                      <div className="text-[10px] text-slate-400 font-mono">
                        {item.variant?.sku} · Catalog: LKR {Number(item.variant?.sellingPrice || 0).toFixed(2)}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-white">
                      {qQty} {item.variant?.product?.unit || 'PCS'}
                    </td>
                    <td className="py-3 px-4 text-right font-mono">
                      {cQty > 0 ? (
                        <span className={remQty === 0 ? 'text-emerald-400 font-bold' : 'text-amber-400 font-bold'}>
                          {cQty} / {qQty}
                        </span>
                      ) : (
                        <span className="text-slate-500">0 / {qQty}</span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-bold text-emerald-400">
                      LKR {Number(item.unitPrice || 0).toFixed(2)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-amber-300">
                      {Number(item.discountAmount || 0) > 0
                        ? `- LKR ${Number(item.discountAmount).toFixed(2)}`
                        : '-'}
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-bold text-white">
                      LKR {Number(item.lineTotal || 0).toFixed(2)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="flex flex-col md:flex-row justify-between gap-4 pt-2">
          <div className="flex-1">
            {quotation.notes && (
              <div className="bg-slate-950 border border-slate-800 rounded-xl p-3.5 text-xs text-slate-300">
                <div className="text-[10px] uppercase font-bold text-slate-400 mb-1">Notes / Terms</div>
                <div>{quotation.notes}</div>
              </div>
            )}
          </div>

          <div className="w-full md:w-72 bg-slate-950 border border-slate-800 rounded-xl p-4 space-y-2 text-xs">
            <div className="flex justify-between text-slate-400">
              <span>Subtotal:</span>
              <span className="font-mono text-white">LKR {Number(quotation.subtotal || 0).toFixed(2)}</span>
            </div>
            {Number(quotation.discountAmount || 0) > 0 && (
              <div className="flex justify-between text-amber-400">
                <span>Discounts:</span>
                <span className="font-mono">- LKR {Number(quotation.discountAmount).toFixed(2)}</span>
              </div>
            )}
            <div className="flex justify-between text-slate-400">
              <span>Taxes (VAT/NBT):</span>
              <span className="font-mono text-white">LKR {Number(quotation.taxAmount || 0).toFixed(2)}</span>
            </div>
            <div className="flex justify-between text-base font-black text-emerald-400 pt-2 border-t border-slate-800">
              <span>Total Quoted:</span>
              <span className="font-mono">LKR {Number(quotation.totalAmount || 0).toFixed(2)}</span>
            </div>
          </div>
        </div>
      </div>

      {/* EDIT QUOTATION MODAL */}
      {isEditOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5 overflow-y-auto print:hidden">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-4xl max-h-[92vh] flex flex-col shadow-2xl overflow-hidden my-auto">
            <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between shrink-0">
              <div className="flex items-center space-x-2.5">
                <FileText className="w-5 h-5 text-sky-400" />
                <div>
                  <h3 className="text-base font-bold text-white">
                    Edit Quotation {quotation.quotationNumber}
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    Update customer, validity, or custom quoted unit prices
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsEditOpen(false)}
                className="text-slate-400 hover:text-white p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="flex-1 overflow-y-auto p-6 space-y-5 text-xs">
              {editError && (
                <div className="p-3 bg-rose-950 border border-rose-800 rounded-xl text-rose-200 flex items-center space-x-2">
                  <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
                  <span>{editError}</span>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <QuotationCustomerPicker customer={editCustomer} onChange={setEditCustomer} />

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-300 mb-1">Valid Until</label>
                    <input
                      type="date"
                      value={editValidUntil}
                      onChange={(e) => setEditValidUntil(e.target.value)}
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-white focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-300 mb-1">Bill Discount (LKR)</label>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={editBillDiscount}
                      onChange={(e) => setEditBillDiscount(e.target.value)}
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-white font-mono focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                </div>
              </div>

              <div className="bg-slate-950 border border-slate-800 rounded-xl p-3.5 space-y-2.5">
                <label className="block font-bold text-slate-300 uppercase text-[11px]">
                  Add More Items
                </label>
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    value={variantSearch}
                    onChange={(e) => setVariantSearch(e.target.value)}
                    placeholder="Search catalog by item name or SKU..."
                    className="w-full bg-slate-900 border border-slate-800 rounded-xl pl-9 pr-4 py-2 text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-36 overflow-y-auto pt-1">
                  {filteredEditVariants.map((v) => {
                    const prod = products.find((p) => p.id === v.productId);
                    return (
                      <button
                        key={v.id}
                        type="button"
                        onClick={() => handleAddVariantToEdit(v)}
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

              <div className="border border-slate-800 rounded-xl overflow-hidden">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-950 text-slate-400 text-[10px] uppercase border-b border-slate-800">
                      <th className="py-2.5 px-3">Item</th>
                      <th className="py-2.5 px-3 w-24">Qty</th>
                      <th className="py-2.5 px-3 w-32">Custom Unit Price</th>
                      <th className="py-2.5 px-3 w-28">Line Disc</th>
                      <th className="py-2.5 px-3 text-right">Line Total</th>
                      <th className="py-2.5 px-3 w-10"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800 bg-slate-900">
                    {editLines.map((line, idx) => {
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
                                setEditLines((prev) =>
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
                                setEditLines((prev) =>
                                  prev.map((l, i) => (i === idx ? { ...l, unitPrice: e.target.value } : l)),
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
                                setEditLines((prev) =>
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
                                setEditLines((prev) => prev.filter((_, i) => i !== idx))
                              }
                              className="text-slate-500 hover:text-rose-400 p-1"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div>
                <label className="block font-semibold text-slate-300 mb-1">Notes / Terms</label>
                <textarea
                  rows={2}
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-white"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4 pt-3 border-t border-slate-800">
                <div className="text-base font-black text-emerald-400 font-mono">
                  Updated Total: LKR {editPreviewTotals.grandTotal.toFixed(2)}
                </div>
                <div className="flex items-center space-x-2.5">
                  <button
                    type="button"
                    onClick={() => setIsEditOpen(false)}
                    className="px-4 py-2.5 rounded-xl border border-slate-700 bg-slate-950 text-slate-300 font-semibold"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSavingEdit || editLines.length === 0}
                    className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white font-bold transition"
                  >
                    {isSavingEdit ? 'Saving...' : 'Update Quotation'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* CONVERT QUOTATION TO SALE MODAL (SELECT ITEMS) */}
      {isConvertOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5 overflow-y-auto print:hidden">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-4xl max-h-[92vh] flex flex-col shadow-2xl overflow-hidden my-auto">
            <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between shrink-0">
              <div className="flex items-center space-x-2.5">
                <ShoppingCart className="w-5 h-5 text-emerald-400" />
                <div>
                  <h3 className="text-base font-bold text-white">
                    Convert {quotation.quotationNumber} to Sale
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    Select which items and quantities will go into the sale
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsConvertOpen(false)}
                className="text-slate-400 hover:text-white p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-4 text-xs">
              {convertError && (
                <div className="p-3 bg-rose-950 border border-rose-800 rounded-xl text-rose-200 flex items-center space-x-2">
                  <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
                  <span>{convertError}</span>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5">
                <div className="text-slate-300">
                  Customer:{' '}
                  <strong className="text-white">
                    {quotation.customer?.name || 'Walk-in Customer'}
                  </strong>
                </div>
                <div className="flex items-center space-x-2">
                  <button
                    type="button"
                    onClick={() =>
                      setConvertLines((prev) =>
                        prev.map((l) => ({ ...l, selected: l.remainingQty > 0 })),
                      )
                    }
                    className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-emerald-400 font-semibold border border-slate-700"
                  >
                    Select All
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setConvertLines((prev) => prev.map((l) => ({ ...l, selected: false })))
                    }
                    className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold border border-slate-700"
                  >
                    Deselect All
                  </button>
                </div>
              </div>

              <div className="border border-slate-800 rounded-xl overflow-hidden">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-950 text-slate-400 text-[10px] uppercase border-b border-slate-800">
                      <th className="py-2.5 px-3 w-10">Include</th>
                      <th className="py-2.5 px-3">Item</th>
                      <th className="py-2.5 px-3">Quoted / Left</th>
                      <th className="py-2.5 px-3 w-24">Sale Qty</th>
                      <th className="py-2.5 px-3 w-32">Unit Price (LKR)</th>
                      <th className="py-2.5 px-3 text-right">Line Subtotal</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800 bg-slate-900">
                    {convertLines.map((line, idx) => {
                      const fullyConverted = line.remainingQty <= 0;
                      const qtyNum = Math.min(
                        line.remainingQty,
                        Math.max(0, Number(line.quantity || 0)),
                      );
                      const priceNum = Math.max(0, Number(line.unitPrice || 0));
                      return (
                        <tr
                          key={line.quotationItemId}
                          className={fullyConverted ? 'opacity-50' : ''}
                        >
                          <td className="py-3 px-3">
                            <button
                              type="button"
                              disabled={fullyConverted}
                              onClick={() =>
                                setConvertLines((prev) =>
                                  prev.map((l, i) =>
                                    i === idx ? { ...l, selected: !l.selected } : l,
                                  ),
                                )
                              }
                              className={`w-5 h-5 rounded flex items-center justify-center border transition ${
                                line.selected
                                  ? 'bg-emerald-600 border-emerald-500 text-white'
                                  : 'bg-slate-950 border-slate-700 text-transparent'
                              }`}
                            >
                              <Check className="w-3.5 h-3.5" />
                            </button>
                          </td>
                          <td className="py-3 px-3">
                            <div className="font-semibold text-white">{line.name}</div>
                            <div className="text-[10px] text-slate-400 font-mono">{line.sku}</div>
                          </td>
                          <td className="py-3 px-3 font-mono text-slate-300">
                            {line.quotedQty} {line.unit} /{' '}
                            <span
                              className={
                                fullyConverted ? 'text-emerald-400' : 'text-amber-400 font-bold'
                              }
                            >
                              {fullyConverted ? 'Converted' : `${line.remainingQty} left`}
                            </span>
                          </td>
                          <td className="py-3 px-3">
                            <input
                              type="number"
                              min="0.001"
                              max={line.remainingQty}
                              step="0.001"
                              disabled={fullyConverted || !line.selected}
                              value={line.quantity}
                              onChange={(e) =>
                                setConvertLines((prev) =>
                                  prev.map((l, i) =>
                                    i === idx ? { ...l, quantity: e.target.value } : l,
                                  ),
                                )
                              }
                              className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2 py-1 text-white font-mono disabled:opacity-50"
                            />
                          </td>
                          <td className="py-3 px-3">
                            <input
                              type="number"
                              min="0"
                              step="0.01"
                              disabled={fullyConverted || !line.selected}
                              value={line.unitPrice}
                              onChange={(e) =>
                                setConvertLines((prev) =>
                                  prev.map((l, i) =>
                                    i === idx ? { ...l, unitPrice: e.target.value } : l,
                                  ),
                                )
                              }
                              className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2 py-1 text-emerald-400 font-bold font-mono disabled:opacity-50"
                            />
                          </td>
                          <td className="py-3 px-3 text-right font-mono font-bold text-white">
                            {line.selected ? `LKR ${(qtyNum * priceNum).toFixed(2)}` : '-'}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-slate-950 border border-slate-800 rounded-xl p-4">
                <div className="space-y-2.5">
                  <div className="font-bold text-slate-300 uppercase text-[11px]">
                    Instant Settlement Options (or open POS Cart for Split Tenders)
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-slate-400 mb-1">Bill Discount (LKR)</label>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={convertBillDiscount}
                        onChange={(e) => setConvertBillDiscount(e.target.value)}
                        className="w-full bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1.5 text-white font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-slate-400 mb-1">Tender Method</label>
                      <select
                        value={convertTenderType}
                        onChange={(e) => setConvertTenderType(e.target.value as any)}
                        className="w-full bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1.5 text-white"
                      >
                        <option value="CASH">Cash</option>
                        <option value="CARD">Card</option>
                        <option value="CREDIT">Customer Credit</option>
                      </select>
                    </div>
                  </div>
                  {convertTenderType === 'CARD' && (
                    <input
                      type="text"
                      value={convertCardRef}
                      onChange={(e) => setConvertCardRef(e.target.value)}
                      placeholder="Card Authorization / Slip #"
                      className="w-full bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1.5 text-white"
                    />
                  )}
                </div>

                <div className="flex flex-col justify-between space-y-3 border-t md:border-t-0 md:border-l border-slate-800 md:pl-4 pt-3 md:pt-0">
                  <div className="space-y-1">
                    <div className="flex justify-between text-slate-400">
                      <span>Selected Items:</span>
                      <strong className="text-white">
                        {convertSelectedSummary.selectedCount} item(s)
                      </strong>
                    </div>
                    <div className="flex justify-between text-slate-400">
                      <span>Discounts:</span>
                      <strong className="text-amber-400 font-mono">
                        - LKR {convertSelectedSummary.discountTotal.toFixed(2)}
                      </strong>
                    </div>
                    <div className="flex justify-between text-base font-black text-emerald-400 pt-1 border-t border-slate-800">
                      <span>Sale Total:</span>
                      <span className="font-mono">
                        LKR {convertSelectedSummary.totalDue.toFixed(2)}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-col sm:flex-row gap-2">
                    <button
                      type="button"
                      disabled={convertSelectedSummary.selectedCount === 0}
                      onClick={handleLoadSelectedToPos}
                      className="flex-1 py-2.5 px-3 rounded-xl bg-sky-600 hover:bg-sky-500 disabled:opacity-40 text-white font-bold flex items-center justify-center space-x-1.5 transition"
                    >
                      <ArrowRight className="w-4 h-4" />
                      <span>Open in POS Cart</span>
                    </button>
                    <button
                      type="button"
                      disabled={isConverting || convertSelectedSummary.selectedCount === 0}
                      onClick={handleInstantConvertToSale}
                      className="flex-1 py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white font-bold flex items-center justify-center space-x-1.5 transition"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      <span>{isConverting ? 'Converting...' : 'Complete Sale Now'}</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
