import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Cloud,
  Eye,
  EyeOff,
  RotateCcw,
  SlidersHorizontal,
} from 'lucide-react';
import { formatNaira, TRANSLATIONS, type AppLanguage } from '../lib/i18n';
import { computeDailyOverview, computeFinancialOverview } from '../lib/erpAnalytics';
import { buildWorkspaceNotifications } from '../lib/notifications';
import type { WorkspacePayload } from '../types/erp';

export interface QuickTileConfig {
  key: string;
  label: string;
  icon: any;
}

interface DashboardViewProps {
  workspace: WorkspacePayload;
  activeBranchId: string;
  language: AppLanguage;
  isOnline: boolean;
  offlinePendingCount: number;
  quickTiles: QuickTileConfig[];
  onReorderQuickTile: (key: string, dir: -1 | 1) => void;
  onDragReorderQuickTiles: (fromKey: string, toKey: string) => void;
  onNavigate: (tab: string) => void;
}

const KPI_ORDER_KEY = 'mbksadiq_kpi_order_v1';
const HIDDEN_KPIS_KEY = 'mbksadiq_hidden_kpis_v1';

const DEFAULT_KPI_KEYS = [
  'available',
  'netProfit',
  'capital',
  'stockCost',
  'cash',
  'bank',
  'pos',
  'savings',
  'investmentAccount',
  'inventoryInv',
  'expectedSell',
  'expectedProfit',
  'fixedAssetsBook',
  'receivables',
  'payables',
  'payrollLiabilities',
  'loansPayable',
  'expenses',
  'bankCharges',
  'grossProfit',
];

const HERO_KPI_IDS = new Set(['available', 'netProfit', 'capital', 'stockCost']);

export function DashboardView({
  workspace,
  activeBranchId,
  language,
  isOnline,
  offlinePendingCount,
  quickTiles,
  onReorderQuickTile,
  onDragReorderQuickTiles,
  onNavigate,
}: DashboardViewProps) {
  const t = TRANSLATIONS[language];
  const [customizeMode, setCustomizeMode] = useState(false);
  const [reportDate, setReportDate] = useState(new Date().toISOString().slice(0, 10));
  const [draggedCardId, setDraggedCardId] = useState<string | null>(null);
  const [draggedTileKey, setDraggedTileKey] = useState<string | null>(null);

  const [kpiOrder, setKpiOrder] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem(KPI_ORDER_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          const missing = DEFAULT_KPI_KEYS.filter((k) => !parsed.includes(k));
          return [...parsed, ...missing];
        }
      }
    } catch {
      // ignore
    }
    return DEFAULT_KPI_KEYS;
  });

  const [hiddenKpis, setHiddenKpis] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem(HIDDEN_KPIS_KEY);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const saveKpiOrder = (next: string[]) => {
    setKpiOrder(next);
    try {
      localStorage.setItem(KPI_ORDER_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const toggleHideKpi = (id: string) => {
    const next = hiddenKpis.includes(id)
      ? hiddenKpis.filter((x) => x !== id)
      : [...hiddenKpis, id];
    setHiddenKpis(next);
    try {
      localStorage.setItem(HIDDEN_KPIS_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const resetCustomization = () => {
    saveKpiOrder(DEFAULT_KPI_KEYS);
    setHiddenKpis([]);
    try {
      localStorage.removeItem(HIDDEN_KPIS_KEY);
    } catch {
      // ignore
    }
  };

  const moveKpi = (id: string, dir: -1 | 1) => {
    const idx = kpiOrder.indexOf(id);
    const target = idx + dir;
    if (idx < 0 || target < 0 || target >= kpiOrder.length) return;
    const copy = [...kpiOrder];
    const [removed] = copy.splice(idx, 1);
    copy.splice(target, 0, removed);
    saveKpiOrder(copy);
  };

  const dropKpiOn = (targetId: string) => {
    if (!draggedCardId || draggedCardId === targetId) return;
    const copy = [...kpiOrder];
    const fromIdx = copy.indexOf(draggedCardId);
    const toIdx = copy.indexOf(targetId);
    if (fromIdx < 0 || toIdx < 0) return;
    const [removed] = copy.splice(fromIdx, 1);
    copy.splice(toIdx, 0, removed);
    saveKpiOrder(copy);
    setDraggedCardId(null);
  };

  const overview = useMemo(
    () => computeFinancialOverview(workspace, activeBranchId),
    [workspace, activeBranchId]
  );
  const daily = useMemo(
    () => computeDailyOverview(workspace, reportDate),
    [workspace, reportDate]
  );
  const alerts = useMemo(
    () => buildWorkspaceNotifications(workspace, language, offlinePendingCount),
    [workspace, language, offlinePendingCount]
  );

  // Real data asset allocation mix for the visual stacked treasury bar
  const allocationSegments = useMemo(() => {
    const segments = [
      {
        key: 'cash',
        label: t.kpiCashHand,
        amount: Math.max(0, overview.totalCash),
        color: 'bg-emerald-600',
        swatch: 'bg-emerald-600',
      },
      {
        key: 'bank',
        label: t.kpiBankBalance,
        amount: Math.max(0, overview.totalBank),
        color: 'bg-teal-600',
        swatch: 'bg-teal-600',
      },
      {
        key: 'pos',
        label: t.kpiPosBalance,
        amount: Math.max(0, overview.totalPos),
        color: 'bg-amber-500',
        swatch: 'bg-amber-500',
      },
      {
        key: 'savings',
        label: t.kpiSavings,
        amount: Math.max(0, overview.totalSavings),
        color: 'bg-sky-600',
        swatch: 'bg-sky-600',
      },
      {
        key: 'investment',
        label: t.kpiInvestmentAccount,
        amount: Math.max(0, overview.totalBusinessInvestments),
        color: 'bg-indigo-600',
        swatch: 'bg-indigo-600',
      },
      {
        key: 'stock',
        label: t.kpiStockValue,
        amount: Math.max(0, overview.totalStockValue),
        color: 'bg-slate-600',
        swatch: 'bg-slate-600',
      },
    ];
    const total = segments.reduce((s, x) => s + x.amount, 0) || 1;
    return segments.map((seg) => ({
      ...seg,
      pct: (seg.amount / total) * 100,
    }));
  }, [overview, t]);

  const grossMarginPct = useMemo(() => {
    const rev = overview.grossProfit + (overview.totalExpenses - overview.totalBankCharges);
    const basis = Math.max(overview.grossProfit, rev, 1);
    return Math.max(0, Math.min(100, (overview.grossProfit / basis) * 100));
  }, [overview]);

  const netMarginPct = useMemo(() => {
    const basis = Math.max(overview.grossProfit, 1);
    return Math.max(0, Math.min(100, (overview.netProfit / basis) * 100));
  }, [overview]);

  const kpiDict: Record<string, { label: string; value: string; sub: string; primary?: boolean }> = {
    available: {
      label: t.kpiAvailableMoney,
      value: formatNaira(overview.totalAvailableMoney),
      sub: 'Cash + Bank + POS + Savings',
      primary: true,
    },
    cash: { label: t.kpiCashHand, value: formatNaira(overview.totalCash), sub: '1010 · Cash' },
    bank: { label: t.kpiBankBalance, value: formatNaira(overview.totalBank), sub: '1020 · Bank' },
    pos: { label: t.kpiPosBalance, value: formatNaira(overview.totalPos), sub: '1030 · POS' },
    savings: { label: t.kpiSavings, value: formatNaira(overview.totalSavings), sub: '1040 · Reserve' },
    investmentAccount: {
      label: t.kpiInvestmentAccount,
      value: formatNaira(overview.totalBusinessInvestments),
      sub: `1050 · Profit ${formatNaira(overview.investmentProfit)}`,
    },
    capital: {
      label: t.kpiOwnerCapital,
      value: formatNaira(overview.totalOwnerCapital),
      sub: '3010 · Equity',
      primary: true,
    },
    stockCost: {
      label: t.kpiStockValue,
      value: formatNaira(overview.totalStockValue),
      sub: '1200 · Cost Basis',
      primary: true,
    },
    inventoryInv: {
      label: t.kpiInventoryInv,
      value: formatNaira(overview.totalInventoryInvestment),
      sub: 'Stock Ledger',
    },
    expectedSell: {
      label: t.kpiExpectedSelling,
      value: formatNaira(overview.expectedSellingValue),
      sub: 'Retail Valuation',
    },
    expectedProfit: {
      label: t.kpiExpectedProfit,
      value: formatNaira(overview.expectedStockProfit),
      sub: 'Unrealized Margin',
    },
    fixedAssetsBook: {
      label: t.kpiFixedAssetsBook,
      value: formatNaira(overview.totalFixedAssetsBookValue),
      sub: `1500-1590 · Depr ${formatNaira(overview.totalAccumulatedDepreciation)}`,
    },
    receivables: { label: t.kpiReceivables, value: formatNaira(overview.totalReceivables), sub: '1100 · Customers' },
    payables: { label: t.kpiPayables, value: formatNaira(overview.totalPayables), sub: '2010 · Suppliers' },
    payrollLiabilities: {
      label: t.kpiPayrollLiabilities,
      value: formatNaira(overview.totalPayePayable + overview.totalPensionPayable),
      sub: `PAYE ${formatNaira(overview.totalPayePayable)} · Pen ${formatNaira(overview.totalPensionPayable)}`,
    },
    loansPayable: {
      label: t.kpiLoansPayable,
      value: formatNaira(overview.totalLoansPayable),
      sub: '2200 · Loans Payable',
    },
    expenses: { label: t.kpiExpenses, value: formatNaira(overview.totalExpenses), sub: 'Operating + Charges + Depr' },
    bankCharges: { label: t.kpiBankCharges, value: formatNaira(overview.totalBankCharges), sub: '5200 · Auto-Deducted' },
    grossProfit: { label: t.kpiGrossProfit, value: formatNaira(overview.grossProfit), sub: 'Net Sales − COGS' },
    netProfit: {
      label: t.kpiNetProfit,
      value: formatNaira(overview.netProfit),
      sub: 'Realized Net Profit',
      primary: true,
    },
  };

  const dailyCards = [
    { label: t.kpiTodaySales, value: formatNaira(daily.todaySales) },
    { label: t.kpiTodayPurchases, value: formatNaira(daily.todayPurchases) },
    { label: t.kpiTodayExpenses, value: formatNaira(daily.todayExpenses) },
    { label: t.kpiTodayCharges, value: formatNaira(daily.todayBankCharges) },
    { label: t.kpiTodayRefunds, value: formatNaira(daily.todayRefunds) },
    { label: t.kpiTodayProfit, value: formatNaira(daily.todayProfit) },
    { label: t.kpiTodayCashIn, value: formatNaira(daily.todayCashIn) },
    { label: t.kpiTodayCashOut, value: formatNaira(daily.todayCashOut) },
    { label: t.kpiTodayTxns, value: String(daily.todayTransactions) },
  ];

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl sm:text-[28px] font-bold tracking-tight text-slate-900 dark:text-white">
            {t.navDashboard}
          </h2>
          <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-400">
            {workspace.settings?.businessName || t.appName} · {t.currency} · {workspace.me.profile.fullName}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="date"
            aria-label="Report date"
            value={reportDate}
            onChange={(e) => setReportDate(e.target.value)}
            className="px-3 py-2 text-xs font-mono-num bg-white dark:bg-[#0f161b] border border-slate-200/90 dark:border-slate-700 rounded-xl text-slate-800 dark:text-slate-200 shadow-xs"
          />
          <button
            type="button"
            onClick={() => setCustomizeMode((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl border cursor-pointer transition-colors ${
              customizeMode
                ? 'bg-emerald-700 border-emerald-700 text-white shadow-sm'
                : 'bg-white dark:bg-[#0f161b] border-slate-200/90 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-emerald-600/40'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{customizeMode ? t.doneCustomizing : t.customizeDashboard}</span>
          </button>
          {customizeMode && (
            <button
              type="button"
              onClick={resetCustomization}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-white dark:bg-[#0f161b] border border-slate-200/90 dark:border-slate-700 text-slate-700 dark:text-slate-200 rounded-xl cursor-pointer hover:bg-slate-50"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{t.resetLayout}</span>
            </button>
          )}
        </div>
      </div>

      {/* Quick Module Launcher Grid */}
      <section className="erp-card rounded-2xl p-4 sm:p-5">
        <div className="flex items-center justify-between mb-3.5">
          <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
            {language === 'ha'
              ? 'Gajerun Hanyoyin Sassan Manhaja (Grid)'
              : language === 'ar'
              ? 'شبكة الوصول السريع للأقسام'
              : 'Quick Modules Grid'}
          </h3>
          <div className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
            <Cloud className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
            <span>{isOnline ? t.onlineStatus : t.offlineStatus}</span>
          </div>
        </div>

        <div className="grid grid-cols-4 sm:grid-cols-5 lg:grid-cols-10 gap-2.5">
          {quickTiles.map((tile) => {
            const Icon = tile.icon;
            return (
              <div
                key={tile.key}
                draggable={customizeMode}
                onDragStart={() => setDraggedTileKey(tile.key)}
                onDragOver={(e) => {
                  if (customizeMode) e.preventDefault();
                }}
                onDrop={() => {
                  if (draggedTileKey && draggedTileKey !== tile.key) {
                    onDragReorderQuickTiles(draggedTileKey, tile.key);
                  }
                  setDraggedTileKey(null);
                }}
                className="flex flex-col gap-1"
              >
                <button
                  type="button"
                  onClick={() => onNavigate(tile.key)}
                  className="group w-full flex flex-col items-center justify-center gap-2 p-2.5 rounded-xl border border-slate-200/75 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/40 hover:bg-white dark:hover:bg-slate-800 hover:border-emerald-600/50 hover:-translate-y-0.5 text-slate-800 dark:text-slate-100 cursor-pointer transition-all duration-150"
                >
                  <span className="w-8 h-8 rounded-lg bg-emerald-50 dark:bg-emerald-950/70 border border-emerald-200/60 dark:border-emerald-800/60 flex items-center justify-center transition-colors group-hover:bg-emerald-700 group-hover:text-white group-hover:border-emerald-700 text-emerald-700 dark:text-emerald-400">
                    <Icon className="w-4 h-4" aria-hidden="true" />
                  </span>
                  <span className="text-[11px] font-semibold leading-tight text-center truncate w-full">
                    {tile.label}
                  </span>
                </button>
                {customizeMode && (
                  <div className="flex justify-center gap-1">
                    <button
                      type="button"
                      aria-label={`Move ${tile.label} left`}
                      onClick={() => onReorderQuickTile(tile.key, -1)}
                      className="p-1 text-xs border border-slate-200 dark:border-slate-700 rounded cursor-pointer"
                    >
                      <ArrowLeft className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      aria-label={`Move ${tile.label} right`}
                      onClick={() => onReorderQuickTile(tile.key, 1)}
                      className="p-1 text-xs border border-slate-200 dark:border-slate-700 rounded cursor-pointer"
                    >
                      <ArrowRight className="w-3 h-3" />
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Executive Financial Overview KPIs (20 Cards, Reorderable & Hideable) */}
      <section aria-label="Financial Overview">
        <div className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          {kpiOrder.map((id, idx) => {
            const kpi = kpiDict[id];
            if (!kpi) return null;
            const isHidden = hiddenKpis.includes(id);
            if (isHidden && !customizeMode) return null;

            const isLeadAnchor = id === 'available';
            const isHeroTier = HERO_KPI_IDS.has(id) || idx < 4;

            return (
              <div
                key={id}
                draggable={customizeMode}
                onDragStart={() => setDraggedCardId(id)}
                onDragOver={(e) => {
                  if (customizeMode) e.preventDefault();
                }}
                onDrop={() => dropKpiOn(id)}
                className={`rounded-2xl transition-all duration-150 min-w-0 ${
                  isLeadAnchor
                    ? 'bg-[#0b5e4e] text-white border border-emerald-800 p-4 sm:p-5 shadow-md'
                    : isHeroTier
                    ? 'erp-card p-4 sm:p-5'
                    : 'erp-card p-3.5 sm:p-4'
                } ${isHidden ? 'opacity-45' : 'opacity-100'}`}
              >
                <div className="flex items-start justify-between gap-1.5">
                  <div
                    className={`text-xs font-semibold leading-snug line-clamp-2 ${
                      isLeadAnchor ? 'text-emerald-100' : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {kpi.label}
                  </div>
                  {customizeMode && (
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        aria-label={`Move ${kpi.label} backward`}
                        onClick={() => moveKpi(id, -1)}
                        className="p-1 border border-slate-200/60 dark:border-slate-700 rounded cursor-pointer"
                      >
                        <ArrowLeft className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        aria-label={`Move ${kpi.label} forward`}
                        onClick={() => moveKpi(id, 1)}
                        className="p-1 border border-slate-200/60 dark:border-slate-700 rounded cursor-pointer"
                      >
                        <ArrowRight className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        aria-label={isHidden ? `Show ${kpi.label}` : `Hide ${kpi.label}`}
                        onClick={() => toggleHideKpi(id)}
                        className="p-1 border border-slate-200/60 dark:border-slate-700 rounded cursor-pointer"
                      >
                        {isHidden ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                      </button>
                    </div>
                  )}
                </div>

                <div
                  className={`mt-2 font-mono-num font-bold tracking-tight truncate ${
                    isLeadAnchor
                      ? 'text-xl sm:text-2xl text-white'
                      : isHeroTier
                      ? 'text-lg sm:text-xl text-slate-900 dark:text-white'
                      : 'text-sm sm:text-lg text-slate-900 dark:text-white'
                  }`}
                >
                  {kpi.value}
                </div>
                <div
                  className={`mt-1 text-[11px] truncate ${
                    isLeadAnchor ? 'text-emerald-200/90' : 'text-slate-400 dark:text-slate-500'
                  }`}
                >
                  {kpi.sub}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Live Treasury Mix & Profit Margin Analytics */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <section className="lg:col-span-7 erp-card rounded-2xl p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                {language === 'ha'
                  ? 'Tsarin Rarraba Kadarori da Kuɗaɗe'
                  : language === 'ar'
                  ? 'توزيع السيولة والأصول'
                  : 'Treasury & Asset Allocation'}
              </h3>
              <span className="font-mono-num text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                {formatNaira(overview.totalAvailableMoney + overview.totalStockValue + overview.totalBusinessInvestments)}
              </span>
            </div>

            <div className="mt-4 h-3 w-full rounded-full overflow-hidden bg-slate-100 dark:bg-slate-800 flex">
              {allocationSegments.map((seg) =>
                seg.pct > 0 ? (
                  <div
                    key={seg.key}
                    style={{ width: `${seg.pct}%` }}
                    className={`${seg.color} h-full transition-all duration-300`}
                    title={`${seg.label}: ${formatNaira(seg.amount)}`}
                  />
                ) : null
              )}
            </div>
          </div>

          <div className="mt-5 grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-2.5 text-xs">
            {allocationSegments.map((seg) => (
              <div key={seg.key} className="flex items-center justify-between gap-2 min-w-0">
                <div className="flex items-center gap-2 min-w-0">
                  <span className={`w-2.5 h-2.5 rounded-xs shrink-0 ${seg.swatch}`} aria-hidden="true" />
                  <span className="text-slate-600 dark:text-slate-400 truncate">{seg.label}</span>
                </div>
                <span className="font-mono-num font-semibold text-slate-900 dark:text-slate-200 shrink-0">
                  {seg.pct.toFixed(0)}%
                </span>
              </div>
            ))}
          </div>
        </section>

        <section className="lg:col-span-5 erp-card rounded-2xl p-5 flex flex-col justify-between">
          <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
            {language === 'ha'
              ? 'Ma’aunin Riba da Kashe-Kashe'
              : language === 'ar'
              ? 'ملخص هامش الربح والمصروفات'
              : 'Profitability & Expense Ratio'}
          </h3>

          <div className="mt-4 space-y-3.5 text-xs">
            <div>
              <div className="flex justify-between mb-1">
                <span className="text-slate-600 dark:text-slate-400">{t.kpiGrossProfit}</span>
                <span className="font-mono-num font-bold text-slate-900 dark:text-white">
                  {formatNaira(overview.grossProfit)}
                </span>
              </div>
              <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                <div
                  style={{ width: `${grossMarginPct}%` }}
                  className="h-full bg-teal-600 rounded-full"
                />
              </div>
            </div>

            <div>
              <div className="flex justify-between mb-1">
                <span className="text-slate-600 dark:text-slate-400">{t.kpiNetProfit}</span>
                <span className="font-mono-num font-bold text-emerald-700 dark:text-emerald-400">
                  {formatNaira(overview.netProfit)}
                </span>
              </div>
              <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                <div
                  style={{ width: `${netMarginPct}%` }}
                  className="h-full bg-emerald-600 rounded-full"
                />
              </div>
            </div>

            <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <span className="text-slate-500 dark:text-slate-400">{t.kpiExpenses}</span>
              <span className="font-mono-num font-semibold text-amber-700 dark:text-amber-400">
                {formatNaira(overview.totalExpenses)}
              </span>
            </div>
          </div>
        </section>
      </div>

      {/* Daily Business Overview (Unified Hairline Strip — No Cards Within Cards) */}
      <section className="erp-card rounded-2xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200/80 dark:border-slate-800 flex items-center justify-between">
          <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
            {language === 'ha'
              ? `Taƙaitaccen Cinikin Rana (${reportDate})`
              : language === 'ar'
              ? `ملخص النشاط اليومي (${reportDate})`
              : `Daily Business Overview (${reportDate})`}
          </h3>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 divide-x divide-y divide-slate-100 dark:divide-slate-800">
          {dailyCards.map((dc) => (
            <div key={dc.label} className="px-4 py-3.5 min-w-0 hover:bg-slate-50/70 dark:hover:bg-slate-800/30 transition-colors">
              <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
                {dc.label}
              </div>
              <div className="mt-1 font-mono-num text-sm font-bold text-slate-900 dark:text-white truncate">
                {dc.value}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Business Monitoring & Recent Transactions */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="erp-card rounded-2xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200/80 dark:border-slate-800 flex items-center justify-between">
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
              {language === 'ha'
                ? 'Kulawa da Sanarwar Kasuwanci'
                : language === 'ar'
                ? 'مراقبة الأعمال والتنبيهات'
                : 'Business Monitoring & Alerts'}
            </h3>
            <span className="font-mono-num text-xs font-semibold text-slate-500">{alerts.length}</span>
          </div>
          {alerts.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">{t.noData}</div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-72 overflow-y-auto">
              {alerts.slice(0, 12).map((a) => (
                <div
                  key={a.id}
                  className="px-5 py-3 flex items-start justify-between gap-3 hover:bg-slate-50/70 dark:hover:bg-slate-800/30 transition-colors"
                >
                  <div>
                    <div
                      className={`text-xs font-semibold ${
                        a.severity === 'critical'
                          ? 'text-red-600 dark:text-red-400'
                          : a.severity === 'warning'
                          ? 'text-amber-700 dark:text-amber-400'
                          : 'text-slate-800 dark:text-slate-200'
                      }`}
                    >
                      {a.title}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      {a.detail}
                    </div>
                  </div>
                  <span className="text-[11px] font-mono-num text-slate-400 shrink-0">
                    {a.category}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="erp-card rounded-2xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200/80 dark:border-slate-800 flex items-center justify-between">
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
              {t.recentTransactions}
            </h3>
            <span className="text-xs text-slate-500 font-mono-num font-semibold">
              {workspace.transactions.length}
            </span>
          </div>
          {workspace.transactions.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">{t.noData}</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200/80 dark:border-slate-800 text-xs text-slate-500 bg-slate-50/80 dark:bg-slate-800/50">
                    <th className="py-2.5 px-5 font-semibold">Ref</th>
                    <th className="py-2.5 px-4 font-semibold">{t.paymentChannel}</th>
                    <th className="py-2.5 px-5 font-semibold text-right">{t.currency}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                  {workspace.transactions.slice(0, 8).map((txn) => (
                    <tr key={txn.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors">
                      <td className="py-2.5 px-5">
                        <div className="font-mono-num text-xs font-semibold text-slate-900 dark:text-white">
                          {txn.referenceNo}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 truncate max-w-[220px]">
                          {txn.description}
                        </div>
                      </td>
                      <td className="py-2.5 px-4 text-xs text-slate-600 dark:text-slate-300">
                        {txn.paymentChannel} · {txn.direction}
                      </td>
                      <td
                        className={`py-2.5 px-5 text-right font-mono-num text-xs font-semibold ${
                          txn.direction === 'inflow'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-slate-900 dark:text-slate-200'
                        }`}
                      >
                        {txn.direction === 'inflow' ? '+' : '−'}
                        {formatNaira(txn.amount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
