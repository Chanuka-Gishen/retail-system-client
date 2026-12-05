"use client";

import React, { useEffect, useState, useMemo, useRef } from "react";
import { useRouter } from "next/navigation";
import {
  Barcode,
  Trash2,
  Plus,
  Minus,
  Banknote,
  CheckCircle2,
  Printer,
  X,
  Download,
  ExternalLink,
  RotateCcw,
  Tag,
  Layers,
  Clock,
  AlertTriangle,
  PauseCircle,
  KeyRound,
  FileText,
  CreditCard,
  Search,
  UserPlus,
  UserCheck,
  Phone,
  AlertCircle,
  Check,
  PackagePlus,
  LayoutGrid,
  ShoppingBag,
} from "lucide-react";
import { useAuthStore } from "../../lib/auth-store";
import { usePosCartStore, CartLineItem } from "../../lib/pos-cart-store";
import {
  posDb,
  CachedProduct,
  CachedVariant,
  CachedBatch,
  getVariantSellableStock,
  pullCatalogDelta,
  pushQueuedSync,
} from "../../lib/pos-db";
import { apiClient } from "../../lib/api-client";
import { TouchNumpad } from "./components/TouchNumpad";
import {
  HeldCartsModal,
  getStoredHeldCarts,
} from "./components/HeldCartsModal";
import {
  CashSessionModal,
  SessionModalView,
} from "./components/CashSessionModal";
import { CategoryTabs, CategoryItem } from "./components/CategoryTabs";
import { useHardwareStore } from "../../lib/hardware-store";
import { HardwareSettingsModal } from "../../components/HardwareSettingsModal";
import { CustomerReturnModal } from "../../components/CustomerReturnModal";

// Helper to determine if a unit is weight/length/volume (fractional)
function isDecimalUnit(unit?: string) {
  if (!unit) return false;
  const u = unit.toUpperCase().trim();
  return [
    "KG",
    "KGS",
    "KILOGRAM",
    "KILOGRAMS",
    "G",
    "GM",
    "GRAM",
    "GRAMS",
    "M",
    "MTR",
    "METER",
    "METERS",
    "METRE",
    "METRES",
    "L",
    "LTR",
    "LITER",
    "LITERS",
    "LITRE",
    "LITRES",
    "ML",
    "YARD",
    "YARDS",
    "FT",
    "FEET",
    "FOOT",
    "LB",
    "LBS",
    "POUND",
    "POUNDS",
    "OZ",
    "OUNCE",
  ].includes(u);
}

function CartQuantityControl({
  item,
  maxStock,
  qtyInputRef,
  onSelectSelf,
  onArrowNavigate,
}: {
  item: CartLineItem;
  maxStock: number;
  qtyInputRef?: (el: HTMLInputElement | null) => void;
  onSelectSelf?: () => void;
  onArrowNavigate?: (dir: -1 | 1) => void;
}) {
  const cart = usePosCartStore();
  const [localQty, setLocalQty] = useState(String(item.quantity));
  const isDecimal =
    isDecimalUnit(item.product?.unit) || !Number.isInteger(item.quantity);

  useEffect(() => {
    setLocalQty(String(item.quantity));
  }, [item.quantity]);

  const clampQty = (q: number) => (maxStock > 0 ? Math.min(q, maxStock) : q);

  const commitQty = (valStr: string) => {
    const parsed = parseFloat(valStr);
    if (!isNaN(parsed) && parsed > 0) {
      const clamped = clampQty(parsed);
      cart.updateQuantity(item.variant.id, clamped);
      setLocalQty(String(clamped));
    } else if (parsed <= 0) {
      cart.removeItem(item.variant.id);
    } else {
      setLocalQty(String(item.quantity));
    }
  };

  const step = isDecimal ? 0.1 : 1;

  const handleStep = (delta: number) => {
    const current = parseFloat(localQty) || item.quantity;
    const next = Math.round((current + delta) * 1000) / 1000;
    if (next <= 0) {
      cart.removeItem(item.variant.id);
    } else if (delta > 0 && next > maxStock) {
      cart.updateQuantity(item.variant.id, maxStock);
      setLocalQty(String(maxStock));
    } else {
      cart.updateQuantity(item.variant.id, next);
    }
  };

  const isAtMax = maxStock > 0 && item.quantity >= maxStock;

  return (
    <div className="flex flex-col space-y-1.5 flex-1 min-w-0 pr-2">
      <div className="flex items-center space-x-1.5 bg-slate-900 rounded-lg p-1 border border-slate-800 w-fit">
        <button
          type="button"
          onClick={() => handleStep(-step)}
          className="p-1 hover:bg-slate-800 text-slate-300 rounded transition"
          title={`Reduce by ${step} ${item.product?.unit || ""}`}
        >
          <Minus className="w-3.5 h-3.5" />
        </button>

        <div className="flex items-center">
          <input
            ref={qtyInputRef}
            data-cart-qty="true"
            type="text"
            inputMode="decimal"
            value={localQty}
            onFocus={(e) => {
              e.target.select();
              onSelectSelf?.();
            }}
            onChange={(e) => {
              const val = e.target.value;
              if (/^\d*\.?\d*$/.test(val)) {
                setLocalQty(val);
                const p = parseFloat(val);
                if (!isNaN(p) && p > 0) {
                  cart.updateQuantity(item.variant.id, clampQty(p));
                }
              }
            }}
            onBlur={() => commitQty(localQty)}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") {
                e.preventDefault();
                commitQty(localQty);
                onArrowNavigate?.(1);
                return;
              }
              if (e.key === "ArrowUp") {
                e.preventDefault();
                commitQty(localQty);
                onArrowNavigate?.(-1);
                return;
              }
              if (e.key === "Enter") {
                commitQty(localQty);
                (e.target as HTMLElement).blur();
              }
            }}
            className="w-16 px-1.5 py-0.5 text-center text-xs font-bold bg-slate-950 border border-slate-800 rounded text-white focus:outline-none focus:border-emerald-500 font-mono"
            placeholder="0"
          />
          <span className="text-[10px] text-slate-400 uppercase font-semibold ml-1.5 min-w-[24px]">
            {item.product?.unit || "PCS"}
          </span>
        </div>

        <button
          type="button"
          disabled={isAtMax}
          onClick={() => handleStep(step)}
          className="p-1 hover:bg-slate-800 disabled:opacity-30 disabled:cursor-not-allowed text-slate-300 rounded transition"
          title={
            isAtMax
              ? `Max available stock (${maxStock}) reached`
              : `Add ${step} ${item.product?.unit || ""}`
          }
        >
          <Plus className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Quick Decimal Chips for weighed/fractional items (e.g. 0.25, 0.5, 1.0, +0.1, +0.5) */}
      {isDecimal && (
        <div className="flex items-center flex-wrap gap-1 pt-0.5">
          <span className="text-[9px] text-slate-500 font-medium">Quick:</span>
          {[0.25, 0.5, 1.0].map((preset) => (
            <button
              key={preset}
              type="button"
              disabled={maxStock > 0 && preset > maxStock}
              onClick={() =>
                cart.updateQuantity(item.variant.id, clampQty(preset))
              }
              className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-slate-800 hover:bg-slate-700 disabled:opacity-30 disabled:cursor-not-allowed text-emerald-300 border border-slate-750 transition"
              title={`Set quantity to ${preset} ${item.product?.unit || ""}`}
            >
              {preset}
            </button>
          ))}
          <button
            type="button"
            onClick={() => handleStep(0.1)}
            className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-750 transition"
            title="Add 0.1"
          >
            +0.1
          </button>
          <button
            type="button"
            onClick={() => handleStep(0.5)}
            className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-750 transition"
            title="Add 0.5"
          >
            +0.5
          </button>
        </div>
      )}
    </div>
  );
}

export default function PosTerminalPage() {
  const router = useRouter();
  const { isAuthenticated, branch, cashSessionId } = useAuthStore();
  const cart = usePosCartStore();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const isDrawerOpen = mounted && !!cashSessionId;

  const [products, setProducts] = useState<CachedProduct[]>([]);
  const [variants, setVariants] = useState<CachedVariant[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [isPaymentModalOpen, setIsPaymentModalOpen] = useState(false);
  const [isReceiptModalOpen, setIsReceiptModalOpen] = useState(false);
  const [cashTenderInput, setCashTenderInput] = useState("");
  const [cardTenderInput, setCardTenderInput] = useState("");
  const [cardRefInput, setCardRefInput] = useState("");
  const [isOnline, setIsOnline] = useState(true);
  const [syncFeedback, setSyncFeedback] = useState<{
    text: string;
    type: "success" | "error";
  } | null>(null);

  // Customer Return & Exchange Voucher states
  const [isCustomerReturnModalOpen, setIsCustomerReturnModalOpen] =
    useState(false);
  const [voucherInput, setVoucherInput] = useState("");
  const [isVerifyingVoucher, setIsVerifyingVoucher] = useState(false);
  const [voucherError, setVoucherError] = useState<string | null>(null);
  const [verifiedVoucher, setVerifiedVoucher] = useState<any | null>(null);

  // Bill Custom Discount Modal state
  const [isBillDiscountModalOpen, setIsBillDiscountModalOpen] = useState(false);
  const [billDiscountType, setBillDiscountType] = useState<"PERCENT" | "FIXED">(
    "FIXED",
  );
  const [billDiscountInput, setBillDiscountInput] = useState("");

  // Line Item Discount Modal state
  const [selectedItemForDiscount, setSelectedItemForDiscount] =
    useState<CartLineItem | null>(null);
  const [lineDiscountType, setLineDiscountType] = useState<"PERCENT" | "FIXED">(
    "FIXED",
  );
  const [lineDiscountInput, setLineDiscountInput] = useState("");

  // Batch Selection Modal state
  const [selectedVariantForBatch, setSelectedVariantForBatch] =
    useState<CachedVariant | null>(null);

  // Cash Session Modal state
  const [isSessionModalOpen, setIsSessionModalOpen] = useState(false);
  const [sessionModalView, setSessionModalView] =
    useState<SessionModalView>("OPEN_SHIFT");
  const [activeSessionSummary, setActiveSessionSummary] = useState<{
    id: string;
    expectedDrawerCash: number;
    openingFloat: number;
  } | null>(null);

  // Held Carts Modal state
  const [isHeldCartsModalOpen, setIsHeldCartsModalOpen] = useState(false);
  const [heldCartsCount, setHeldCartsCount] = useState(0);

  // Hardware & Printer state
  const [isHardwareModalOpen, setIsHardwareModalOpen] = useState(false);
  const [hardwareFeedback, setHardwareFeedback] = useState<string | null>(null);

  // Categories Fast-Pick state
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(
    null,
  );

  // On-screen touch keypad toggle in payment modal
  const [showNumpad, setShowNumpad] = useState(true);

  // Customer Search & Quick Register states in POS Cart
  const [customerMode, setCustomerMode] = useState<
    "UNSELECTED" | "WALK_IN" | "REGISTERED"
  >("UNSELECTED");
  const [customerSearch, setCustomerSearch] = useState("");
  const [customerResults, setCustomerResults] = useState<any[]>([]);
  const [highlightedCustomerIdx, setHighlightedCustomerIdx] = useState(0);
  const [isSearchingCustomers, setIsSearchingCustomers] = useState(false);
  const [customerSearchError, setCustomerSearchError] = useState<string | null>(
    null,
  );
  const [isQuickCustomerModalOpen, setIsQuickCustomerModalOpen] =
    useState(false);
  const [quickCustName, setQuickCustName] = useState("");
  const [quickCustPhone, setQuickCustPhone] = useState("");
  const [quickCustEmail, setQuickCustEmail] = useState("");
  const [quickCustError, setQuickCustError] = useState<string | null>(null);
  const [isRegisteringCustomer, setIsRegisteringCustomer] = useState(false);

  // Merchant POS Rules (Loyalty Point Value & Return Exchange Expiry)
  const [merchantSettings, setMerchantSettings] = useState({
    loyaltyPointValue: 1,
    loyaltyEarnAmount: 100,
    exchangeVoucherExpiryHours: 24,
  });

  // Cart keyboard navigation, product picker modal & payment extras
  const [selectedCartIndex, setSelectedCartIndex] = useState<number>(-1);
  const [isProductPickerOpen, setIsProductPickerOpen] = useState(false);
  const [pickerSearchQuery, setPickerSearchQuery] = useState("");
  const [focusedPickerIndex, setFocusedPickerIndex] = useState(0);
  const [stagedPicks, setStagedPicks] = useState<
    {
      variant: CachedVariant;
      product: CachedProduct;
      batch?: CachedBatch;
      quantity: number;
    }[]
  >([]);
  const pickerSearchInputRef = useRef<HTMLInputElement>(null);
  const pickerGridRef = useRef<HTMLDivElement>(null);
  const pickerCardRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const confirmPicksButtonRef = useRef<HTMLButtonElement>(null);
  const [loyaltyPointsInput, setLoyaltyPointsInput] = useState("");
  const [creditTenderInput, setCreditTenderInput] = useState("");
  const [paymentModalError, setPaymentModalError] = useState<string | null>(
    null,
  );
  const [isSaveQuotationModalOpen, setIsSaveQuotationModalOpen] =
    useState(false);
  const [quotationValidUntil, setQuotationValidUntil] = useState(
    new Date(Date.now() + 7 * 86400000).toISOString().split("T")[0],
  );
  const [quotationNotes, setQuotationNotes] = useState("");
  const [isSavingQuotation, setIsSavingQuotation] = useState(false);
  const [quotationSaveError, setQuotationSaveError] = useState<string | null>(
    null,
  );
  const qtyInputRefs = useRef<Record<string, HTMLInputElement | null>>({});
  const customerSearchInputRef = useRef<HTMLInputElement>(null);

  const loadActiveSessionSummary = async (sessionId?: string) => {
    try {
      const idToFetch = sessionId || useAuthStore.getState().cashSessionId;
      if (idToFetch) {
        const sess = await apiClient<any>(`/pos/sessions/${idToFetch}`);
        if (sess && sess.id) {
          setActiveSessionSummary({
            id: sess.id,
            expectedDrawerCash:
              sess.expectedDrawerCash ?? sess.openingFloat ?? 0,
            openingFloat: sess.openingFloat ?? 0,
          });
        }
      } else {
        const active = await apiClient<any>("/pos/sessions/active");
        if (active && active.id) {
          useAuthStore.getState().setCashSession(active.id);
          setActiveSessionSummary({
            id: active.id,
            expectedDrawerCash:
              active.expectedDrawerCash ?? active.openingFloat ?? 0,
            openingFloat: active.openingFloat ?? 0,
          });
        } else {
          setActiveSessionSummary(null);
        }
      }
    } catch {
      // Offline or no active session
    }
  };

  // Redirect to login if not authenticated
  useEffect(() => {
    if (!isAuthenticated) {
      router.push("/login");
    }
  }, [isAuthenticated, router]);

  // Ensure branch is initialized if missing
  useEffect(() => {
    const ensureBranchAndTerminal = async () => {
      if (!useAuthStore.getState().branch?.id && isAuthenticated) {
        try {
          const branches = await apiClient<any[]>("/merchant/branches");
          if (branches && branches.length > 0) {
            useAuthStore.getState().setBranch(branches[0]);
          }
        } catch (e) {
          console.warn("Failed to auto-load branch for POS:", e);
        }
      }

      if (!useAuthStore.getState().posTerminalId && isAuthenticated) {
        try {
          const terminalsRes = await apiClient<any>("/pos/terminals");
          const termList = terminalsRes?.items || terminalsRes || [];
          if (termList && termList.length > 0) {
            useAuthStore.getState().setTerminal(termList[0].id);
          }
        } catch {
          // ignore
        }
      }
    };

    ensureBranchAndTerminal();
  }, [isAuthenticated]);

  // Function to perform full sync (push sales + pull catalog)
  const triggerFullSync = async () => {
    setSyncFeedback(null);
    try {
      const pushRes = await pushQueuedSync();
      await pullCatalogDelta();
      const prods = await posDb.products.toArray();
      const vars = await posDb.variants.toArray();
      setProducts(prods);
      setVariants(vars);

      if (pushRes.syncedSales > 0) {
        setSyncFeedback({
          text: `Successfully synchronized ${pushRes.syncedSales} offline sale(s)!`,
          type: "success",
        });
      } else if (pushRes.failedSales > 0) {
        setSyncFeedback({
          text: `Sync incomplete: ${pushRes.errors[0] || "Validation error"}`,
          type: "error",
        });
      }
    } catch (e: any) {
      setSyncFeedback({
        text: `Sync error: ${e.message || "Server unreachable"}`,
        type: "error",
      });
    } finally {
      setTimeout(() => setSyncFeedback(null), 4000);
    }
  };

  // Online status listener & catalog preloader
  useEffect(() => {
    setIsOnline(navigator.onLine);
    const onOnline = () => {
      setIsOnline(true);
      if (useAuthStore.getState().isAuthenticated) {
        triggerFullSync();
      }
    };
    const onOffline = () => setIsOnline(false);

    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);

    if (!isAuthenticated) {
      return () => {
        window.removeEventListener("online", onOnline);
        window.removeEventListener("offline", onOffline);
      };
    }

    // Initial load from Dexie cache & background delta sync
    const loadCatalog = async () => {
      try {
        if (navigator.onLine) {
          await pullCatalogDelta();
        }
      } catch (e) {
        console.warn("Catalog delta pre-sync error:", e);
      }

      const prods = await posDb.products.toArray();
      const vars = await posDb.variants.toArray();
      setProducts(prods);
      setVariants(vars);
    };

    const loadCategories = async () => {
      try {
        const catsRes = await apiClient<any>("/catalog/categories");
        const list = Array.isArray(catsRes) ? catsRes : catsRes?.items || [];
        if (list.length > 0) {
          setCategories(list.filter((c: any) => c.isActive !== false));
          return;
        }
      } catch {
        // Fallback to cached delta categories below
      }
      if (typeof window !== "undefined") {
        try {
          const cached = JSON.parse(
            localStorage.getItem("pos_cached_categories") || "[]",
          );
          if (Array.isArray(cached) && cached.length > 0) {
            setCategories(cached.filter((c: any) => c.isActive !== false));
          }
        } catch {
          // ignore
        }
      }
    };

    const initCatalog = async () => {
      await loadCatalog();
      await loadCategories();
    };

    initCatalog();
    loadActiveSessionSummary();
    setHeldCartsCount(getStoredHeldCarts().length);

    apiClient<any>("/merchant/settings")
      .then((s) => {
        if (s) {
          setMerchantSettings({
            loyaltyPointValue: Number(s.loyaltyPointValue ?? 1),
            loyaltyEarnAmount: Number(s.loyaltyEarnAmount ?? 100),
            exchangeVoucherExpiryHours: Number(
              s.exchangeVoucherExpiryHours ?? 24,
            ),
          });
        }
      })
      .catch(() => {});

    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, [isAuthenticated]);

  // Sync customerMode if cart already has an attached customer or restored held items
  useEffect(() => {
    if (cart.customer) {
      setCustomerMode("REGISTERED");
    } else if (cart.items.length > 0 && customerMode === "UNSELECTED") {
      setCustomerMode("WALK_IN");
    }
  }, [cart.customer, cart.items.length, customerMode]);

  const getCartItemKey = (item: CartLineItem) =>
    item.variant.id + (item.batchId ? `-${item.batchId}` : "");

  const focusCartIndex = (idx: number) => {
    if (cart.items.length === 0) return;
    const bounded = Math.max(0, Math.min(idx, cart.items.length - 1));
    setSelectedCartIndex(bounded);
    const targetItem = cart.items[bounded];
    if (targetItem) {
      const el = qtyInputRefs.current[getCartItemKey(targetItem)];
      if (el) {
        el.focus();
        el.select();
      }
    }
  };

  // Global ArrowUp / ArrowDown navigation for cart line items + F2 product picker shortcut
  useEffect(() => {
    const onWindowKeyDown = (e: KeyboardEvent) => {
      if (
        isPaymentModalOpen ||
        isReceiptModalOpen ||
        isCustomerReturnModalOpen ||
        isBillDiscountModalOpen ||
        !!selectedItemForDiscount ||
        !!selectedVariantForBatch ||
        isSessionModalOpen ||
        isHeldCartsModalOpen ||
        isHardwareModalOpen ||
        isQuickCustomerModalOpen ||
        isSaveQuotationModalOpen
      ) {
        return;
      }

      if (e.key === "F2" && !isProductPickerOpen) {
        e.preventDefault();
        handleOpenProductPicker();
        return;
      }

      if (isProductPickerOpen) {
        if (e.key === "Escape") {
          setIsProductPickerOpen(false);
          return;
        }
        if (
          (e.ctrlKey || e.metaKey) &&
          e.key === "Enter" &&
          stagedPicks.length > 0
        ) {
          e.preventDefault();
          handleConfirmStagedPicks();
        }
        return;
      }

      if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
      if (cart.items.length === 0) return;

      const active = document.activeElement as HTMLElement | null;
      if (active) {
        if (active.dataset?.cartQty === "true") return; // handled inside CartQuantityControl
        const tag = active.tagName;
        if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      }

      e.preventDefault();
      const delta = e.key === "ArrowDown" ? 1 : -1;
      const next =
        selectedCartIndex === -1
          ? delta > 0
            ? 0
            : cart.items.length - 1
          : Math.max(
              0,
              Math.min(selectedCartIndex + delta, cart.items.length - 1),
            );
      focusCartIndex(next);
    };

    window.addEventListener("keydown", onWindowKeyDown);
    return () => window.removeEventListener("keydown", onWindowKeyDown);
  }, [
    cart.items,
    cart.customer,
    customerMode,
    selectedCartIndex,
    stagedPicks,
    isProductPickerOpen,
    isSaveQuotationModalOpen,
    isPaymentModalOpen,
    isReceiptModalOpen,
    isCustomerReturnModalOpen,
    isBillDiscountModalOpen,
    selectedItemForDiscount,
    selectedVariantForBatch,
    isSessionModalOpen,
    isHeldCartsModalOpen,
    isHardwareModalOpen,
    isQuickCustomerModalOpen,
  ]);

  // Filtered variants for Product Picker Modal with Category Fast-Pick support
  const filteredPickerVariants = useMemo(() => {
    let list = variants;
    if (selectedCategoryId) {
      list = list.filter((v) => {
        const prod = products.find((p) => p.id === v.productId);
        return (prod as any)?.categoryId === selectedCategoryId;
      });
    }

    const q = pickerSearchQuery.toLowerCase().trim();
    if (!q) return list.slice(0, 60);

    return list.filter((v) => {
      const prod = products.find((p) => p.id === v.productId);
      const prodName = prod?.name.toLowerCase() || "";
      return (
        v.sku.toLowerCase().includes(q) ||
        v.variantName.toLowerCase().includes(q) ||
        prodName.includes(q) ||
        (v.barcode && v.barcode.toLowerCase().includes(q)) ||
        (v.imeiNumber && v.imeiNumber.toLowerCase().includes(q)) ||
        (v.serialNumber && v.serialNumber.toLowerCase().includes(q))
      );
    });
  }, [variants, products, pickerSearchQuery, selectedCategoryId]);

  const attachSelectedCustomer = (c: any) => {
    cart.setCustomer({
      id: c.id,
      code: c.code,
      name: c.name,
      phone: c.phone,
      loyaltyPoints: Number(c.loyaltyPoints || 0),
      creditLimit: Number(c.creditLimit || 0),
      outstandingBalance: Number(c.outstandingBalance || 0),
    });
    setCustomerMode("REGISTERED");
    setCustomerSearch("");
    setCustomerResults([]);
    setHighlightedCustomerIdx(0);
  };

  // Lookup customer by mobile number or name
  const handleCustomerLookup = async (queryText: string) => {
    setCustomerSearch(queryText);
    setCustomerSearchError(null);
    setHighlightedCustomerIdx(0);
    const trimmed = queryText.trim();
    if (trimmed.length < 3) {
      setCustomerResults([]);
      return;
    }

    setIsSearchingCustomers(true);
    try {
      const q = new URLSearchParams({ search: trimmed, limit: "8" });
      const res = await apiClient<any>(`/customers?${q.toString()}`);
      const list = res?.items || (Array.isArray(res) ? res : []);
      setCustomerResults(list);
      setHighlightedCustomerIdx(0);
      // Auto-attach on exact 10-digit mobile match if single exact hit
      if (/^\d{10}$/.test(trimmed)) {
        const exact = list.find(
          (c: any) => (c.phone || "").replace(/\D/g, "") === trimmed,
        );
        if (exact && list.length === 1) {
          attachSelectedCustomer(exact);
        }
      }
    } catch (err: any) {
      setCustomerSearchError(err.message || "Customer search failed");
    } finally {
      setIsSearchingCustomers(false);
    }
  };

  const handleQuickRegisterCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedPhone = quickCustPhone.trim();
    if (!/^\d{10}$/.test(cleanedPhone)) {
      setQuickCustError(
        "Mobile phone number is required and must be exactly 10 digits (e.g. 0771234567).",
      );
      return;
    }

    setIsRegisteringCustomer(true);
    setQuickCustError(null);
    try {
      const created = await apiClient<any>("/customers", {
        method: "POST",
        body: {
          name: quickCustName.trim(),
          phone: cleanedPhone,
          email: quickCustEmail.trim() || undefined,
          creditLimit: 0,
        },
      });
      attachSelectedCustomer(created);
      setIsQuickCustomerModalOpen(false);
      setQuickCustName("");
      setQuickCustPhone("");
      setQuickCustEmail("");
      setSyncFeedback({
        text: `Customer "${created.name}" (${created.phone}) attached to cart.`,
        type: "success",
      });
      setTimeout(() => setSyncFeedback(null), 3500);
    } catch (err: any) {
      setQuickCustError(err.message || "Failed to register customer");
    } finally {
      setIsRegisteringCustomer(false);
    }
  };

  const showPosNotice = (text: string, type: "success" | "error" = "error") => {
    setSyncFeedback({ text, type });
    setTimeout(() => setSyncFeedback(null), 4000);
  };

  const requireCustomerModeSelected = (): boolean => {
    if (
      cart.customer ||
      customerMode === "WALK_IN" ||
      customerMode === "REGISTERED"
    ) {
      return true;
    }
    showPosNotice(
      'Please choose "Walk-in Customer" or select a Registered Customer before adding items.',
    );
    customerSearchInputRef.current?.focus();
    return false;
  };

  // Handle direct barcode scanner enter or quantity prefix (e.g. "1.5*SKU" or "0.5*BARCODE")
  const handleBarcodeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;
    if (!requireCustomerModeSelected()) return;

    let targetQuery = searchQuery.trim();
    let qty = 1;

    if (targetQuery.includes("*")) {
      const parts = targetQuery.split("*");
      const parsedQty = parseFloat(parts[0] || "1");
      if (!isNaN(parsedQty) && parsedQty > 0) {
        qty = parsedQty;
        targetQuery = parts.slice(1).join("*").trim();
      }
    }

    const match = variants.find(
      (v) =>
        (v.barcode && v.barcode.toLowerCase() === targetQuery.toLowerCase()) ||
        (v.imeiNumber && v.imeiNumber.toLowerCase() === targetQuery.toLowerCase()) ||
        (v.serialNumber && v.serialNumber.toLowerCase() === targetQuery.toLowerCase()) ||
        v.sku.toLowerCase() === targetQuery.toLowerCase(),
    );

    if (match) {
      const { availableQty, isOutOfStock, allExpired } =
        getVariantSellableStock(match, branch?.defaultWarehouseId);
      if (allExpired) {
        showPosNotice(
          `Cannot add "${match.sku}": All available stock batches have expired.`,
        );
        return;
      }
      if (isOutOfStock) {
        showPosNotice(`Cannot add "${match.sku}": Out of stock.`);
        return;
      }
      const inCartQty = cart.items
        .filter((i) => i.variant.id === match.id)
        .reduce((sum, i) => sum + i.quantity, 0);
      if (inCartQty + qty > availableQty) {
        showPosNotice(
          `Insufficient stock for "${match.sku}": Only ${availableQty} available.`,
        );
        return;
      }

      const prod = products.find((p) => p.id === match.productId);
      if (prod) {
        cart.addItem(match, prod, qty);
        setSearchQuery("");
      }
    }
  };

  const handleProductClick = (
    variant: CachedVariant,
    chosenBatch?: CachedBatch,
  ) => {
    if (!requireCustomerModeSelected()) return;
    const { availableQty, isOutOfStock, allExpired, nonExpiredBatches } =
      getVariantSellableStock(variant, branch?.defaultWarehouseId);

    if (allExpired) {
      showPosNotice(`Cannot sell "${variant.sku}": All batches have expired!`);
      return;
    }
    if (isOutOfStock) {
      showPosNotice(`Cannot add "${variant.sku}": Out of stock!`);
      return;
    }

    if (chosenBatch) {
      const inBatchCart = cart.items
        .filter(
          (i) => i.variant.id === variant.id && i.batchId === chosenBatch.id,
        )
        .reduce((sum, i) => sum + i.quantity, 0);
      if (inBatchCart + 1 > Number(chosenBatch.quantityOnHand || 0)) {
        showPosNotice(
          `Batch #${chosenBatch.batchNumber} only has ${chosenBatch.quantityOnHand} in stock.`,
        );
        return;
      }
    } else {
      const inCartQty = cart.items
        .filter((i) => i.variant.id === variant.id)
        .reduce((sum, i) => sum + i.quantity, 0);
      if (inCartQty + 1 > availableQty) {
        showPosNotice(
          `Cannot add more "${variant.sku}": Only ${availableQty} in stock.`,
        );
        return;
      }

      const uniquePrices = new Set(
        nonExpiredBatches.map((b) => b.sellingPrice),
      );
      if (nonExpiredBatches.length > 1 && uniquePrices.size > 1) {
        setSelectedVariantForBatch(variant);
        return;
      }
    }

    const prod = products.find((p) => p.id === variant.productId);
    if (prod) {
      cart.addItem(variant, prod, 1, chosenBatch);
    }
  };

  const getPickerColumns = (): number => {
    if (!pickerGridRef.current || typeof window === "undefined") return 5;
    const cols = window
      .getComputedStyle(pickerGridRef.current)
      .gridTemplateColumns.split(" ")
      .filter(Boolean).length;
    return cols > 0 ? cols : 5;
  };

  const focusPickerCard = (idx: number) => {
    if (filteredPickerVariants.length === 0) return;
    const bounded = Math.max(
      0,
      Math.min(idx, filteredPickerVariants.length - 1),
    );
    setFocusedPickerIndex(bounded);
    const el = pickerCardRefs.current[bounded];
    if (el) {
      el.focus({ preventScroll: false });
      el.scrollIntoView({ block: "nearest", inline: "nearest" });
    }
  };

  useEffect(() => {
    if (isProductPickerOpen) {
      setFocusedPickerIndex(0);
    }
  }, [pickerSearchQuery, selectedCategoryId, isProductPickerOpen]);

  const handleOpenProductPicker = () => {
    if (!requireCustomerModeSelected()) return;
    setPickerSearchQuery("");
    setSelectedCategoryId(null);
    setFocusedPickerIndex(0);
    setStagedPicks([]);
    setIsProductPickerOpen(true);
    setTimeout(() => pickerSearchInputRef.current?.focus(), 60);
  };

  const getPickKey = (variantId: string, batchId?: string) =>
    variantId + (batchId ? `-${batchId}` : "");

  const handleStageProductPick = (
    variant: CachedVariant,
    chosenBatch?: CachedBatch,
  ) => {
    const { availableQty, isOutOfStock, allExpired, nonExpiredBatches } =
      getVariantSellableStock(variant, branch?.defaultWarehouseId);

    if (allExpired) {
      showPosNotice(`Cannot sell "${variant.sku}": All batches have expired!`);
      return;
    }
    if (isOutOfStock) {
      showPosNotice(`Cannot add "${variant.sku}": Out of stock!`);
      return;
    }

    if (chosenBatch) {
      const inCartBatch = cart.items
        .filter(
          (i) => i.variant.id === variant.id && i.batchId === chosenBatch.id,
        )
        .reduce((sum, i) => sum + i.quantity, 0);
      const stagedBatch = stagedPicks
        .filter(
          (p) => p.variant.id === variant.id && p.batch?.id === chosenBatch.id,
        )
        .reduce((sum, p) => sum + p.quantity, 0);
      if (
        inCartBatch + stagedBatch + 1 >
        Number(chosenBatch.quantityOnHand || 0)
      ) {
        showPosNotice(
          `Batch #${chosenBatch.batchNumber} only has ${chosenBatch.quantityOnHand} in stock.`,
        );
        return;
      }
    } else {
      const inCartQty = cart.items
        .filter((i) => i.variant.id === variant.id)
        .reduce((sum, i) => sum + i.quantity, 0);
      const stagedVariantQty = stagedPicks
        .filter((p) => p.variant.id === variant.id)
        .reduce((sum, p) => sum + p.quantity, 0);
      if (inCartQty + stagedVariantQty + 1 > availableQty) {
        showPosNotice(
          `Cannot select more "${variant.sku}": Only ${availableQty} in stock.`,
        );
        return;
      }

      const uniquePrices = new Set(
        nonExpiredBatches.map((b) => b.sellingPrice),
      );
      if (nonExpiredBatches.length > 1 && uniquePrices.size > 1) {
        setSelectedVariantForBatch(variant);
        return;
      }
    }

    const prod = products.find((p) => p.id === variant.productId);
    if (!prod) return;

    const targetKey = getPickKey(variant.id, chosenBatch?.id);
    setStagedPicks((prev) => {
      const idx = prev.findIndex(
        (p) => getPickKey(p.variant.id, p.batch?.id) === targetKey,
      );
      if (idx >= 0) {
        return prev.map((p, i) =>
          i === idx ? { ...p, quantity: p.quantity + 1 } : p,
        );
      }
      return [
        ...prev,
        { variant, product: prod, batch: chosenBatch, quantity: 1 },
      ];
    });
  };

  const handleUpdateStagedQty = (
    variantId: string,
    batchId: string | undefined,
    delta: number,
  ) => {
    const key = getPickKey(variantId, batchId);
    setStagedPicks(
      (prev) =>
        prev
          .map((p) => {
            if (getPickKey(p.variant.id, p.batch?.id) !== key) return p;
            const next = p.quantity + delta;
            if (next <= 0) return null;
            if (delta > 0) {
              const { availableQty } = getVariantSellableStock(
                p.variant,
                branch?.defaultWarehouseId,
              );
              const maxAllowed = p.batch
                ? Number(p.batch.quantityOnHand || 0)
                : availableQty;
              const inCartQty = cart.items
                .filter(
                  (i) =>
                    i.variant.id === variantId &&
                    (!p.batch || i.batchId === p.batch.id),
                )
                .reduce((sum, i) => sum + i.quantity, 0);
              const otherStaged = p.batch
                ? 0
                : prev
                    .filter(
                      (o) =>
                        o.variant.id === variantId &&
                        o.batch?.id !== p.batch?.id,
                    )
                    .reduce((sum, o) => sum + o.quantity, 0);
              if (inCartQty + otherStaged + next > maxAllowed) {
                showPosNotice(
                  `Max stock (${maxAllowed}) reached for "${p.variant.sku}".`,
                );
                return p;
              }
            }
            return { ...p, quantity: next };
          })
          .filter(Boolean) as typeof prev,
    );
  };

  const handleRemoveStagedPick = (variantId: string, batchId?: string) => {
    const key = getPickKey(variantId, batchId);
    setStagedPicks((prev) =>
      prev.filter((p) => getPickKey(p.variant.id, p.batch?.id) !== key),
    );
  };

  const handleConfirmStagedPicks = () => {
    if (stagedPicks.length === 0) {
      setIsProductPickerOpen(false);
      return;
    }
    stagedPicks.forEach((pick) => {
      cart.addItem(pick.variant, pick.product, pick.quantity, pick.batch);
    });
    setStagedPicks([]);
    setIsProductPickerOpen(false);
  };

  const grandTotal = cart.getGrandTotal();
  const totalPaid = cart.getTotalPaid();
  const balanceDue = cart.getBalanceDue();
  const changeGiven = cart.getChangeGiven();

  // Auto-fill remaining balance due into tender inputs when split payments are added/removed
  useEffect(() => {
    if (!isPaymentModalOpen) return;
    const rem = Math.max(0, Math.round(balanceDue * 100) / 100);
    setCashTenderInput(rem > 0 ? rem.toFixed(2) : "");
    setCardTenderInput(rem > 0 ? rem.toFixed(2) : "");
    setCreditTenderInput(rem > 0 ? rem.toFixed(2) : "");
    setLoyaltyPointsInput("");
  }, [isPaymentModalOpen, balanceDue]);

  // Payment modal triggers
  const handleOpenPayment = () => {
    if (cart.items.length === 0) return;
    setPaymentModalError(null);
    setCashTenderInput(
      balanceDue > 0 ? balanceDue.toFixed(2) : grandTotal.toFixed(2),
    );
    setCardTenderInput(
      balanceDue > 0 ? balanceDue.toFixed(2) : grandTotal.toFixed(2),
    );
    setCreditTenderInput(balanceDue > 0 ? balanceDue.toFixed(2) : "");
    setLoyaltyPointsInput("");
    setIsPaymentModalOpen(true);
  };

  const handleAddCashTender = () => {
    setPaymentModalError(null);
    const amt = parseFloat(cashTenderInput);
    if (!isNaN(amt) && amt > 0) {
      cart.addPayment({
        tenderType: "CASH",
        amount: Math.round(amt * 100) / 100,
      });
    }
  };

  const handleAddCardTender = () => {
    setPaymentModalError(null);
    const amt = parseFloat(cardTenderInput);
    if (!isNaN(amt) && amt > 0) {
      cart.addPayment({
        tenderType: "CARD",
        amount: Math.round(amt * 100) / 100,
        referenceNumber: cardRefInput.trim() || undefined,
      });
      setCardRefInput("");
    }
  };

  const availableCustomerCredit = (() => {
    if (!cart.customer) return 0;
    const limit = Number(cart.customer.creditLimit || 0);
    const outstanding = Number(cart.customer.outstandingBalance || 0);
    const alreadyInCart = cart.payments
      .filter((p) => p.tenderType === "CREDIT")
      .reduce((s, p) => s + Number(p.amount || 0), 0);
    return Math.max(
      0,
      Math.round((limit - outstanding - alreadyInCart) * 100) / 100,
    );
  })();

  const handleAddCreditTender = () => {
    setPaymentModalError(null);
    if (!cart.customer) {
      setPaymentModalError(
        "Customer Credit Account requires a registered customer.",
      );
      return;
    }
    const amt = Math.round((parseFloat(creditTenderInput) || 0) * 100) / 100;
    if (amt <= 0) return;
    if (Number(cart.customer.creditLimit || 0) <= 0) {
      setPaymentModalError(
        `Customer "${cart.customer.name}" has no enabled credit limit.`,
      );
      return;
    }
    if (amt > availableCustomerCredit + 0.01) {
      setPaymentModalError(
        `Credit amount (LKR ${amt.toFixed(2)}) exceeds available customer credit (LKR ${availableCustomerCredit.toFixed(2)}).`,
      );
      return;
    }
    cart.addPayment({ tenderType: "CREDIT", amount: amt });
  };

  const remainingLoyaltyPoints = (() => {
    if (!cart.customer) return 0;
    const pointValue = Math.max(
      0.01,
      Number(merchantSettings.loyaltyPointValue || 1),
    );
    const alreadyPointsUsed = cart.payments
      .filter((p) => p.tenderType === "LOYALTY_POINTS")
      .reduce((s, p) => s + Math.ceil(Number(p.amount || 0) / pointValue), 0);
    return Math.max(
      0,
      Number(cart.customer.loyaltyPoints || 0) - alreadyPointsUsed,
    );
  })();

  const handleAddLoyaltyTender = () => {
    setPaymentModalError(null);
    if (!cart.customer) return;
    const pts = Math.floor(Number(loyaltyPointsInput || 0));
    if (pts <= 0) return;
    if (pts > remainingLoyaltyPoints) {
      setPaymentModalError(
        `Requested ${pts} points exceeds available ${remainingLoyaltyPoints} loyalty points.`,
      );
      return;
    }
    const pointValue = Math.max(
      0.01,
      Number(merchantSettings.loyaltyPointValue || 1),
    );
    const rawValue = Math.round(pts * pointValue * 100) / 100;
    const applicable =
      balanceDue > 0 ? Math.min(rawValue, balanceDue) : rawValue;
    if (applicable <= 0) return;
    cart.addPayment({
      tenderType: "LOYALTY_POINTS",
      amount: applicable,
      referenceNumber: `${pts} PTS`,
    });
    setLoyaltyPointsInput("");
  };

  const handleVerifyVoucher = async () => {
    if (!voucherInput.trim()) return;
    setIsVerifyingVoucher(true);
    setVoucherError(null);
    setVerifiedVoucher(null);
    try {
      const res = await apiClient<any>(
        `/pos/returns/vouchers/${encodeURIComponent(voucherInput.trim().toUpperCase())}`,
      );
      if (!res.isValid) {
        setVoucherError(res.error || "Invalid or expired exchange voucher.");
      } else {
        setVerifiedVoucher(res);
      }
    } catch (err: any) {
      setVoucherError(err.message || "Failed to verify voucher.");
    } finally {
      setIsVerifyingVoucher(false);
    }
  };

  const handleApplyVerifiedVoucher = () => {
    if (!verifiedVoucher) return;
    const applicable = Math.min(
      balanceDue > 0 ? balanceDue : grandTotal,
      Number(verifiedVoucher.balance || 0),
    );
    if (applicable <= 0) {
      alert("Order balance is already covered.");
      return;
    }
    cart.addPayment({
      tenderType: "STORE_CREDIT",
      amount: applicable,
      referenceNumber: verifiedVoucher.voucherCode,
    });
    setVoucherInput("");
    setVerifiedVoucher(null);
  };

  const handleApplyVoucherDirectly = (
    voucherCode: string,
    creditAmount: number,
  ) => {
    const applicable = Math.min(
      balanceDue > 0 ? balanceDue : grandTotal,
      creditAmount,
    );
    cart.addPayment({
      tenderType: "STORE_CREDIT",
      amount: applicable > 0 ? applicable : creditAmount,
      referenceNumber: voucherCode,
    });
  };

  const handleExecuteCheckout = async () => {
    if (totalPaid < grandTotal) return;

    let activeBranch = branch || useAuthStore.getState().branch;
    if (!activeBranch?.id) {
      try {
        const branches = await apiClient<any[]>("/merchant/branches");
        if (branches && branches.length > 0) {
          activeBranch = branches[0];
          useAuthStore.getState().setBranch(branches[0]);
        }
      } catch {
        // ignore
      }
    }

    if (!useAuthStore.getState().cashSessionId) {
      const confirmOpen = confirm(
        'Notice: No cash drawer shift session is currently active.\n\nWould you like to open a cash drawer shift now to track cash drawer reconciliation and Z-Reports?\n\nClick "OK" to open a shift, or "Cancel" to proceed without session tracking.',
      );
      if (confirmOpen) {
        setSessionModalView("OPEN_SHIFT");
        setIsSessionModalOpen(true);
        return;
      }
    }

    const res = await cart.processCheckout({
      branchId: activeBranch?.id || "",
      warehouseId: activeBranch?.defaultWarehouseId,
      posTerminalId: useAuthStore.getState().posTerminalId || undefined,
      cashSessionId: useAuthStore.getState().cashSessionId || undefined,
      isOnline,
    });

    if (res.success) {
      setPaymentModalError(null);
      setIsPaymentModalOpen(false);
      setIsReceiptModalOpen(true);
      setCustomerMode("UNSELECTED");
      setSelectedCartIndex(-1);
      // Auto-kick physical cash drawer if cash was tendered and autoKickDrawer is enabled
      const hw = useHardwareStore.getState();
      const hasCashTender = cart.payments.some(
        (p) => p.tenderType === "CASH" || !p.tenderType,
      );
      if (hw.autoKickDrawer && hasCashTender) {
        hw.kickCashDrawer();
      }
      // Reload session summary if cash sale occurred
      loadActiveSessionSummary();
      // Refresh local stock balances immediately
      if (isOnline) {
        pullCatalogDelta()
          .then(async () => {
            setProducts(await posDb.products.toArray());
            setVariants(await posDb.variants.toArray());
          })
          .catch(() => {});
      }
    } else {
      setPaymentModalError(res.error || "Checkout failed.");
    }
  };

  const handleSaveAsQuotation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (cart.items.length === 0) return;
    setQuotationSaveError(null);
    setIsSavingQuotation(true);
    try {
      let activeBranch = branch || useAuthStore.getState().branch;
      if (!activeBranch?.id) {
        const branches = await apiClient<any[]>("/merchant/branches");
        if (branches && branches.length > 0) {
          activeBranch = branches[0];
          useAuthStore.getState().setBranch(branches[0]);
        }
      }

      const created = await apiClient<any>("/pos/quotations", {
        method: "POST",
        body: {
          branchId: activeBranch?.id || undefined,
          warehouseId: activeBranch?.defaultWarehouseId || undefined,
          customerId: cart.customer?.id || undefined,
          validUntil: quotationValidUntil || undefined,
          discountAmount: cart.cartDiscountAmount || 0,
          notes: quotationNotes.trim() || undefined,
          items: cart.items.map((item) => ({
            variantId: item.variant.id,
            quantity: item.quantity,
            unitPrice: item.unitPrice,
            discountAmount: item.discountAmount || 0,
          })),
        },
      });

      setIsSaveQuotationModalOpen(false);
      setQuotationNotes("");
      cart.clearCart();
      setCustomerMode("UNSELECTED");
      setSelectedCartIndex(-1);
      showPosNotice(
        `Quotation ${created.quotationNumber} created (LKR ${Number(created.totalAmount).toFixed(2)}). Open Quotations anytime to convert to a sale.`,
        "success",
      );
    } catch (err: any) {
      setQuotationSaveError(err.message || "Failed to save quotation");
    } finally {
      setIsSavingQuotation(false);
    }
  };

  const totalCartUnits =
    Math.round(
      cart.items.reduce((sum, i) => sum + Number(i.quantity || 0), 0) * 1000,
    ) / 1000;
  const totalStagedUnits =
    Math.round(
      stagedPicks.reduce((sum, p) => sum + Number(p.quantity || 0), 0) * 1000,
    ) / 1000;

  return (
    <div className="flex-1 flex flex-col overflow-hidden bg-slate-950">
      {/* TOP POS REGISTER BAR */}
      <div className="px-4 py-2.5 bg-slate-900 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs select-none shrink-0">
        {/* Left: Terminal & Cash Drawer Status */}
        <div className="flex items-center space-x-3 flex-wrap gap-y-1">
          {isDrawerOpen ? (
            <div className="flex items-center space-x-2">
              <span className="flex h-2.5 w-2.5 relative">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500"></span>
              </span>
              <span className="font-bold text-white">Drawer Open</span>
              {activeSessionSummary?.expectedDrawerCash !== undefined && (
                <span className="text-emerald-400 font-mono font-bold">
                  (Rs {activeSessionSummary.expectedDrawerCash.toLocaleString()}
                  )
                </span>
              )}
              <div className="flex items-center space-x-1.5 pl-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setSessionModalView("DRAWER_TX");
                    setIsSessionModalOpen(true);
                  }}
                  className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold rounded-lg border border-slate-700 transition"
                >
                  Cash In/Out
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSessionModalView("CLOSE_SHIFT");
                    setIsSessionModalOpen(true);
                  }}
                  className="px-2.5 py-1 bg-rose-950/60 hover:bg-rose-900/80 text-rose-300 font-semibold rounded-lg transition border border-rose-900/60"
                >
                  Close Shift (Z-Report)
                </button>
              </div>
            </div>
          ) : (
            <div className="flex items-center space-x-2">
              <span className="h-2 w-2 rounded-full bg-amber-400"></span>
              <span className="text-amber-400 font-semibold">Shift Closed</span>
              <button
                type="button"
                onClick={() => {
                  setSessionModalView("OPEN_SHIFT");
                  setIsSessionModalOpen(true);
                }}
                className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-lg transition shadow-sm flex items-center space-x-1"
              >
                <Banknote className="w-3.5 h-3.5" />
                <span>Open Shift</span>
              </button>
            </div>
          )}
        </div>

        {/* Right: Hardware Controls, Returns, Held Carts & Sync */}
        <div className="flex items-center space-x-2 flex-wrap gap-y-1">
          <button
            type="button"
            onClick={async () => {
              const res = await useHardwareStore.getState().kickCashDrawer();
              setHardwareFeedback(res.message);
              setTimeout(() => setHardwareFeedback(null), 3000);
            }}
            className="px-2.5 py-1 bg-amber-950/60 hover:bg-amber-900/80 text-amber-300 border border-amber-800/80 rounded-lg transition flex items-center space-x-1.5"
            title="Send electrical pulse to cash drawer RJ11 port"
          >
            <KeyRound className="w-3.5 h-3.5 text-amber-400" />
            <span className="hidden sm:inline">Open Drawer</span>
          </button>

          <button
            type="button"
            onClick={() => setIsHardwareModalOpen(true)}
            className="p-1.5 bg-slate-900 hover:bg-slate-800 text-slate-300 hover:text-white border border-slate-800 rounded-lg transition"
            title="Thermal Printer & Cash Drawer Hardware Configuration"
          >
            <Printer className="w-3.5 h-3.5 text-indigo-400" />
          </button>

          <button
            type="button"
            onClick={() => router.push("/quotations")}
            className="px-2.5 py-1 bg-slate-900 hover:bg-slate-800 text-sky-400 border border-slate-800 rounded-lg transition flex items-center space-x-1.5"
            title="View & convert quotation invoices"
          >
            <FileText className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Quotations</span>
          </button>

          <button
            type="button"
            onClick={() => setIsCustomerReturnModalOpen(true)}
            className="px-2.5 py-1 bg-amber-950/40 hover:bg-amber-900/60 text-amber-300 border border-amber-800/80 rounded-lg transition flex items-center space-x-1.5"
            title={`Process Customer Returns & ${merchantSettings.exchangeVoucherExpiryHours}h Item-to-Item Exchanges`}
          >
            <RotateCcw className="w-3.5 h-3.5 text-amber-400" />
            <span className="hidden sm:inline">Returns</span>
          </button>

          <button
            type="button"
            onClick={() => setIsHeldCartsModalOpen(true)}
            className="px-2.5 py-1 bg-slate-900 hover:bg-slate-800 text-slate-300 border border-slate-800 rounded-lg transition flex items-center space-x-1.5"
          >
            <Clock className="w-3.5 h-3.5 text-amber-400" />
            <span>Held Carts</span>
            {heldCartsCount > 0 && (
              <span className="px-1.5 py-0.2 bg-amber-500 text-slate-950 font-black rounded-full text-[10px]">
                {heldCartsCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={triggerFullSync}
            className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold transition flex items-center space-x-1.5 ${
              isOnline
                ? "bg-emerald-950/60 border-emerald-800/80 text-emerald-300 hover:bg-emerald-900/60"
                : "bg-rose-950/60 border-rose-800/80 text-rose-300"
            }`}
            title="Sync catalog and offline sales"
          >
            <span
              className={`h-2 w-2 rounded-full ${isOnline ? "bg-emerald-500" : "bg-rose-500"}`}
            ></span>
            <span>{isOnline ? "Online · Sync" : "Offline Mode"}</span>
          </button>
        </div>
      </div>

      {/* Hardware & Sync Status Banners */}
      {hardwareFeedback && (
        <div className="px-4 py-1.5 bg-indigo-950 border-b border-indigo-800 text-indigo-300 text-[11px] font-semibold flex items-center justify-between shrink-0">
          <div className="flex items-center space-x-2">
            <Printer className="w-3.5 h-3.5 text-indigo-400" />
            <span>{hardwareFeedback}</span>
          </div>
          <button
            onClick={() => setHardwareFeedback(null)}
            className="text-indigo-400 hover:text-white"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
      {syncFeedback && (
        <div
          className={`px-4 py-2 text-xs font-semibold flex items-center justify-between transition-all duration-200 shrink-0 ${
            syncFeedback.type === "success"
              ? "bg-emerald-950 text-emerald-300 border-b border-emerald-800"
              : "bg-rose-950 text-rose-300 border-b border-rose-800"
          }`}
        >
          <span>{syncFeedback.text}</span>
          <button
            onClick={() => setSyncFeedback(null)}
            className="text-slate-400 hover:text-white ml-2 text-xs"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* MAIN 2-PANE TERMINAL: LEFT = CART ITEMS (62%), RIGHT = ORDER DETAILS & CONTROLS (38%) */}
      <div className="flex-1 flex flex-col lg:flex-row overflow-y-auto lg:overflow-hidden">
        {/* LEFT PANE: ACTIVE CART ITEMS */}
        <div className="flex-1 flex flex-col border-b lg:border-b-0 lg:border-r border-slate-800 lg:overflow-hidden bg-slate-950">
          {/* Quick Barcode Scan & Product Picker Modal Trigger Bar */}
          <div className="p-4 bg-slate-900 border-b border-slate-800 flex flex-wrap items-center gap-3 shrink-0">
            <form
              onSubmit={handleBarcodeSubmit}
              className="flex-1 min-w-[220px] relative"
            >
              <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-500">
                <Barcode className="w-5 h-5 text-emerald-400" />
              </div>
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Scan barcode, IMEI, SN, or enter SKU (e.g. 1.5*SKU)..."
                className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-11 pr-4 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 transition"
                autoFocus
              />
            </form>

            {/* Specific Button Trigger for Multi-Select Product Modal */}
            <button
              type="button"
              onClick={handleOpenProductPicker}
              className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-500 active:bg-emerald-700 text-white font-bold text-xs sm:text-sm rounded-xl transition shadow-sm flex items-center space-x-2 shrink-0"
            >
              <PackagePlus className="w-4 h-4" />
              <span>Select Products (F2)</span>
            </button>

            {/* Interactive Catalog Click Trigger */}
            <button
              type="button"
              onClick={handleOpenProductPicker}
              className="px-3.5 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 rounded-xl text-xs font-semibold flex items-center space-x-1.5 transition shrink-0"
              title="Browse full product catalog and pick multiple items"
            >
              <LayoutGrid className="w-4 h-4 text-sky-400" />
              <span>Browse ({variants.length})</span>
            </button>
          </div>

          {/* Cart Items Header Bar */}
          <div className="px-5 py-2.5 bg-slate-950 border-b border-slate-800 flex items-center justify-between text-xs shrink-0">
            <div className="flex items-center space-x-2">
              <ShoppingBag className="w-4 h-4 text-emerald-400" />
              <span className="font-bold text-white uppercase tracking-wider">
                Cart Items
              </span>
              <span className="px-2 py-0.5 rounded-full bg-slate-800 text-slate-300 font-mono text-[11px] font-bold">
                {cart.items.length} line{cart.items.length === 1 ? "" : "s"} ·{" "}
                {totalCartUnits} qty
              </span>
            </div>
          </div>

          {/* Spacious Cart Line Items List */}
          <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-3">
            {cart.items.length === 0 ? (
              <button
                type="button"
                onClick={handleOpenProductPicker}
                className="w-full h-full min-h-[280px] flex flex-col items-center justify-center text-center border-2 border-dashed border-slate-800 hover:border-emerald-500/70 rounded-2xl bg-slate-900/50 hover:bg-slate-900 transition p-8 cursor-pointer group"
              >
                <div className="w-16 h-16 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400 mb-4 group-hover:scale-105 transition">
                  <PackagePlus className="w-8 h-8" />
                </div>
                <p className="text-base font-bold text-white group-hover:text-emerald-400 transition">
                  Cart is Empty — Click to Select Products
                </p>
                <p className="text-xs text-slate-400 mt-1.5 max-w-md">
                  Click here or use{" "}
                  <span className="font-bold text-emerald-400">
                    Select Products
                  </span>{" "}
                  to browse and add items to the cart.
                </p>
              </button>
            ) : (
              cart.items.map((item, idx) => {
                const itemKey = getCartItemKey(item);
                const isSelected = selectedCartIndex === idx;
                return (
                  <div
                    key={itemKey}
                    onClick={() => focusCartIndex(idx)}
                    className={`bg-slate-900 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition shadow-sm cursor-pointer border ${
                      isSelected
                        ? "border-emerald-500 ring-1 ring-emerald-500/40"
                        : "border-slate-800 hover:border-slate-700"
                    }`}
                  >
                    {/* Left: Product Name, SKU, Batch & Discount Info */}
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center space-x-2">
                        <span className="text-[11px] font-mono text-slate-400 font-bold w-6 shrink-0">
                          #{idx + 1}
                        </span>
                        <div className="text-sm font-bold text-white truncate">
                          {item.product.name}
                        </div>
                      </div>
                      <div className="text-xs text-slate-400 pl-8 flex flex-wrap items-center gap-x-2 gap-y-1">
                        <span className="font-mono text-emerald-400 font-semibold">
                          {item.variant.sku}
                        </span>
                        {item.variant.imeiNumber && (
                          <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-sky-950/60 text-sky-300 border border-sky-800/60">
                            IMEI: {item.variant.imeiNumber}
                          </span>
                        )}
                        {item.variant.serialNumber && (
                          <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-indigo-950/60 text-indigo-300 border border-indigo-800/60">
                            SN: {item.variant.serialNumber}
                          </span>
                        )}
                        <span>&bull;</span>
                        <span
                          className="inline-flex items-center space-x-1"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <span className="text-[11px] text-slate-400">
                            LKR
                          </span>
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            value={item.unitPrice}
                            onChange={(e) => {
                              const parsed = parseFloat(e.target.value);
                              if (!isNaN(parsed) && parsed >= 0) {
                                cart.updateUnitPrice(item.variant.id, parsed);
                              }
                            }}
                            title="Custom Unit Price (LKR)"
                            className="w-20 px-1.5 py-0.5 text-xs font-mono font-bold bg-slate-950 border border-slate-800 rounded text-white focus:outline-none focus:border-emerald-500"
                          />
                          <span className="text-[11px]">
                            / {item.product.unit || "PCS"}
                          </span>
                        </span>
                        {item.batchNumber && (
                          <span className="bg-slate-950 text-teal-300 px-1.5 py-0.5 rounded border border-slate-800 font-mono text-[10px]">
                            Batch #{item.batchNumber}
                          </span>
                        )}
                        {item.expiryDate && (
                          <span className="bg-slate-950 text-slate-300 px-1.5 py-0.5 rounded border border-slate-800 text-[10px]">
                            Exp:{" "}
                            {new Date(item.expiryDate)
                              .toISOString()
                              .slice(0, 10)}
                          </span>
                        )}
                        {item.discountAmount > 0 && (
                          <span className="text-[11px] font-semibold text-amber-400 flex items-center space-x-1">
                            <Tag className="w-3 h-3 text-amber-400" />
                            <span>-LKR {item.discountAmount.toFixed(2)}</span>
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Right: Quantity Stepper + Line Total + Line Actions */}
                    <div
                      className="flex items-center justify-between sm:justify-end gap-4 shrink-0 pl-8 sm:pl-0"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <CartQuantityControl
                        item={item}
                        maxStock={
                          getVariantSellableStock(
                            item.variant,
                            branch?.defaultWarehouseId,
                          ).availableQty
                        }
                        qtyInputRef={(el) => {
                          qtyInputRefs.current[itemKey] = el;
                        }}
                        onSelectSelf={() => setSelectedCartIndex(idx)}
                        onArrowNavigate={(dir) => focusCartIndex(idx + dir)}
                      />

                      <div className="text-right min-w-[96px]">
                        <div className="text-sm font-black text-emerald-400 font-mono">
                          LKR {item.lineTotal.toFixed(2)}
                        </div>
                        {item.discountAmount > 0 && (
                          <div className="text-[10px] text-slate-500 line-through font-mono">
                            LKR {(item.unitPrice * item.quantity).toFixed(2)}
                          </div>
                        )}
                      </div>

                      <div className="flex items-center space-x-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedItemForDiscount(item);
                            setLineDiscountInput(
                              item.discountAmount > 0
                                ? String(item.discountAmount)
                                : "",
                            );
                            setLineDiscountType("FIXED");
                          }}
                          className="text-slate-400 hover:text-amber-300 px-2.5 py-1.5 rounded-lg hover:bg-slate-800 transition text-xs flex items-center space-x-1 border border-slate-800"
                          title="Set custom line discount"
                        >
                          <Tag className="w-3.5 h-3.5 text-amber-400" />
                          <span>
                            {item.discountAmount > 0 ? "Edit" : "Disc"}
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() => cart.removeItem(item.variant.id)}
                          className="text-slate-500 hover:text-rose-400 p-2 rounded-lg hover:bg-rose-950 border border-transparent hover:border-rose-800 transition"
                          title="Remove item from basket"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* RIGHT PANE: CUSTOMER, ORDER DETAILS, METRICS & CHECKOUT ACTIONS */}
        <div className="w-full lg:w-[400px] xl:w-[430px] bg-slate-900 flex flex-col justify-between shrink-0 lg:overflow-hidden">
          <div className="flex-1 overflow-y-auto divide-y divide-slate-800">
            {/* 1. Customer Selection & Attachment Card */}
            <div className="p-4 space-y-2.5 bg-slate-950/60">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Customer Details
              </div>
              {cart.customer ? (
                <div className="flex items-center justify-between bg-emerald-950/50 border border-emerald-800/80 rounded-xl px-3.5 py-2.5">
                  <div className="flex items-center space-x-2.5 min-w-0">
                    <UserCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-white truncate">
                        {cart.customer.name}
                      </div>
                      <div className="text-[10px] text-emerald-300 font-mono truncate">
                        {cart.customer.phone || cart.customer.code} &bull;{" "}
                        {cart.customer.loyaltyPoints || 0} pts
                        {Number(cart.customer.creditLimit || 0) > 0 && (
                          <>
                            {" "}
                            &bull; Cr Avail: LKR{" "}
                            {Math.max(
                              0,
                              Number(cart.customer.creditLimit || 0) -
                                Number(cart.customer.outstandingBalance || 0),
                            ).toFixed(0)}
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      cart.setCustomer(null);
                      setCustomerMode(
                        cart.items.length > 0 ? "WALK_IN" : "UNSELECTED",
                      );
                    }}
                    className="text-slate-400 hover:text-rose-400 p-1 rounded-lg hover:bg-slate-800 transition shrink-0"
                    title="Change customer selection"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              ) : customerMode === "WALK_IN" ? (
                <div className="flex items-center justify-between bg-slate-900 border border-sky-800/70 rounded-xl px-3.5 py-2.5">
                  <div className="flex items-center space-x-2 min-w-0">
                    <UserCheck className="w-4 h-4 text-sky-400 shrink-0" />
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-white">
                        Walk-in Customer Confirmed
                      </div>
                      <div className="text-[10px] text-sky-300 truncate">
                        Ready to select products or scan SKU
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setCustomerMode("UNSELECTED");
                      setTimeout(
                        () => customerSearchInputRef.current?.focus(),
                        0,
                      );
                    }}
                    className="text-[11px] font-semibold text-sky-300 hover:text-white px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 transition shrink-0"
                  >
                    Attach Customer
                  </button>
                </div>
              ) : (
                <div className="space-y-2">
                  <div className="flex items-center justify-between bg-amber-950/60 border border-amber-800/80 rounded-lg px-2.5 py-2 text-[11px] text-amber-200">
                    <span className="font-semibold">
                      Step 1: Finalize Customer before adding items
                    </span>
                    <button
                      type="button"
                      onClick={() => setCustomerMode("WALK_IN")}
                      className="px-2.5 py-1 bg-sky-600 hover:bg-sky-500 text-white rounded-md font-bold text-[11px] transition shrink-0"
                    >
                      Walk-in Customer
                    </button>
                  </div>
                  <div className="flex items-center space-x-2">
                    <div className="relative flex-1">
                      <Phone className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-2.5" />
                      <input
                        ref={customerSearchInputRef}
                        type="text"
                        value={customerSearch}
                        onChange={(e) => handleCustomerLookup(e.target.value)}
                        onKeyDown={(e) => {
                          if (customerResults.length === 0) return;
                          if (e.key === "ArrowDown") {
                            e.preventDefault();
                            setHighlightedCustomerIdx((prev) =>
                              Math.min(prev + 1, customerResults.length - 1),
                            );
                          } else if (e.key === "ArrowUp") {
                            e.preventDefault();
                            setHighlightedCustomerIdx((prev) =>
                              Math.max(prev - 1, 0),
                            );
                          } else if (e.key === "Enter") {
                            e.preventDefault();
                            const chosen =
                              customerResults[highlightedCustomerIdx] ||
                              customerResults[0];
                            if (chosen) attachSelectedCustomer(chosen);
                          } else if (e.key === "Escape") {
                            setCustomerResults([]);
                          }
                        }}
                        placeholder="Search customer mobile or name..."
                        className="w-full bg-slate-900 border border-slate-800 rounded-xl pl-8 pr-7 py-1.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
                      />
                      {customerSearch && (
                        <button
                          type="button"
                          onClick={() => {
                            setCustomerSearch("");
                            setCustomerResults([]);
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
                        const digits = customerSearch
                          .replace(/\D/g, "")
                          .slice(0, 10);
                        setQuickCustPhone(digits);
                        setQuickCustName(digits ? "" : customerSearch.trim());
                        setQuickCustEmail("");
                        setQuickCustError(null);
                        setIsQuickCustomerModalOpen(true);
                      }}
                      className="px-2.5 py-1.5 bg-slate-800 hover:bg-emerald-600 text-emerald-300 hover:text-white border border-slate-700 hover:border-emerald-500 rounded-xl text-[11px] font-semibold flex items-center space-x-1 transition shrink-0"
                      title="Register new customer"
                    >
                      <UserPlus className="w-3.5 h-3.5" />
                      <span>New</span>
                    </button>
                  </div>

                  {isSearchingCustomers && (
                    <div className="text-[10px] text-slate-400 px-1">
                      Searching customers...
                    </div>
                  )}
                  {customerSearchError && (
                    <div className="text-[10px] text-rose-400 px-1">
                      {customerSearchError}
                    </div>
                  )}
                  {customerResults.length > 0 && (
                    <div className="bg-slate-900 border border-slate-700 rounded-xl max-h-40 overflow-y-auto divide-y divide-slate-800 shadow-xl">
                      {customerResults.map((c, idx) => (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => attachSelectedCustomer(c)}
                          onMouseEnter={() => setHighlightedCustomerIdx(idx)}
                          className={`w-full px-3 py-2 text-left flex items-center justify-between transition ${
                            idx === highlightedCustomerIdx
                              ? "bg-emerald-950/70 border-l-2 border-emerald-400"
                              : "hover:bg-slate-800"
                          }`}
                        >
                          <div className="min-w-0 pr-2">
                            <div className="text-xs font-semibold text-white truncate">
                              {c.name}
                            </div>
                            <div className="text-[10px] text-slate-400 font-mono">
                              {c.phone || "No phone"} &bull; {c.code}
                            </div>
                          </div>
                          <span className="text-[10px] font-bold text-emerald-400 shrink-0">
                            Select
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                  {!isSearchingCustomers &&
                    customerSearch.trim().length >= 3 &&
                    customerResults.length === 0 && (
                      <div className="flex items-center justify-between px-2 py-1 text-[11px] text-slate-400 bg-slate-900/70 rounded-lg border border-slate-800">
                        <span>No registered customer found.</span>
                        <button
                          type="button"
                          onClick={() => {
                            const digits = customerSearch
                              .replace(/\D/g, "")
                              .slice(0, 10);
                            setQuickCustPhone(digits);
                            setQuickCustName(
                              digits ? "" : customerSearch.trim(),
                            );
                            setQuickCustEmail("");
                            setQuickCustError(null);
                            setIsQuickCustomerModalOpen(true);
                          }}
                          className="text-emerald-400 hover:text-emerald-300 font-bold"
                        >
                          + Register Now
                        </button>
                      </div>
                    )}
                </div>
              )}
            </div>

            {/* 2. Order Item Metrics & Totals */}
            <div className="p-4 space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div className="bg-slate-950 border border-slate-800 rounded-xl p-3">
                  <div className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">
                    No. of Items
                  </div>
                  <div className="text-xl font-black text-white font-mono mt-0.5">
                    {cart.items.length}
                  </div>
                </div>
                <div className="bg-slate-950 border border-slate-800 rounded-xl p-3">
                  <div className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">
                    Total Qty
                  </div>
                  <div className="text-xl font-black text-emerald-400 font-mono mt-0.5">
                    {totalCartUnits}
                  </div>
                </div>
              </div>

              <div className="bg-slate-950 border border-slate-800 rounded-xl p-3.5 space-y-2 text-xs text-slate-400">
                <div className="flex justify-between">
                  <span>Subtotal:</span>
                  <span className="font-semibold text-white font-mono">
                    LKR {cart.getSubtotal().toFixed(2)}
                  </span>
                </div>

                {cart.items.reduce((sum, i) => sum + i.discountAmount, 0) >
                  0 && (
                  <div className="flex justify-between text-amber-400">
                    <span>Item Line Discounts:</span>
                    <span className="font-mono font-semibold">
                      - LKR{" "}
                      {cart.items
                        .reduce((sum, i) => sum + i.discountAmount, 0)
                        .toFixed(2)}
                    </span>
                  </div>
                )}

                <div className="flex justify-between">
                  <span>Taxes (VAT/NBT):</span>
                  <span className="font-semibold text-white font-mono">
                    LKR {cart.getTaxTotal().toFixed(2)}
                  </span>
                </div>

                <div className="flex justify-between items-center pt-1 border-t border-slate-800">
                  <span className="flex items-center space-x-1.5 text-amber-300 font-semibold">
                    <Tag className="w-3.5 h-3.5" />
                    <span>Bill Custom Discount:</span>
                  </span>
                  <div className="flex items-center space-x-2">
                    <span className="font-bold text-amber-300 font-mono">
                      {cart.cartDiscountAmount > 0
                        ? `- LKR ${cart.cartDiscountAmount.toFixed(2)}`
                        : "LKR 0.00"}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setBillDiscountInput(
                          cart.cartDiscountAmount > 0
                            ? String(cart.cartDiscountAmount)
                            : "",
                        );
                        setBillDiscountType("FIXED");
                        setIsBillDiscountModalOpen(true);
                      }}
                      className="text-[10px] font-bold px-2 py-0.5 rounded bg-amber-950 text-amber-300 border border-amber-800 hover:bg-amber-900 transition"
                    >
                      {cart.cartDiscountAmount > 0 ? "Edit" : "+ Add"}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* 3. Sticky Bottom Grand Total & Order Actions */}
          <div className="p-4 bg-slate-950 border-t border-slate-800 space-y-3 shrink-0">
            <div className="flex justify-between items-baseline">
              <span className="text-xs uppercase font-bold text-slate-400 tracking-wider">
                Total Due
              </span>
              <span className="text-2xl font-black text-emerald-400 tracking-tight font-mono">
                LKR {grandTotal.toFixed(2)}
              </span>
            </div>

            {cart.payments.length > 0 && (
              <div className="flex justify-between items-center text-[11px] bg-emerald-950/50 border border-emerald-800/80 rounded-lg px-3 py-1.5 text-emerald-300 font-semibold">
                <span>Pre-Allocated Payments ({cart.payments.length}):</span>
                <span className="font-mono font-bold">
                  LKR {totalPaid.toFixed(2)}
                </span>
              </div>
            )}

            {cart.sourceQuotationNumber && (
              <div className="flex justify-between items-center text-[11px] bg-sky-950/60 border border-sky-800/80 rounded-lg px-3 py-1.5 text-sky-300 font-semibold">
                <span>Converting Quotation:</span>
                <span className="font-mono font-bold">
                  {cart.sourceQuotationNumber}
                </span>
              </div>
            )}

            <button
              onClick={handleOpenPayment}
              disabled={cart.items.length === 0}
              className="w-full bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white font-bold py-3.5 px-4 rounded-xl flex items-center justify-center space-x-2 transition text-sm shadow-sm"
            >
              <Banknote className="w-5 h-5" />
              <span>
                Close Cart & Proceed to Payment (LKR {grandTotal.toFixed(2)})
              </span>
            </button>

            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                disabled={cart.items.length === 0}
                onClick={() => {
                  setQuotationSaveError(null);
                  setIsSaveQuotationModalOpen(true);
                }}
                className="py-2 px-2 rounded-xl border border-slate-800 bg-slate-900 hover:bg-slate-800 disabled:opacity-40 text-sky-400 text-xs font-semibold flex items-center justify-center space-x-1 transition"
                title="Save cart & custom prices as a quotation invoice"
              >
                <FileText className="w-3.5 h-3.5" />
                <span>Save Quote</span>
              </button>
              <button
                type="button"
                disabled={cart.items.length === 0}
                onClick={() => setIsHeldCartsModalOpen(true)}
                className="py-2 px-2 rounded-xl border border-slate-800 bg-slate-900 hover:bg-slate-800 disabled:opacity-40 text-amber-400 text-xs font-semibold flex items-center justify-center space-x-1 transition"
              >
                <PauseCircle className="w-3.5 h-3.5" />
                <span>Hold Cart</span>
              </button>
              <button
                type="button"
                disabled={cart.items.length === 0}
                onClick={() => {
                  cart.clearCart();
                  setCustomerMode("UNSELECTED");
                  setSelectedCartIndex(-1);
                }}
                className="py-2 px-2 rounded-xl border border-slate-800 bg-slate-900 hover:bg-slate-800 disabled:opacity-40 text-rose-400 text-xs font-semibold flex items-center justify-center space-x-1 transition"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Clear</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* MULTI-SELECT PRODUCT PICKER MODAL */}
      {isProductPickerOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5 overflow-hidden">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-6xl h-[90vh] flex flex-col shadow-2xl overflow-hidden">
            {/* Modal Header */}
            <div className="px-5 py-3.5 border-b border-slate-800 bg-slate-900 flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center space-x-3">
                <div className="w-9 h-9 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400">
                  <LayoutGrid className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-base sm:text-lg text-white">
                    Select Products
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    Choose one or more items; selected product names appear
                    above
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsProductPickerOpen(false)}
                className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition"
                title="Close without adding"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Sticky Top Selected Items Reference Strip */}
            <div className="px-5 py-3 bg-slate-950 border-b border-slate-800 shrink-0 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-white uppercase tracking-wider flex items-center space-x-2">
                  <span>Selected Items ({stagedPicks.length})</span>
                  {totalStagedUnits > 0 && (
                    <span className="text-emerald-400 font-mono">
                      &bull; {totalStagedUnits} total units
                    </span>
                  )}
                </span>
                {stagedPicks.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setStagedPicks([])}
                    className="text-[11px] font-semibold text-rose-400 hover:text-rose-300 px-2 py-0.5 rounded bg-rose-950/60 border border-rose-800/80 transition"
                  >
                    Clear Selected
                  </button>
                )}
              </div>

              {stagedPicks.length === 0 ? (
                <div className="text-xs text-slate-400 italic">
                  No items selected yet. Click any in-stock product card below
                  to add it here.
                </div>
              ) : (
                <div className="flex flex-wrap gap-2 max-h-24 overflow-y-auto py-0.5">
                  {stagedPicks.map((pick) => {
                    const pKey = getPickKey(pick.variant.id, pick.batch?.id);
                    return (
                      <div
                        key={pKey}
                        className="inline-flex items-center space-x-2 bg-emerald-950 border border-emerald-800 text-emerald-300 rounded-lg px-2.5 py-1 text-xs font-semibold shadow-sm"
                      >
                        <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                        <span className="truncate max-w-[180px]">
                          {pick.product.name}
                        </span>
                        {pick.batch && (
                          <span className="font-mono text-[10px] opacity-80">
                            #{pick.batch.batchNumber}
                          </span>
                        )}
                        <span className="font-mono font-black px-1.5 py-0.2 rounded bg-emerald-600 text-white text-[10px]">
                          &times;{pick.quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            handleRemoveStagedPick(
                              pick.variant.id,
                              pick.batch?.id,
                            )
                          }
                          className="hover:text-rose-400 transition ml-0.5"
                          title={`Remove ${pick.product.name}`}
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Category Tabs & Search Filter */}
            <div className="px-5 pt-3 pb-3 bg-slate-900 border-b border-slate-800 space-y-2.5 shrink-0">
              {categories.length > 0 && (
                <div
                  onKeyDown={(e) => {
                    const target = e.target as HTMLElement | null;
                    if (!target || target.tagName !== "BUTTON") return;
                    const buttons = Array.from(
                      e.currentTarget.querySelectorAll("button"),
                    ) as HTMLButtonElement[];
                    const curIdx = buttons.indexOf(target as HTMLButtonElement);
                    if (curIdx === -1) return;
                    if (e.key === "ArrowRight") {
                      e.preventDefault();
                      buttons[
                        Math.min(curIdx + 1, buttons.length - 1)
                      ]?.focus();
                    } else if (e.key === "ArrowLeft") {
                      e.preventDefault();
                      buttons[Math.max(curIdx - 1, 0)]?.focus();
                    } else if (e.key === "ArrowDown") {
                      e.preventDefault();
                      pickerSearchInputRef.current?.focus();
                    }
                  }}
                >
                  <CategoryTabs
                    categories={categories}
                    selectedCategoryId={selectedCategoryId}
                    onSelectCategory={setSelectedCategoryId}
                    totalProductsCount={variants.length}
                  />
                </div>
              )}
              <div className="flex items-center space-x-3">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
                  <input
                    ref={pickerSearchInputRef}
                    type="text"
                    value={pickerSearchQuery}
                    onChange={(e) => setPickerSearchQuery(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "ArrowDown") {
                        e.preventDefault();
                        focusPickerCard(0);
                      } else if (e.key === "Enter") {
                        e.preventDefault();
                        if (e.ctrlKey || e.metaKey) {
                          if (stagedPicks.length > 0)
                            handleConfirmStagedPicks();
                          return;
                        }
                        if (filteredPickerVariants.length > 0) {
                          const target =
                            filteredPickerVariants[focusedPickerIndex] ||
                            filteredPickerVariants[0];
                          if (target) {
                            const { isOutOfStock, allExpired } =
                              getVariantSellableStock(
                                target,
                                branch?.defaultWarehouseId,
                              );
                            if (!isOutOfStock && !allExpired) {
                              handleStageProductPick(target);
                            }
                          }
                        }
                      }
                    }}
                    placeholder="Filter products by name, SKU, IMEI, SN, or barcode..."
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-10 pr-8 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
                  />
                  {pickerSearchQuery && (
                    <button
                      type="button"
                      onClick={() => setPickerSearchQuery("")}
                      className="absolute right-3 top-2.5 text-slate-400 hover:text-white"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>
                <div className="text-xs text-slate-400 bg-slate-800 px-3 py-2.5 rounded-xl border border-slate-700 whitespace-nowrap">
                  {filteredPickerVariants.length} Showing
                </div>
              </div>
            </div>

            {/* Multi-Select Product Grid */}
            <div className="flex-1 overflow-y-auto p-5 bg-slate-950">
              <div
                ref={pickerGridRef}
                className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 gap-3"
              >
                {filteredPickerVariants.map((v, idx) => {
                  const prod = products.find((p) => p.id === v.productId);
                  const now = new Date();
                  const {
                    availableQty,
                    isOutOfStock,
                    allExpired,
                    nonExpiredBatches,
                  } = getVariantSellableStock(v, branch?.defaultWarehouseId);
                  const isDisabled = allExpired || isOutOfStock;

                  const fefoBatch = nonExpiredBatches[0];
                  const displayPrice = fefoBatch
                    ? Number(fefoBatch.sellingPrice)
                    : Number(v.sellingPrice);
                  const daysLeft = fefoBatch?.expiryDate
                    ? Math.ceil(
                        (new Date(fefoBatch.expiryDate).getTime() -
                          now.getTime()) /
                          (1000 * 60 * 60 * 24),
                      )
                    : null;

                  const matchingStaged = stagedPicks.filter(
                    (p) => p.variant.id === v.id,
                  );
                  const totalSelectedForVariant = matchingStaged.reduce(
                    (s, p) => s + p.quantity,
                    0,
                  );
                  const primaryPick = matchingStaged[0];

                  return (
                    <div
                      key={v.id}
                      className={`bg-slate-900 border rounded-xl p-3 text-left transition flex flex-col justify-between group shadow-sm ${
                        isDisabled
                          ? "border-rose-900/70 opacity-85 bg-slate-950/70 cursor-not-allowed"
                          : totalSelectedForVariant > 0
                            ? "border-emerald-500 ring-2 ring-emerald-500/40"
                            : "border-slate-800 hover:border-emerald-500"
                      }`}
                    >
                      <button
                        ref={(el) => {
                          pickerCardRefs.current[idx] = el;
                        }}
                        type="button"
                        aria-disabled={isDisabled}
                        onFocus={() => setFocusedPickerIndex(idx)}
                        onClick={() => {
                          setFocusedPickerIndex(idx);
                          if (!isDisabled) handleStageProductPick(v);
                        }}
                        onKeyDown={(e) => {
                          const cols = getPickerColumns();
                          if (e.key === "ArrowRight") {
                            e.preventDefault();
                            focusPickerCard(idx + 1);
                          } else if (e.key === "ArrowLeft") {
                            e.preventDefault();
                            focusPickerCard(idx - 1);
                          } else if (e.key === "ArrowDown") {
                            e.preventDefault();
                            if (idx + cols < filteredPickerVariants.length) {
                              focusPickerCard(idx + cols);
                            } else {
                              confirmPicksButtonRef.current?.focus();
                            }
                          } else if (e.key === "ArrowUp") {
                            e.preventDefault();
                            if (idx < cols) {
                              pickerSearchInputRef.current?.focus();
                            } else {
                              focusPickerCard(idx - cols);
                            }
                          } else if (e.key === "+" || e.key === "=") {
                            e.preventDefault();
                            if (!isDisabled) handleStageProductPick(v);
                          } else if (
                            e.key === "-" ||
                            e.key === "Backspace" ||
                            e.key === "Delete"
                          ) {
                            if (primaryPick) {
                              e.preventDefault();
                              handleUpdateStagedQty(
                                v.id,
                                primaryPick.batch?.id,
                                -1,
                              );
                            }
                          }
                        }}
                        className={`w-full text-left rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-500 p-0.5 ${
                          isDisabled ? "cursor-not-allowed" : "cursor-pointer"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1 mb-1">
                          <span className="text-[10px] font-bold text-emerald-400 uppercase tracking-wider truncate">
                            {v.sku}
                            {v.imeiNumber ? ` • IMEI ${v.imeiNumber}` : v.serialNumber ? ` • SN ${v.serialNumber}` : ''}
                          </span>
                          {totalSelectedForVariant > 0 ? (
                            <span className="text-[10px] font-black bg-emerald-600 text-white px-2 py-0.5 rounded-full flex items-center space-x-1">
                              <Check className="w-3 h-3" />
                              <span>&times;{totalSelectedForVariant}</span>
                            </span>
                          ) : isOutOfStock ? (
                            <span className="text-[9px] font-bold bg-rose-950 text-rose-300 border border-rose-800 px-1.5 py-0.5 rounded uppercase">
                              Out of Stock
                            </span>
                          ) : v.discountPercentage &&
                            v.discountPercentage > 0 ? (
                            <span className="text-[9px] font-bold bg-amber-950 text-amber-300 border border-amber-800 px-1 py-0.5 rounded">
                              {v.discountPercentage}% OFF
                            </span>
                          ) : v.discountAmount && v.discountAmount > 0 ? (
                            <span className="text-[9px] font-bold bg-amber-950 text-amber-300 border border-amber-800 px-1 py-0.5 rounded">
                              -LKR {v.discountAmount}
                            </span>
                          ) : (
                            <span className="text-[9px] font-mono text-slate-400 bg-slate-950 px-1.5 py-0.5 rounded border border-slate-800">
                              {availableQty} left
                            </span>
                          )}
                        </div>

                        <div className="font-semibold text-slate-100 text-xs line-clamp-2 leading-snug group-hover:text-white">
                          {prod?.name || v.variantName}
                        </div>

                        {allExpired ? (
                          <div className="mt-2 text-[9px] font-bold text-rose-400 flex items-center space-x-1 bg-rose-950 border border-rose-800 px-1.5 py-0.5 rounded">
                            <AlertTriangle className="w-3 h-3 shrink-0" />
                            <span className="truncate">
                              EXPIRED - DO NOT SELL
                            </span>
                          </div>
                        ) : isOutOfStock ? (
                          <div className="mt-2 text-[9px] font-bold text-rose-400 flex items-center space-x-1 bg-rose-950/70 border border-rose-800/80 px-1.5 py-0.5 rounded">
                            <AlertCircle className="w-3 h-3 shrink-0" />
                            <span className="truncate">OUT OF STOCK</span>
                          </div>
                        ) : fefoBatch ? (
                          <div className="mt-2 flex items-center gap-1 flex-wrap">
                            <span className="text-[9px] font-medium bg-slate-800 text-slate-300 px-1.5 py-0.5 rounded border border-slate-700">
                              FIFO: #{fefoBatch.batchNumber}
                            </span>
                            {daysLeft !== null && (
                              <span
                                className={`text-[9px] font-bold px-1.5 py-0.5 rounded flex items-center space-x-0.5 ${
                                  daysLeft <= 30
                                    ? "bg-amber-950 text-amber-300 border border-amber-800"
                                    : "bg-emerald-950 text-emerald-300 border border-emerald-800"
                                }`}
                              >
                                <Clock className="w-2.5 h-2.5 inline mr-0.5" />
                                <span>
                                  {daysLeft <= 0
                                    ? "Exp today"
                                    : `${daysLeft}d left`}
                                </span>
                              </span>
                            )}
                          </div>
                        ) : null}
                      </button>

                      <div className="mt-3 pt-2 border-t border-slate-800 flex items-center justify-between gap-1">
                        <div>
                          <span className="text-sm font-extrabold text-emerald-400">
                            LKR {displayPrice.toFixed(2)}
                          </span>
                          <span className="text-[10px] text-slate-500 uppercase font-semibold ml-1">
                            / {prod?.unit || "PCS"}
                          </span>
                        </div>

                        {!isDisabled &&
                        matchingStaged.length === 1 &&
                        primaryPick ? (
                          <div className="flex items-center space-x-1 bg-slate-950 border border-slate-700 rounded-lg p-0.5">
                            <button
                              type="button"
                              onClick={() =>
                                handleUpdateStagedQty(
                                  v.id,
                                  primaryPick.batch?.id,
                                  -1,
                                )
                              }
                              className="p-1 hover:bg-slate-800 rounded text-slate-300"
                              title="Decrease selected qty"
                            >
                              <Minus className="w-3 h-3" />
                            </button>
                            <span className="text-xs font-bold font-mono text-white px-1">
                              {primaryPick.quantity}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                handleUpdateStagedQty(
                                  v.id,
                                  primaryPick.batch?.id,
                                  1,
                                )
                              }
                              className="p-1 hover:bg-slate-800 rounded text-slate-300"
                              title="Increase selected qty"
                            >
                              <Plus className="w-3 h-3" />
                            </button>
                          </div>
                        ) : !isDisabled && nonExpiredBatches.length > 1 ? (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedVariantForBatch(v);
                            }}
                            className="text-[10px] bg-slate-800 hover:bg-slate-700 text-teal-300 px-2 py-1 rounded border border-slate-700 transition flex items-center space-x-1"
                            title="Choose batch"
                          >
                            <Layers className="w-3 h-3" />
                            <span>{nonExpiredBatches.length} Batches</span>
                          </button>
                        ) : null}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Modal Footer */}
            <div className="px-5 py-3.5 border-t border-slate-800 bg-slate-900 flex flex-wrap items-center justify-between gap-3 shrink-0">
              <div className="text-xs text-slate-400">
                {stagedPicks.length > 0 ? (
                  <>
                    Ready to add{" "}
                    <strong className="text-white">
                      {stagedPicks.length} item(s)
                    </strong>{" "}
                    ({totalStagedUnits} total qty) to active cart
                  </>
                ) : (
                  "Select one or more items above to add to cart"
                )}
              </div>
              <div className="flex items-center space-x-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setStagedPicks([]);
                    setIsProductPickerOpen(false);
                  }}
                  className="px-4 py-2.5 rounded-xl border border-slate-700 bg-slate-950 hover:bg-slate-800 text-slate-300 text-xs font-bold transition"
                >
                  Cancel
                </button>
                <button
                  ref={confirmPicksButtonRef}
                  type="button"
                  disabled={stagedPicks.length === 0}
                  onClick={handleConfirmStagedPicks}
                  className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white text-xs sm:text-sm font-bold flex items-center space-x-2 shadow-sm transition focus:outline-none focus:ring-2 focus:ring-sky-500"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Add Selected to Cart ({stagedPicks.length})</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* PAYMENT MODAL */}
      {isPaymentModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-4xl max-h-[92vh] flex flex-col shadow-2xl overflow-hidden my-auto">
            {/* Modal Header */}
            <div className="flex justify-between items-center px-5 sm:px-6 py-3.5 border-b border-slate-800 bg-slate-900/90 shrink-0">
              <div className="flex items-center space-x-2.5">
                <div className="w-8 h-8 rounded-lg bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400">
                  <Banknote className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-bold text-base sm:text-lg text-white">
                    Split Payment & Settlement
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    Add one or multiple payment methods (e.g. Card + Cash)
                    before printing receipt
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsPaymentModalOpen(false)}
                className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition"
                title="Back to Cart"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body: 2-column layout in desktop view */}
            <div className="p-4 sm:p-6 overflow-y-auto flex-1">
              {paymentModalError && (
                <div className="mb-4 p-3 rounded-xl bg-rose-950/70 border border-rose-800 text-rose-200 text-xs flex items-center justify-between gap-2">
                  <div className="flex items-center space-x-2">
                    <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
                    <span>{paymentModalError}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setPaymentModalError(null)}
                    className="text-rose-400 hover:text-white text-[11px] font-semibold"
                  >
                    Dismiss
                  </button>
                </div>
              )}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5 sm:gap-6 items-start">
                {/* LEFT COLUMN: Cash Tender Input & Touchscreen Keypad (Untill the Number Pad) */}
                <div className="space-y-3 bg-slate-950/60 p-4 rounded-xl border border-slate-800/80">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center space-x-1.5">
                      <Banknote className="w-4 h-4 text-emerald-400" />
                      <label className="text-xs font-bold text-white uppercase tracking-wider">
                        Cash Tender (LKR)
                      </label>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowNumpad(!showNumpad)}
                      className="text-[11px] text-emerald-400 hover:text-emerald-300 font-semibold transition"
                    >
                      {showNumpad ? "Hide Keypad" : "Show Keypad"}
                    </button>
                  </div>

                  {/* Cash Amount Input & Add Cash Button */}
                  <div className="flex space-x-2">
                    <div className="relative flex-1">
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-500">
                        LKR
                      </span>
                      <input
                        type="number"
                        value={cashTenderInput}
                        onChange={(e) => setCashTenderInput(e.target.value)}
                        className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-11 pr-3 py-2.5 text-white text-base font-bold font-mono focus:border-emerald-500 focus:outline-none"
                        placeholder="0.00"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={handleAddCashTender}
                      className="bg-emerald-600 hover:bg-emerald-500 active:bg-emerald-700 text-white text-xs font-bold px-4 py-2.5 rounded-xl transition shadow flex items-center space-x-1 shrink-0"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add Cash</span>
                    </button>
                  </div>

                  {/* Touchscreen On-Screen Numpad */}
                  {showNumpad && (
                    <div className="p-2.5 bg-slate-950 border border-slate-800 rounded-xl">
                      <TouchNumpad
                        value={cashTenderInput}
                        onChange={setCashTenderInput}
                        onEnter={handleAddCashTender}
                        exactAmount={balanceDue > 0 ? balanceDue : grandTotal}
                        quickAmounts={[100, 500, 1000, 2000, 5000]}
                      />
                    </div>
                  )}
                </div>

                {/* RIGHT COLUMN: Financial Summary, Card Tender, Allocated Tenders & Submit Button */}
                <div className="space-y-4">
                  {/* Financial Summary Card */}
                  <div className="bg-slate-950/80 p-3.5 rounded-xl border border-slate-800 grid grid-cols-3 gap-2">
                    <div>
                      <div className="text-[10px] text-slate-400 uppercase font-semibold">
                        Grand Total
                      </div>
                      <div className="text-base sm:text-lg font-black text-white font-mono">
                        LKR {grandTotal.toFixed(2)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-400 uppercase font-semibold">
                        Total Paid
                      </div>
                      <div className="text-base sm:text-lg font-black text-emerald-400 font-mono">
                        LKR {totalPaid.toFixed(2)}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-[10px] text-slate-400 uppercase font-semibold">
                        Balance Due
                      </div>
                      <div
                        className={`text-base sm:text-lg font-black font-mono ${
                          balanceDue > 0 ? "text-amber-400" : "text-emerald-400"
                        }`}
                      >
                        LKR {balanceDue.toFixed(2)}
                      </div>
                    </div>
                  </div>

                  {/* Card Tender Input */}
                  <div className="space-y-2 bg-slate-950/60 p-3.5 rounded-xl border border-slate-800/80">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center space-x-1.5">
                        <CreditCard className="w-4 h-4 text-sky-400" />
                        <label className="text-xs font-bold text-white uppercase tracking-wider">
                          Card Payment (LKR)
                        </label>
                      </div>
                      {balanceDue > 0 && (
                        <button
                          type="button"
                          onClick={() =>
                            setCardTenderInput(balanceDue.toFixed(2))
                          }
                          className="text-[10px] text-sky-400 hover:text-sky-300 font-semibold transition"
                        >
                          Exact Due ({balanceDue.toFixed(2)})
                        </button>
                      )}
                    </div>
                    <div className="flex space-x-2">
                      <div className="relative flex-1">
                        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-500">
                          LKR
                        </span>
                        <input
                          type="number"
                          value={cardTenderInput}
                          onChange={(e) => setCardTenderInput(e.target.value)}
                          className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-11 pr-3 py-2 text-white text-sm font-mono focus:border-sky-500 focus:outline-none"
                          placeholder="Card Amount"
                        />
                      </div>
                      <input
                        type="text"
                        value={cardRefInput}
                        onChange={(e) => setCardRefInput(e.target.value)}
                        className="w-28 sm:w-32 bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-white text-xs placeholder:text-slate-500 focus:border-sky-500 focus:outline-none"
                        placeholder="Slip / Ref #"
                      />
                      <button
                        type="button"
                        onClick={handleAddCardTender}
                        className="bg-sky-600 hover:bg-sky-500 active:bg-sky-700 text-white text-xs font-bold px-3.5 py-2 rounded-xl transition flex items-center space-x-1 shrink-0"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add</span>
                      </button>
                    </div>
                  </div>

                  {/* Exchange Voucher / Item-to-Item Credit Redemption */}
                  <div className="space-y-2 bg-slate-950/60 p-3.5 rounded-xl border border-slate-800/80">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center space-x-1.5">
                        <Tag className="w-4 h-4 text-amber-400" />
                        <label className="text-xs font-bold text-white uppercase tracking-wider">
                          Redeem {merchantSettings.exchangeVoucherExpiryHours}h
                          Exchange Voucher
                        </label>
                      </div>
                      <span className="text-[10px] text-amber-400 font-semibold">
                        Item-to-Item
                      </span>
                    </div>

                    <div className="flex space-x-2">
                      <input
                        type="text"
                        value={voucherInput}
                        onChange={(e) => {
                          setVoucherInput(e.target.value.toUpperCase());
                          setVoucherError(null);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            handleVerifyVoucher();
                          }
                        }}
                        className="flex-1 bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-white text-xs font-mono tracking-wider placeholder:text-slate-500 focus:border-amber-500 focus:outline-none"
                        placeholder="Scan / Enter EXC-B01-00001"
                      />
                      <button
                        type="button"
                        onClick={handleVerifyVoucher}
                        disabled={isVerifyingVoucher || !voucherInput.trim()}
                        className="bg-amber-600 hover:bg-amber-500 active:bg-amber-700 disabled:opacity-40 text-white text-xs font-bold px-3.5 py-2 rounded-xl transition flex items-center space-x-1 shrink-0"
                      >
                        <Tag className="w-3.5 h-3.5" />
                        <span>
                          {isVerifyingVoucher ? "Checking..." : "Verify"}
                        </span>
                      </button>
                    </div>

                    {voucherError && (
                      <div className="p-2 bg-rose-950/60 border border-rose-800 rounded-lg text-[11px] text-rose-300 flex items-center space-x-1.5">
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                        <span>{voucherError}</span>
                      </div>
                    )}

                    {verifiedVoucher && (
                      <div className="p-2.5 bg-amber-950/40 border border-amber-800/80 rounded-xl space-y-1.5 animate-in fade-in">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-bold text-amber-300 flex items-center space-x-1">
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                            <span>Valid Exchange Credit Note</span>
                          </span>
                          <span className="text-[10px] text-amber-400 font-mono">
                            Expires in {verifiedVoucher.hoursRemaining}h{" "}
                            {verifiedVoucher.minutesRemaining}m
                          </span>
                        </div>
                        <div className="flex justify-between items-center text-xs">
                          <span className="text-slate-400">
                            Available Credit Balance:
                          </span>
                          <span className="font-black text-white font-mono">
                            LKR{" "}
                            {Number(verifiedVoucher.balance || 0).toFixed(2)}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={handleApplyVerifiedVoucher}
                          className="w-full bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold py-1.5 rounded-lg transition shadow flex items-center justify-center space-x-1"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>
                            Deduct LKR{" "}
                            {Math.min(
                              balanceDue > 0 ? balanceDue : grandTotal,
                              Number(verifiedVoucher.balance || 0),
                            ).toFixed(2)}{" "}
                            from Bill
                          </span>
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Registered Customer Credit & Loyalty Points Tenders */}
                  {cart.customer && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {/* Loyalty Points Tender */}
                      <div className="space-y-2 bg-slate-950/60 p-3 rounded-xl border border-slate-800/80">
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-bold text-amber-300 uppercase">
                            Loyalty Points
                          </span>
                          <span className="text-[10px] text-slate-400 font-mono">
                            {remainingLoyaltyPoints} pts (1 pt = LKR{" "}
                            {merchantSettings.loyaltyPointValue.toFixed(2)})
                          </span>
                        </div>
                        <div className="flex space-x-1.5">
                          <input
                            type="number"
                            min="1"
                            step="1"
                            value={loyaltyPointsInput}
                            onChange={(e) =>
                              setLoyaltyPointsInput(e.target.value)
                            }
                            disabled={
                              remainingLoyaltyPoints <= 0 || balanceDue <= 0
                            }
                            className="flex-1 min-w-0 bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-white font-mono focus:border-amber-500 focus:outline-none disabled:opacity-40"
                            placeholder="Points"
                          />
                          <button
                            type="button"
                            onClick={handleAddLoyaltyTender}
                            disabled={
                              remainingLoyaltyPoints <= 0 ||
                              balanceDue <= 0 ||
                              !loyaltyPointsInput
                            }
                            className="bg-amber-600 hover:bg-amber-500 disabled:opacity-40 text-white text-[11px] font-bold px-2.5 py-1.5 rounded-lg transition shrink-0"
                          >
                            Redeem
                          </button>
                        </div>
                      </div>

                      {/* Customer Credit Account Tender */}
                      <div className="space-y-2 bg-slate-950/60 p-3 rounded-xl border border-slate-800/80">
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-bold text-indigo-300 uppercase">
                            Customer Credit
                          </span>
                          <span className="text-[10px] text-slate-400 font-mono">
                            Avail: LKR {availableCustomerCredit.toFixed(2)}
                          </span>
                        </div>
                        <div className="flex space-x-1.5">
                          <input
                            type="number"
                            min="0.01"
                            step="0.01"
                            value={creditTenderInput}
                            onChange={(e) =>
                              setCreditTenderInput(e.target.value)
                            }
                            disabled={
                              availableCustomerCredit <= 0 || balanceDue <= 0
                            }
                            className="flex-1 min-w-0 bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-white font-mono focus:border-indigo-500 focus:outline-none disabled:opacity-40"
                            placeholder="Amount"
                          />
                          <button
                            type="button"
                            onClick={handleAddCreditTender}
                            disabled={
                              availableCustomerCredit <= 0 || balanceDue <= 0
                            }
                            className="bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white text-[11px] font-bold px-2.5 py-1.5 rounded-lg transition shrink-0"
                          >
                            Charge
                          </button>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Current Tenders List */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-400">
                        Allocated Payments ({cart.payments.length})
                      </span>
                      {cart.payments.length > 0 && (
                        <span className="text-[10px] text-slate-500">
                          Click &times; to remove
                        </span>
                      )}
                    </div>
                    {cart.payments.length === 0 ? (
                      <div className="p-3 bg-slate-950/40 border border-dashed border-slate-800 rounded-xl text-center text-xs text-slate-500">
                        No payments allocated yet. Add cash, card, or exchange
                        voucher to continue.
                      </div>
                    ) : (
                      <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
                        {cart.payments.map((p, idx) => (
                          <div
                            key={idx}
                            className="flex justify-between items-center text-xs bg-slate-950 px-3 py-2 rounded-lg border border-slate-800"
                          >
                            <div className="flex items-center space-x-2">
                              <span
                                className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase ${
                                  p.tenderType === "CARD"
                                    ? "bg-sky-950 text-sky-300 border border-sky-800"
                                    : p.tenderType === "STORE_CREDIT" ||
                                        p.tenderType === "LOYALTY_POINTS"
                                      ? "bg-amber-950 text-amber-300 border border-amber-800"
                                      : p.tenderType === "CREDIT"
                                        ? "bg-indigo-950 text-indigo-300 border border-indigo-800"
                                        : "bg-emerald-950 text-emerald-300 border border-emerald-800"
                                }`}
                              >
                                {p.tenderType === "STORE_CREDIT"
                                  ? "EXCHANGE VOUCHER"
                                  : p.tenderType === "LOYALTY_POINTS"
                                    ? "LOYALTY POINTS"
                                    : p.tenderType === "CREDIT"
                                      ? "CUSTOMER CREDIT"
                                      : p.tenderType}
                              </span>
                              {p.referenceNumber && (
                                <span className="text-slate-400 text-[11px] font-mono">
                                  Ref: {p.referenceNumber}
                                </span>
                              )}
                            </div>
                            <div className="flex items-center space-x-2">
                              <span className="font-bold text-white font-mono">
                                LKR {Number(p.amount || 0).toFixed(2)}
                              </span>
                              <button
                                onClick={() => cart.removePayment(idx)}
                                className="text-slate-500 hover:text-rose-400 p-0.5 rounded transition"
                                title="Remove Tender"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Change Due Banner */}
                  {changeGiven > 0 && (
                    <div className="bg-emerald-950/80 border border-emerald-700/70 p-3 rounded-xl flex justify-between items-center text-emerald-300 animate-in fade-in">
                      <div>
                        <div className="text-[10px] uppercase font-bold tracking-wider text-emerald-400">
                          Change to Customer
                        </div>
                        <div className="text-[11px] text-emerald-300/80">
                          Return cash change from drawer
                        </div>
                      </div>
                      <span className="text-xl font-black font-mono">
                        LKR {changeGiven.toFixed(2)}
                      </span>
                    </div>
                  )}

                  {/* Action Footer: Return to Cart OR Complete Sale & Print Receipt */}
                  <div className="flex items-center space-x-2.5 pt-1">
                    <button
                      type="button"
                      onClick={() => setIsPaymentModalOpen(false)}
                      className="px-4 py-3.5 rounded-xl border border-slate-700 bg-slate-950 hover:bg-slate-800 text-slate-300 text-xs font-bold transition shrink-0"
                    >
                      Back to Cart
                    </button>
                    <button
                      onClick={handleExecuteCheckout}
                      disabled={totalPaid < grandTotal || cart.isProcessing}
                      className="flex-1 bg-emerald-600 hover:bg-emerald-500 active:bg-emerald-700 disabled:opacity-40 disabled:cursor-not-allowed text-white font-bold py-3.5 px-4 rounded-xl flex items-center justify-center space-x-2 transition shadow-lg shadow-emerald-950/50 text-sm"
                    >
                      <CheckCircle2 className="w-5 h-5" />
                      <span>
                        {cart.isProcessing
                          ? "Finalizing Sale..."
                          : totalPaid >= grandTotal
                            ? "Complete Sale & Print Receipt"
                            : `Remaining Due: LKR ${balanceDue.toFixed(2)}`}
                      </span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* BILL CUSTOM DISCOUNT MODAL */}
      {isBillDiscountModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-md p-6 space-y-5 shadow-2xl">
            <div className="flex justify-between items-center border-b border-slate-800 pb-3">
              <div className="flex items-center space-x-2">
                <Tag className="w-5 h-5 text-amber-400" />
                <h3 className="font-bold text-base text-white">
                  Custom Bill Discount
                </h3>
              </div>
              <button
                onClick={() => setIsBillDiscountModalOpen(false)}
                className="text-slate-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="bg-slate-950 p-4 rounded-xl border border-slate-800 flex justify-between items-center text-xs">
              <span className="text-slate-400">Order Subtotal:</span>
              <span className="font-bold text-white text-sm">
                LKR {cart.getSubtotal().toFixed(2)}
              </span>
            </div>

            {/* Mode Switcher */}
            <div className="grid grid-cols-2 gap-2 bg-slate-950 p-1 rounded-xl border border-slate-800">
              <button
                type="button"
                onClick={() => setBillDiscountType("FIXED")}
                className={`py-2 text-xs font-bold rounded-lg transition ${
                  billDiscountType === "FIXED"
                    ? "bg-amber-600 text-white shadow"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                Fixed Amount (LKR)
              </button>
              <button
                type="button"
                onClick={() => setBillDiscountType("PERCENT")}
                className={`py-2 text-xs font-bold rounded-lg transition ${
                  billDiscountType === "PERCENT"
                    ? "bg-amber-600 text-white shadow"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                Percentage (%)
              </button>
            </div>

            {/* Input */}
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-300">
                {billDiscountType === "FIXED"
                  ? "Discount Amount (LKR)"
                  : "Discount Rate (%)"}
              </label>
              <input
                type="number"
                min="0"
                step={billDiscountType === "FIXED" ? "1" : "0.5"}
                value={billDiscountInput}
                onChange={(e) => setBillDiscountInput(e.target.value)}
                placeholder={
                  billDiscountType === "FIXED" ? "e.g. 250" : "e.g. 10"
                }
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-white text-base font-semibold focus:outline-none focus:border-amber-500"
                autoFocus
              />
            </div>

            {/* Quick Chips */}
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[10px] text-slate-400 uppercase font-semibold">
                Quick:
              </span>
              {(billDiscountType === "FIXED"
                ? [50, 100, 250, 500, 1000]
                : [5, 10, 15, 20, 25]
              ).map((chip) => (
                <button
                  key={chip}
                  type="button"
                  onClick={() => setBillDiscountInput(String(chip))}
                  className="bg-slate-800 hover:bg-slate-700 text-amber-300 text-xs font-bold px-2.5 py-1 rounded-lg border border-slate-700 transition"
                >
                  {billDiscountType === "FIXED" ? `LKR ${chip}` : `${chip}%`}
                </button>
              ))}
            </div>

            {/* Live Preview */}
            {(() => {
              const val = parseFloat(billDiscountInput) || 0;
              const sub = cart.getSubtotal();
              const discountAmt =
                billDiscountType === "FIXED"
                  ? Math.min(sub, val)
                  : Math.min(sub, Math.round(sub * (val / 100) * 100) / 100);
              const previewGrand = Math.max(
                0,
                sub - discountAmt + cart.getTaxTotal(),
              );

              return (
                <div className="p-3 bg-amber-950 border border-amber-800 rounded-xl space-y-1 text-xs">
                  <div className="flex justify-between text-amber-300">
                    <span>Applied Discount:</span>
                    <span className="font-bold">
                      - LKR {discountAmt.toFixed(2)}
                    </span>
                  </div>
                  <div className="flex justify-between text-white font-semibold">
                    <span>Estimated Total Due:</span>
                    <span className="text-emerald-400 font-bold">
                      LKR {previewGrand.toFixed(2)}
                    </span>
                  </div>
                </div>
              );
            })()}

            {/* Actions */}
            <div className="flex items-center space-x-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  const val = parseFloat(billDiscountInput) || 0;
                  const sub = cart.getSubtotal();
                  const discountAmt =
                    billDiscountType === "FIXED"
                      ? Math.min(sub, val)
                      : Math.min(
                          sub,
                          Math.round(sub * (val / 100) * 100) / 100,
                        );
                  cart.setCartDiscount(discountAmt);
                  setIsBillDiscountModalOpen(false);
                }}
                className="flex-1 bg-amber-600 hover:bg-amber-500 text-white font-bold py-2.5 rounded-xl transition text-xs"
              >
                Apply Bill Discount
              </button>
              {cart.cartDiscountAmount > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    cart.setCartDiscount(0);
                    setIsBillDiscountModalOpen(false);
                  }}
                  className="bg-slate-800 hover:bg-rose-900 text-slate-300 hover:text-rose-300 font-semibold py-2.5 px-3 rounded-xl transition text-xs border border-slate-700"
                >
                  Clear
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* LINE ITEM DISCOUNT MODAL */}
      {selectedItemForDiscount && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-md p-6 space-y-5 shadow-2xl">
            <div className="flex justify-between items-center border-b border-slate-800 pb-3">
              <div className="flex items-center space-x-2">
                <Tag className="w-5 h-5 text-amber-400" />
                <div>
                  <h3 className="font-bold text-sm text-white">
                    Line Item Discount
                  </h3>
                  <p className="text-[10px] text-slate-400 truncate max-w-[280px]">
                    {selectedItemForDiscount.product.name} (
                    {selectedItemForDiscount.variant.sku})
                  </p>
                </div>
              </div>
              <button
                onClick={() => setSelectedItemForDiscount(null)}
                className="text-slate-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="bg-slate-950 p-3 rounded-xl border border-slate-800 flex justify-between items-center text-xs">
              <span className="text-slate-400">
                Gross Line ({selectedItemForDiscount.quantity} x LKR{" "}
                {selectedItemForDiscount.unitPrice.toFixed(2)}):
              </span>
              <span className="font-bold text-white text-sm">
                LKR{" "}
                {(
                  selectedItemForDiscount.unitPrice *
                  selectedItemForDiscount.quantity
                ).toFixed(2)}
              </span>
            </div>

            {/* Mode Switcher */}
            <div className="grid grid-cols-2 gap-2 bg-slate-950 p-1 rounded-xl border border-slate-800">
              <button
                type="button"
                onClick={() => setLineDiscountType("FIXED")}
                className={`py-2 text-xs font-bold rounded-lg transition ${
                  lineDiscountType === "FIXED"
                    ? "bg-amber-600 text-white shadow"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                Fixed Amount (LKR)
              </button>
              <button
                type="button"
                onClick={() => setLineDiscountType("PERCENT")}
                className={`py-2 text-xs font-bold rounded-lg transition ${
                  lineDiscountType === "PERCENT"
                    ? "bg-amber-600 text-white shadow"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                Percentage (%)
              </button>
            </div>

            {/* Input */}
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-300">
                {lineDiscountType === "FIXED"
                  ? "Discount Amount (LKR)"
                  : "Discount Rate (%)"}
              </label>
              <input
                type="number"
                min="0"
                step={lineDiscountType === "FIXED" ? "1" : "0.5"}
                value={lineDiscountInput}
                onChange={(e) => setLineDiscountInput(e.target.value)}
                placeholder={
                  lineDiscountType === "FIXED" ? "e.g. 50" : "e.g. 10"
                }
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-white text-base font-semibold focus:outline-none focus:border-amber-500"
                autoFocus
              />
            </div>

            {/* Quick Chips */}
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[10px] text-slate-400 uppercase font-semibold">
                Quick:
              </span>
              {(lineDiscountType === "FIXED"
                ? [20, 50, 100, 200, 500]
                : [5, 10, 15, 20, 25]
              ).map((chip) => (
                <button
                  key={chip}
                  type="button"
                  onClick={() => setLineDiscountInput(String(chip))}
                  className="bg-slate-800 hover:bg-slate-700 text-amber-300 text-xs font-bold px-2.5 py-1 rounded-lg border border-slate-700 transition"
                >
                  {lineDiscountType === "FIXED" ? `LKR ${chip}` : `${chip}%`}
                </button>
              ))}
            </div>

            {/* Live Preview */}
            {(() => {
              const val = parseFloat(lineDiscountInput) || 0;
              const gross =
                selectedItemForDiscount.unitPrice *
                selectedItemForDiscount.quantity;
              const disc =
                lineDiscountType === "FIXED"
                  ? Math.min(gross, val)
                  : Math.min(
                      gross,
                      Math.round(gross * (val / 100) * 100) / 100,
                    );
              const net = Math.max(0, gross - disc);

              return (
                <div className="p-3 bg-amber-950 border border-amber-800 rounded-xl space-y-1 text-xs">
                  <div className="flex justify-between text-amber-300">
                    <span>Discount:</span>
                    <span className="font-bold">- LKR {disc.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between text-white font-semibold">
                    <span>Net Item Line:</span>
                    <span className="text-emerald-400 font-bold">
                      LKR {net.toFixed(2)}
                    </span>
                  </div>
                </div>
              );
            })()}

            {/* Actions */}
            <div className="flex items-center space-x-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  const val = parseFloat(lineDiscountInput) || 0;
                  const gross =
                    selectedItemForDiscount.unitPrice *
                    selectedItemForDiscount.quantity;
                  const disc =
                    lineDiscountType === "FIXED"
                      ? Math.min(gross, val)
                      : Math.min(
                          gross,
                          Math.round(gross * (val / 100) * 100) / 100,
                        );
                  cart.setLineDiscount(
                    selectedItemForDiscount.variant.id,
                    disc,
                  );
                  setSelectedItemForDiscount(null);
                }}
                className="flex-1 bg-amber-600 hover:bg-amber-500 text-white font-bold py-2.5 rounded-xl transition text-xs"
              >
                Apply Item Discount
              </button>
              {selectedItemForDiscount.discountAmount > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    cart.setLineDiscount(selectedItemForDiscount.variant.id, 0);
                    setSelectedItemForDiscount(null);
                  }}
                  className="bg-slate-800 hover:bg-rose-900 text-slate-300 hover:text-rose-300 font-semibold py-2.5 px-3 rounded-xl transition text-xs border border-slate-700"
                >
                  Clear
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* BATCH SELECTOR MODAL (z-60 so it works cleanly inside Product Picker Modal too) */}
      {selectedVariantForBatch && (
        <div className="fixed inset-0 z-[60] bg-black/75 flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-lg p-6 space-y-4 shadow-2xl">
            <div className="flex justify-between items-center border-b border-slate-800 pb-3">
              <div className="flex items-center space-x-2">
                <Layers className="w-5 h-5 text-teal-400" />
                <div>
                  <h3 className="font-bold text-base text-white">
                    Select Product Batch
                  </h3>
                  <p className="text-xs text-slate-400">
                    {selectedVariantForBatch.variantName} (
                    {selectedVariantForBatch.sku})
                  </p>
                </div>
              </div>
              <button
                onClick={() => setSelectedVariantForBatch(null)}
                className="text-slate-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-xs text-slate-400">
              Prices and expiry dates can differ across batches. Choose an
              explicit batch below, or let the system sell the oldest batch
              (FIFO).
            </p>

            <div className="max-h-72 overflow-y-auto space-y-2 pr-1">
              {(() => {
                const now = new Date();
                const nonExpired = (
                  selectedVariantForBatch.batches || []
                ).filter((b) => !b.expiryDate || new Date(b.expiryDate) >= now);

                return nonExpired.map((batch, idx) => {
                  const daysLeft = batch.expiryDate
                    ? Math.ceil(
                        (new Date(batch.expiryDate).getTime() - now.getTime()) /
                          (1000 * 60 * 60 * 24),
                      )
                    : null;

                  return (
                    <div
                      key={batch.id}
                      className="bg-slate-950 border border-slate-800 rounded-xl p-3 flex items-center justify-between hover:border-teal-500 transition"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center space-x-2">
                          <span className="font-bold text-white text-xs font-mono">
                            Batch #{batch.batchNumber}
                          </span>
                          {idx === 0 && (
                            <span className="text-[9px] font-bold bg-teal-950 text-teal-300 border border-teal-800 px-1.5 py-0.5 rounded">
                              FIFO Oldest
                            </span>
                          )}
                          {daysLeft !== null && (
                            <span
                              className={`text-[9px] font-bold px-1.5 py-0.5 rounded ${
                                daysLeft <= 30
                                  ? "bg-amber-950 text-amber-300 border border-amber-800"
                                  : "bg-emerald-950 text-emerald-300 border border-emerald-800"
                              }`}
                            >
                              {daysLeft <= 0
                                ? "Exp today"
                                : `${daysLeft}d left`}
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-400">
                          Stock On Hand:{" "}
                          <span className="font-semibold text-white">
                            {batch.quantityOnHand}
                          </span>
                          {batch.expiryDate &&
                            ` • Exp: ${new Date(batch.expiryDate).toISOString().slice(0, 10)}`}
                        </div>
                      </div>

                      <div className="flex items-center space-x-3">
                        <div className="text-right">
                          <div className="text-xs text-slate-500">
                            Batch Price
                          </div>
                          <div className="text-sm font-black text-emerald-400 font-mono">
                            LKR {Number(batch.sellingPrice).toFixed(2)}
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => {
                            if (isProductPickerOpen) {
                              handleStageProductPick(
                                selectedVariantForBatch,
                                batch,
                              );
                            } else {
                              const prod = products.find(
                                (p) =>
                                  p.id === selectedVariantForBatch.productId,
                              );
                              if (prod) {
                                cart.addItem(
                                  selectedVariantForBatch,
                                  prod,
                                  1,
                                  batch,
                                );
                              }
                            }
                            setSelectedVariantForBatch(null);
                          }}
                          className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs px-3 py-2 rounded-xl transition shadow"
                        >
                          Select
                        </button>
                      </div>
                    </div>
                  );
                });
              })()}
            </div>

            <div className="pt-2 border-t border-slate-800 flex justify-end">
              <button
                type="button"
                onClick={() => {
                  if (isProductPickerOpen) {
                    handleStageProductPick(selectedVariantForBatch);
                  } else {
                    const prod = products.find(
                      (p) => p.id === selectedVariantForBatch.productId,
                    );
                    if (prod) {
                      cart.addItem(selectedVariantForBatch, prod, 1);
                    }
                  }
                  setSelectedVariantForBatch(null);
                }}
                className="w-full bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold py-2.5 rounded-xl transition text-xs border border-slate-700"
              >
                Use FIFO Default (Auto-allocate Oldest Batch)
              </button>
            </div>
          </div>
        </div>
      )}

      {/* RECEIPT MODAL */}
      {isReceiptModalOpen && cart.lastCompletedSale && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white text-slate-900 rounded-2xl w-full max-w-sm p-4 sm:p-5 space-y-4 shadow-2xl font-mono text-xs my-auto print:p-0 print:m-0 print:border-none print:shadow-none print:rounded-none">
            {/* DEDICATED PRINTABLE RECEIPT (ONLY THIS PRINTS) */}
            <div
              id="printable-receipt"
              className="printable-receipt-area bg-white text-slate-950 p-2 sm:p-3 font-mono text-xs space-y-2.5"
            >
              <div className="text-center space-y-1 border-b border-dashed border-slate-400 pb-3">
                <h4 className="font-black text-sm tracking-tight text-slate-950 uppercase">
                  {branch?.name || "Retail Cloud POS"}
                </h4>
                <p className="text-[10px] text-slate-600">
                  Official Sales Receipt
                </p>
                <p className="text-[10px] font-bold text-slate-800">
                  Invoice: {cart.lastCompletedSale.invoiceNumber}
                </p>
                <p className="text-[9px] text-slate-500">
                  {new Date().toLocaleString()}
                </p>
              </div>

              <div className="space-y-1.5 py-2 border-b border-dashed border-slate-400">
                {cart.lastCompletedSale.items.map((i: any, idx: number) => {
                  const qtyNum = Number(i.quantity || 0);
                  const qtyFormatted = qtyNum.toLocaleString("en-US", {
                    minimumFractionDigits: 0,
                    maximumFractionDigits: 3,
                  });
                  const unit = i.variant?.product?.unit
                    ? ` ${i.variant.product.unit}`
                    : "";
                  return (
                    <div key={idx} className="space-y-0.5">
                      <div className="flex justify-between items-start gap-2">
                        <span className="truncate text-slate-900 font-semibold">
                          {qtyFormatted}
                          {unit} x {i.variant?.product?.name || i.variant?.sku}
                        </span>
                        <span className="shrink-0 font-bold font-mono text-slate-950">
                          LKR {Number(i.lineTotal).toFixed(2)}
                        </span>
                      </div>
                      <div className="flex justify-between text-[10px] text-slate-600">
                        <span>
                          {i.batchNumber ? `Batch: #${i.batchNumber}` : ""}
                          {i.expiryDate
                            ? ` (Exp: ${new Date(i.expiryDate).toISOString().slice(0, 10)})`
                            : ""}
                        </span>
                        {Number(i.discountAmount || 0) > 0 && (
                          <span className="text-amber-800 font-bold">
                            Disc: -LKR {Number(i.discountAmount).toFixed(2)}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="space-y-1 text-right border-b border-dashed border-slate-400 pb-2">
                {Number(cart.lastCompletedSale.discountAmount || 0) > 0 && (
                  <div className="flex justify-between text-amber-800 font-semibold">
                    <span>Total Discount Savings:</span>
                    <span>
                      - LKR{" "}
                      {Number(cart.lastCompletedSale.discountAmount).toFixed(2)}
                    </span>
                  </div>
                )}
                <div className="flex justify-between font-black text-sm text-slate-950 pt-1">
                  <span>TOTAL DUE:</span>
                  <span>
                    LKR {Number(cart.lastCompletedSale.totalAmount).toFixed(2)}
                  </span>
                </div>
                {Number(cart.lastCompletedSale.changeGiven) > 0 && (
                  <div className="flex justify-between font-bold text-slate-700">
                    <span>Change Given:</span>
                    <span>
                      LKR{" "}
                      {Number(cart.lastCompletedSale.changeGiven).toFixed(2)}
                    </span>
                  </div>
                )}
              </div>

              <div className="text-center text-[10px] text-slate-600 space-y-0.5 pt-1">
                <p>Thank you for shopping with us!</p>
                <p>Exchange within 7 days with receipt.</p>
                <p className="font-mono text-[9px] pt-1">
                  *** {cart.lastCompletedSale.invoiceNumber} ***
                </p>
              </div>
            </div>

            {/* ACTION BUTTONS (STRICTLY HIDDEN ON PRINT) */}
            <div className="print:hidden pt-2 border-t border-slate-200 flex flex-col space-y-2">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    const res = await useHardwareStore
                      .getState()
                      .printSaleReceipt(cart.lastCompletedSale, branch);
                    setHardwareFeedback(res.message);
                    setTimeout(() => setHardwareFeedback(null), 3000);
                  }}
                  className="bg-indigo-600 hover:bg-indigo-500 text-white font-bold py-2 px-3 rounded-xl flex items-center justify-center space-x-1.5 text-xs shadow-md transition"
                  title="Direct raw ESC/POS binary print to thermal printer"
                >
                  <Printer className="w-4 h-4" />
                  <span>Print ESC/POS</span>
                </button>

                <button
                  type="button"
                  onClick={() => window.print()}
                  className="bg-slate-900 hover:bg-slate-800 text-white font-bold py-2 px-3 rounded-xl flex items-center justify-center space-x-1.5 text-xs shadow-md transition"
                  title="Open browser print dialog for thermal receipt"
                >
                  <FileText className="w-4 h-4" />
                  <span>Browser Print</span>
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    const res = await useHardwareStore
                      .getState()
                      .kickCashDrawer();
                    setHardwareFeedback(res.message);
                    setTimeout(() => setHardwareFeedback(null), 3000);
                  }}
                  className="bg-amber-600 hover:bg-amber-500 text-white font-bold py-2 px-3 rounded-xl flex items-center justify-center space-x-1.5 text-xs shadow-md transition"
                  title="Send electrical pulse to kick cash drawer"
                >
                  <KeyRound className="w-4 h-4" />
                  <span>Kick Drawer</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const sale = cart.lastCompletedSale;
                    let txt = `RETAIL CLOUD POS\n${branch?.name || ""}\n`;
                    txt += `Invoice #: ${sale.invoiceNumber}\n`;
                    txt += `Date: ${new Date().toLocaleString()}\n`;
                    txt += `--------------------------------\n`;
                    (sale.items || []).forEach((i: any) => {
                      const qtyNum = Number(i.quantity || 0);
                      const qtyFormatted = qtyNum.toLocaleString("en-US", {
                        minimumFractionDigits: 0,
                        maximumFractionDigits: 3,
                      });
                      const unit = i.variant?.product?.unit
                        ? ` ${i.variant.product.unit}`
                        : "";
                      txt += `${qtyFormatted}${unit} x ${i.variant?.product?.name || i.variant?.sku} - LKR ${Number(i.lineTotal).toFixed(2)}\n`;
                    });
                    txt += `--------------------------------\n`;
                    txt += `TOTAL DUE: LKR ${Number(sale.totalAmount).toFixed(2)}\n`;
                    const blob = new Blob([txt], { type: "text/plain" });
                    const a = document.createElement("a");
                    a.href = URL.createObjectURL(blob);
                    a.download = `Receipt-${sale.invoiceNumber}.txt`;
                    a.click();
                  }}
                  className="bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold py-2 px-3 rounded-xl flex items-center justify-center space-x-1.5 text-xs transition border border-slate-300"
                >
                  <Download className="w-4 h-4" />
                  <span>Download</span>
                </button>
              </div>

              <div className="flex space-x-2 pt-1">
                <button
                  type="button"
                  onClick={() => router.push("/invoices")}
                  className="flex-1 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold py-1.5 rounded-xl flex items-center justify-center space-x-1 text-[11px]"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>View Invoices</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsReceiptModalOpen(false)}
                  className="flex-1 bg-slate-200 hover:bg-slate-300 text-slate-800 font-bold py-1.5 rounded-xl text-[11px]"
                >
                  Done (Next Sale)
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* CASH DRAWER SHIFT MODAL */}
      <CashSessionModal
        isOpen={isSessionModalOpen}
        onClose={() => setIsSessionModalOpen(false)}
        initialView={sessionModalView}
        onSessionUpdated={(sessionId) => {
          if (sessionId) {
            loadActiveSessionSummary(sessionId);
          } else {
            setActiveSessionSummary(null);
          }
        }}
      />

      {/* HELD CARTS MODAL */}
      <HeldCartsModal
        isOpen={isHeldCartsModalOpen}
        onClose={() => {
          setIsHeldCartsModalOpen(false);
          setHeldCartsCount(getStoredHeldCarts().length);
        }}
        onCartResumed={() => {
          setHeldCartsCount(getStoredHeldCarts().length);
        }}
      />

      {/* HARDWARE PRINTER & CASH DRAWER SETTINGS MODAL */}
      <HardwareSettingsModal
        isOpen={isHardwareModalOpen}
        onClose={() => setIsHardwareModalOpen(false)}
      />

      {/* CUSTOMER RETURN & EXCHANGE VOUCHER MODAL */}
      <CustomerReturnModal
        isOpen={isCustomerReturnModalOpen}
        onClose={() => setIsCustomerReturnModalOpen(false)}
        exchangeExpiryHours={merchantSettings.exchangeVoucherExpiryHours}
        onApplyVoucherToCart={handleApplyVoucherDirectly}
      />

      {/* SAVE QUOTATION MODAL */}
      {isSaveQuotationModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-md p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <div className="flex items-center space-x-2">
                <FileText className="w-5 h-5 text-sky-400" />
                <h3 className="text-base font-bold text-white">
                  Save as Quotation Invoice
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsSaveQuotationModalOpen(false)}
                className="text-slate-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              onSubmit={handleSaveAsQuotation}
              className="space-y-4 text-xs"
            >
              {quotationSaveError && (
                <div className="p-3 bg-rose-950 border border-rose-800 rounded-xl text-rose-200 flex items-center space-x-2">
                  <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
                  <span>{quotationSaveError}</span>
                </div>
              )}

              <div className="bg-slate-950 border border-slate-800 rounded-xl p-3 space-y-1.5">
                <div className="flex justify-between text-slate-400">
                  <span>Customer:</span>
                  <strong className="text-white">
                    {cart.customer?.name || "Walk-in Customer"}
                  </strong>
                </div>
                <div className="flex justify-between text-slate-400">
                  <span>Items Quoted:</span>
                  <strong className="text-white">
                    {cart.items.length} line(s) · {totalCartUnits} qty
                  </strong>
                </div>
                <div className="flex justify-between text-slate-400 pt-1 border-t border-slate-800">
                  <span>Quoted Total:</span>
                  <strong className="text-emerald-400 font-mono text-sm">
                    LKR {grandTotal.toFixed(2)}
                  </strong>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-300 mb-1">
                  Valid Until Date
                </label>
                <input
                  type="date"
                  value={quotationValidUntil}
                  onChange={(e) => setQuotationValidUntil(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-sm text-white focus:outline-none focus:border-sky-500"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-300 mb-1">
                  Quotation Notes / Terms
                </label>
                <textarea
                  rows={2}
                  value={quotationNotes}
                  onChange={(e) => setQuotationNotes(e.target.value)}
                  placeholder="Optional price validity notes or delivery terms..."
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-sm text-white focus:outline-none focus:border-sky-500"
                />
              </div>

              <div className="flex justify-end space-x-2.5 pt-2 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsSaveQuotationModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-700 bg-slate-950 text-slate-300 font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingQuotation}
                  className="px-5 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white font-bold transition"
                >
                  {isSavingQuotation ? "Saving..." : "Save Quotation"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* QUICK REGISTER CUSTOMER MODAL */}
      {isQuickCustomerModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-md p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <div className="flex items-center space-x-2">
                <UserPlus className="w-5 h-5 text-emerald-400" />
                <h3 className="text-base font-bold text-white">
                  Quick Register Customer
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsQuickCustomerModalOpen(false)}
                className="text-slate-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleQuickRegisterCustomer} className="space-y-4">
              {quickCustError && (
                <div className="p-3 bg-rose-950 border border-rose-800 rounded-xl text-xs text-rose-200 flex items-center space-x-2">
                  <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
                  <span>{quickCustError}</span>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Customer Full Name *
                </label>
                <input
                  type="text"
                  required
                  value={quickCustName}
                  onChange={(e) => setQuickCustName(e.target.value)}
                  placeholder="Kasun Perera"
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-sm text-white focus:outline-none focus:border-emerald-500"
                  autoFocus
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Mobile Phone Number (10 digits) *
                </label>
                <input
                  type="tel"
                  required
                  inputMode="numeric"
                  maxLength={10}
                  pattern="\d{10}"
                  title="Enter 10 digits (e.g. 0771234567)"
                  value={quickCustPhone}
                  onChange={(e) =>
                    setQuickCustPhone(
                      e.target.value.replace(/\D/g, "").slice(0, 10),
                    )
                  }
                  placeholder="0771234567"
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-sm text-white font-mono focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Email Address (Optional)
                </label>
                <input
                  type="email"
                  value={quickCustEmail}
                  onChange={(e) => setQuickCustEmail(e.target.value)}
                  placeholder="kasun@example.com"
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-sm text-white focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div className="flex justify-end space-x-3 pt-3 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsQuickCustomerModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-400 hover:text-white"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isRegisteringCustomer}
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white rounded-xl text-xs font-bold transition"
                >
                  {isRegisteringCustomer
                    ? "Registering..."
                    : "Register & Attach"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
