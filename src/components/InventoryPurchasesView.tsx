import { useMemo, useState, type FormEvent } from 'react';
import { Pencil, Search } from 'lucide-react';
import { formatNaira, TRANSLATIONS, type AppLanguage } from '../lib/i18n';
import { roundMoney } from '../lib/accounting';
import type { ProductRecord, WorkspacePayload } from '../types/erp';

interface InventoryPurchasesViewProps {
  workspace: WorkspacePayload;
  activeBranchId: string;
  language: AppLanguage;
  onCreateProduct: (payload: {
    branchId: string;
    categoryId?: string | null;
    sku: string;
    barcode?: string;
    nameEn: string;
    nameHa: string;
    unit?: string;
    costPrice: number;
    sellingPrice: number;
    wholesalePrice?: number;
    reorderLevel?: number;
    expiryDate?: string;
    initialStock: number;
  }) => Promise<void>;
  onUpdateProduct: (
    productId: string,
    updates: {
      costPrice: number;
      sellingPrice: number;
      wholesalePrice: number | null;
      reorderLevel: number;
      expiryDate: string | null;
      isActive: boolean;
    }
  ) => Promise<void>;
  onCreateCategory: (payload: { nameEn: string; nameHa: string }) => Promise<void>;
  onRecordPurchase: (payload: {
    branchId: string;
    supplierId: string;
    paymentChannel: 'cash' | 'bank_transfer' | 'credit';
    transportCost: number;
    otherCost: number;
    amountPaid?: number;
    items: Array<{ productId: string; quantity: number; unitCost: number }>;
  }) => Promise<void>;
  onStockCount: (payload: {
    branchId: string;
    productId: string;
    countedQty: number;
    reason: string;
  }) => Promise<void>;
  onTransferStock: (payload: {
    fromBranchId: string;
    toBranchId: string;
    productId: string;
    quantity: number;
  }) => Promise<void>;
}

export function InventoryPurchasesView({
  workspace,
  activeBranchId,
  language,
  onCreateProduct,
  onUpdateProduct,
  onCreateCategory,
  onRecordPurchase,
  onStockCount,
  onTransferStock,
}: InventoryPurchasesViewProps) {
  const t = TRANSLATIONS[language];
  const [subTab, setSubTab] = useState<'catalog' | 'restock' | 'count' | 'transfer' | 'movements'>('catalog');

  const [invSearch, setInvSearch] = useState('');
  const [invFilter, setInvFilter] = useState<'all' | 'low' | 'out' | 'expiring'>('all');
  const [editingProd, setEditingProd] = useState<ProductRecord | null>(null);
  const [editCost, setEditCost] = useState('');
  const [editSell, setEditSell] = useState('');
  const [editWholesale, setEditWholesale] = useState('');
  const [editReorder, setEditReorder] = useState('');
  const [editHasExpiry, setEditHasExpiry] = useState(false);
  const [editExpiry, setEditExpiry] = useState('');
  const [editActive, setEditActive] = useState(true);

  const [sku, setSku] = useState('');
  const [barcode, setBarcode] = useState('');
  const [categoryId, setCategoryId] = useState(workspace.categories[0]?.id || '');
  const [nameEn, setNameEn] = useState('');
  const [nameHa, setNameHa] = useState('');
  const [unit, setUnit] = useState('pcs');
  const [costPrice, setCostPrice] = useState('');
  const [sellingPrice, setSellingPrice] = useState('');
  const [wholesalePrice, setWholesalePrice] = useState('');
  const [reorderLevel, setReorderLevel] = useState('5');
  const [hasExpiry, setHasExpiry] = useState(false);
  const [expiryDate, setExpiryDate] = useState('');
  const [initialStock, setInitialStock] = useState('0');

  const [catEn, setCatEn] = useState('');
  const [catHa, setCatHa] = useState('');

  const [supplierId, setSupplierId] = useState(workspace.suppliers[0]?.id || '');
  const [productId, setProductId] = useState(workspace.products[0]?.id || '');
  const [purQty, setPurQty] = useState('10');
  const [purCost, setPurCost] = useState('1000');
  const [purTransport, setPurTransport] = useState('0');
  const [purOtherCost, setPurOtherCost] = useState('0');
  const [purAmountPaid, setPurAmountPaid] = useState('0');
  const [purChannel, setPurChannel] = useState<'cash' | 'bank_transfer' | 'credit'>('cash');

  const [countProdId, setCountProdId] = useState(workspace.products[0]?.id || '');
  const [countedQty, setCountedQty] = useState('0');
  const [countReason, setCountReason] = useState('');

  const [fromBranchId, setFromBranchId] = useState(workspace.branches[0]?.id || activeBranchId);
  const [toBranchId, setToBranchId] = useState(workspace.branches[1]?.id || workspace.branches[0]?.id || '');
  const [trfProdId, setTrfProdId] = useState(workspace.products[0]?.id || '');
  const [trfQty, setTrfQty] = useState('1');

  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const landedPurchaseTotal = roundMoney(
    (Number(purQty) || 0) * (Number(purCost) || 0) +
      (Number(purTransport) || 0) +
      (Number(purOtherCost) || 0)
  );

  const openEditProduct = (prod: ProductRecord) => {
    setEditingProd(prod);
    setEditCost(prod.costPrice);
    setEditSell(prod.sellingPrice);
    setEditWholesale(prod.wholesalePrice || '');
    setEditReorder(prod.reorderLevel);
    setEditHasExpiry(Boolean(prod.expiryDate));
    setEditExpiry(prod.expiryDate || '');
    setEditActive(prod.isActive);
  };

  const handleSaveEditProduct = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingProd) return;
    setMsg(null);
    setErr(null);
    try {
      await onUpdateProduct(editingProd.id, {
        costPrice: Number(editCost) || 0,
        sellingPrice: Number(editSell) || 0,
        wholesalePrice: editWholesale ? Number(editWholesale) : null,
        reorderLevel: Number(editReorder) || 0,
        expiryDate: editHasExpiry && editExpiry ? editExpiry : null,
        isActive: editActive,
      });
      setEditingProd(null);
      setMsg(
        language === 'ha'
          ? 'An sabunta bayanan kaya.'
          : language === 'ar'
          ? 'تم تحديث بيانات المنتج.'
          : 'Product details updated.'
      );
    } catch (e: any) {
      setErr(e?.message || 'Failed to update product');
    }
  };

  const filteredCatalog = useMemo(() => {
    const q = invSearch.trim().toLowerCase();
    const soonThreshold = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);
    return workspace.products.filter((prod) => {
      const inv = workspace.inventory.find(
        (i) => i.branchId === activeBranchId && i.productId === prod.id
      );
      const qty = Number(inv?.quantityOnHand ?? 0);
      if (invFilter === 'out' && qty > 0) return false;
      if (invFilter === 'low' && (qty <= 0 || qty > Number(prod.reorderLevel))) return false;
      if (invFilter === 'expiring' && (!prod.expiryDate || prod.expiryDate > soonThreshold)) return false;
      if (!q) return true;
      return (
        prod.nameEn.toLowerCase().includes(q) ||
        (prod.nameHa || '').toLowerCase().includes(q) ||
        prod.sku.toLowerCase().includes(q) ||
        (prod.barcode || '').toLowerCase().includes(q)
      );
    });
  }, [workspace.products, workspace.inventory, activeBranchId, invSearch, invFilter]);

  const handleAddProduct = async (e: FormEvent) => {
    e.preventDefault();
    setMsg(null);
    setErr(null);
    try {
      await onCreateProduct({
        branchId: activeBranchId,
        categoryId: categoryId || null,
        sku,
        barcode: barcode || undefined,
        nameEn,
        nameHa,
        unit,
        costPrice: Number(costPrice) || 0,
        sellingPrice: Number(sellingPrice) || 0,
        wholesalePrice: Number(wholesalePrice) || undefined,
        reorderLevel: Number(reorderLevel) || 5,
        expiryDate: hasExpiry && expiryDate ? expiryDate : undefined,
        initialStock: Number(initialStock) || 0,
      });
      setSku('');
      setBarcode('');
      setNameEn('');
      setNameHa('');
      setCostPrice('');
      setSellingPrice('');
      setWholesalePrice('');
      setHasExpiry(false);
      setExpiryDate('');
      setInitialStock('0');
      setMsg(language === 'ha' ? 'An adana sabon kaya.' : 'Product added to branch inventory.');
    } catch (e: any) {
      setErr(e?.message || 'Failed to add product');
    }
  };

  const handleAddCategory = async (e: FormEvent) => {
    e.preventDefault();
    setMsg(null);
    setErr(null);
    try {
      await onCreateCategory({ nameEn: catEn, nameHa: catHa || catEn });
      setCatEn('');
      setCatHa('');
      setMsg('Category created.');
    } catch (e: any) {
      setErr(e?.message || 'Failed to add category');
    }
  };

  const handlePurchase = async (e: FormEvent) => {
    e.preventDefault();
    setMsg(null);
    setErr(null);
    try {
      await onRecordPurchase({
        branchId: activeBranchId,
        supplierId: supplierId || workspace.suppliers[0]?.id,
        paymentChannel: purChannel,
        transportCost: Number(purTransport) || 0,
        otherCost: Number(purOtherCost) || 0,
        amountPaid: purChannel === 'credit' ? Number(purAmountPaid) || 0 : landedPurchaseTotal,
        items: [
          {
            productId: productId || workspace.products[0]?.id,
            quantity: Number(purQty) || 1,
            unitCost: Number(purCost) || 0,
          },
        ],
      });
      setPurTransport('0');
      setPurOtherCost('0');
      setPurAmountPaid('0');
      setMsg(language === 'ha' ? 'An shigar da sayen kaya da lissafin Double-Entry.' : 'Purchase recorded & posted to ledger.');
    } catch (e: any) {
      setErr(e?.message || 'Failed to record purchase');
    }
  };

  const handleCountSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setMsg(null);
    setErr(null);
    try {
      await onStockCount({
        branchId: activeBranchId,
        productId: countProdId || workspace.products[0]?.id,
        countedQty: Number(countedQty) || 0,
        reason: countReason || 'Physical Stock Count',
      });
      setCountReason('');
      setMsg('Physical stock count reconciled.');
    } catch (e: any) {
      setErr(e?.message || 'Stock count failed');
    }
  };

  const handleTransferSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setMsg(null);
    setErr(null);
    try {
      await onTransferStock({
        fromBranchId,
        toBranchId,
        productId: trfProdId || workspace.products[0]?.id,
        quantity: Number(trfQty) || 1,
      });
      setMsg('Branch stock transfer completed.');
    } catch (e: any) {
      setErr(e?.message || 'Transfer failed');
    }
  };

  return (
    <div className="space-y-6">
      {err && (
        <div role="alert" className="p-3 text-xs font-medium text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 rounded-lg">
          {err}
        </div>
      )}
      {msg && (
        <div className="p-3 text-xs font-medium text-teal-800 dark:text-teal-200 bg-teal-50 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-800 rounded-lg">
          {msg}
        </div>
      )}

      <div className="flex flex-wrap gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg w-fit">
        {[
          { id: 'catalog', label: t.addProduct },
          { id: 'restock', label: t.recordPurchase },
          { id: 'count', label: 'Stock Count' },
          { id: 'transfer', label: 'Stock Transfer' },
          { id: 'movements', label: 'Stock Movements' },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setSubTab(tab.id as any)}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
              subTab === tab.id
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {subTab === 'catalog' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form onSubmit={handleAddProduct} className="lg:col-span-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
              {t.addProduct}
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label htmlFor="prod-sku" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  {t.sku}
                </label>
                <input
                  id="prod-sku"
                  required
                  value={sku}
                  onChange={(e) => setSku(e.target.value)}
                  placeholder="MBK-NEW-01"
                  className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <div>
                <label htmlFor="prod-barcode" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Barcode
                </label>
                <input
                  id="prod-barcode"
                  value={barcode}
                  onChange={(e) => setBarcode(e.target.value)}
                  placeholder="6150009001"
                  className="w-full px-3 py-2 text-sm font-mono-num bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <div>
                <label htmlFor="prod-cat" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Category
                </label>
                <select
                  id="prod-cat"
                  value={categoryId}
                  onChange={(e) => setCategoryId(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                >
                  <option value="">None</option>
                  {workspace.categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nameEn}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="prod-name-en" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  {t.productNameEn}
                </label>
                <input
                  id="prod-name-en"
                  required
                  value={nameEn}
                  onChange={(e) => setNameEn(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <div>
                <label htmlFor="prod-name-ha" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  {t.productNameHa}
                </label>
                <input
                  id="prod-name-ha"
                  value={nameHa}
                  onChange={(e) => setNameHa(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <div>
                <label htmlFor="prod-unit" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Unit
                </label>
                <input
                  id="prod-unit"
                  value={unit}
                  onChange={(e) => setUnit(e.target.value)}
                  placeholder="bag / pcs / keg"
                  className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <div>
                <label htmlFor="prod-cost" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  {t.costPrice}
                </label>
                <input
                  id="prod-cost"
                  type="number"
                  required
                  min="0"
                  value={costPrice}
                  onChange={(e) => setCostPrice(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono-num bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <div>
                <label htmlFor="prod-sell" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  {t.sellingPrice}
                </label>
                <input
                  id="prod-sell"
                  type="number"
                  required
                  min="0"
                  value={sellingPrice}
                  onChange={(e) => setSellingPrice(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono-num bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <div>
                <label htmlFor="prod-wsale" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  {t.wholesalePrice}
                </label>
                <input
                  id="prod-wsale"
                  type="number"
                  min="0"
                  value={wholesalePrice}
                  onChange={(e) => setWholesalePrice(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono-num bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <div>
                <label htmlFor="prod-qty" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  {t.stockQty}
                </label>
                <input
                  id="prod-qty"
                  type="number"
                  min="0"
                  value={initialStock}
                  onChange={(e) => setInitialStock(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono-num bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <div>
                <label htmlFor="prod-min" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Minimum Stock
                </label>
                <input
                  id="prod-min"
                  type="number"
                  min="0"
                  value={reorderLevel}
                  onChange={(e) => setReorderLevel(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono-num bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label htmlFor="prod-has-exp" className="flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 cursor-pointer">
                    <input
                      id="prod-has-exp"
                      type="checkbox"
                      checked={hasExpiry}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        setHasExpiry(checked);
                        if (!checked) setExpiryDate('');
                      }}
                    />
                    <span>
                      {language === 'ha'
                        ? 'Expiry Date (Na zaɓi)'
                        : language === 'ar'
                        ? 'تاريخ الانتهاء (اختياري)'
                        : 'Expiry Date (Optional)'}
                    </span>
                  </label>
                </div>
                {hasExpiry ? (
                  <input
                    id="prod-exp"
                    type="date"
                    value={expiryDate}
                    onChange={(e) => setExpiryDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono-num bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                ) : (
                  <div className="px-3 py-2 text-xs text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-800/60 border border-dashed border-slate-200 dark:border-slate-700 rounded-lg">
                    {language === 'ha'
                      ? 'Ba shi da expiry (kayan sawa, wayoyi, da sauransu)'
                      : language === 'ar'
                      ? 'بدون تاريخ انتهاء (مناسب للملابس والهواتف)'
                      : 'No expiry date (clothes, phones, general goods)'}
                  </div>
                )}
              </div>
            </div>
            <button
              type="submit"
              className="px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg cursor-pointer"
            >
              {t.save}
            </button>
          </form>

          <form onSubmit={handleAddCategory} className="lg:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3 h-fit">
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Product Categories ({workspace.categories.length})
            </h3>
            <input
              required
              value={catEn}
              onChange={(e) => setCatEn(e.target.value)}
              placeholder="Category Name (EN)"
              className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
            />
            <input
              value={catHa}
              onChange={(e) => setCatHa(e.target.value)}
              placeholder="Suna (HA)"
              className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
            />
            <button
              type="submit"
              className="w-full py-2 text-xs font-semibold text-white bg-slate-900 dark:bg-teal-700 rounded-lg cursor-pointer"
            >
              Add Category
            </button>
          </form>
        </div>
      )}

      {subTab === 'restock' && (
        <div className="space-y-6">
          <form onSubmit={handlePurchase} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                {t.recordPurchase}
              </h3>
              <span className="font-mono-num text-xs font-bold text-teal-700 dark:text-teal-400">
                {t.grandTotal}: {formatNaira(landedPurchaseTotal)}
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <label htmlFor="pur-sup" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  {t.supplierLabel}
                </label>
                <select
                  id="pur-sup"
                  value={supplierId}
                  onChange={(e) => setSupplierId(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                >
                  {workspace.suppliers.map((s) => (
                    <option key={s.id} value={s.id}>{s.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="pur-prod" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Product
                </label>
                <select
                  id="pur-prod"
                  value={productId}
                  onChange={(e) => setProductId(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                >
                  {workspace.products.map((p) => (
                    <option key={p.id} value={p.id}>{p.nameEn} ({p.sku})</option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="pur-qty" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Quantity
                </label>
                <input
                  id="pur-qty"
                  type="number"
                  min="1"
                  value={purQty}
                  onChange={(e) => setPurQty(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono-num bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <div>
                <label htmlFor="pur-cost" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Unit Cost (₦)
                </label>
                <input
                  id="pur-cost"
                  type="number"
                  min="0"
                  value={purCost}
                  onChange={(e) => setPurCost(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono-num bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <div>
                <label htmlFor="pur-transport" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  {t.transportCost}
                </label>
                <input
                  id="pur-transport"
                  type="number"
                  min="0"
                  value={purTransport}
                  onChange={(e) => setPurTransport(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono-num bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <div>
                <label htmlFor="pur-other" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  {t.otherPurchaseCost}
                </label>
                <input
                  id="pur-other"
                  type="number"
                  min="0"
                  value={purOtherCost}
                  onChange={(e) => setPurOtherCost(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono-num bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <div>
                <label htmlFor="pur-ch" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  {t.paymentChannel}
                </label>
                <select
                  id="pur-ch"
                  value={purChannel}
                  onChange={(e) => setPurChannel(e.target.value as any)}
                  className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                >
                  <option value="cash">{t.channelCash}</option>
                  <option value="bank_transfer">{t.channelBankTransfer}</option>
                  <option value="credit">{t.channelCredit}</option>
                </select>
              </div>
              {purChannel === 'credit' && (
                <div>
                  <label htmlFor="pur-paid" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    {t.amountPaidLabel}
                  </label>
                  <input
                    id="pur-paid"
                    type="number"
                    min="0"
                    value={purAmountPaid}
                    onChange={(e) => setPurAmountPaid(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono-num bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>
              )}
            </div>
            <button
              type="submit"
              className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 dark:bg-teal-700 rounded-lg cursor-pointer"
            >
              {t.recordPurchase}
            </button>
          </form>

          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                {language === 'ha'
                  ? `Tarihin Sayen Kaya (${workspace.purchases.length})`
                  : language === 'ar'
                  ? `سجل المشتريات (${workspace.purchases.length})`
                  : `Purchase History (${workspace.purchases.length})`}
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 bg-slate-50 dark:bg-slate-800/60">
                    <th className="py-2.5 px-4">Ref</th>
                    <th className="py-2.5 px-4">Date</th>
                    <th className="py-2.5 px-4">{t.supplierLabel}</th>
                    <th className="py-2.5 px-4 text-right">Transport</th>
                    <th className="py-2.5 px-4 text-right">Total</th>
                    <th className="py-2.5 px-4 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                  {workspace.purchases.slice(0, 15).map((pur) => {
                    const sup = workspace.suppliers.find((s) => s.id === pur.supplierId);
                    return (
                      <tr key={pur.id}>
                        <td className="py-2.5 px-4 font-mono-num font-semibold text-slate-900 dark:text-white">
                          {pur.purchaseNo}
                        </td>
                        <td className="py-2.5 px-4 font-mono-num text-slate-500">
                          {pur.purchaseDate.slice(0, 10)}
                        </td>
                        <td className="py-2.5 px-4 text-slate-700 dark:text-slate-300">
                          {sup?.name || pur.supplierId}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono-num text-slate-600 dark:text-slate-400">
                          {formatNaira(pur.transportCost || 0)}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono-num font-bold text-slate-900 dark:text-white">
                          {formatNaira(pur.totalAmount)}
                        </td>
                        <td className="py-2.5 px-4 text-right capitalize font-semibold">
                          {pur.paymentChannel} · {pur.paymentStatus}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {subTab === 'count' && (
        <form onSubmit={handleCountSubmit} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
          <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
            Physical Stock Count & Adjustment
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <select
              value={countProdId}
              onChange={(e) => setCountProdId(e.target.value)}
              className="px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
            >
              {workspace.products.map((p) => (
                <option key={p.id} value={p.id}>{p.nameEn} ({p.sku})</option>
              ))}
            </select>
            <input
              type="number"
              min="0"
              required
              value={countedQty}
              onChange={(e) => setCountedQty(e.target.value)}
              placeholder="Actual Counted Qty"
              className="px-3 py-2 text-sm font-mono-num bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
            />
            <input
              required
              value={countReason}
              onChange={(e) => setCountReason(e.target.value)}
              placeholder="Variance Reason (e.g. Audit count)"
              className="px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
            />
          </div>
          <button type="submit" className="px-4 py-2 text-xs font-semibold text-white bg-teal-700 rounded-lg cursor-pointer">
            Save Stock Count
          </button>
        </form>
      )}

      {subTab === 'transfer' && (
        <form onSubmit={handleTransferSubmit} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
          <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
            Inter-Branch Stock Transfer
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <select
              value={fromBranchId}
              onChange={(e) => setFromBranchId(e.target.value)}
              className="px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
            >
              {workspace.branches.map((b) => (
                <option key={b.id} value={b.id}>From: {b.name}</option>
              ))}
            </select>
            <select
              value={toBranchId}
              onChange={(e) => setToBranchId(e.target.value)}
              className="px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
            >
              {workspace.branches.map((b) => (
                <option key={b.id} value={b.id}>To: {b.name}</option>
              ))}
            </select>
            <select
              value={trfProdId}
              onChange={(e) => setTrfProdId(e.target.value)}
              className="px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
            >
              {workspace.products.map((p) => (
                <option key={p.id} value={p.id}>{p.nameEn}</option>
              ))}
            </select>
            <input
              type="number"
              min="1"
              required
              value={trfQty}
              onChange={(e) => setTrfQty(e.target.value)}
              className="px-3 py-2 text-sm font-mono-num bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
            />
          </div>
          <button type="submit" className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 dark:bg-teal-700 rounded-lg cursor-pointer">
            Transfer Stock
          </button>
        </form>
      )}

      {subTab === 'movements' && (
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800">
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Stock Movement History ({workspace.stockMovements.length})
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 bg-slate-50 dark:bg-slate-800/60">
                  <th className="py-2.5 px-4">Date</th>
                  <th className="py-2.5 px-4">Product</th>
                  <th className="py-2.5 px-4">Type</th>
                  <th className="py-2.5 px-4 text-right">Change</th>
                  <th className="py-2.5 px-4 text-right">New Stock</th>
                  <th className="py-2.5 px-4">Ref</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                {workspace.stockMovements.slice(0, 30).map((m) => (
                  <tr key={m.id}>
                    <td className="py-2 px-4 font-mono-num text-slate-500">{m.createdAt.slice(0, 10)}</td>
                    <td className="py-2 px-4 font-medium text-slate-900 dark:text-white">
                      {workspace.products.find((p) => p.id === m.productId)?.nameEn || m.productId}
                    </td>
                    <td className="py-2 px-4">{m.movementType}</td>
                    <td className="py-2 px-4 text-right font-mono-num font-bold">{m.quantityChange}</td>
                    <td className="py-2 px-4 text-right font-mono-num">{m.newQty}</td>
                    <td className="py-2 px-4 font-mono-num text-slate-500">{m.referenceNo || '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
            {t.navInventory} ({filteredCatalog.length})
          </h3>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" aria-hidden="true" />
              <input
                type="text"
                value={invSearch}
                onChange={(e) => setInvSearch(e.target.value)}
                placeholder={t.searchProducts}
                aria-label={t.searchProducts}
                className="pl-8 pr-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              />
            </div>
            {(
              [
                { id: 'all', label: language === 'ha' ? 'Duka' : language === 'ar' ? 'الكل' : 'All' },
                { id: 'low', label: language === 'ha' ? 'Ƙarancin Kaya' : language === 'ar' ? 'مخزون منخفض' : 'Low Stock' },
                { id: 'out', label: language === 'ha' ? 'Ya Ƙare' : language === 'ar' ? 'نفد' : 'Out of Stock' },
                ...(workspace.products.some((p) => Boolean(p.expiryDate))
                  ? [{ id: 'expiring' as const, label: language === 'ha' ? 'Kusa da Ƙarewa' : language === 'ar' ? 'قارب الانتهاء' : 'Expiring Soon' }]
                  : []),
              ] satisfies Array<{ id: 'all' | 'low' | 'out' | 'expiring'; label: string }>
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setInvFilter(f.id)}
                className={`px-2.5 py-1 text-xs font-semibold rounded-lg border cursor-pointer ${
                  invFilter === f.id
                    ? 'bg-teal-700 border-teal-700 text-white'
                    : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 bg-slate-50 dark:bg-slate-800/60">
                <th className="py-2.5 px-4 font-medium">SKU</th>
                <th className="py-2.5 px-4 font-medium">Product</th>
                <th className="py-2.5 px-4 font-medium text-right">{t.costPrice}</th>
                <th className="py-2.5 px-4 font-medium text-right">{t.sellingPrice}</th>
                <th className="py-2.5 px-4 font-medium text-right">Stock Value</th>
                <th className="py-2.5 px-4 font-medium text-right">{t.stockQty}</th>
                <th className="py-2.5 px-4 font-medium text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
              {filteredCatalog.map((prod) => {
                const inv = workspace.inventory.find(
                  (i) => i.branchId === activeBranchId && i.productId === prod.id
                );
                const qty = Number(inv?.quantityOnHand ?? 0);
                const low = qty <= Number(prod.reorderLevel);
                return (
                  <tr key={prod.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="py-2.5 px-4 font-mono-num text-xs text-slate-600 dark:text-slate-400">
                      {prod.sku}
                    </td>
                    <td className="py-2.5 px-4">
                      <div className="font-medium text-slate-900 dark:text-white">
                        {language === 'ha' && prod.nameHa ? prod.nameHa : prod.nameEn}
                      </div>
                      {prod.expiryDate && (
                        <div className="text-[11px] font-mono-num text-amber-700 dark:text-amber-400">
                          Exp: {prod.expiryDate}
                        </div>
                      )}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono-num text-xs">
                      {formatNaira(prod.costPrice)}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono-num text-xs font-semibold">
                      {formatNaira(prod.sellingPrice)}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono-num text-xs">
                      {formatNaira(qty * Number(inv?.averageCost || prod.costPrice))}
                    </td>
                    <td
                      className={`py-2.5 px-4 text-right font-mono-num text-xs font-semibold ${
                        qty <= 0
                          ? 'text-red-600 dark:text-red-400'
                          : low
                          ? 'text-amber-700 dark:text-amber-400'
                          : 'text-slate-900 dark:text-white'
                      }`}
                    >
                      {qty} {prod.unit} {qty <= 0 ? '· Out' : low ? '· Low' : ''}
                    </td>
                    <td className="py-2.5 px-4 text-right">
                      <button
                        type="button"
                        aria-label={`${t.editProduct} ${prod.nameEn}`}
                        onClick={() => openEditProduct(prod)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        <Pencil className="w-3 h-3" aria-hidden="true" />
                        <span>{t.editProduct}</span>
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {editingProd && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={t.editProduct}
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
        >
          <form
            onSubmit={handleSaveEditProduct}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl w-full max-w-md p-5 space-y-3"
          >
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
              {t.editProduct}: {editingProd.nameEn}
            </h3>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  {t.costPrice}
                </label>
                <input
                  type="number"
                  required
                  min="0"
                  value={editCost}
                  onChange={(e) => setEditCost(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono-num bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  {t.sellingPrice}
                </label>
                <input
                  type="number"
                  required
                  min="0"
                  value={editSell}
                  onChange={(e) => setEditSell(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono-num bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  {t.wholesalePrice}
                </label>
                <input
                  type="number"
                  min="0"
                  value={editWholesale}
                  onChange={(e) => setEditWholesale(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono-num bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Minimum Stock
                </label>
                <input
                  type="number"
                  min="0"
                  value={editReorder}
                  onChange={(e) => setEditReorder(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono-num bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <div>
                <label className="flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 mb-1 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editHasExpiry}
                    onChange={(e) => {
                      const checked = e.target.checked;
                      setEditHasExpiry(checked);
                      if (!checked) setEditExpiry('');
                    }}
                  />
                  <span>
                    {language === 'ha'
                      ? 'Expiry Date (Na zaɓi)'
                      : language === 'ar'
                      ? 'تاريخ الانتهاء (اختياري)'
                      : 'Expiry Date (Optional)'}
                  </span>
                </label>
                {editHasExpiry ? (
                  <input
                    type="date"
                    value={editExpiry}
                    onChange={(e) => setEditExpiry(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono-num bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                ) : (
                  <div className="px-3 py-2 text-xs text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-800/60 border border-dashed border-slate-200 dark:border-slate-700 rounded-lg">
                    {language === 'ha'
                      ? 'Ba shi da expiry'
                      : language === 'ar'
                      ? 'بدون تاريخ انتهاء'
                      : 'No expiry date'}
                  </div>
                )}
              </div>
              <label className="flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-200 mt-5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={editActive}
                  onChange={(e) => setEditActive(e.target.checked)}
                />
                <span>Active</span>
              </label>
            </div>
            <div className="flex gap-3 pt-2">
              <button
                type="submit"
                className="flex-1 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg cursor-pointer"
              >
                {t.save}
              </button>
              <button
                type="button"
                onClick={() => setEditingProd(null)}
                className="flex-1 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-lg cursor-pointer"
              >
                {t.cancel}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
