'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Settings,
  Save,
  RotateCcw,
  Coins,
  Clock,
  CheckCircle2,
  AlertCircle,
  ShieldAlert,
  Store,
  Smartphone,
} from 'lucide-react';
import { apiClient } from '../../lib/api-client';
import {
  useAuthStore,
  isMerchantOwnerOrSuperAdmin,
  useHasMounted,
} from '../../lib/auth-store';

interface MerchantSettingsData {
  merchantId: string;
  code: string;
  businessName: string;
  tradeName?: string | null;
  currency: string;
  timezone: string;
  shopType: 'RETAIL' | 'MOBILE_ELECTRONICS';
  loyaltyPointValue: number;
  loyaltyEarnAmount: number;
  exchangeVoucherExpiryHours: number;
}

const DEFAULT_SETTINGS = {
  shopType: 'RETAIL' as const,
  loyaltyPointValue: 1,
  loyaltyEarnAmount: 100,
  exchangeVoucherExpiryHours: 24,
};

export default function StoreSettingsPage() {
  const router = useRouter();
  const mounted = useHasMounted();
  const { user, isAuthenticated } = useAuthStore();
  const isOwner = mounted && isMerchantOwnerOrSuperAdmin(user);

  const [settings, setSettings] = useState<MerchantSettingsData | null>(null);
  const [shopType, setShopType] = useState<'RETAIL' | 'MOBILE_ELECTRONICS'>('RETAIL');
  const [loyaltyPointValue, setLoyaltyPointValue] = useState<string>('1');
  const [loyaltyEarnAmount, setLoyaltyEarnAmount] = useState<string>('100');
  const [exchangeVoucherExpiryHours, setExchangeVoucherExpiryHours] = useState<string>('24');

  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isAuthenticated) {
      router.push('/login');
    }
  }, [isAuthenticated, router]);

  const loadSettings = async () => {
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const data = await apiClient<MerchantSettingsData>('/merchant/settings');
      setSettings(data);
      setShopType(data.shopType === 'MOBILE_ELECTRONICS' ? 'MOBILE_ELECTRONICS' : 'RETAIL');
      setLoyaltyPointValue(String(Number(data.loyaltyPointValue ?? DEFAULT_SETTINGS.loyaltyPointValue)));
      setLoyaltyEarnAmount(String(Number(data.loyaltyEarnAmount ?? DEFAULT_SETTINGS.loyaltyEarnAmount)));
      setExchangeVoucherExpiryHours(
        String(Number(data.exchangeVoucherExpiryHours ?? DEFAULT_SETTINGS.exchangeVoucherExpiryHours)),
      );
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to load store settings.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (isAuthenticated) {
      loadSettings();
    }
  }, [isAuthenticated]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    const pv = Number(loyaltyPointValue);
    const ea = Number(loyaltyEarnAmount);
    const exp = Number(exchangeVoucherExpiryHours);

    if (!Number.isFinite(pv) || pv < 0.01) {
      setErrorMsg('1 Point Value must be at least 0.01.');
      return;
    }
    if (!Number.isFinite(ea) || ea < 1) {
      setErrorMsg('Spend amount per earned point must be at least 1.');
      return;
    }
    if (!Number.isInteger(exp) || exp < 1 || exp > 8760) {
      setErrorMsg('Item-to-item return ticket expiry hours must be a whole number between 1 and 8760.');
      return;
    }

    setIsSaving(true);
    try {
      const updated = await apiClient<MerchantSettingsData>('/merchant/settings', {
        method: 'PUT',
        body: {
          shopType,
          loyaltyPointValue: pv,
          loyaltyEarnAmount: ea,
          exchangeVoucherExpiryHours: exp,
        },
      });
      setSettings(updated);
      setShopType(updated.shopType === 'MOBILE_ELECTRONICS' ? 'MOBILE_ELECTRONICS' : 'RETAIL');
      if (user) {
        useAuthStore.getState().setUser({ ...user, shopType: updated.shopType });
      }
      setLoyaltyPointValue(String(Number(updated.loyaltyPointValue)));
      setLoyaltyEarnAmount(String(Number(updated.loyaltyEarnAmount)));
      setExchangeVoucherExpiryHours(String(Number(updated.exchangeVoucherExpiryHours)));
      setSuccessMsg('Store configuration updated successfully! Catalog, Trade-In, and POS rules updated.');
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to update store settings.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleResetDefaults = () => {
    setLoyaltyPointValue(String(DEFAULT_SETTINGS.loyaltyPointValue));
    setLoyaltyEarnAmount(String(DEFAULT_SETTINGS.loyaltyEarnAmount));
    setExchangeVoucherExpiryHours(String(DEFAULT_SETTINGS.exchangeVoucherExpiryHours));
    setSuccessMsg(null);
    setErrorMsg(null);
  };

  const currency = settings?.currency || 'LKR';

  return (
    <div className="flex-1 bg-slate-950 p-6 max-w-4xl mx-auto w-full space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-800 pb-4">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-blue-950 border border-blue-800 text-blue-400 flex items-center justify-center">
            <Settings className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-white tracking-tight">Store & POS Configuration</h1>
            <p className="text-xs text-slate-400 mt-0.5">
              Configure customer loyalty point conversion rates and item-to-item exchange ticket validity
            </p>
          </div>
        </div>
        {settings && (
          <div className="text-xs text-slate-400 bg-slate-900 border border-slate-800 rounded-xl px-3.5 py-2">
            <div>
              Merchant: <strong className="text-white">{settings.businessName}</strong>
            </div>
            <div className="font-mono text-[11px] text-slate-500">
              Code: {settings.code} · {currency}
            </div>
          </div>
        )}
      </div>

      {mounted && !isOwner && (
        <div className="bg-amber-950/60 border border-amber-800 rounded-xl p-4 flex items-center gap-3 text-amber-200 text-sm">
          <ShieldAlert className="w-5 h-5 text-amber-400 shrink-0" />
          <span>
            Only the Merchant Owner can modify store configuration settings. You are viewing read-only defaults.
          </span>
        </div>
      )}

      {errorMsg && (
        <div className="bg-rose-950/70 border border-rose-800 text-rose-200 rounded-xl px-4 py-3 text-sm flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {successMsg && (
        <div className="bg-emerald-950/70 border border-emerald-800 text-emerald-200 rounded-xl px-4 py-3 text-sm flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {isLoading ? (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-8 text-center text-slate-400 text-sm">
          Loading store settings...
        </div>
      ) : (
        <form onSubmit={handleSave} className="space-y-6">
          {/* Shop Business Type Configuration */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-4">
            <div className="flex items-center gap-3 border-b border-slate-800 pb-3">
              <div className="w-9 h-9 rounded-lg bg-sky-950 border border-sky-800 text-sky-400 flex items-center justify-center">
                {shopType === 'MOBILE_ELECTRONICS' ? <Smartphone className="w-5 h-5" /> : <Store className="w-5 h-5" />}
              </div>
              <div>
                <h2 className="text-base font-bold text-white">Shop Business Category</h2>
                <p className="text-xs text-slate-400">
                  Choose whether this store operates as a standard Retail Shop or a Mobile & Electronics Shop (enables IMEI/Serial identifiers & device Trade-In defaults).
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <button
                type="button"
                disabled={!isOwner}
                onClick={() => setShopType('RETAIL')}
                className={`p-4 rounded-xl border text-left transition flex items-start gap-3 disabled:opacity-60 ${
                  shopType === 'RETAIL'
                    ? 'bg-emerald-950/50 border-emerald-500 text-white'
                    : 'bg-slate-950 border-slate-800 text-slate-400 hover:border-slate-700'
                }`}
              >
                <Store className={`w-5 h-5 shrink-0 mt-0.5 ${shopType === 'RETAIL' ? 'text-emerald-400' : 'text-slate-500'}`} />
                <div>
                  <div className="font-bold text-sm text-white">General Retail Shop</div>
                  <div className="text-xs text-slate-400 mt-1">
                    Standard SKU, product codes, carton unpacking, and barcode-driven grocery / clothing / general sales.
                  </div>
                </div>
              </button>

              <button
                type="button"
                disabled={!isOwner}
                onClick={() => setShopType('MOBILE_ELECTRONICS')}
                className={`p-4 rounded-xl border text-left transition flex items-start gap-3 disabled:opacity-60 ${
                  shopType === 'MOBILE_ELECTRONICS'
                    ? 'bg-sky-950/50 border-sky-500 text-white'
                    : 'bg-slate-950 border-slate-800 text-slate-400 hover:border-slate-700'
                }`}
              >
                <Smartphone className={`w-5 h-5 shrink-0 mt-0.5 ${shopType === 'MOBILE_ELECTRONICS' ? 'text-sky-400' : 'text-slate-500'}`} />
                <div>
                  <div className="font-bold text-sm text-white">Mobile & Electronics Shop</div>
                  <div className="text-xs text-slate-400 mt-1">
                    Prioritizes IMEI / Serial number tracking per device, device trade-in valuation workflows, and invoice installment billing.
                  </div>
                </div>
              </button>
            </div>
          </div>

          {/* Loyalty Points Configuration */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-5">
            <div className="flex items-center gap-3 border-b border-slate-800 pb-3">
              <div className="w-9 h-9 rounded-lg bg-amber-950 border border-amber-800 text-amber-400 flex items-center justify-center">
                <Coins className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base font-bold text-white">Customer Loyalty Points Rule</h2>
                <p className="text-xs text-slate-400">
                  Define how much 1 customer loyalty point is worth at POS redemption and how points are earned.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                  1 Customer Point Value ({currency}) *
                </label>
                <div className="relative">
                  <span className="absolute left-3 top-2.5 text-xs font-bold text-slate-500">1 pt =</span>
                  <input
                    type="number"
                    min="0.01"
                    step="0.01"
                    required
                    disabled={!isOwner}
                    value={loyaltyPointValue}
                    onChange={(e) => setLoyaltyPointValue(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl pl-14 pr-12 py-2.5 text-sm font-bold text-amber-300 focus:outline-none focus:border-blue-500 disabled:opacity-60"
                  />
                  <span className="absolute right-3 top-2.5 text-xs font-bold text-slate-500">{currency}</span>
                </div>
                <p className="text-[11px] text-slate-500 mt-1.5">
                  Default: <strong>1.00 {currency}</strong> per point. For example, 100 points redeem for{' '}
                  <strong className="text-amber-300">
                    {currency} {(Number(loyaltyPointValue || 0) * 100).toFixed(2)}
                  </strong>
                  .
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                  Spend Required to Earn 1 Point ({currency}) *
                </label>
                <div className="relative">
                  <span className="absolute left-3 top-2.5 text-xs font-bold text-slate-500">{currency}</span>
                  <input
                    type="number"
                    min="1"
                    step="1"
                    required
                    disabled={!isOwner}
                    value={loyaltyEarnAmount}
                    onChange={(e) => setLoyaltyEarnAmount(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl pl-12 pr-16 py-2.5 text-sm font-bold text-emerald-300 focus:outline-none focus:border-blue-500 disabled:opacity-60"
                  />
                  <span className="absolute right-3 top-2.5 text-xs font-bold text-slate-500">= 1 pt</span>
                </div>
                <p className="text-[11px] text-slate-500 mt-1.5">
                  Default: <strong>100 {currency}</strong> per earned point (e.g. a {currency} 1,000 sale awards{' '}
                  <strong className="text-emerald-300">
                    {Number(loyaltyEarnAmount) > 0 ? Math.floor(1000 / Number(loyaltyEarnAmount)) : 0} pts
                  </strong>
                  ).
                </p>
              </div>
            </div>
          </div>

          {/* Exchange Ticket Validity Configuration */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-5">
            <div className="flex items-center gap-3 border-b border-slate-800 pb-3">
              <div className="w-9 h-9 rounded-lg bg-emerald-950 border border-emerald-800 text-emerald-400 flex items-center justify-center">
                <Clock className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base font-bold text-white">Item-to-Item Return Ticket Expiry</h2>
                <p className="text-xs text-slate-400">
                  Set how long an item-to-item exchange credit voucher remains valid after issuance.
                </p>
              </div>
            </div>

            <div className="max-w-md">
              <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                Exchange Ticket Expiry Duration (Hours) *
              </label>
              <div className="relative">
                <input
                  type="number"
                  min="1"
                  max="8760"
                  step="1"
                  required
                  disabled={!isOwner}
                  value={exchangeVoucherExpiryHours}
                  onChange={(e) => setExchangeVoucherExpiryHours(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-4 pr-16 py-2.5 text-sm font-bold text-white focus:outline-none focus:border-blue-500 disabled:opacity-60"
                />
                <span className="absolute right-3 top-2.5 text-xs font-bold text-slate-500">Hours</span>
              </div>
              <p className="text-[11px] text-slate-500 mt-1.5">
                Default: <strong>24 Hours</strong>. Common values: 24h (1 day), 48h (2 days), 72h (3 days), 168h (7 days).
              </p>
            </div>
          </div>

          {isOwner && (
            <div className="flex items-center justify-between gap-3 pt-2">
              <button
                type="button"
                onClick={handleResetDefaults}
                className="px-4 py-2.5 rounded-xl border border-slate-700 bg-slate-900 hover:bg-slate-800 text-slate-300 text-xs font-semibold flex items-center gap-2 transition"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Load Recommended Defaults (1 / 100 / 24h)</span>
              </button>

              <button
                type="submit"
                disabled={isSaving}
                className="px-6 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white text-sm font-bold flex items-center gap-2 shadow-lg transition"
              >
                <Save className="w-4 h-4" />
                <span>{isSaving ? 'Saving...' : 'Save Settings'}</span>
              </button>
            </div>
          )}
        </form>
      )}
    </div>
  );
}
