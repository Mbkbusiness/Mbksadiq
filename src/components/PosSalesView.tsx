import { useMemo, useState } from 'react';
import {
  PauseCircle,
  PlayCircle,
  Printer,
  Receipt,
  RotateCcw,
  Search,
  Share2,
  Trash2,
} from 'lucide-react';
import { formatNaira, TRANSLATIONS, type AppLanguage } from '../lib/i18n';
import { evaluateBankChargeRules } from '../lib/bankCharges';
import { roundMoney } from '../lib/accounting';
import type { SaleRecord, WorkspacePayload } from '../types/erp';

interface PosSalesViewProps {
  workspace: WorkspacePayload;
  activeBranchId: string;
  language: AppLanguage;
  isOnline: boolean;
  onCompleteSale: (payload: {
    branchId: string;
    customerId: string | null;
    saleType: 'retail' | 'wholesale' | 'credit';
    paymentChannel: 'cash' | 'bank_transfer' | 'pos' | 'credit' | 'split';
    discountAmount: number;
    amountPaid: number;
    splitDetails?: {
      cashAmount: number;
      electronicChannel: 'pos' | 'bank_transfer';
      electronicAmount: number;
    };
    items: Array<{ productId: string; quantity: number; unitPrice: number }>;
  }) => Promise<{ invoiceNo: string; totalAmount: number; queuedOffline?: boolean }>;
  onProcessRefund: (payload: {
    branchId: string;
    saleId: string;
    refundAmount: number;
    paymentChannel: 'cash' | 'bank_transfer' | 'pos';
    stockCondition: 'good' | 'damaged';
    reason: string;
  }) => Promise<void>;
}

interface CartLine {
  productId: string;
  sku: string;
  name: string;
  unitPrice: number;
  taxRate: number;
  quantity: number;
}

interface HeldCart {
  id: string;
  label: string;
  items: CartLine[];
  customerId: string;
  createdAt: string;
}

export function PosSalesView({
  workspace,
  activeBranchId,
  language,
  isOnline,
  onCompleteSale,
  onProcessRefund,
}: PosSalesViewProps) {
  const t = TRANSLATIONS[language];
  const [search, setSearch] = useState('');
  const [selectedCat, setSelectedCat] = useState<string>('all');
  const [priceTier, setPriceTier] = useState<'retail' | 'wholesale'>('retail');
  const [cart, setCart] = useState<CartLine[]>([]);
  const [heldCarts, setHeldCarts] = useState<HeldCart[]>([]);
  const [customerId, setCustomerId] = useState<string>('');
  const [paymentChannel, setPaymentChannel] = useState<
    'cash' | 'bank_transfer' | 'pos' | 'credit' | 'split'
  >('cash');
  const [splitCash, setSplitCash] = useState('');
  const [splitElecChannel, setSplitElecChannel] = useState<'pos' | 'bank_transfer'>('pos');
  const [splitElectronic, setSplitElectronic] = useState('');
  const [discount, setDiscount] = useState('0');
  const [partialPaid, setPartialPaid] = useState('0');
  const [cashTendered, setCashTendered] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [shareNote, setShareNote] = useState<string | null>(null);

  const [refundSaleId, setRefundSaleId] = useState<string | null>(null);
  const [refundCondition, setRefundCondition] = useState<'good' | 'damaged'>('good');
  const [refundReason, setRefundReason] = useState('');

  const [receipt, setReceipt] = useState<{
    invoiceNo: string;
    items: Array<{ productId: string; name: string; quantity: number; unitPrice: number }>;
    subtotal: number;
    vat: number;
    discount: number;
    total: number;
    paid: number;
    change: number;
    channel: string;
    splitSummary?: string;
    queuedOffline?: boolean;
    date: string;
  } | null>(null);

  const inventoryMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const inv of workspace.inventory) {
      if (inv.branchId === activeBranchId) {
        map.set(inv.productId, Number(inv.quantityOnHand));
      }
    }
    return map;
  }, [workspace.inventory, activeBranchId]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return workspace.products.filter((p) => {
      if (!p.isActive) return false;
      if (selectedCat !== 'all' && p.categoryId !== selectedCat) return false;
      if (!q) return true;
      return (
        p.nameEn.toLowerCase().includes(q) ||
        (p.nameHa || '').toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        (p.barcode || '').toLowerCase().includes(q)
      );
    });
  }, [workspace.products, search, selectedCat]);

  const addToCart = (productId: string) => {
    const prod = workspace.products.find((p) => p.id === productId);
    if (!prod) return;
    const defaultVat = workspace.settings?.taxEnabled ? Number(workspace.settings.vatRate) : 0;
    const prodVat = Number(prod.taxRate) > 0 ? Number(prod.taxRate) : defaultVat;
    const name = language === 'ha' && prod.nameHa ? prod.nameHa : prod.nameEn;
    const activePrice =
      priceTier === 'wholesale' && prod.wholesalePrice
        ? Number(prod.wholesalePrice)
        : Number(prod.sellingPrice);

    setCart((prev) => {
      const existing = prev.find((l) => l.productId === productId);
      if (existing) {
        return prev.map((l) =>
          l.productId === productId ? { ...l, quantity: l.quantity + 1 } : l
        );
      }
      return [
        ...prev,
        {
          productId: prod.id,
          sku: prod.sku,
          name,
          unitPrice: activePrice,
          taxRate: prodVat,
          quantity: 1,
        },
      ];
    });
  };

  const subtotal = roundMoney(cart.reduce((acc, l) => acc + l.unitPrice * l.quantity, 0));
  const totalVat = roundMoney(
    cart.reduce((acc, l) => acc + l.unitPrice * l.quantity * (l.taxRate / 100), 0)
  );
  const discountVal = Math.min(subtotal, Math.max(0, roundMoney(Number(discount) || 0)));
  const grandTotal = roundMoney(subtotal - discountVal + totalVat);
  const tenderedVal = Number(cashTendered) || 0;
  const changeAmount =
    paymentChannel === 'cash' && tenderedVal > grandTotal ? roundMoney(tenderedVal - grandTotal) : 0;

  const splitCashVal = Math.max(0, roundMoney(Number(splitCash) || 0));
  const splitElecVal = Math.max(0, roundMoney(Number(splitElectronic) || 0));
  const splitPaidTotal = roundMoney(splitCashVal + splitElecVal);

  const estimatedCharges = useMemo(() => {
    const ch = paymentChannel === 'split' ? splitElecChannel : paymentChannel;
    const base = paymentChannel === 'split' ? splitElecVal : grandTotal;
    if ((ch !== 'bank_transfer' && ch !== 'pos') || base <= 0) return 0;
    const computed = evaluateBankChargeRules({
      rules: workspace.bankChargeRules,
      branchId: activeBranchId,
      referenceNo: 'PREVIEW',
      paymentChannel: ch,
      direction: 'inflow',
      amount: base,
      transactionDate: new Date().toISOString().slice(0, 10),
      autoDeductEnabled: workspace.settings?.autoDeductBankCharges ?? true,
      defaultVatRate: Number(workspace.settings?.vatRate ?? 7.5),
    });
    return roundMoney(computed.reduce((sum, c) => sum + c.totalCharge, 0));
  }, [
    paymentChannel,
    splitElecChannel,
    splitElecVal,
    grandTotal,
    workspace.bankChargeRules,
    activeBranchId,
    workspace.settings,
  ]);

  const handleHoldCart = () => {
    if (cart.length === 0) return;
    setHeldCarts((prev) => [
      {
        id: `HOLD-${Date.now().toString(36).toUpperCase()}`,
        label: `${cart.length} item(s) · ${formatNaira(grandTotal)}`,
        items: [...cart],
        customerId,
        createdAt: new Date().toLocaleTimeString(),
      },
      ...prev,
    ]);
    setCart([]);
    setDiscount('0');
  };

  const handleResumeCart = (held: HeldCart) => {
    setCart(held.items);
    setCustomerId(held.customerId);
    setHeldCarts((prev) => prev.filter((h) => h.id !== held.id));
  };

  const handleCheckout = async () => {
    setError(null);
    setInfoMsg(null);
    if (cart.length === 0) return;

    const paid =
      paymentChannel === 'credit'
        ? Math.min(grandTotal, Math.max(0, roundMoney(Number(partialPaid) || 0)))
        : paymentChannel === 'split'
        ? Math.min(grandTotal, splitPaidTotal)
        : grandTotal;

    if (paymentChannel === 'split' && splitPaidTotal <= 0) {
      setError(
        language === 'ha'
          ? 'Shigar da adadin kuɗin hannu ko POS/Banki don haɗin biya.'
          : language === 'ar'
          ? 'يرجى إدخال مبالغ الدفع المقسّم.'
          : 'Enter cash and electronic amounts for split payment.'
      );
      return;
    }

    if ((paymentChannel === 'credit' || paid < grandTotal) && !customerId) {
      setError(
        language === 'ha'
          ? 'Zaɓi abokin ciniki kafin yin cinikin bashi ko biyan rabi.'
          : language === 'ar'
          ? 'يرجى اختيار العميل للبيع الآجل أو الجزئي.'
          : 'Please select a customer for credit or partial-payment sales.'
      );
      return;
    }

    setSubmitting(true);
    try {
      const res = await onCompleteSale({
        branchId: activeBranchId,
        customerId: customerId || null,
        saleType: paymentChannel === 'credit' ? 'credit' : priceTier,
        paymentChannel,
        discountAmount: discountVal,
        amountPaid: paid,
        splitDetails:
          paymentChannel === 'split'
            ? {
                cashAmount: splitCashVal,
                electronicChannel: splitElecChannel,
                electronicAmount: splitElecVal,
              }
            : undefined,
        items: cart.map((c) => ({
          productId: c.productId,
          quantity: c.quantity,
          unitPrice: c.unitPrice,
        })),
      });

      setReceipt({
        invoiceNo: res.invoiceNo,
        items: [...cart],
        subtotal,
        vat: totalVat,
        discount: discountVal,
        total: grandTotal,
        paid,
        change:
          paymentChannel === 'split' && splitPaidTotal > grandTotal
            ? roundMoney(splitPaidTotal - grandTotal)
            : changeAmount,
        channel: paymentChannel,
        splitSummary:
          paymentChannel === 'split'
            ? `Cash: ${formatNaira(splitCashVal)} + ${
                splitElecChannel === 'pos' ? 'POS' : 'Bank'
              }: ${formatNaira(splitElecVal)}`
            : undefined,
        queuedOffline: res.queuedOffline,
        date: new Date().toLocaleString(),
      });
      setShareNote(null);
      setCart([]);
      setDiscount('0');
      setPartialPaid('0');
      setCashTendered('');
      setSplitCash('');
      setSplitElectronic('');
    } catch (err: any) {
      setError(err?.message || 'Sale failed');
    } finally {
      setSubmitting(false);
    }
  };

  const openHistoricReceipt = (sale: SaleRecord) => {
    setShareNote(null);
    setReceipt({
      invoiceNo: sale.invoiceNo,
      items:
        sale.items && sale.items.length > 0
          ? sale.items
          : [
              {
                productId: sale.id,
                name: `${t.receiptTitle} (${sale.saleType})`,
                quantity: 1,
                unitPrice: Number(sale.subtotal || sale.totalAmount),
              },
            ],
      subtotal: Number(sale.subtotal || sale.totalAmount),
      vat: Number(sale.taxAmount || 0),
      discount: Number(sale.discountAmount || 0),
      total: Number(sale.totalAmount || 0),
      paid: Number(sale.amountPaid || 0),
      change: 0,
      channel: sale.paymentChannel,
      date: sale.saleDate.slice(0, 16).replace('T', ' '),
    });
  };

  const handleShareReceipt = async () => {
    if (!receipt) return;
    const linesText = receipt.items
      .map((i) => `${i.name} x${i.quantity} = ${formatNaira(i.unitPrice * i.quantity)}`)
      .join('\n');
    const summaryText = [
      workspace.settings?.receiptHeader || t.appName,
      `${receipt.invoiceNo} · ${receipt.date}`,
      linesText,
      `${t.grandTotal}: ${formatNaira(receipt.total)}`,
      `${t.amountPaidLabel}: ${formatNaira(receipt.paid)}`,
      workspace.settings?.receiptFooter || '',
    ]
      .filter(Boolean)
      .join('\n');

    try {
      if (typeof navigator !== 'undefined' && navigator.share) {
        await navigator.share({ title: receipt.invoiceNo, text: summaryText });
        setShareNote(language === 'ha' ? 'An aika rasiti.' : 'Receipt shared.');
        return;
      }
      if (typeof navigator !== 'undefined' && navigator.clipboard) {
        await navigator.clipboard.writeText(summaryText);
        setShareNote(
          language === 'ha'
            ? 'An kwafi rasiti zuwa clipboard!'
            : language === 'ar'
            ? 'تم نسخ الإيصال!'
            : 'Receipt copied to clipboard!'
        );
      }
    } catch {
      setShareNote(
        language === 'ha' ? 'Ba a kammala aikawa ba.' : 'Unable to share receipt on this device.'
      );
    }
  };

  const handleRefundSubmit = async () => {
    if (!refundSaleId) return;
    const sale = workspace.sales.find((s) => s.id === refundSaleId);
    if (!sale || sale.paymentStatus === 'refunded') {
      setError(
        language === 'ha'
          ? 'An riga an mayar da wannan cinikin.'
          : 'This sale has already been refunded.'
      );
      return;
    }
    setError(null);
    try {
      await onProcessRefund({
        branchId: sale.branchId || activeBranchId,
        saleId: sale.id,
        refundAmount: Number(sale.amountPaid || sale.totalAmount),
        paymentChannel:
          sale.paymentChannel === 'pos' || sale.paymentChannel === 'bank_transfer'
            ? sale.paymentChannel
            : 'cash',
        stockCondition: refundCondition,
        reason: refundReason || 'Customer Return',
      });
      setRefundSaleId(null);
      setRefundReason('');
      setInfoMsg(
        language === 'ha'
          ? `An mayar da cinikin ${sale.invoiceNo} cikin nasara.`
          : `Refund processed for ${sale.invoiceNo}.`
      );
    } catch (e: any) {
      setError(e?.message || 'Refund failed');
    }
  };

  return (
    <div className="space-y-6">
      {infoMsg && (
        <div className="p-3 text-xs font-medium text-emerald-800 dark:text-emerald-200 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 rounded-lg">
          {infoMsg}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-7 erp-card rounded-2xl p-5 flex flex-col gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" aria-hidden="true" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && search.trim()) {
                    const exactBarcode = workspace.products.find(
                      (p) =>
                        p.barcode === search.trim() ||
                        p.sku.toLowerCase() === search.trim().toLowerCase()
                    );
                    if (exactBarcode) {
                      addToCart(exactBarcode.id);
                      setSearch('');
                    }
                  }
                }}
                placeholder={t.searchProducts}
                aria-label={t.searchProducts}
                className="w-full pl-9 pr-4 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
              />
            </div>

            <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
              <button
                type="button"
                onClick={() => setPriceTier('retail')}
                className={`px-3 py-1 text-xs font-semibold rounded cursor-pointer ${
                  priceTier === 'retail'
                    ? 'bg-emerald-700 text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                Retail
              </button>
              <button
                type="button"
                onClick={() => setPriceTier('wholesale')}
                className={`px-3 py-1 text-xs font-semibold rounded cursor-pointer ${
                  priceTier === 'wholesale'
                    ? 'bg-emerald-700 text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                Wholesale
              </button>
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setSelectedCat('all')}
              className={`px-3 py-1 text-xs font-semibold rounded-lg border cursor-pointer ${
                selectedCat === 'all'
                  ? 'bg-emerald-700 border-emerald-700 text-white'
                  : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
              }`}
            >
              All
            </button>
            {workspace.categories.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setSelectedCat(c.id)}
                className={`px-3 py-1 text-xs font-semibold rounded-lg border cursor-pointer ${
                  selectedCat === c.id
                    ? 'bg-emerald-700 border-emerald-700 text-white'
                    : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                }`}
              >
                {language === 'ha' ? c.nameHa : c.nameEn}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-[500px] overflow-y-auto">
            {filteredProducts.map((prod) => {
              const qty = inventoryMap.get(prod.id) ?? 0;
              const name = language === 'ha' && prod.nameHa ? prod.nameHa : prod.nameEn;
              const displayPrice =
                priceTier === 'wholesale' && prod.wholesalePrice
                  ? prod.wholesalePrice
                  : prod.sellingPrice;
              return (
                <div
                  key={prod.id}
                  className="p-3.5 border border-slate-200 dark:border-slate-800 rounded-lg flex items-center justify-between gap-3 hover:border-emerald-600 transition-colors"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                      {name}
                    </div>
                    <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 font-mono-num">
                      {prod.sku} · {qty} {prod.unit}
                    </div>
                    <div className="mt-1 font-mono-num text-sm font-bold text-emerald-700 dark:text-emerald-400">
                      {formatNaira(displayPrice)}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => addToCart(prod.id)}
                    className="px-3 py-1.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 hover:bg-emerald-700 dark:hover:bg-emerald-600 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {t.addToCart}
                  </button>
                </div>
              );
            })}
          </div>
        </section>

        <section className="lg:col-span-5 erp-card rounded-2xl p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                {t.posCart}
              </h2>
              {cart.length > 0 && (
                <button
                  type="button"
                  onClick={handleHoldCart}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-amber-800 dark:text-amber-200 bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 rounded-lg cursor-pointer"
                >
                  <PauseCircle className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{t.holdSale}</span>
                </button>
              )}
            </div>

            {heldCarts.length > 0 && (
              <div className="mt-3 space-y-1.5">
                {heldCarts.map((h) => (
                  <div
                    key={h.id}
                    className="flex items-center justify-between px-3 py-2 text-xs bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 rounded-lg"
                  >
                    <span className="font-mono-num font-semibold text-amber-900 dark:text-amber-200">
                      {h.label} · {h.createdAt}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleResumeCart(h)}
                      className="inline-flex items-center gap-1 font-semibold text-emerald-700 dark:text-emerald-300 cursor-pointer"
                    >
                      <PlayCircle className="w-3.5 h-3.5" />
                      <span>{t.resumeSale}</span>
                    </button>
                  </div>
                ))}
              </div>
            )}

            {cart.length === 0 ? (
              <div className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">
                {t.emptyCart}
              </div>
            ) : (
              <div className="mt-4 divide-y divide-slate-100 dark:divide-slate-800 max-h-56 overflow-y-auto">
                {cart.map((line) => (
                  <div key={line.productId} className="py-2.5 flex items-center justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-medium text-slate-900 dark:text-white truncate">
                        {line.name}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 font-mono-num">
                        {formatNaira(line.unitPrice)} × {line.quantity}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        aria-label={`Decrease ${line.name}`}
                        onClick={() =>
                          setCart((prev) =>
                            prev
                              .map((l) =>
                                l.productId === line.productId
                                  ? { ...l, quantity: l.quantity - 1 }
                                  : l
                              )
                              .filter((l) => l.quantity > 0)
                          )
                        }
                        className="w-7 h-7 text-xs font-bold border border-slate-200 dark:border-slate-700 rounded hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        -
                      </button>
                      <span className="w-7 text-center font-mono-num text-xs font-semibold">
                        {line.quantity}
                      </span>
                      <button
                        type="button"
                        aria-label={`Increase ${line.name}`}
                        onClick={() =>
                          setCart((prev) =>
                            prev.map((l) =>
                              l.productId === line.productId
                                ? { ...l, quantity: l.quantity + 1 }
                                : l
                            )
                          )
                        }
                        className="w-7 h-7 text-xs font-bold border border-slate-200 dark:border-slate-700 rounded hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        +
                      </button>
                      <button
                        type="button"
                        aria-label={`Remove ${line.name}`}
                        onClick={() =>
                          setCart((prev) => prev.filter((l) => l.productId !== line.productId))
                        }
                        className="p-1.5 text-slate-400 hover:text-red-600 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="mt-4 pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
              <div>
                <label htmlFor="pos-customer" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  {t.customerLabel}
                </label>
                <select
                  id="pos-customer"
                  value={customerId}
                  onChange={(e) => setCustomerId(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                >
                  <option value="">{t.walkInCustomer}</option>
                  {workspace.customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.fullName} ({c.customerCode})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="pos-channel" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  {t.paymentChannel}
                </label>
                <select
                  id="pos-channel"
                  value={paymentChannel}
                  onChange={(e) => setPaymentChannel(e.target.value as any)}
                  className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                >
                  <option value="cash">{t.channelCash}</option>
                  <option value="pos">{t.channelPos}</option>
                  <option value="bank_transfer">{t.channelBankTransfer}</option>
                  <option value="split">{t.channelSplit}</option>
                  <option value="credit">{t.channelCredit}</option>
                </select>
              </div>

              {paymentChannel === 'split' && (
                <div className="p-3 bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-lg space-y-2.5">
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label htmlFor="pos-split-cash" className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1">
                        {t.channelCash} (₦)
                      </label>
                      <input
                        id="pos-split-cash"
                        type="number"
                        min="0"
                        value={splitCash}
                        onChange={(e) => setSplitCash(e.target.value)}
                        placeholder="0"
                        className="w-full px-2.5 py-1.5 text-sm font-mono-num bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg"
                      />
                    </div>
                    <div>
                      <label htmlFor="pos-split-elec-amt" className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1">
                        POS / Transfer (₦)
                      </label>
                      <input
                        id="pos-split-elec-amt"
                        type="number"
                        min="0"
                        value={splitElectronic}
                        onChange={(e) => setSplitElectronic(e.target.value)}
                        placeholder={String(Math.max(0, roundMoney(grandTotal - splitCashVal)))}
                        className="w-full px-2.5 py-1.5 text-sm font-mono-num bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg"
                      />
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <select
                      aria-label="Electronic split channel"
                      value={splitElecChannel}
                      onChange={(e) => setSplitElecChannel(e.target.value as 'pos' | 'bank_transfer')}
                      className="px-2.5 py-1 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded"
                    >
                      <option value="pos">{t.channelPos}</option>
                      <option value="bank_transfer">{t.channelBankTransfer}</option>
                    </select>
                    <span className="font-mono-num font-semibold text-slate-700 dark:text-slate-200">
                      {formatNaira(splitPaidTotal)} / {formatNaira(grandTotal)}
                    </span>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="pos-discount" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    {t.discountLabel}
                  </label>
                  <input
                    id="pos-discount"
                    type="number"
                    min="0"
                    value={discount}
                    onChange={(e) => setDiscount(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono-num bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>
                {paymentChannel === 'credit' ? (
                  <div>
                    <label htmlFor="pos-partial" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                      {t.amountPaidLabel}
                    </label>
                    <input
                      id="pos-partial"
                      type="number"
                      min="0"
                      value={partialPaid}
                      onChange={(e) => setPartialPaid(e.target.value)}
                      className="w-full px-3 py-2 text-sm font-mono-num bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                    />
                  </div>
                ) : (
                  paymentChannel === 'cash' && (
                    <div>
                      <label htmlFor="pos-tendered" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                        {language === 'ha' ? 'Kuɗin da Aka Bada (₦)' : language === 'ar' ? 'النقد المستلم (₦)' : 'Cash Given (₦)'}
                      </label>
                      <input
                        id="pos-tendered"
                        type="number"
                        min="0"
                        value={cashTendered}
                        onChange={(e) => setCashTendered(e.target.value)}
                        placeholder={String(grandTotal)}
                        className="w-full px-3 py-2 text-sm font-mono-num bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                      />
                    </div>
                  )
                )}
              </div>
            </div>
          </div>

          <div className="mt-5 pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2 text-sm">
            <div className="flex justify-between text-slate-600 dark:text-slate-400">
              <span>{t.subtotal}</span>
              <span className="font-mono-num">{formatNaira(subtotal)}</span>
            </div>
            <div className="flex justify-between text-slate-600 dark:text-slate-400">
              <span>{t.vatLabel}</span>
              <span className="font-mono-num">{formatNaira(totalVat)}</span>
            </div>
            {estimatedCharges > 0 && (
              <div className="flex justify-between text-amber-700 dark:text-amber-400 text-xs">
                <span>{t.estimatedCharges}</span>
                <span className="font-mono-num">{formatNaira(estimatedCharges)}</span>
              </div>
            )}
            {changeAmount > 0 && (
              <div className="flex justify-between text-emerald-700 dark:text-emerald-400 text-xs font-semibold">
                <span>Change to Customer</span>
                <span className="font-mono-num">{formatNaira(changeAmount)}</span>
              </div>
            )}
            <div className="flex justify-between text-base font-bold text-slate-900 dark:text-white pt-2 border-t border-slate-200 dark:border-slate-800">
              <span>{t.grandTotal}</span>
              <span className="font-mono-num">{formatNaira(grandTotal)}</span>
            </div>

            {error && (
              <div role="alert" className="p-2.5 text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 rounded-lg">
                {error}
              </div>
            )}

            <button
              type="button"
              onClick={handleCheckout}
              disabled={submitting || cart.length === 0}
              className="mt-3 w-full py-2.5 px-4 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 rounded-lg transition-colors cursor-pointer"
            >
              {isOnline ? t.completeSale : t.saveOffline}
            </button>
          </div>
        </section>
      </div>

      {/* Sales History & Refunds / Returns */}
      <section className="erp-card rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
            {language === 'ha'
              ? 'Tarihin Ciniki da Mayar da Kaya (Refunds)'
              : language === 'ar'
              ? 'سجل المبيعات والمرتجعات'
              : 'Sales History & Refunds / Returns'}
          </h3>
          <span className="font-mono-num text-xs text-slate-500">{workspace.sales.length}</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 bg-slate-50 dark:bg-slate-800/60">
                <th className="py-2.5 px-4">Invoice</th>
                <th className="py-2.5 px-4">Date</th>
                <th className="py-2.5 px-4">Channel</th>
                <th className="py-2.5 px-4 text-right">Total</th>
                <th className="py-2.5 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {workspace.sales.slice(0, 15).map((s) => (
                <tr key={s.id}>
                  <td className="py-2.5 px-4 font-mono-num font-semibold text-slate-900 dark:text-white">
                    {s.invoiceNo}
                  </td>
                  <td className="py-2.5 px-4 font-mono-num text-slate-500">
                    {s.saleDate.slice(0, 10)}
                  </td>
                  <td className="py-2.5 px-4 text-slate-600 dark:text-slate-300">
                    {s.paymentChannel} · {s.paymentStatus}
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono-num font-bold text-slate-900 dark:text-white">
                    {formatNaira(s.totalAmount)}
                  </td>
                  <td className="py-2.5 px-4 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openHistoricReceipt(s)}
                        aria-label={`${t.viewReceipt} ${s.invoiceNo}`}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        <Receipt className="w-3 h-3" aria-hidden="true" />
                        <span>{t.viewReceipt}</span>
                      </button>
                      <button
                        type="button"
                        disabled={s.paymentStatus === 'refunded'}
                        onClick={() => setRefundSaleId(s.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-red-700 dark:text-red-300 border border-red-200 dark:border-red-800 rounded hover:bg-red-50 dark:hover:bg-red-950/40 disabled:opacity-40 cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3" aria-hidden="true" />
                        <span>
                          {s.paymentStatus === 'refunded'
                            ? language === 'ha'
                              ? 'An Mayar'
                              : language === 'ar'
                              ? 'تم الاسترجاع'
                              : 'Refunded'
                            : language === 'ha'
                            ? 'Mayar'
                            : language === 'ar'
                            ? 'استرجاع'
                            : 'Refund'}
                        </span>
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {refundSaleId && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
        >
          <div className="erp-card rounded-2xl w-full max-w-md p-5 space-y-4">
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
              {language === 'ha'
                ? 'Mayar da Ciniki da Dawo da Kaya'
                : language === 'ar'
                ? 'معالجة المرتجع وإعادة المخزون'
                : 'Process Refund & Stock Return'}
            </h3>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                {language === 'ha' ? 'Yanayin Kayan da Aka Dawo' : 'Returned Stock Condition'}
              </label>
              <select
                value={refundCondition}
                onChange={(e) => setRefundCondition(e.target.value as 'good' | 'damaged')}
                className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              >
                <option value="good">
                  {language === 'ha' ? 'Lafiya (A mayar Sito)' : 'Good Condition (Restore to Inventory)'}
                </option>
                <option value="damaged">
                  {language === 'ha' ? 'Lalace (Damaged Stock)' : 'Damaged (Move to Damaged Stock)'}
                </option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                {language === 'ha' ? 'Dalili' : 'Reason'}
              </label>
              <input
                value={refundReason}
                onChange={(e) => setRefundReason(e.target.value)}
                placeholder="Customer return / wrong item"
                className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              />
            </div>
            <div className="flex gap-3">
              <button
                type="button"
                onClick={handleRefundSubmit}
                className="flex-1 py-2 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-lg cursor-pointer"
              >
                {language === 'ha' ? 'Tabbatar da Mayarwa' : 'Confirm Refund'}
              </button>
              <button
                type="button"
                onClick={() => setRefundSaleId(null)}
                className="flex-1 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-lg cursor-pointer"
              >
                {t.cancel}
              </button>
            </div>
          </div>
        </div>
      )}

      {receipt && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={t.receiptTitle}
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
        >
          <div
            className={`erp-card rounded-2xl w-full p-6 space-y-4 ${
              workspace.settings?.receiptPaperSize === '58mm'
                ? 'max-w-xs'
                : workspace.settings?.receiptPaperSize === 'A4'
                ? 'max-w-xl'
                : 'max-w-md'
            }`}
          >
            <div className="text-center border-b border-slate-200 dark:border-slate-800 pb-3">
              <div className="font-display text-lg font-bold text-slate-900 dark:text-white">
                {workspace.settings?.receiptHeader || t.appName}
              </div>
              <div className="text-xs text-slate-500 mt-1">
                {receipt.invoiceNo} · {receipt.date} · {workspace.settings?.receiptPaperSize || '80mm'}
              </div>
              {receipt.splitSummary && (
                <div className="mt-1 text-xs font-mono-num font-semibold text-emerald-700 dark:text-emerald-400">
                  {receipt.splitSummary}
                </div>
              )}
              {receipt.queuedOffline && (
                <div className="mt-1 text-xs font-semibold text-amber-700">
                  {t.offlineStatus}
                </div>
              )}
            </div>

            <div className="space-y-1.5 text-xs">
              {receipt.items.map((item, idx) => (
                <div key={`${item.productId}-${idx}`} className="flex justify-between">
                  <span>
                    {item.name} × {item.quantity}
                  </span>
                  <span className="font-mono-num">
                    {formatNaira(item.unitPrice * item.quantity)}
                  </span>
                </div>
              ))}
            </div>

            <div className="border-t border-slate-200 dark:border-slate-800 pt-3 space-y-1 text-xs">
              <div className="flex justify-between text-slate-600 dark:text-slate-400">
                <span>{t.subtotal}</span>
                <span className="font-mono-num">{formatNaira(receipt.subtotal)}</span>
              </div>
              <div className="flex justify-between text-slate-600 dark:text-slate-400">
                <span>{t.vatLabel}</span>
                <span className="font-mono-num">{formatNaira(receipt.vat)}</span>
              </div>
              {receipt.discount > 0 && (
                <div className="flex justify-between text-slate-600 dark:text-slate-400">
                  <span>{t.discountLabel}</span>
                  <span className="font-mono-num">-{formatNaira(receipt.discount)}</span>
                </div>
              )}
              <div className="flex justify-between text-sm font-bold text-slate-900 dark:text-white pt-1">
                <span>{t.grandTotal}</span>
                <span className="font-mono-num">{formatNaira(receipt.total)}</span>
              </div>
              <div className="flex justify-between text-slate-600 dark:text-slate-400">
                <span>{t.amountPaidLabel}</span>
                <span className="font-mono-num">{formatNaira(receipt.paid)}</span>
              </div>
              {receipt.change > 0 && (
                <div className="flex justify-between text-emerald-700 dark:text-emerald-400">
                  <span>Change</span>
                  <span className="font-mono-num">{formatNaira(receipt.change)}</span>
                </div>
              )}
            </div>

            {shareNote && (
              <div className="text-center text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                {shareNote}
              </div>
            )}

            <div className="text-center text-xs text-slate-500 pt-2 border-t border-slate-200 dark:border-slate-800">
              {workspace.settings?.receiptFooter}
            </div>

            <div className="flex flex-wrap gap-2 no-print">
              <button
                type="button"
                onClick={() => window.print()}
                className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{t.printReceipt}</span>
              </button>
              <button
                type="button"
                onClick={handleShareReceipt}
                className="inline-flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-semibold text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 rounded-lg cursor-pointer"
              >
                <Share2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{t.shareReceipt}</span>
              </button>
              <button
                type="button"
                onClick={() => setReceipt(null)}
                className="py-2 px-3 text-xs font-semibold text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-lg cursor-pointer"
              >
                {t.close}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
