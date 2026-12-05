'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Search,
  Plus,
  Edit2,
  X,
  Check,
  RefreshCw,
  AlertCircle,
  Layers,
  FolderTree,
  Package,
  Lock,
} from 'lucide-react';
import { apiClient } from '../../lib/api-client';
import {
  useAuthStore,
  isMerchantOwnerOrSuperAdmin,
  useHasMounted,
} from '../../lib/auth-store';
import { pullCatalogDelta } from '../../lib/pos-db';
import { Pagination } from '../../components/Pagination';
import { TableSkeleton } from '../../components/TableSkeleton';
import { EmptyState } from '../../components/EmptyState';

export default function CatalogPage() {
  const router = useRouter();
  const mounted = useHasMounted();
  const { isAuthenticated, user } = useAuthStore();
  const isMerchantOwner = mounted && isMerchantOwnerOrSuperAdmin(user);
  const [shopType, setShopType] = useState<'RETAIL' | 'MOBILE_ELECTRONICS'>('RETAIL');

  const [items, setItems] = useState<any[]>([]);
  const [categories, setCategories] = useState<any[]>([]);
  const [taxProfiles, setTaxProfiles] = useState<any[]>([]);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(20);
  const [totalPages, setTotalPages] = useState(1);
  const [totalItems, setTotalItems] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Item Modals state
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<any | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Add Item Form fields
  const [newCode, setNewCode] = useState('');
  const [newIdentifierType, setNewIdentifierType] = useState<'SKU' | 'IMEI' | 'SERIAL'>('SKU');
  const [newImeiNumber, setNewImeiNumber] = useState('');
  const [newSerialNumber, setNewSerialNumber] = useState('');
  const [newName, setNewName] = useState('');
  const [newCategoryId, setNewCategoryId] = useState('');
  const [newUnit, setNewUnit] = useState('PCS');
  const [newPiecesPerCarton, setNewPiecesPerCarton] = useState('1');
  const [newBarcode, setNewBarcode] = useState('');
  const [newCostPrice, setNewCostPrice] = useState('');
  const [newSellingPrice, setNewSellingPrice] = useState('');
  const [newTaxProfileId, setNewTaxProfileId] = useState('');

  // Edit Item Form fields
  const [editName, setEditName] = useState('');
  const [editIdentifierType, setEditIdentifierType] = useState<'SKU' | 'IMEI' | 'SERIAL'>('SKU');
  const [editImeiNumber, setEditImeiNumber] = useState('');
  const [editSerialNumber, setEditSerialNumber] = useState('');
  const [editCategoryId, setEditCategoryId] = useState('');
  const [editUnit, setEditUnit] = useState('PCS');
  const [editPiecesPerCarton, setEditPiecesPerCarton] = useState('1');
  const [editCostPrice, setEditCostPrice] = useState('');
  const [editSellingPrice, setEditSellingPrice] = useState('');
  const [editBarcode, setEditBarcode] = useState('');
  const [editTaxProfileId, setEditTaxProfileId] = useState('');

  // Category Management Modal state
  const [isCategoryModalOpen, setIsCategoryModalOpen] = useState(false);
  const [editingCategoryId, setEditingCategoryId] = useState<string | null>(null);
  const [catCode, setCatCode] = useState('');
  const [catName, setCatName] = useState('');
  const [catDesc, setCatDesc] = useState('');
  const [catParentId, setCatParentId] = useState('');
  const [catIsActive, setCatIsActive] = useState(true);
  const [isSavingCategory, setIsSavingCategory] = useState(false);
  const [catError, setCatError] = useState<string | null>(null);

  // 1. Auth Guard
  useEffect(() => {
    if (!isAuthenticated) {
      router.push('/login');
    }
  }, [isAuthenticated, router]);

  // 2. Fetch Items, Categories, and Tax Profiles
  const fetchCatalog = async () => {
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const q = new URLSearchParams();
      q.set('page', String(page));
      q.set('limit', String(limit));
      if (search) q.set('search', search);
      if (categoryFilter) q.set('categoryId', categoryFilter);

      const res = await apiClient<any>(`/catalog/products?${q.toString()}`);
      setItems(res?.items || (Array.isArray(res) ? res : []));
      if (res?.meta) {
        setTotalPages(res.meta.totalPages || 1);
        setTotalItems(res.meta.total || 0);
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to load item catalog');
    } finally {
      setIsLoading(false);
    }
  };

  const fetchCategories = async () => {
    try {
      const res = await apiClient<any[]>('/catalog/categories');
      setCategories(Array.isArray(res) ? res : []);
    } catch {
      // ignore
    }
  };

  const fetchTaxProfiles = async () => {
    try {
      const res = await apiClient<any[]>('/catalog/tax-profiles');
      setTaxProfiles(res || []);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    setPage(1);
  }, [search, categoryFilter]);

  useEffect(() => {
    if (isAuthenticated) {
      fetchCatalog();
    }
  }, [page, limit, search, categoryFilter, isAuthenticated]);

  useEffect(() => {
    if (isAuthenticated) {
      fetchCategories();
      fetchTaxProfiles();
      apiClient<any>('/merchant/settings')
        .then((s) => {
          const st = s?.shopType === 'MOBILE_ELECTRONICS' ? 'MOBILE_ELECTRONICS' : 'RETAIL';
          setShopType(st);
          if (st === 'MOBILE_ELECTRONICS') {
            setNewIdentifierType('IMEI');
          }
        })
        .catch(() => {});
    }
  }, [isAuthenticated]);

  // Open Edit Item Modal
  const openEditModal = (p: any) => {
    setEditingItem(p);
    const mainVariant = p.variants?.[0];
    setEditName(p.name || '');
    setEditIdentifierType((p.itemIdentifierType as any) || (mainVariant?.imeiNumber ? 'IMEI' : mainVariant?.serialNumber ? 'SERIAL' : 'SKU'));
    setEditImeiNumber(mainVariant?.imeiNumber || '');
    setEditSerialNumber(mainVariant?.serialNumber || '');
    setEditCategoryId(p.categoryId || '');
    setEditUnit(p.unit || 'PCS');
    const pcsPerCtn = mainVariant?.piecesPerCarton || p.piecesPerCarton || 1;
    setEditPiecesPerCarton(String(pcsPerCtn));
    setEditSellingPrice(mainVariant ? String(mainVariant.sellingPrice) : '0');
    setEditCostPrice(mainVariant ? String(mainVariant.costPrice) : '0');
    setEditBarcode(mainVariant?.barcode || '');
    setEditTaxProfileId(p.taxProfileId || '');
    setIsEditModalOpen(true);
  };

  // Submit Add Item
  const handleAddItem = async (e: React.FormEvent) => {
    e.preventDefault();
    const costVal = newCostPrice.trim() === '' ? 0 : parseFloat(newCostPrice);
    const sellingVal = parseFloat(newSellingPrice);
    const pcsVal = parseInt(newPiecesPerCarton, 10);
    if (!newName.trim()) {
      setErrorMsg('Item name is required');
      return;
    }
    if (!Number.isFinite(costVal) || costVal < 0 || !Number.isFinite(sellingVal) || sellingVal < 0) {
      setErrorMsg('Cost price and selling price must be valid non-negative numbers');
      return;
    }
    if (!Number.isFinite(pcsVal) || pcsVal < 1) {
      setErrorMsg('Pieces per carton must be at least 1');
      return;
    }
    setIsSubmitting(true);
    setErrorMsg(null);

    try {
      const pcsPerCarton = Math.max(1, parseInt(newPiecesPerCarton, 10) || 1);
      const payload: any = {
        code: newCode.trim() ? newCode.trim().toUpperCase() : undefined,
        itemIdentifierType: newIdentifierType,
        imeiNumber: newImeiNumber.trim() || undefined,
        serialNumber: newSerialNumber.trim() || undefined,
        name: newName.trim(),
        categoryId: newCategoryId || undefined,
        unit: newUnit,
        piecesPerCarton: pcsPerCarton,
        barcode: newBarcode.trim() || undefined,
        costPrice: parseFloat(newCostPrice) || 0,
        sellingPrice: parseFloat(newSellingPrice) || 0,
        taxProfileId: newTaxProfileId || undefined,
      };

      await apiClient('/catalog/products', {
        method: 'POST',
        body: payload,
      });

      setSuccessMsg(`Item "${newName}" created successfully!`);
      setIsAddModalOpen(false);

      // Reset form
      setNewCode('');
      setNewImeiNumber('');
      setNewSerialNumber('');
      setNewName('');
      setNewCategoryId('');
      setNewPiecesPerCarton('1');
      setNewBarcode('');
      setNewCostPrice('');
      setNewSellingPrice('');
      setNewTaxProfileId('');

      await fetchCatalog();
      pullCatalogDelta().catch(() => {});
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to create item');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Submit Edit Item
  const handleEditItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingItem) return;
    setIsSubmitting(true);
    setErrorMsg(null);

    try {
      const pcsPerCarton = Math.max(1, parseInt(editPiecesPerCarton, 10) || 1);
      await apiClient(`/catalog/products/${editingItem.id}`, {
        method: 'PUT',
        body: {
          name: editName.trim(),
          itemIdentifierType: editIdentifierType,
          categoryId: editCategoryId || null,
          taxProfileId: editTaxProfileId || null,
          unit: editUnit,
          piecesPerCarton: pcsPerCarton,
        },
      });

      const mainVariant = editingItem.variants?.[0];
      if (mainVariant) {
        await apiClient(`/catalog/variants/${mainVariant.id}`, {
          method: 'PUT',
          body: {
            variantName: editName.trim(),
            costPrice: parseFloat(editCostPrice) || 0,
            sellingPrice: parseFloat(editSellingPrice) || 0,
            barcode: editBarcode.trim() || null,
            imeiNumber: editImeiNumber.trim() || null,
            serialNumber: editSerialNumber.trim() || null,
            piecesPerCarton: pcsPerCarton,
          },
        });
      }

      setSuccessMsg(`Item "${editName}" updated successfully!`);
      setIsEditModalOpen(false);
      setEditingItem(null);

      await fetchCatalog();
      pullCatalogDelta().catch(() => {});
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to update item');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Category Handlers (Merchant Owner only)
  const resetCategoryForm = () => {
    setEditingCategoryId(null);
    setCatCode('');
    setCatName('');
    setCatDesc('');
    setCatParentId('');
    setCatIsActive(true);
    setCatError(null);
  };

  const handleEditCategoryClick = (cat: any) => {
    if (!isMerchantOwner) return;
    setEditingCategoryId(cat.id);
    setCatCode(cat.code || '');
    setCatName(cat.name || '');
    setCatDesc(cat.description || '');
    setCatParentId(cat.parentId || '');
    setCatIsActive(cat.isActive !== false);
    setCatError(null);
  };

  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isMerchantOwner) {
      setCatError('Only the Merchant Owner is permitted to create or edit categories.');
      return;
    }
    setIsSavingCategory(true);
    setCatError(null);

    try {
      if (editingCategoryId) {
        await apiClient(`/catalog/categories/${editingCategoryId}`, {
          method: 'PUT',
          body: {
            code: catCode.trim() ? catCode.trim().toUpperCase() : undefined,
            name: catName.trim(),
            description: catDesc.trim() || null,
            parentId: catParentId || null,
            isActive: catIsActive,
          },
        });
        setSuccessMsg(`Category "${catName.trim()}" updated successfully!`);
      } else {
        await apiClient('/catalog/categories', {
          method: 'POST',
          body: {
            code: catCode.trim() ? catCode.trim().toUpperCase() : undefined,
            name: catName.trim(),
            description: catDesc.trim() || undefined,
            parentId: catParentId || undefined,
          },
        });
        setSuccessMsg(`Category "${catName.trim()}" created successfully!`);
      }

      resetCategoryForm();
      await fetchCategories();
      await fetchCatalog();
      pullCatalogDelta().catch(() => {});
    } catch (err: any) {
      setCatError(err.message || 'Failed to save category');
    } finally {
      setIsSavingCategory(false);
    }
  };

  return (
    <div className="flex-1 bg-slate-950 p-6 max-w-7xl mx-auto w-full space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white tracking-tight">Item Management</h1>
          <p className="text-sm text-slate-400 mt-1">
            Manage items, categories, carton packaging sizes, pricing, and tax profiles
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={() => fetchCatalog()}
            disabled={isLoading}
            className="p-2.5 bg-slate-900 hover:bg-slate-800 text-slate-300 hover:text-white border border-slate-800 rounded-xl transition"
            title="Refresh Items"
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
          </button>

          <button
            onClick={() => {
              resetCategoryForm();
              setIsCategoryModalOpen(true);
            }}
            className="bg-slate-900 hover:bg-slate-800 text-slate-200 border border-slate-700 font-semibold py-2.5 px-4 rounded-xl flex items-center space-x-2 transition text-sm"
          >
            <FolderTree className="w-4 h-4 text-amber-400" />
            <span>Categories ({categories.length})</span>
          </button>

          <button
            onClick={() => setIsAddModalOpen(true)}
            className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold py-2.5 px-4 rounded-xl flex items-center space-x-2 transition text-sm"
          >
            <Plus className="w-4 h-4" />
            <span>Add New Item</span>
          </button>
        </div>
      </div>

      {/* Notifications */}
      {successMsg && (
        <div className="p-3.5 bg-emerald-950 border border-emerald-800 rounded-xl text-emerald-300 text-xs flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <Check className="w-4 h-4" />
            <span>{successMsg}</span>
          </div>
          <button onClick={() => setSuccessMsg(null)}>
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
      {errorMsg && (
        <div className="p-3.5 bg-rose-950 border border-rose-800 rounded-xl text-rose-300 text-xs flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <AlertCircle className="w-4 h-4" />
            <span>{errorMsg}</span>
          </div>
          <button onClick={() => setErrorMsg(null)}>
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Search & Category Filter */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 flex flex-col sm:flex-row items-center justify-between gap-3">
        <div className="flex items-center space-x-3 flex-1 w-full">
          <Search className="w-5 h-5 text-slate-500 shrink-0" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter items by name, SKU, barcode, IMEI, or serial number..."
            className="bg-transparent w-full text-white placeholder-slate-500 text-sm focus:outline-none"
          />
          {search && (
            <button
              onClick={() => setSearch('')}
              className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 text-xs flex items-center gap-1 transition"
              title="Clear search"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="w-full sm:w-56 bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-200 focus:outline-none focus:border-emerald-500"
        >
          <option value="">All Categories</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name} ({c.code})
            </option>
          ))}
        </select>
      </div>

      {/* Items Table */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-950 border-b border-slate-800 text-slate-400 uppercase font-semibold">
              <tr>
                <th className="py-3 px-4">Code / SKU</th>
                <th className="py-3 px-4">Item Name</th>
                <th className="py-3 px-4">Category</th>
                <th className="py-3 px-4">Unit / Carton</th>
                <th className="py-3 px-4">Selling Price (LKR)</th>
                <th className="py-3 px-4">Cost Price (LKR)</th>
                <th className="py-3 px-4">Tax Profile</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800 text-slate-200">
              {isLoading ? (
                <TableSkeleton columns={8} rows={6} theme="dark" />
              ) : items.length === 0 ? (
                <EmptyState
                  colSpan={8}
                  theme="dark"
                  icon={Layers}
                  isSearchActive={Boolean(search || categoryFilter)}
                  searchQuery={search}
                  title={search || categoryFilter ? 'No items match your search' : 'Your item catalog is empty'}
                  description={
                    search || categoryFilter
                      ? `No items or barcodes match your active filter. Try clearing the search filter.`
                      : 'You haven’t added any items yet. Create your first item to begin sales, GRN receiving, and inventory tracking.'
                  }
                  onResetFilters={() => {
                    setSearch('');
                    setCategoryFilter('');
                  }}
                  actionLabel="Add New Item"
                  onAction={() => setIsAddModalOpen(true)}
                />
              ) : (
                items.map((p) => {
                  const mainVariant = p.variants?.[0];
                  const pcsPerCarton = mainVariant?.piecesPerCarton || p.piecesPerCarton || 1;
                  return (
                    <tr key={p.id} className="hover:bg-slate-850 transition">
                      <td className="py-3 px-4 font-mono text-blue-400 font-medium">
                        {p.code}
                        {mainVariant?.barcode && (
                          <div className="text-[10px] text-slate-500 font-mono">
                            BC: {mainVariant.barcode}
                          </div>
                        )}
                        {mainVariant?.imeiNumber && (
                          <div className="text-[10px] text-sky-400 font-mono">
                            IMEI: {mainVariant.imeiNumber}
                          </div>
                        )}
                        {mainVariant?.serialNumber && (
                          <div className="text-[10px] text-indigo-400 font-mono">
                            SN: {mainVariant.serialNumber}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 font-semibold text-white">
                        {p.name}
                        {mainVariant?.variantName && mainVariant.variantName !== p.name && (
                          <div className="text-[10px] text-slate-400 font-normal">
                            Variant: {mainVariant.variantName}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        {p.category ? (
                          <span className="bg-slate-800 text-slate-300 border border-slate-700 px-2 py-0.5 rounded text-[10px] font-medium">
                            {p.category.name}
                          </span>
                        ) : (
                          <span className="text-slate-500">Uncategorized</span>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <span className="text-slate-300 uppercase font-semibold">{p.unit || 'PCS'}</span>
                        {pcsPerCarton > 1 ? (
                          <div className="mt-0.5 inline-flex items-center gap-1 ml-1.5 bg-indigo-950 text-indigo-300 border border-indigo-800 px-1.5 py-0.5 rounded text-[10px] font-bold">
                            <Package className="w-3 h-3" />
                            <span>{pcsPerCarton} pcs/ctn</span>
                          </div>
                        ) : (
                          <div className="text-[10px] text-slate-500">1 pc/ctn</div>
                        )}
                      </td>
                      <td className="py-3 px-4 font-bold text-emerald-400">
                        {mainVariant ? Number(mainVariant.sellingPrice).toFixed(2) : '-'}
                      </td>
                      <td className="py-3 px-4 text-slate-300">
                        {mainVariant ? Number(mainVariant.costPrice).toFixed(2) : '-'}
                      </td>
                      <td className="py-3 px-4">
                        {p.taxProfile ? (
                          <span className="bg-teal-950 text-teal-300 border border-teal-800 px-2 py-0.5 rounded text-[10px]">
                            {p.taxProfile.name} ({Number(p.taxProfile.ratePercentage)}%)
                          </span>
                        ) : (
                          <span className="text-slate-500">None</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          onClick={() => openEditModal(p)}
                          className="px-2.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-blue-400 hover:text-blue-300 rounded-lg text-xs font-semibold inline-flex items-center space-x-1 transition"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                          <span>Edit</span>
                        </button>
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

      {/* MODAL 1: ADD NEW ITEM */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-lg p-6 space-y-5 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <h2 className="text-lg font-bold text-white">Create New Catalog Item</h2>
              <button
                onClick={() => setIsAddModalOpen(false)}
                className="text-slate-400 hover:text-white transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleAddItem} className="space-y-4">
              {errorMsg && (
                <div className="p-3 bg-rose-950 border border-rose-800 rounded-xl text-rose-300 text-xs flex items-center space-x-2">
                  <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              )}
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Identifier Mode ({shopType === 'MOBILE_ELECTRONICS' ? 'Electronics Shop' : 'Retail Shop'})
                  </label>
                  <select
                    value={newIdentifierType}
                    onChange={(e) => setNewIdentifierType(e.target.value as any)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-emerald-500"
                  >
                    <option value="SKU">Product Code / SKU</option>
                    <option value="IMEI">IMEI Number (Mobile / Phone)</option>
                    <option value="SERIAL">Serial / Part Number (Electronics)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Product Code / SKU <span className="text-slate-500 font-normal">(Auto if blank)</span>
                  </label>
                  <input
                    type="text"
                    placeholder="Auto-generated if blank (e.g. ITM-0001)"
                    value={newCode}
                    onChange={(e) => setNewCode(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-sm text-white focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              {(newIdentifierType !== 'SKU' || shopType === 'MOBILE_ELECTRONICS') && (
                <div className="grid grid-cols-2 gap-4 bg-sky-950/20 border border-sky-900/50 rounded-xl p-3">
                  <div>
                    <label className="block text-xs font-semibold text-sky-300 mb-1">
                      IMEI Number
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. 356789101234567"
                      value={newImeiNumber}
                      onChange={(e) => setNewImeiNumber(e.target.value)}
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs font-mono text-white focus:outline-none focus:border-sky-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-indigo-300 mb-1">
                      Serial Number
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. SN-APPL-998821"
                      value={newSerialNumber}
                      onChange={(e) => setNewSerialNumber(e.target.value)}
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs font-mono text-white focus:outline-none focus:border-indigo-500"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Category
                </label>
                <select
                  value={newCategoryId}
                  onChange={(e) => setNewCategoryId(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-emerald-500"
                >
                  <option value="">Uncategorized</option>
                  {categories
                    .filter((c) => c.isActive !== false)
                    .map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Item Title / Name *
                </label>
                <input
                  type="text"
                  required
                  placeholder="Highland Pure Milk 1 Liter"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-sm text-white focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Base Unit of Measure *
                  </label>
                  <select
                    value={newUnit}
                    onChange={(e) => setNewUnit(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-emerald-500"
                  >
                    <option value="PCS">PCS (Pieces)</option>
                    <option value="KG">KG (Kilograms)</option>
                    <option value="LTR">LTR (Liters)</option>
                    <option value="PACK">PACK (Packets)</option>
                    <option value="BOX">BOX (Boxes)</option>
                    <option value="MTR">MTR (Meters)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-indigo-300 mb-1">
                    Pieces Per Carton *
                  </label>
                  <input
                    type="number"
                    min="1"
                    step="1"
                    required
                    value={newPiecesPerCarton}
                    onChange={(e) => setNewPiecesPerCarton(e.target.value)}
                    placeholder="e.g. 12"
                    className="w-full bg-slate-950 border border-indigo-800/70 rounded-xl px-3.5 py-2 text-sm text-white focus:outline-none focus:border-indigo-500"
                  />
                  <p className="text-[10px] text-slate-500 mt-1">
                    Used to unpack cartons into pieces on GRN
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Cost Price per Piece (LKR) *
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    placeholder="380.00"
                    value={newCostPrice}
                    onChange={(e) => setNewCostPrice(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-sm text-white focus:outline-none focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Selling Price per Piece (LKR) *
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    placeholder="480.00"
                    value={newSellingPrice}
                    onChange={(e) => setNewSellingPrice(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-sm text-white focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Barcode (EAN-13 / Code128)
                  </label>
                  <input
                    type="text"
                    placeholder="4791234567890"
                    value={newBarcode}
                    onChange={(e) => setNewBarcode(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-sm text-white focus:outline-none focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Tax Profile
                  </label>
                  <select
                    value={newTaxProfileId}
                    onChange={(e) => setNewTaxProfileId(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-emerald-500"
                  >
                    <option value="">None (0% Exempt)</option>
                    {taxProfiles.map((tp) => (
                      <option key={tp.id} value={tp.id}>
                        {tp.name} ({Number(tp.ratePercentage)}%)
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex justify-end space-x-3 pt-3 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="px-4 py-2 text-sm text-slate-400 hover:text-white transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-semibold px-5 py-2 rounded-xl text-sm transition"
                >
                  {isSubmitting ? 'Creating Item...' : 'Create Item'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: EDIT ITEM */}
      {isEditModalOpen && editingItem && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-lg p-6 space-y-5 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <div>
                <h2 className="text-lg font-bold text-white">Edit Item Details</h2>
                <div className="text-xs text-blue-400 font-mono mt-0.5">{editingItem.code}</div>
              </div>
              <button
                onClick={() => setIsEditModalOpen(false)}
                className="text-slate-400 hover:text-white transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleEditItem} className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div className="col-span-2 sm:col-span-1">
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Item Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-sm text-white focus:outline-none focus:border-emerald-500"
                  />
                </div>
                <div className="col-span-2 sm:col-span-1">
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Category
                  </label>
                  <select
                    value={editCategoryId}
                    onChange={(e) => setEditCategoryId(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-emerald-500"
                  >
                    <option value="">Uncategorized</option>
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Base Unit of Measure *
                  </label>
                  <select
                    value={editUnit}
                    onChange={(e) => setEditUnit(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-emerald-500"
                  >
                    <option value="PCS">PCS (Pieces)</option>
                    <option value="KG">KG (Kilograms)</option>
                    <option value="LTR">LTR (Liters)</option>
                    <option value="PACK">PACK (Packets)</option>
                    <option value="BOX">BOX (Boxes)</option>
                    <option value="MTR">MTR (Meters)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-indigo-300 mb-1">
                    Pieces Per Carton *
                  </label>
                  <input
                    type="number"
                    min="1"
                    step="1"
                    required
                    value={editPiecesPerCarton}
                    onChange={(e) => setEditPiecesPerCarton(e.target.value)}
                    className="w-full bg-slate-950 border border-indigo-800/70 rounded-xl px-3.5 py-2 text-sm text-white focus:outline-none focus:border-indigo-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Identifier Mode
                  </label>
                  <select
                    value={editIdentifierType}
                    onChange={(e) => setEditIdentifierType(e.target.value as any)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-emerald-500"
                  >
                    <option value="SKU">Product Code / SKU</option>
                    <option value="IMEI">IMEI Number</option>
                    <option value="SERIAL">Serial Number</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-sky-300 mb-1">
                    IMEI Number
                  </label>
                  <input
                    type="text"
                    placeholder="IMEI..."
                    value={editImeiNumber}
                    onChange={(e) => setEditImeiNumber(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs font-mono text-white focus:outline-none focus:border-sky-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-indigo-300 mb-1">
                    Serial Number
                  </label>
                  <input
                    type="text"
                    placeholder="Serial #..."
                    value={editSerialNumber}
                    onChange={(e) => setEditSerialNumber(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs font-mono text-white focus:outline-none focus:border-indigo-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Barcode
                  </label>
                  <input
                    type="text"
                    value={editBarcode}
                    onChange={(e) => setEditBarcode(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-sm text-white focus:outline-none focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Tax Profile
                  </label>
                  <select
                    value={editTaxProfileId}
                    onChange={(e) => setEditTaxProfileId(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-emerald-500"
                  >
                    <option value="">None (0% Exempt)</option>
                    {taxProfiles.map((tp) => (
                      <option key={tp.id} value={tp.id}>
                        {tp.name} ({Number(tp.ratePercentage)}%)
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Cost Price per Piece (LKR) *
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={editCostPrice}
                    onChange={(e) => setEditCostPrice(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-sm text-white focus:outline-none focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Selling Price per Piece (LKR) *
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={editSellingPrice}
                    onChange={(e) => setEditSellingPrice(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-sm text-white focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              <div className="flex justify-end space-x-3 pt-3 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsEditModalOpen(false)}
                  className="px-4 py-2 text-sm text-slate-400 hover:text-white transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-semibold px-5 py-2 rounded-xl text-sm transition"
                >
                  {isSubmitting ? 'Saving Changes...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 3: ITEM CATEGORIES MANAGEMENT (MERCHANT OWNER ONLY FOR CREATE/EDIT) */}
      {isCategoryModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-xl p-6 space-y-5 shadow-2xl max-h-[90vh] overflow-y-auto text-slate-100">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <div className="flex items-center space-x-2">
                <FolderTree className="w-5 h-5 text-amber-400" />
                <div>
                  <h2 className="text-lg font-bold text-white">Item Categories</h2>
                  <p className="text-[11px] text-slate-400">
                    Organize catalog items and POS filter tabs
                  </p>
                </div>
              </div>
              <button
                onClick={() => {
                  setIsCategoryModalOpen(false);
                  resetCategoryForm();
                }}
                className="text-slate-400 hover:text-white transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {!isMerchantOwner ? (
              <div className="p-3.5 bg-amber-950/60 border border-amber-800 rounded-xl text-amber-300 text-xs flex items-center space-x-2">
                <Lock className="w-4 h-4 shrink-0 text-amber-400" />
                <span>
                  Read-only view: Only the Merchant Owner can create or edit categories.
                </span>
              </div>
            ) : (
              <form
                onSubmit={handleSaveCategory}
                className="bg-slate-950 border border-slate-800 rounded-xl p-4 space-y-3 text-xs"
              >
                <div className="flex items-center justify-between">
                  <span className="font-bold uppercase tracking-wider text-emerald-400">
                    {editingCategoryId ? 'Edit Category' : 'Add New Category'}
                  </span>
                  {editingCategoryId && (
                    <button
                      type="button"
                      onClick={resetCategoryForm}
                      className="text-slate-400 hover:text-white underline text-[11px]"
                    >
                      Cancel Edit
                    </button>
                  )}
                </div>

                {catError && (
                  <div className="p-2.5 bg-rose-950 border border-rose-800 rounded-lg text-rose-300 flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{catError}</span>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-300 font-semibold mb-1">
                      Category Code <span className="text-slate-500 font-normal">(Optional)</span>
                    </label>
                    <input
                      type="text"
                      value={catCode}
                      onChange={(e) => setCatCode(e.target.value.toUpperCase())}
                      placeholder="Auto-generated if blank (e.g. CAT-0001)"
                      className="w-full bg-slate-900 border border-slate-800 rounded-lg px-3 py-2 font-mono uppercase text-white focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-300 font-semibold mb-1">
                      Category Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={catName}
                      onChange={(e) => setCatName(e.target.value)}
                      placeholder="Beverages & Dairy"
                      className="w-full bg-slate-900 border border-slate-800 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-300 font-semibold mb-1">
                      Parent Category
                    </label>
                    <select
                      value={catParentId}
                      onChange={(e) => setCatParentId(e.target.value)}
                      className="w-full bg-slate-900 border border-slate-800 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-emerald-500"
                    >
                      <option value="">None (Top Level)</option>
                      {categories
                        .filter((c) => c.id !== editingCategoryId)
                        .map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name} ({c.code})
                          </option>
                        ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-slate-300 font-semibold mb-1">
                      Description
                    </label>
                    <input
                      type="text"
                      value={catDesc}
                      onChange={(e) => setCatDesc(e.target.value)}
                      placeholder="Optional description..."
                      className="w-full bg-slate-900 border border-slate-800 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                </div>

                {editingCategoryId && (
                  <label className="flex items-center space-x-2 cursor-pointer pt-1">
                    <input
                      type="checkbox"
                      checked={catIsActive}
                      onChange={(e) => setCatIsActive(e.target.checked)}
                      className="rounded bg-slate-900 border-slate-700 text-emerald-600 focus:ring-0"
                    />
                    <span className="text-slate-300 font-medium">Category is Active</span>
                  </label>
                )}

                <div className="pt-1 flex justify-end">
                  <button
                    type="submit"
                    disabled={isSavingCategory}
                    className="bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-bold px-4 py-2 rounded-lg transition"
                  >
                    {isSavingCategory
                      ? 'Saving...'
                      : editingCategoryId
                      ? 'Update Category'
                      : 'Create Category'}
                  </button>
                </div>
              </form>
            )}

            {/* Existing Categories List */}
            <div className="space-y-2">
              <h4 className="text-xs font-bold uppercase text-slate-400">
                Existing Item Categories ({categories.length})
              </h4>
              <div className="divide-y divide-slate-800 border border-slate-800 rounded-xl bg-slate-950 max-h-64 overflow-y-auto text-xs">
                {categories.length === 0 ? (
                  <div className="p-4 text-center text-slate-500">No categories found.</div>
                ) : (
                  categories.map((c) => (
                    <div
                      key={c.id}
                      className="p-3 flex items-center justify-between hover:bg-slate-900 transition"
                    >
                      <div>
                        <div className="flex items-center space-x-2">
                          <span className="font-bold text-white">{c.name}</span>
                          <span className="font-mono text-[10px] text-blue-400 bg-blue-950/60 border border-blue-800/70 px-1.5 py-0.5 rounded">
                            {c.code}
                          </span>
                          {c.isActive === false && (
                            <span className="text-[10px] bg-slate-800 text-slate-400 px-1.5 py-0.5 rounded">
                              Inactive
                            </span>
                          )}
                        </div>
                        {(c.description || c.parent) && (
                          <div className="text-[11px] text-slate-400 mt-0.5">
                            {c.parent ? `Parent: ${c.parent.name}` : ''}
                            {c.parent && c.description ? ' • ' : ''}
                            {c.description || ''}
                          </div>
                        )}
                      </div>

                      <div className="flex items-center space-x-3">
                        <span className="text-slate-400 text-[11px]">
                          {c._count?.products || 0} items
                        </span>
                        {isMerchantOwner && (
                          <button
                            type="button"
                            onClick={() => handleEditCategoryClick(c)}
                            className="px-2 py-1 bg-slate-800 hover:bg-slate-700 text-blue-400 hover:text-blue-300 rounded-lg text-[11px] font-semibold inline-flex items-center space-x-1 transition"
                          >
                            <Edit2 className="w-3 h-3" />
                            <span>Edit</span>
                          </button>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
