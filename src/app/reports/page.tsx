'use client';

import React, { useState, useEffect, useMemo } from 'react';
import {
  LineChart,
  Calendar,
  Download,
  Printer,
  TrendingUp,
  Receipt,
  CreditCard,
  Banknote,
  DollarSign,
  User,
  Users,
  Building2,
  Search,
  Filter,
  CheckCircle2,
  RefreshCw,
  FileSpreadsheet,
  ArrowUpRight,
} from 'lucide-react';
import { apiClient } from '../../lib/api-client';
import { useAuthStore } from '../../lib/auth-store';
import { Pagination } from '../../components/Pagination';
import { TableSkeleton } from '../../components/TableSkeleton';
import { EmptyState } from '../../components/EmptyState';
import { PeriodFilterBar, PeriodPreset, computePresetDateRange } from '../../components/PeriodFilterBar';

interface SaleItem {
  id: string;
  invoiceNumber: string;
  sourceChannel?: string;
  createdAt?: string;
  completedAt?: string;
  totalAmount?: number;
  paidAmount?: number;
  discountAmount?: number;
  taxAmount?: number;
  totalGrossAmount?: number;
  totalDiscountAmount?: number;
  totalTaxAmount?: number;
  totalNetAmount?: number;
  status: 'COMPLETED' | 'PARTIALLY_PAID' | 'PARTIALLY_REFUNDED' | 'REFUNDED' | 'VOIDED';
  branchId: string;
  cashierId: string;
  customer?: {
    id: string;
    name: string;
    phone?: string;
  };
  cashier?: {
    id: string;
    firstName: string;
    lastName: string;
    email: string;
  };
  payments?: Array<{
    tenderType: string;
    amount: number;
  }>;
  items?: Array<{
    id: string;
    quantity: number;
    unitPrice: number;
    totalAmount: number;
    variant?: {
      sku: string;
      product?: { name: string };
    };
  }>;
}

export default function SalesReportsPage() {
  const { isAuthenticated } = useAuthStore();

  // Date Presets State (Days / Weeks / Months / Custom / All)
  const [datePreset, setDatePreset] = useState<PeriodPreset>('THIS_MONTH');
  const [startDate, setStartDate] = useState(() => computePresetDateRange('THIS_MONTH').startDate);
  const [endDate, setEndDate] = useState(() => computePresetDateRange('THIS_MONTH').endDate);

  // Filters State
  const [branchFilter, setBranchFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [sourceChannelFilter, setSourceChannelFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [branches, setBranches] = useState<Array<{ id: string; name: string; code: string }>>([]);
  const [reportSummary, setReportSummary] = useState<{
    totalInvoices: number;
    grossVolume: number;
    totalPaid: number;
    totalDue: number;
    completedCount: number;
    partiallyPaidCount: number;
    refundedCount: number;
  } | null>(null);

  // Data & Pagination State
  const [sales, setSales] = useState<SaleItem[]>([]);
  const [totalSalesCount, setTotalSalesCount] = useState(0);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(25);
  const [totalPages, setTotalPages] = useState(1);
  const [isLoading, setIsLoading] = useState(true);

  // Active Tab: Transactions vs Cashier Performance
  const [activeTab, setActiveTab] = useState<'TRANSACTIONS' | 'CASHIERS'>('TRANSACTIONS');

  // Load Branches
  useEffect(() => {
    if (!isAuthenticated) return;
    const loadBranches = async () => {
      try {
        const res = await apiClient<any>('/merchant/branches');
        const list = Array.isArray(res) ? res : res?.items || [];
        setBranches(list);
      } catch (e: any) {
        console.warn('Could not load branches:', e.message);
      }
    };
    loadBranches();
  }, [isAuthenticated]);

  // Fetch Sales Data
  useEffect(() => {
    if (!isAuthenticated) return;

    const fetchSales = async () => {
      setIsLoading(true);
      try {
        const params = new URLSearchParams({
          page: page.toString(),
          limit: limit.toString(),
        });

        if (datePreset !== 'ALL' && datePreset !== 'CUSTOM') {
          params.append('period', datePreset);
        } else if (datePreset === 'CUSTOM') {
          if (startDate) params.append('startDate', new Date(startDate).toISOString());
          if (endDate) {
            const end = new Date(endDate);
            end.setHours(23, 59, 59, 999);
            params.append('endDate', end.toISOString());
          }
        }
        if (branchFilter !== 'ALL') params.append('branchId', branchFilter);
        if (statusFilter !== 'ALL') params.append('status', statusFilter);
        if (sourceChannelFilter !== 'ALL') params.append('sourceChannel', sourceChannelFilter);
        if (searchQuery.trim()) params.append('search', searchQuery.trim());

        const res = await apiClient<{ items: SaleItem[]; summary?: any; meta: any }>(`/pos/sales?${params.toString()}`);
        if (res && res.items) {
          setSales(res.items);
          setReportSummary(res.summary || null);
          setTotalSalesCount(res.meta?.total || res.items.length);
          setTotalPages(res.meta?.totalPages || 1);
        }
      } catch (err: any) {
        console.warn('Could not load sales report:', err.message);
      } finally {
        setIsLoading(false);
      }
    };

    fetchSales();
  }, [isAuthenticated, page, limit, datePreset, startDate, endDate, branchFilter, statusFilter, sourceChannelFilter, searchQuery]);

  // Financial Metrics Calculations
  const metrics = useMemo(() => {
    let totalRevenue = 0;
    let totalDiscounts = 0;
    let totalTax = 0;
    let totalCash = 0;
    let totalCard = 0;

    sales.forEach((s) => {
      if (s.status !== 'VOIDED') {
        const net = Number(s.totalAmount ?? s.totalNetAmount ?? 0);
        const disc = Number(s.discountAmount ?? s.totalDiscountAmount ?? 0);
        const tax = Number(s.taxAmount ?? s.totalTaxAmount ?? 0);
        totalRevenue += net;
        totalDiscounts += disc;
        totalTax += tax;

        (s.payments || []).forEach((p) => {
          if (p.tenderType === 'CASH') totalCash += Number(p.amount || 0);
          else if (p.tenderType === 'CARD') totalCard += Number(p.amount || 0);
        });
      }
    });

    const settledCount = sales.filter((s) => s.status === 'COMPLETED' || s.status === 'PARTIALLY_PAID').length;
    const effectiveRevenue = reportSummary ? Number(reportSummary.grossVolume || 0) : totalRevenue;
    const effectiveCount = reportSummary ? Number(reportSummary.totalInvoices || 0) : settledCount;
    const aov = effectiveCount > 0 ? effectiveRevenue / effectiveCount : 0;

    return {
      totalRevenue: effectiveRevenue,
      totalDiscounts,
      totalTax,
      totalCash,
      totalCard,
      completedCount: reportSummary ? Number(reportSummary.completedCount || 0) : settledCount,
      aov,
    };
  }, [sales, reportSummary]);

  // Cashier Performance Aggregation
  const cashierStats = useMemo(() => {
    const map = new Map<string, { cashier: any; count: number; revenue: number }>();

    sales.forEach((s) => {
      const cid = s.cashierId || s.cashier?.id || 'unknown';
      const cname = s.cashier
        ? `${s.cashier.firstName} ${s.cashier.lastName}`
        : 'Store Cashier';

      const existing = map.get(cid) || {
        cashier: { name: cname, email: s.cashier?.email || '' },
        count: 0,
        revenue: 0,
      };

      if (s.status !== 'VOIDED') {
        existing.count += 1;
        existing.revenue += Number(s.totalAmount ?? s.totalNetAmount ?? 0);
      }

      map.set(cid, existing);
    });

    return Array.from(map.values()).sort((a, b) => b.revenue - a.revenue);
  }, [sales]);

  // Export to CSV Generator
  const handleExportCSV = () => {
    if (sales.length === 0) {
      alert('No sales data available to export.');
      return;
    }

    const headers = [
      'Invoice Number',
      'Channel',
      'Date & Time',
      'Status',
      'Customer',
      'Cashier',
      'Discount (LKR)',
      'Tax (LKR)',
      'Net Total (LKR)',
      'Paid Amount (LKR)',
      'Balance Due (LKR)',
      'Payment Tenders',
    ];

    const rows = sales.map((s) => {
      const net = Number(s.totalAmount ?? s.totalNetAmount ?? 0);
      const disc = Number(s.discountAmount ?? s.totalDiscountAmount ?? 0);
      const tax = Number(s.taxAmount ?? s.totalTaxAmount ?? 0);
      const paid = Number(s.paidAmount ?? net);
      const due = Math.max(0, net - paid);
      return [
        `"${s.invoiceNumber}"`,
        `"${s.sourceChannel || 'POS'}"`,
        `"${new Date(s.createdAt || s.completedAt || '').toLocaleString()}"`,
        `"${s.status}"`,
        `"${s.customer?.name || 'Walk-in Customer'}"`,
        `"${s.cashier ? `${s.cashier.firstName} ${s.cashier.lastName}` : 'Cashier'}"`,
        disc.toFixed(2),
        tax.toFixed(2),
        net.toFixed(2),
        paid.toFixed(2),
        due.toFixed(2),
        `"${(s.payments || []).map((p) => `${p.tenderType}: ${p.amount}`).join('; ')}"`,
      ];
    });

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `Sales_Report_${startDate}_to_${endDate}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center space-x-3">
          <div className="p-2.5 bg-emerald-950 border border-emerald-800 text-emerald-400 rounded-xl">
            <LineChart className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl font-black text-white tracking-tight">Sales Reports & Analytics</h1>
            <p className="text-xs text-slate-400 mt-0.5">
              Comprehensive transaction volume, cashier performance, revenue splits, and CSV export.
            </p>
          </div>
        </div>

        <div className="flex items-center space-x-2">
          <button
            type="button"
            onClick={handleExportCSV}
            className="px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-slate-200 border border-slate-800 font-bold rounded-xl transition text-xs flex items-center space-x-1.5 shadow-sm"
            title="Download CSV Spreadsheet"
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-400" />
            <span>Export CSV</span>
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            className="px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-slate-200 border border-slate-800 font-bold rounded-xl transition text-xs flex items-center space-x-1.5 shadow-sm"
            title="Print Summary Report"
          >
            <Printer className="w-4 h-4 text-slate-400" />
            <span>Print Report</span>
          </button>
        </div>
      </div>

      {/* Period & Filter Bar */}
      <PeriodFilterBar
        period={datePreset}
        startDate={startDate}
        endDate={endDate}
        onChange={(next) => {
          setDatePreset(next.period);
          setStartDate(next.startDate);
          setEndDate(next.endDate);
          setPage(1);
        }}
      />

      <div className="p-4 bg-slate-900 border border-slate-800 rounded-2xl">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div>
            <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">Store Branch</label>
            <select
              value={branchFilter}
              onChange={(e) => {
                setBranchFilter(e.target.value);
                setPage(1);
              }}
              className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-1.5 text-xs text-white focus:outline-none focus:border-emerald-500"
            >
              <option value="ALL">All Store Branches</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name} ({b.code})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">Payment Status</label>
            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
              className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-1.5 text-xs text-white focus:outline-none focus:border-emerald-500"
            >
              <option value="ALL">All Statuses</option>
              <option value="COMPLETED">COMPLETED</option>
              <option value="PARTIALLY_PAID">PARTIALLY PAID</option>
              <option value="PARTIALLY_REFUNDED">PARTIALLY REFUNDED</option>
              <option value="REFUNDED">REFUNDED</option>
              <option value="VOIDED">VOIDED</option>
            </select>
          </div>

          <div>
            <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">Source Channel</label>
            <select
              value={sourceChannelFilter}
              onChange={(e) => {
                setSourceChannelFilter(e.target.value);
                setPage(1);
              }}
              className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-1.5 text-xs text-white focus:outline-none focus:border-emerald-500"
            >
              <option value="ALL">All Channels</option>
              <option value="INVOICE">Sales Invoices (Back Office)</option>
              <option value="POS">POS Terminal</option>
              <option value="TRADE_IN">Trade-In Settlements</option>
            </select>
          </div>

          <div>
            <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">Search Invoice</label>
            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-slate-500" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setPage(1);
                }}
                placeholder="Invoice #, customer..."
                className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-8 pr-3 py-1.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
              />
            </div>
          </div>
        </div>
      </div>

      {/* KPI Financial Overview Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="p-4 bg-slate-900 border border-slate-800 rounded-xl">
          <div className="flex items-center justify-between text-slate-400 mb-1">
            <span className="text-xs font-semibold uppercase tracking-wider">Gross Revenue</span>
            <TrendingUp className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="text-2xl font-black text-white font-mono">
            LKR {metrics.totalRevenue.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
          <div className="text-[11px] text-emerald-400 mt-1 font-semibold">
            {metrics.completedCount} successful orders
          </div>
        </div>

        <div className="p-4 bg-slate-900 border border-slate-800 rounded-xl">
          <div className="flex items-center justify-between text-slate-400 mb-1">
            <span className="text-xs font-semibold uppercase tracking-wider">Average Order (AOV)</span>
            <Receipt className="w-4 h-4 text-teal-400" />
          </div>
          <div className="text-2xl font-black text-teal-400 font-mono">
            LKR {metrics.aov.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">Per completed transaction</div>
        </div>

        <div className="p-4 bg-slate-900 border border-slate-800 rounded-xl">
          <div className="flex items-center justify-between text-slate-400 mb-1">
            <span className="text-xs font-semibold uppercase tracking-wider">Cash Tenders</span>
            <Banknote className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="text-2xl font-black text-white font-mono">
            LKR {metrics.totalCash.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">Physical register cash</div>
        </div>

        <div className="p-4 bg-slate-900 border border-slate-800 rounded-xl">
          <div className="flex items-center justify-between text-slate-400 mb-1">
            <span className="text-xs font-semibold uppercase tracking-wider">Card & Digital</span>
            <CreditCard className="w-4 h-4 text-cyan-400" />
          </div>
          <div className="text-2xl font-black text-white font-mono">
            LKR {metrics.totalCard.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">POS card slips</div>
        </div>
      </div>

      {/* Tabs: Transactions vs Cashier Performance */}
      <div className="flex border-b border-slate-800">
        <button
          type="button"
          onClick={() => setActiveTab('TRANSACTIONS')}
          className={`pb-3 px-4 text-xs font-bold border-b-2 transition flex items-center space-x-2 ${
            activeTab === 'TRANSACTIONS'
              ? 'border-emerald-500 text-emerald-400'
              : 'border-transparent text-slate-400 hover:text-white'
          }`}
        >
          <Receipt className="w-4 h-4" />
          <span>Sales Invoices Register ({totalSalesCount})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('CASHIERS')}
          className={`pb-3 px-4 text-xs font-bold border-b-2 transition flex items-center space-x-2 ${
            activeTab === 'CASHIERS'
              ? 'border-emerald-500 text-emerald-400'
              : 'border-transparent text-slate-400 hover:text-white'
          }`}
        >
          <Users className="w-4 h-4" />
          <span>Cashier Sales Performance</span>
        </button>
      </div>

      {/* TAB 1: TRANSACTIONS REGISTER */}
      {activeTab === 'TRANSACTIONS' && (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-300">
              <thead className="bg-slate-950 border-b border-slate-800 text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                <tr>
                  <th className="py-3 px-4">Invoice #</th>
                  <th className="py-3 px-4">Date & Time</th>
                  <th className="py-3 px-4">Cashier</th>
                  <th className="py-3 px-4">Customer</th>
                  <th className="py-3 px-4">Tenders</th>
                  <th className="py-3 px-4 text-right">Net Amount</th>
                  <th className="py-3 px-4 text-center">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800">
                {isLoading ? (
                  <TableSkeleton columns={7} rows={6} theme="dark" />
                ) : sales.length === 0 ? (
                  <EmptyState
                    colSpan={7}
                    icon={Receipt}
                    title="No Sales Transactions Found"
                    description="No checkout sales recorded matching the selected date range and filters."
                    isSearchActive={!!searchQuery || branchFilter !== 'ALL' || statusFilter !== 'ALL' || sourceChannelFilter !== 'ALL'}
                    onResetFilters={() => {
                      const nextRange = computePresetDateRange('THIS_MONTH');
                      setSearchQuery('');
                      setBranchFilter('ALL');
                      setStatusFilter('ALL');
                      setSourceChannelFilter('ALL');
                      setDatePreset('THIS_MONTH');
                      setStartDate(nextRange.startDate);
                      setEndDate(nextRange.endDate);
                      setPage(1);
                    }}
                    theme="dark"
                  />
                ) : (
                  sales.map((s) => {
                    const netTotal = Number(s.totalAmount ?? s.totalNetAmount ?? 0);
                    const paidAmt = Number(s.paidAmount ?? netTotal);
                    const balanceDue = Math.max(0, netTotal - paidAmt);

                    return (
                      <tr key={s.id} className="hover:bg-slate-800/50 transition">
                        <td className="py-3.5 px-4 font-mono font-bold text-white">
                          <div className="text-emerald-400">{s.invoiceNumber}</div>
                          {s.sourceChannel && (
                            <span className="text-[9px] text-slate-500 font-sans uppercase">
                              {s.sourceChannel}
                            </span>
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-slate-400 whitespace-nowrap">
                          {new Date(s.createdAt || s.completedAt || '').toLocaleString()}
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="font-semibold text-slate-200">
                            {s.cashier ? `${s.cashier.firstName} ${s.cashier.lastName}` : 'Front Desk'}
                          </div>
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="text-slate-300">{s.customer?.name || 'Walk-in'}</div>
                          {s.customer?.phone && (
                            <div className="text-[10px] text-slate-500 font-mono">{s.customer.phone}</div>
                          )}
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="flex flex-wrap gap-1">
                            {(s.payments || []).length > 0 ? (
                              (s.payments || []).map((p, idx) => (
                                <span
                                  key={idx}
                                  className="px-1.5 py-0.5 bg-slate-950 border border-slate-800 rounded text-[10px] font-mono text-slate-300"
                                >
                                  {p.tenderType}: {Number(p.amount || 0).toFixed(0)}
                                </span>
                              ))
                            ) : (
                              <span className="text-[10px] text-amber-400 font-semibold">CREDIT / DUE</span>
                            )}
                          </div>
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono">
                          <div className="font-bold text-emerald-400 text-sm">
                            LKR {netTotal.toFixed(2)}
                          </div>
                          {balanceDue > 0.009 && (
                            <div className="text-[10px] text-amber-400">
                              Paid {paidAmt.toFixed(2)} • Due {balanceDue.toFixed(2)}
                            </div>
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-center">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              s.status === 'COMPLETED'
                                ? 'bg-emerald-950 text-emerald-300 border border-emerald-800'
                                : s.status === 'REFUNDED'
                                ? 'bg-rose-950 text-rose-300 border border-rose-800'
                                : s.status === 'PARTIALLY_PAID'
                                ? 'bg-orange-950 text-orange-300 border border-orange-700'
                                : 'bg-amber-950 text-amber-300 border border-amber-800'
                            }`}
                          >
                            {s.status.replace(/_/g, ' ')}
                          </span>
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
            totalItems={totalSalesCount}
            limit={limit}
            onPageChange={setPage}
            onLimitChange={(l) => {
              setLimit(l);
              setPage(1);
            }}
            isLoading={isLoading}
          />
        </div>
      )}

      {/* TAB 2: CASHIER PERFORMANCE SUMMARY */}
      {activeTab === 'CASHIERS' && (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-300">
              <thead className="bg-slate-950 border-b border-slate-800 text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                <tr>
                  <th className="py-3 px-4">Cashier Name</th>
                  <th className="py-3 px-4 text-center">Orders Completed</th>
                  <th className="py-3 px-4 text-right">Total Revenue (LKR)</th>
                  <th className="py-3 px-4 text-right">Avg Order Size (LKR)</th>
                  <th className="py-3 px-4 text-right">% Contribution</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800">
                {cashierStats.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-slate-500">
                      No cashier activity found in this period.
                    </td>
                  </tr>
                ) : (
                  cashierStats.map((cs, idx) => {
                    const avg = cs.count > 0 ? cs.revenue / cs.count : 0;
                    const pct = metrics.totalRevenue > 0 ? (cs.revenue / metrics.totalRevenue) * 100 : 0;

                    return (
                      <tr key={idx} className="hover:bg-slate-800/50 transition">
                        <td className="py-3.5 px-4 font-bold text-white flex items-center space-x-2.5">
                          <div className="w-7 h-7 rounded-lg bg-emerald-950 border border-emerald-800 text-emerald-400 flex items-center justify-center font-bold text-xs">
                            {cs.cashier.name[0] || 'C'}
                          </div>
                          <div>
                            <div className="font-bold text-slate-100">{cs.cashier.name}</div>
                            {cs.cashier.email && (
                              <div className="text-[10px] text-slate-500 font-mono font-normal">
                                {cs.cashier.email}
                              </div>
                            )}
                          </div>
                        </td>
                        <td className="py-3.5 px-4 text-center font-bold text-slate-200">{cs.count} orders</td>
                        <td className="py-3.5 px-4 text-right font-mono font-bold text-emerald-400">
                          LKR {Number(cs.revenue || 0).toFixed(2)}
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono text-slate-300">
                          LKR {Number(avg || 0).toFixed(2)}
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono font-bold text-teal-400">
                          {Number(pct || 0).toFixed(1)}%
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
