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
  'cash',
  'bank',
  'pos',
  'savings',
  'capital',
  'stockCost',
  'inventoryInv',
  'expectedSell',
  'expectedProfit',
  'receivables',
  'payables',
  'expenses',
  'bankCharges',
  'grossProfit',
  'netProfit',
];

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
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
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

  const kpiDict: Record<string, { label: string; value: string; sub: string }> = {
    available: { label: t.kpiAvailableMoney, value: formatNaira(overview.totalAvailableMoney), sub: 'Cash+Bank+POS+Savings' },
    cash: { label: t.kpiCashHand, value: formatNaira(overview.totalCash), sub: '1010 · Cash' },
    bank: { label: t.kpiBankBalance, value: formatNaira(overview.totalBank), sub: '1020 · Bank' },
    pos: { label: t.kpiPosBalance, value: formatNaira(overview.totalPos), sub: '1030 · POS' },
    savings: { label: t.kpiSavings, value: formatNaira(overview.totalSavings), sub: '1040 · Reserve' },
    capital: { label: t.kpiOwnerCapital, value: formatNaira(overview.totalOwnerCapital), sub: '3010 · Equity' },
    stockCost: { label: t.kpiStockValue, value: formatNaira(overview.totalStockValue), sub: '1200 · Cost Basis' },
    inventoryInv: { label: t.kpiInventoryInv, value: formatNaira(overview.totalInventoryInvestment), sub: 'Stock Ledger' },
    expectedSell: { label: t.kpiExpectedSelling, value: formatNaira(overview.expectedSellingValue), sub: 'Retail Valuation' },
    expectedProfit: { label: t.kpiExpectedProfit, value: formatNaira(overview.expectedStockProfit), sub: 'Unrealized Margin' },
    receivables: { label: t.kpiReceivables, value: formatNaira(overview.totalReceivables), sub: '1100 · Customers' },
    payables: { label: t.kpiPayables, value: formatNaira(overview.totalPayables), sub: '2010 · Suppliers' },
    expenses: { label: t.kpiExpenses, value: formatNaira(overview.totalExpenses), sub: '5100+5200 · Costs' },
    bankCharges: { label: t.kpiBankCharges, value: formatNaira(overview.totalBankCharges), sub: '5200 · Auto-Deducted' },
    grossProfit: { label: t.kpiGrossProfit, value: formatNaira(overview.grossProfit), sub: 'Net Sales - COGS' },
    netProfit: { label: t.kpiNetProfit, value: formatNaira(overview.netProfit), sub: 'Realized Net Profit' },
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
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            {t.navDashboard}
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            {workspace.settings?.businessName || t.appName} · {t.currency} · {workspace.me.profile.fullName}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="date"
            aria-label="Report date"
            value={reportDate}
            onChange={(e) => setReportDate(e.target.value)}
            className="px-3 py-1.5 text-xs font-mono-num bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-800 dark:text-slate-200"
          />
          <button
            type="button"
            onClick={() => setCustomizeMode((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border cursor-pointer transition-colors ${
              customizeMode
                ? 'bg-teal-700 border-teal-700 text-white'
                : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{customizeMode ? t.doneCustomizing : t.customizeDashboard}</span>
          </button>
          {customizeMode && (
            <button
              type="button"
              onClick={resetCustomization}
              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 rounded-lg cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{t.resetLayout}</span>
            </button>
          )}
        </div>
      </div>

      {/* Customizable Quick Module Icon Grid */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
        <div className="flex items-center justify-between mb-3">
          <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
            {language === 'ha'
              ? 'Gajerun Hanyoyin Sassan Manhaja (Grid)'
              : language === 'ar'
              ? 'شبكة الوصول السريع للأقسام'
              : 'Quick Modules Grid'}
          </h3>
          <div className="inline-flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
            <Cloud className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{isOnline ? t.onlineStatus : t.offlineStatus}</span>
          </div>
        </div>

        <div className="grid grid-cols-4 sm:grid-cols-5 lg:grid-cols-10 gap-2">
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
                  className="w-full flex flex-col items-center justify-center gap-1.5 p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 hover:border-teal-600 text-slate-800 dark:text-slate-100 cursor-pointer transition-colors"
                >
                  <Icon className="w-5 h-5 text-teal-700 dark:text-teal-400" aria-hidden="true" />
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

      {/* 16 Financial Overview Cards (Draggable, Reorderable & Hideable) */}
      <section aria-label="Financial Overview">
        <div className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3.5">
          {kpiOrder.map((id) => {
            const kpi = kpiDict[id];
            if (!kpi) return null;
            const isHidden = hiddenKpis.includes(id);
            if (isHidden && !customizeMode) return null;

            return (
              <div
                key={id}
                draggable={customizeMode}
                onDragStart={() => setDraggedCardId(id)}
                onDragOver={(e) => {
                  if (customizeMode) e.preventDefault();
                }}
                onDrop={() => dropKpiOn(id)}
                className={`bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3 sm:p-4 transition-opacity min-w-0 ${
                  isHidden ? 'opacity-45' : 'opacity-100'
                }`}
              >
                <div className="flex items-start justify-between gap-1.5">
                  <div className="text-[11px] sm:text-xs font-medium text-slate-500 dark:text-slate-400 leading-snug line-clamp-2">
                    {kpi.label}
                  </div>
                  {customizeMode && (
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        aria-label={`Move ${kpi.label} backward`}
                        onClick={() => moveKpi(id, -1)}
                        className="p-1 border border-slate-200 dark:border-slate-700 rounded cursor-pointer"
                      >
                        <ArrowLeft className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        aria-label={`Move ${kpi.label} forward`}
                        onClick={() => moveKpi(id, 1)}
                        className="p-1 border border-slate-200 dark:border-slate-700 rounded cursor-pointer"
                      >
                        <ArrowRight className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        aria-label={isHidden ? `Show ${kpi.label}` : `Hide ${kpi.label}`}
                        onClick={() => toggleHideKpi(id)}
                        className="p-1 border border-slate-200 dark:border-slate-700 rounded cursor-pointer"
                      >
                        {isHidden ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                      </button>
                    </div>
                  )}
                </div>
                <div className="mt-1.5 font-mono-num text-sm sm:text-lg font-bold text-slate-900 dark:text-white truncate">
                  {kpi.value}
                </div>
                <div className="mt-0.5 sm:mt-1 text-[10px] sm:text-xs text-slate-400 dark:text-slate-500 truncate">
                  {kpi.sub}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Daily Business Overview (9 Cards) */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
        <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white mb-3">
          {language === 'ha'
            ? `Taƙaitaccen Cinikin Rana (${reportDate})`
            : language === 'ar'
            ? `ملخص النشاط اليومي (${reportDate})`
            : `Daily Business Overview (${reportDate})`}
        </h3>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 sm:gap-3">
          {dailyCards.map((dc) => (
            <div key={dc.label} className="p-2.5 sm:p-3 bg-slate-50 dark:bg-slate-800/60 rounded-lg min-w-0">
              <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {dc.label}
              </div>
              <div className="mt-1 font-mono-num text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate">
                {dc.value}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Business Monitoring & Recent Transactions */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              {language === 'ha'
                ? 'Kulawa da Sanarwar Kasuwanci'
                : language === 'ar'
                ? 'مراقبة الأعمال والتنبيهات'
                : 'Business Monitoring & Alerts'}
            </h3>
            <span className="font-mono-num text-xs text-slate-500">{alerts.length}</span>
          </div>
          {alerts.length === 0 ? (
            <div className="p-6 text-center text-sm text-slate-500">{t.noData}</div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-72 overflow-y-auto">
              {alerts.slice(0, 12).map((a) => (
                <div key={a.id} className="px-4 py-3 flex items-start justify-between gap-3">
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

        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              {t.recentTransactions}
            </h3>
            <span className="text-xs text-slate-500 font-mono-num">
              {workspace.transactions.length}
            </span>
          </div>
          {workspace.transactions.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">{t.noData}</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 bg-slate-50 dark:bg-slate-800/60">
                    <th className="py-2.5 px-4 font-medium">Ref</th>
                    <th className="py-2.5 px-4 font-medium">{t.paymentChannel}</th>
                    <th className="py-2.5 px-4 font-medium text-right">{t.currency}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                  {workspace.transactions.slice(0, 8).map((txn) => (
                    <tr key={txn.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="py-2.5 px-4">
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
                        className={`py-2.5 px-4 text-right font-mono-num text-xs font-semibold ${
                          txn.direction === 'inflow'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-slate-900 dark:text-slate-200'
                        }`}
                      >
                        {txn.direction === 'inflow' ? '+' : '-'}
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
