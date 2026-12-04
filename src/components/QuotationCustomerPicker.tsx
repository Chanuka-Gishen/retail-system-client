'use client';

import React, { useState } from 'react';
import { Phone, UserCheck, UserPlus, X, AlertCircle } from 'lucide-react';
import { apiClient } from '../lib/api-client';

export interface SelectedQuoteCustomer {
  id: string;
  code: string;
  name: string;
  phone?: string;
}

interface QuotationCustomerPickerProps {
  customer: SelectedQuoteCustomer | null;
  onChange: (customer: SelectedQuoteCustomer | null) => void;
}

export function QuotationCustomerPicker({ customer, onChange }: QuotationCustomerPickerProps) {
  const [mode, setMode] = useState<'WALK_IN' | 'SEARCH'>(customer ? 'SEARCH' : 'WALK_IN');
  const [searchText, setSearchText] = useState('');
  const [results, setResults] = useState<any[]>([]);
  const [highlightIdx, setHighlightIdx] = useState(0);
  const [isSearching, setIsSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);

  // Quick inline register if mobile not found
  const [showQuickRegister, setShowQuickRegister] = useState(false);
  const [regName, setRegName] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regError, setRegError] = useState<string | null>(null);
  const [isRegistering, setIsRegistering] = useState(false);

  const handleLookup = async (val: string) => {
    setSearchText(val);
    setSearchError(null);
    setHighlightIdx(0);
    const trimmed = val.trim();
    if (trimmed.length < 3) {
      setResults([]);
      return;
    }

    setIsSearching(true);
    try {
      const res = await apiClient<any>(
        `/customers?search=${encodeURIComponent(trimmed)}&limit=8`,
      );
      const list = res?.items || (Array.isArray(res) ? res : []);
      setResults(list);
      if (/^\d{10}$/.test(trimmed)) {
        const exact = list.find((c: any) => (c.phone || '').replace(/\D/g, '') === trimmed);
        if (exact && list.length === 1) {
          onChange({ id: exact.id, code: exact.code, name: exact.name, phone: exact.phone });
          setSearchText('');
          setResults([]);
        }
      }
    } catch (err: any) {
      setSearchError(err.message || 'Customer search failed.');
    } finally {
      setIsSearching(false);
    }
  };

  const selectCustomer = (c: any) => {
    onChange({ id: c.id, code: c.code, name: c.name, phone: c.phone });
    setSearchText('');
    setResults([]);
    setShowQuickRegister(false);
  };

  const handleQuickCreate = async () => {
    const cleanPhone = regPhone.trim();
    if (!regName.trim()) {
      setRegError('Customer name is required.');
      return;
    }
    if (!/^\d{10}$/.test(cleanPhone)) {
      setRegError('Mobile number must be exactly 10 digits (e.g. 0771234567).');
      return;
    }

    setIsRegistering(true);
    setRegError(null);
    try {
      const created = await apiClient<any>('/customers', {
        method: 'POST',
        body: { name: regName.trim(), phone: cleanPhone, creditLimit: 0 },
      });
      selectCustomer(created);
      setRegName('');
      setRegPhone('');
    } catch (err: any) {
      setRegError(err.message || 'Failed to register customer.');
    } finally {
      setIsRegistering(false);
    }
  };

  return (
    <div className="space-y-2 text-xs">
      <div className="flex items-center justify-between">
        <label className="font-semibold text-slate-300">Customer Type</label>
        <div className="flex items-center space-x-1 bg-slate-950 p-0.5 rounded-lg border border-slate-800">
          <button
            type="button"
            onClick={() => {
              setMode('WALK_IN');
              onChange(null);
              setResults([]);
              setSearchText('');
              setShowQuickRegister(false);
            }}
            className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition ${
              !customer && mode === 'WALK_IN'
                ? 'bg-sky-600 text-white'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            Walk-in Customer
          </button>
          <button
            type="button"
            onClick={() => setMode('SEARCH')}
            className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition ${
              customer || mode === 'SEARCH'
                ? 'bg-emerald-600 text-white'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            Find by Mobile #
          </button>
        </div>
      </div>

      {customer ? (
        <div className="flex items-center justify-between bg-emerald-950/50 border border-emerald-800/80 rounded-xl px-3 py-2">
          <div className="flex items-center space-x-2 min-w-0">
            <UserCheck className="w-4 h-4 text-emerald-400 shrink-0" />
            <div className="min-w-0">
              <div className="font-bold text-white truncate">{customer.name}</div>
              <div className="text-[10px] text-emerald-300 font-mono truncate">
                {customer.phone || customer.code}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              onChange(null);
              setMode('SEARCH');
            }}
            className="text-slate-400 hover:text-rose-400 p-1 rounded"
            title="Change customer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      ) : mode === 'WALK_IN' ? (
        <div className="bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-slate-300 flex items-center justify-between">
          <span>Walk-in Customer</span>
          <button
            type="button"
            onClick={() => setMode('SEARCH')}
            className="text-[11px] text-sky-400 hover:text-sky-300 font-semibold"
          >
            Find Registered Customer
          </button>
        </div>
      ) : (
        <div className="space-y-1.5 relative">
          <div className="flex items-center space-x-1.5">
            <div className="relative flex-1">
              <Phone className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-2.5" />
              <input
                type="text"
                value={searchText}
                onChange={(e) => handleLookup(e.target.value)}
                onKeyDown={(e) => {
                  if (results.length === 0) return;
                  if (e.key === 'ArrowDown') {
                    e.preventDefault();
                    setHighlightIdx((p) => Math.min(p + 1, results.length - 1));
                  } else if (e.key === 'ArrowUp') {
                    e.preventDefault();
                    setHighlightIdx((p) => Math.max(p - 1, 0));
                  } else if (e.key === 'Enter') {
                    e.preventDefault();
                    const chosen = results[highlightIdx] || results[0];
                    if (chosen) selectCustomer(chosen);
                  } else if (e.key === 'Escape') {
                    setResults([]);
                  }
                }}
                placeholder="Enter customer mobile # (077...) or name..."
                className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-8 pr-7 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
                autoFocus
              />
              {searchText && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchText('');
                    setResults([]);
                  }}
                  className="absolute right-2 top-2 text-slate-500 hover:text-white"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => {
                const digits = searchText.replace(/\D/g, '').slice(0, 10);
                setRegPhone(digits);
                setRegName(digits ? '' : searchText.trim());
                setRegError(null);
                setShowQuickRegister((v) => !v);
              }}
              className="px-2.5 py-2 rounded-xl bg-slate-800 hover:bg-emerald-600 text-emerald-300 hover:text-white border border-slate-700 font-semibold flex items-center space-x-1 transition shrink-0"
              title="Register new customer"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>New</span>
            </button>
          </div>

          {isSearching && <div className="text-[10px] text-slate-400">Searching by mobile...</div>}
          {searchError && <div className="text-[10px] text-rose-400">{searchError}</div>}

          {results.length > 0 && (
            <div className="bg-slate-900 border border-slate-700 rounded-xl max-h-40 overflow-y-auto divide-y divide-slate-800 shadow-xl">
              {results.map((c, idx) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => selectCustomer(c)}
                  onMouseEnter={() => setHighlightIdx(idx)}
                  className={`w-full px-3 py-2 text-left flex items-center justify-between transition ${
                    idx === highlightIdx ? 'bg-emerald-950/70' : 'hover:bg-slate-800'
                  }`}
                >
                  <div className="min-w-0 pr-2">
                    <div className="font-semibold text-white truncate">{c.name}</div>
                    <div className="text-[10px] text-slate-400 font-mono">
                      {c.phone || 'No mobile'} &bull; {c.code}
                    </div>
                  </div>
                  <span className="text-[10px] font-bold text-emerald-400 shrink-0">Select</span>
                </button>
              ))}
            </div>
          )}

          {!isSearching && searchText.trim().length >= 3 && results.length === 0 && !showQuickRegister && (
            <div className="flex items-center justify-between px-2.5 py-1.5 bg-slate-950 border border-slate-800 rounded-lg text-[11px] text-slate-400">
              <span>No customer matched.</span>
              <button
                type="button"
                onClick={() => {
                  const digits = searchText.replace(/\D/g, '').slice(0, 10);
                  setRegPhone(digits);
                  setRegName(digits ? '' : searchText.trim());
                  setRegError(null);
                  setShowQuickRegister(true);
                }}
                className="text-emerald-400 font-bold"
              >
                + Register Customer
              </button>
            </div>
          )}

          {showQuickRegister && (
            <div className="p-3 bg-slate-950 border border-slate-800 rounded-xl space-y-2">
              <div className="font-bold text-white text-[11px]">Quick Register Customer</div>
              {regError && (
                <div className="text-[10px] text-rose-300 flex items-center space-x-1">
                  <AlertCircle className="w-3 h-3 shrink-0" />
                  <span>{regError}</span>
                </div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  type="text"
                  value={regName}
                  onChange={(e) => setRegName(e.target.value)}
                  placeholder="Full Name *"
                  className="bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1.5 text-white"
                />
                <input
                  type="tel"
                  maxLength={10}
                  value={regPhone}
                  onChange={(e) => setRegPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                  placeholder="0771234567 (10 digits) *"
                  className="bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1.5 text-white font-mono"
                />
              </div>
              <div className="flex justify-end space-x-2">
                <button
                  type="button"
                  onClick={() => setShowQuickRegister(false)}
                  className="px-2.5 py-1 text-slate-400 hover:text-white"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={isRegistering}
                  onClick={handleQuickCreate}
                  className="px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold"
                >
                  {isRegistering ? 'Saving...' : 'Save & Select'}
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
