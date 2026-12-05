import { useState, useEffect } from 'react';
import { create } from 'zustand';

export function useHasMounted(): boolean {
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    setMounted(true);
  }, []);
  return mounted;
}

export interface UserProfile {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  role: string;
  isOwner?: boolean;
  merchantId: string;
  shopType?: 'RETAIL' | 'MOBILE_ELECTRONICS';
  permissions?: string[];
}

export function isMerchantOwnerOrSuperAdmin(user: UserProfile | null | undefined): boolean {
  if (!user) return false;
  return (
    user.role === 'MERCHANT_OWNER' ||
    user.role === 'SUPER_ADMIN' ||
    Boolean(user.isOwner)
  );
}

export function hasAnyPermission(
  user: UserProfile | null | undefined,
  required?: string[],
  ownerOnly?: boolean,
): boolean {
  if (!user) return false;
  if (isMerchantOwnerOrSuperAdmin(user)) return true;
  if (ownerOnly) return false;
  if (!required || required.length === 0) return true;

  const perms = user.permissions || [];
  if (perms.includes('*')) return true;

  const permSet = new Set(perms);
  return required.some((req) => {
    if (permSet.has(req)) return true;
    const [mod] = req.split('.');
    if (mod && permSet.has(`${mod}.manage`)) return true;
    if (req === 'catalog.product.view' && (permSet.has('catalog.product.manage') || permSet.has('catalog.pricing.manage'))) return true;
    if (req === 'customer.view' && (permSet.has('customer.create') || permSet.has('customer.manage'))) return true;
    if (req === 'accounting.view' && (permSet.has('accounting.journal.manage') || permSet.has('accounting.reports.view') || permSet.has('accounting.coa.manage'))) return true;
    if (req === 'merchant.settings.view' && permSet.has('merchant.settings.edit')) return true;
    return false;
  });
}

export interface RouteAccessRule {
  prefix: string;
  permissions?: string[];
  ownerOnly?: boolean;
}

export const ROUTE_ACCESS_RULES: RouteAccessRule[] = [
  { prefix: '/pos', permissions: ['pos.sale.create', 'pos.session.open', 'pos.session.close', 'pos.return.process'] },
  { prefix: '/invoices', permissions: ['pos.sale.view', 'pos.sale.create', 'pos.return.process'] },
  { prefix: '/quotations', permissions: ['pos.sale.view', 'pos.sale.create'] },
  { prefix: '/credit-notes', permissions: ['pos.sale.view', 'pos.sale.create', 'pos.return.process'] },
  { prefix: '/trade-ins', permissions: ['pos.sale.view', 'pos.sale.create', 'pos.return.process'] },
  { prefix: '/returns', permissions: ['pos.return.process', 'pos.sale.view'] },
  { prefix: '/reports', permissions: ['pos.sale.view', 'reports.branch.view', 'sales.reports.view', 'accounting.reports.view', 'purchasing.reports.view'] },
  { prefix: '/dashboard', permissions: [] },
  { prefix: '/catalog', permissions: ['catalog.product.view', 'catalog.product.manage', 'catalog.pricing.manage'] },
  { prefix: '/inventory/transfers', permissions: ['inventory.transfer.create', 'inventory.transfer.receive', 'inventory.balance.view'] },
  { prefix: '/inventory/stocktake', permissions: ['inventory.balance.view', 'inventory.movement.view', 'inventory.adjustment.create'] },
  { prefix: '/inventory/labels', permissions: ['catalog.product.view', 'catalog.product.manage', 'inventory.balance.view'] },
  { prefix: '/inventory', permissions: ['inventory.balance.view', 'inventory.movement.view', 'inventory.adjustment.create'] },
  { prefix: '/suppliers', permissions: ['purchasing.supplier.manage', 'purchasing.order.manage', 'purchasing.grn.create', 'purchasing.invoice.manage', 'purchasing.payments.manage'] },
  { prefix: '/purchasing/orders', permissions: ['purchasing.order.manage'] },
  { prefix: '/purchasing/grn', permissions: ['purchasing.grn.create'] },
  { prefix: '/purchasing/invoices', permissions: ['purchasing.invoice.manage', 'purchasing.payments.manage'] },
  { prefix: '/purchasing/returns', permissions: ['purchasing.order.manage', 'purchasing.grn.create', 'purchasing.invoice.manage'] },
  { prefix: '/purchasing/payments', permissions: ['purchasing.payments.manage'] },
  { prefix: '/purchasing/reports', permissions: ['purchasing.reports.view', 'purchasing.invoice.manage', 'purchasing.order.manage'] },
  { prefix: '/customers', permissions: ['customer.view', 'customer.create', 'customer.manage'] },
  { prefix: '/accounting', permissions: ['accounting.view', 'accounting.journal.manage', 'accounting.reports.view'] },
  { prefix: '/staff', permissions: ['merchant.users.manage', 'merchant.roles.manage'] },
  { prefix: '/locations', ownerOnly: true },
  { prefix: '/settings', ownerOnly: true },
  { prefix: '/billing', ownerOnly: true },
];

export function canAccessPath(user: UserProfile | null | undefined, pathname: string): boolean {
  if (!user) return false;
  if (isMerchantOwnerOrSuperAdmin(user)) return true;
  if (pathname === '/' || pathname === '/login') return true;
  const matched = ROUTE_ACCESS_RULES.find(
    (r) => pathname === r.prefix || pathname.startsWith(r.prefix + '/'),
  );
  if (!matched) return true;
  return hasAnyPermission(user, matched.permissions, matched.ownerOnly);
}

export function getFirstAllowedPath(user: UserProfile | null | undefined): string {
  const candidates = ['/dashboard', '/invoices', '/pos', '/catalog', '/inventory', '/purchasing/orders', '/accounting', '/customers'];
  return candidates.find((p) => canAccessPath(user, p)) || '/dashboard';
}

export interface BranchInfo {
  id: string;
  code: string;
  name: string;
  defaultWarehouseId?: string;
}

export function isTokenExpired(token: string | null): boolean {
  if (!token) return true;
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return true;
    const base64Url = parts[1];
    if (!base64Url) return true;
    const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
    const jsonPayload = decodeURIComponent(
      atob(base64)
        .split('')
        .map((c) => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2))
        .join(''),
    );
    const payload = JSON.parse(jsonPayload);
    if (!payload.exp) return false;
    // Expired or expiring within 10 seconds
    return payload.exp * 1000 <= Date.now() + 10000;
  } catch {
    return true;
  }
}

interface AuthState {
  token: string | null;
  refreshToken: string | null;
  user: UserProfile | null;
  branch: BranchInfo | null;
  posTerminalId: string | null;
  cashSessionId: string | null;
  isAuthenticated: boolean;
  setAuth: (token: string, user: UserProfile, refreshToken?: string) => void;
  setUser: (user: UserProfile) => void;
  setTokens: (token: string, refreshToken?: string) => void;
  setBranch: (branch: BranchInfo) => void;
  setTerminal: (terminalId: string | null) => void;
  setCashSession: (sessionId: string | null) => void;
  logout: () => void;
}

export const useAuthStore = create<AuthState>((set) => ({
  token: typeof window !== 'undefined' ? localStorage.getItem('retail_access_token') : null,
  refreshToken: typeof window !== 'undefined' ? localStorage.getItem('retail_refresh_token') : null,
  user:
    typeof window !== 'undefined' && localStorage.getItem('retail_user')
      ? JSON.parse(localStorage.getItem('retail_user') || '{}')
      : null,
  branch:
    typeof window !== 'undefined' && localStorage.getItem('retail_branch')
      ? JSON.parse(localStorage.getItem('retail_branch') || 'null')
      : null,
  posTerminalId:
    typeof window !== 'undefined' ? localStorage.getItem('retail_terminal_id') : null,
  cashSessionId:
    typeof window !== 'undefined' ? localStorage.getItem('retail_cash_session_id') : null,
  isAuthenticated:
    typeof window !== 'undefined'
      ? !!(localStorage.getItem('retail_access_token') || localStorage.getItem('retail_refresh_token'))
      : false,

  setAuth: (token, user, refreshToken) => {
    if (typeof window !== 'undefined') {
      localStorage.setItem('retail_access_token', token);
      if (refreshToken) {
        localStorage.setItem('retail_refresh_token', refreshToken);
      }
      localStorage.setItem('retail_user', JSON.stringify(user));
    }
    set({
      token,
      refreshToken: refreshToken || (typeof window !== 'undefined' ? localStorage.getItem('retail_refresh_token') : null),
      user,
      isAuthenticated: true,
    });
  },

  setUser: (user) => {
    if (typeof window !== 'undefined') {
      localStorage.setItem('retail_user', JSON.stringify(user));
    }
    set({ user });
  },

  setTokens: (token, refreshToken) => {
    if (typeof window !== 'undefined') {
      localStorage.setItem('retail_access_token', token);
      if (refreshToken) {
        localStorage.setItem('retail_refresh_token', refreshToken);
      }
    }
    set((state) => ({
      token,
      refreshToken: refreshToken || state.refreshToken,
      isAuthenticated: true,
    }));
  },

  setBranch: (branch) => {
    if (typeof window !== 'undefined') {
      if (branch) {
        localStorage.setItem('retail_branch', JSON.stringify(branch));
      } else {
        localStorage.removeItem('retail_branch');
      }
    }
    set({ branch });
  },

  setTerminal: (posTerminalId) => {
    if (typeof window !== 'undefined') {
      if (posTerminalId) {
        localStorage.setItem('retail_terminal_id', posTerminalId);
      } else {
        localStorage.removeItem('retail_terminal_id');
      }
    }
    set({ posTerminalId });
  },

  setCashSession: (cashSessionId) => {
    if (typeof window !== 'undefined') {
      if (cashSessionId) {
        localStorage.setItem('retail_cash_session_id', cashSessionId);
      } else {
        localStorage.removeItem('retail_cash_session_id');
      }
    }
    set({ cashSessionId });
  },

  logout: () => {
    if (typeof window !== 'undefined') {
      localStorage.removeItem('retail_access_token');
      localStorage.removeItem('retail_refresh_token');
      localStorage.removeItem('retail_user');
      localStorage.removeItem('retail_branch');
      localStorage.removeItem('retail_terminal_id');
      localStorage.removeItem('retail_cash_session_id');
      localStorage.removeItem('pos_catalog_watermark');
    }
    set({
      token: null,
      refreshToken: null,
      user: null,
      branch: null,
      posTerminalId: null,
      cashSessionId: null,
      isAuthenticated: false,
    });
  },
}));
