import { useCallback, useEffect, useMemo, useState } from 'react';
import type { SupabaseClient, User } from '@supabase/supabase-js';
import {
  BarChart3,
  BookOpen,
  Building2,
  CreditCard,
  Download,
  LayoutDashboard,
  LogOut,
  Moon,
  Package,
  RefreshCw,
  Settings,
  ShoppingCart,
  Sun,
  UserCheck,
  Users,
  Wallet,
} from 'lucide-react';
import { initializeSupabase } from './lib/supabase';
import {
  adjustSupabaseStockCount,
  approveSupabaseClosing,
  clockInSupabaseShift,
  clockOutSupabaseShift,
  createSupabaseBankOrPosAccount,
  createSupabaseBranch,
  createSupabaseCategory,
  createSupabaseCustomer,
  createSupabaseProduct,
  createSupabaseSavingsAccount,
  createSupabaseSupplier,
  fetchSupabaseWorkspace,
  importSupabaseBankStatement,
  paySupabasePayable,
  postSupabaseJournal,
  recordSupabaseInvestment,
  recordSupabaseMissingBankCharge,
  recordSupabaseShareholder,
  rpcCollectReceivable,
  rpcCreatePurchase,
  rpcCreateSale,
  rpcProcessRefund,
  rpcRecordExpense,
  rpcSavingsTxn,
  rpcSubmitDailyClosing,
  rpcTransferFunds,
  saveSupabaseChargeRule,
  saveSupabaseReconciliation,
  transferSupabaseStock,
  updateSupabaseProduct,
  updateSupabaseSettings,
  updateSupabaseStaff,
} from './lib/supabaseService';
import {
  appendDemoAuditLog,
  applyDemoClosing,
  applyDemoJournal,
  applyDemoMissingBankCharge,
  applyDemoProductUpdate,
  applyDemoPurchase,
  applyDemoSale,
  applyDemoSaveReconciliation,
  applyJournalLinesToAccounts,
  createInitialDemoWorkspace,
} from './lib/demoWorkspace';
import { isRtlLanguage, TRANSLATIONS, type AppLanguage } from './lib/i18n';
import { usePWAInstall } from './hooks/usePWAInstall';
import {
  enqueueOfflineItem,
  getOrCreateDeviceId,
  loadOfflineQueue,
  markItemFailed,
  removeSyncedItem,
  saveOfflineQueue,
  type OfflineQueueItem,
} from './lib/offlineQueue';
import type { WorkspacePayload } from './types/erp';
import { SignInView } from './components/SignInView';
import { DashboardView, type QuickTileConfig } from './components/DashboardView';
import { PosSalesView } from './components/PosSalesView';
import { InventoryPurchasesView } from './components/InventoryPurchasesView';
import { PartnersDebtsView } from './components/PartnersDebtsView';
import { TreasuryCapitalView } from './components/TreasuryCapitalView';
import { BankChargesReconView } from './components/BankChargesReconView';
import { AccountingClosingView } from './components/AccountingClosingView';
import { ReportsCenterView } from './components/ReportsCenterView';
import { StaffBranchesView } from './components/StaffBranchesView';
import { AiSettingsBackupView } from './components/AiSettingsBackupView';

type TabKey =
  | 'dashboard'
  | 'pos'
  | 'inventory'
  | 'partners'
  | 'treasury'
  | 'charges'
  | 'accounting'
  | 'reports'
  | 'staff'
  | 'settings';

const DEFAULT_TILE_ORDER: TabKey[] = [
  'dashboard',
  'pos',
  'inventory',
  'partners',
  'treasury',
  'charges',
  'accounting',
  'reports',
  'staff',
  'settings',
];

const TILE_ORDER_KEY = 'mbksadiq_tile_order_v1';
const THEME_STORAGE_KEY = 'mbksadiq_theme_v1';

export default function App() {
  const [sbClient, setSbClient] = useState<SupabaseClient | null>(null);
  const [supabaseReady, setSupabaseReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [demoMode, setDemoMode] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const params = new URLSearchParams(window.location.search);
    return params.get('autostart') === '1' || params.get('demo') === '1';
  });

  const [authReady, setAuthReady] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authInfo, setAuthInfo] = useState<string | null>(null);

  const [language, setLanguage] = useState<AppLanguage>('ha');
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    try {
      return localStorage.getItem(THEME_STORAGE_KEY) === 'dark' ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  });
  const [activeTab, setActiveTab] = useState<TabKey>('dashboard');
  const [tileOrder, setTileOrder] = useState<TabKey[]>(() => {
    try {
      const saved = localStorage.getItem(TILE_ORDER_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length === DEFAULT_TILE_ORDER.length) {
          return parsed;
        }
      }
    } catch {
      // ignore
    }
    return DEFAULT_TILE_ORDER;
  });

  const [selectedBranchId, setSelectedBranchId] = useState<string>('all');
  const [workspace, setWorkspace] = useState<WorkspacePayload | null>(() => {
    if (typeof window === 'undefined') return null;
    const params = new URLSearchParams(window.location.search);
    return params.get('autostart') === '1' || params.get('demo') === '1'
      ? createInitialDemoWorkspace()
      : null;
  });
  const [loadingWorkspace, setLoadingWorkspace] = useState(false);
  const [workspaceError, setWorkspaceError] = useState<string | null>(null);

  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [offlineQueue, setOfflineQueue] = useState<OfflineQueueItem[]>(() => loadOfflineQueue());
  const [syncingQueue, setSyncingQueue] = useState(false);

  const { isInstallable, isInstalled, install } = usePWAInstall();
  const t = TRANSLATIONS[language];

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // ignore
    }
  }, [theme]);

  useEffect(() => {
    document.documentElement.dir = isRtlLanguage(language) ? 'rtl' : 'ltr';
    document.documentElement.lang = language;
  }, [language]);

  useEffect(() => {
    let subscription: { unsubscribe: () => void } | null = null;
    let active = true;

    (async () => {
      const { configured, client } = await initializeSupabase();
      if (!active) return;
      setSupabaseReady(configured);
      setSbClient(client);

      if (client) {
        const { data } = await client.auth.getSession();
        if (!active) return;
        setUser(data.session?.user ?? null);
        const { data: listener } = client.auth.onAuthStateChange((_event, session) => {
          setUser(session?.user ?? null);
        });
        subscription = listener.subscription;
      }
      setAuthReady(true);
    })();

    return () => {
      active = false;
      subscription?.unsubscribe();
    };
  }, []);

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  useEffect(() => {
    saveOfflineQueue(offlineQueue);
  }, [offlineQueue]);

  const loadWorkspace = useCallback(async () => {
    if (demoMode) {
      setWorkspace((prev) => prev || createInitialDemoWorkspace());
      return;
    }
    if (!sbClient || !user) return;
    setLoadingWorkspace(true);
    setWorkspaceError(null);
    try {
      const data = await fetchSupabaseWorkspace(sbClient, user, selectedBranchId);
      setWorkspace(data);
      const pref = data.me?.profile?.preferredLanguage;
      if (pref === 'en' || pref === 'ha' || pref === 'ar') {
        setLanguage(pref);
      }
    } catch (err: any) {
      setWorkspaceError(err?.message || 'Unable to load Supabase workspace');
    } finally {
      setLoadingWorkspace(false);
    }
  }, [demoMode, sbClient, user, selectedBranchId]);

  useEffect(() => {
    if (demoMode) {
      setWorkspace((prev) => prev || createInitialDemoWorkspace());
      return;
    }
    if (sbClient && user) {
      loadWorkspace();

      const channel = sbClient
        .channel('mbksadiq-realtime-sync')
        .on('postgres_changes', { event: '*', schema: 'public', table: 'accounts' }, () => {
          loadWorkspace();
        })
        .on('postgres_changes', { event: '*', schema: 'public', table: 'sales' }, () => {
          loadWorkspace();
        })
        .on('postgres_changes', { event: '*', schema: 'public', table: 'transactions' }, () => {
          loadWorkspace();
        })
        .on('postgres_changes', { event: '*', schema: 'public', table: 'inventory' }, () => {
          loadWorkspace();
        })
        .on('postgres_changes', { event: '*', schema: 'public', table: 'bank_charges' }, () => {
          loadWorkspace();
        })
        .subscribe();

      return () => {
        sbClient.removeChannel(channel);
      };
    }
  }, [demoMode, sbClient, user, loadWorkspace]);

  const syncOfflineQueue = useCallback(async () => {
    if (!isOnline || offlineQueue.length === 0 || syncingQueue) return;
    if (!demoMode && (!sbClient || !user)) return;

    setSyncingQueue(true);
    let current = [...offlineQueue];
    for (const item of offlineQueue) {
      try {
        if (item.actionType === 'CREATE_SALE') {
          if (demoMode) {
            setWorkspace((prev) => {
              if (!prev) return prev;
              return applyDemoSale(prev, item.payload as any).next;
            });
          } else if (sbClient) {
            await rpcCreateSale(sbClient, {
              ...(item.payload as any),
              clientIdempotencyKey: item.clientIdempotencyKey,
              deviceId: getOrCreateDeviceId(),
            });
          }
        }
        current = removeSyncedItem(current, item.id);
      } catch (err: any) {
        current = markItemFailed(current, item.id, err?.message || 'Sync failed');
      }
    }
    setOfflineQueue(current);
    setSyncingQueue(false);
    if (!demoMode) {
      await loadWorkspace();
    }
  }, [isOnline, offlineQueue, syncingQueue, demoMode, sbClient, user, loadWorkspace]);

  useEffect(() => {
    if (isOnline && (demoMode || user) && offlineQueue.length > 0) {
      syncOfflineQueue();
    }
  }, [isOnline, demoMode, user, offlineQueue.length, syncOfflineQueue]);

  const handleEmailSignIn = async (email: string, password: string) => {
    if (!sbClient) return;
    setAuthError(null);
    setAuthInfo(null);
    setAuthLoading(true);
    try {
      const { error } = await sbClient.auth.signInWithPassword({ email, password });
      if (error) throw error;
    } catch (err: any) {
      setAuthError(err?.message || 'Sign-in failed');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleEmailSignUp = async (fullName: string, email: string, password: string) => {
    if (!sbClient) return;
    setAuthError(null);
    setAuthInfo(null);
    setAuthLoading(true);
    try {
      const { data, error } = await sbClient.auth.signUp({
        email,
        password,
        options: { data: { full_name: fullName } },
      });
      if (error) throw error;
      if (!data.session) {
        setAuthInfo(
          language === 'ha'
            ? 'An ƙirƙiri asusu! Duba imel ɗinka don tabbatarwa ko ka shiga kai tsaye.'
            : language === 'ar'
            ? 'تم إنشاء الحساب! يرجى مراجعة بريدك الإلكتروني للتأكيد.'
            : 'Account created! Please check your email to confirm or sign in.'
        );
      }
    } catch (err: any) {
      setAuthError(err?.message || 'Sign-up failed');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleForgotPassword = async (email: string) => {
    if (!sbClient) return;
    setAuthError(null);
    setAuthInfo(null);
    setAuthLoading(true);
    try {
      const { error } = await sbClient.auth.resetPasswordForEmail(email, {
        redirectTo: window.location.origin,
      });
      if (error) throw error;
      setAuthInfo(t.resetPasswordSent);
    } catch (err: any) {
      setAuthError(err?.message || 'Reset failed');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    if (!sbClient) return;
    setAuthError(null);
    setAuthLoading(true);
    try {
      const { error } = await sbClient.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo: window.location.origin },
      });
      if (error) throw error;
    } catch (err: any) {
      setAuthError(err?.message || 'Google sign-in failed');
      setAuthLoading(false);
    }
  };

  const handleSignOut = async () => {
    if (demoMode) {
      setDemoMode(false);
      setWorkspace(null);
      return;
    }
    if (sbClient) {
      await sbClient.auth.signOut();
      setWorkspace(null);
    }
  };

  const handleLanguageChange = async (lang: AppLanguage) => {
    setLanguage(lang);
    if (sbClient && user && !demoMode) {
      try {
        await sbClient.from('profiles').update({ preferred_language: lang }).eq('id', user.id);
      } catch {
        // Keep local language selection cleanly
      }
    }
  };

  const toggleTheme = () => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));

  const navMeta: Record<
    TabKey,
    { label: string; shortLabel: string; icon: typeof LayoutDashboard }
  > = useMemo(
    () => ({
      dashboard: { label: t.navDashboard, shortLabel: t.gridDashboard, icon: LayoutDashboard },
      pos: { label: t.navPos, shortLabel: t.gridPos, icon: ShoppingCart },
      inventory: { label: t.navInventory, shortLabel: t.gridInventory, icon: Package },
      partners: { label: t.navPartners, shortLabel: t.gridPartners, icon: Users },
      treasury: { label: t.navTreasury, shortLabel: t.gridTreasury, icon: Wallet },
      charges: { label: t.navCharges, shortLabel: t.gridCharges, icon: CreditCard },
      accounting: { label: t.navAccounting, shortLabel: t.gridAccounting, icon: BookOpen },
      reports: { label: t.navReports, shortLabel: t.gridReports, icon: BarChart3 },
      staff: { label: t.navStaff, shortLabel: t.gridStaff, icon: UserCheck },
      settings: { label: t.navSettings, shortLabel: t.gridSettings, icon: Settings },
    }),
    [t]
  );

  const orderedNavItems = useMemo(
    () =>
      tileOrder.map((key) => ({
        key,
        ...navMeta[key],
      })),
    [tileOrder, navMeta]
  );

  const quickTiles: QuickTileConfig[] = useMemo(
    () =>
      orderedNavItems.map((n) => ({
        key: n.key,
        label: n.shortLabel,
        icon: n.icon,
      })),
    [orderedNavItems]
  );

  const saveTileOrder = (next: TabKey[]) => {
    setTileOrder(next);
    try {
      localStorage.setItem(TILE_ORDER_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const reorderTile = (key: string, dir: -1 | 1) => {
    const idx = tileOrder.indexOf(key as TabKey);
    const target = idx + dir;
    if (idx < 0 || target < 0 || target >= tileOrder.length) return;
    const copy = [...tileOrder];
    const [removed] = copy.splice(idx, 1);
    copy.splice(target, 0, removed);
    saveTileOrder(copy);
  };

  const dragReorderTiles = (fromKey: string, toKey: string) => {
    const fromIdx = tileOrder.indexOf(fromKey as TabKey);
    const toIdx = tileOrder.indexOf(toKey as TabKey);
    if (fromIdx < 0 || toIdx < 0 || fromIdx === toIdx) return;
    const copy = [...tileOrder];
    const [removed] = copy.splice(fromIdx, 1);
    copy.splice(toIdx, 0, removed);
    saveTileOrder(copy);
  };

  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 text-sm text-slate-600 dark:text-slate-300">
        {t.loading}
      </div>
    );
  }

  if (!user && !demoMode) {
    return (
      <SignInView
        language={language}
        theme={theme}
        supabaseReady={supabaseReady}
        onChangeLanguage={handleLanguageChange}
        onToggleTheme={toggleTheme}
        onEmailSignIn={handleEmailSignIn}
        onEmailSignUp={handleEmailSignUp}
        onForgotPassword={handleForgotPassword}
        onGoogleSignIn={handleGoogleSignIn}
        onEnterDemo={() => {
          setDemoMode(true);
          setWorkspace(createInitialDemoWorkspace());
        }}
        loading={authLoading}
        error={authError}
        info={authInfo}
      />
    );
  }

  const activeBranchId =
    selectedBranchId !== 'all'
      ? selectedBranchId
      : workspace?.me.profile.branchId || workspace?.branches[0]?.id || '';

  const handleCompleteSale = async (payload: {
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
  }) => {
    const idempotencyKey = `SALE-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const deviceId = getOrCreateDeviceId();

    if (!isOnline) {
      const offlineInvoice = `OFF-${Date.now().toString(36).toUpperCase()}`;
      setOfflineQueue((prev) =>
        enqueueOfflineItem(prev, {
          id: idempotencyKey,
          clientIdempotencyKey: idempotencyKey,
          actionType: 'CREATE_SALE',
          branchId: payload.branchId,
          payload,
          createdAt: new Date().toISOString(),
        })
      );
      return {
        invoiceNo: offlineInvoice,
        totalAmount: payload.amountPaid,
        queuedOffline: true,
      };
    }

    if (demoMode) {
      let resultInvoice = '';
      let resultTotal = 0;
      setWorkspace((prev) => {
        if (!prev) return prev;
        const applied = applyDemoSale(prev, payload);
        resultInvoice = applied.invoiceNo;
        resultTotal = applied.totalAmount;
        return applied.next;
      });
      return {
        invoiceNo: resultInvoice,
        totalAmount: resultTotal,
        queuedOffline: false,
      };
    }

    if (!sbClient) throw new Error('Supabase client not initialized');
    const res = await rpcCreateSale(sbClient, {
      ...payload,
      clientIdempotencyKey: idempotencyKey,
      deviceId,
    });
    await loadWorkspace();
    return {
      invoiceNo: res.invoiceNo,
      totalAmount: res.totalAmount,
      queuedOffline: false,
    };
  };

  return (
    <div className="min-h-screen flex bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <aside className="w-64 shrink-0 bg-slate-900 text-slate-200 hidden md:flex flex-col justify-between no-print">
        <div>
          <div className="px-5 py-5 border-b border-slate-800 flex items-center gap-2.5">
            <Building2 className="w-5 h-5 text-teal-400 shrink-0" aria-hidden="true" />
            <span className="font-display text-sm font-bold tracking-tight text-white truncate">
              {t.appName}
            </span>
          </div>

          <nav className="p-3 space-y-1" aria-label="Primary Navigation">
            {orderedNavItems.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setActiveTab(item.key)}
                  className={`w-full flex items-center gap-3 px-3 py-2 text-xs font-semibold rounded-lg transition-colors text-start whitespace-nowrap cursor-pointer ${
                    active
                      ? 'bg-teal-700 text-white'
                      : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="p-4 border-t border-slate-800 text-xs space-y-2">
          <div className="font-semibold text-white truncate">
            {workspace?.me.profile.fullName || user?.email || 'MBKSADIQ'}
          </div>
          <div className="text-slate-400 truncate">
            {demoMode
              ? t.demoActiveLabel
              : workspace?.me.role
              ? language === 'ha'
                ? workspace.me.role.nameHa
                : workspace.me.role.nameEn
              : 'Staff'}
          </div>
          <button
            type="button"
            onClick={handleSignOut}
            className="mt-2 w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-slate-200 bg-slate-800 hover:bg-slate-700 rounded-lg cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{t.signOut}</span>
          </button>
        </div>
      </aside>

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 sm:px-6 py-2.5 sm:py-3.5 flex flex-wrap items-center justify-between gap-2.5 sm:gap-4 no-print">
          <div className="text-sm font-semibold text-slate-900 dark:text-white whitespace-nowrap">
            {navMeta[activeTab].label}
            {demoMode ? ` · ${t.demoActiveLabel}` : ''}
          </div>

          <div className="flex flex-wrap items-center gap-2 sm:gap-2.5">
            {workspace && (
              <select
                aria-label={t.branchLabel}
                value={selectedBranchId}
                onChange={(e) => setSelectedBranchId(e.target.value)}
                className="px-2.5 sm:px-3 py-1.5 text-xs font-medium bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg max-w-[155px] sm:max-w-none truncate"
              >
                <option value="all">{t.allBranches}</option>
                {workspace.branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name} ({b.code})
                  </option>
                ))}
              </select>
            )}

            <div
              className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg"
              role="group"
              aria-label={t.languageLabel}
            >
              {(['ha', 'en', 'ar'] as AppLanguage[]).map((lang) => (
                <button
                  key={lang}
                  type="button"
                  onClick={() => handleLanguageChange(lang)}
                  className={`px-2 py-1 text-xs font-semibold rounded cursor-pointer ${
                    language === lang
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {lang === 'ha' ? 'Hausa' : lang === 'en' ? 'English' : 'العربية'}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? t.lightMode : t.darkMode}
              className="p-2 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white border border-slate-200 dark:border-slate-700 rounded-lg cursor-pointer"
            >
              {theme === 'dark' ? (
                <Sun className="w-3.5 h-3.5" aria-hidden="true" />
              ) : (
                <Moon className="w-3.5 h-3.5" aria-hidden="true" />
              )}
            </button>

            {isInstallable && !isInstalled && (
              <button
                type="button"
                onClick={install}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg cursor-pointer whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{t.installApp}</span>
              </button>
            )}

            {offlineQueue.length > 0 && (
              <button
                type="button"
                onClick={syncOfflineQueue}
                disabled={!isOnline || syncingQueue}
                className="px-3 py-1.5 text-xs font-semibold text-white bg-amber-600 hover:bg-amber-700 rounded-lg whitespace-nowrap cursor-pointer"
              >
                {syncingQueue ? t.syncing : `${t.syncNow} (${offlineQueue.length})`}
              </button>
            )}

            <button
              type="button"
              onClick={loadWorkspace}
              aria-label="Refresh workspace"
              className="p-2 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white border border-slate-200 dark:border-slate-700 rounded-lg cursor-pointer"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${loadingWorkspace ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
            </button>
          </div>
        </header>

        {/* Grid Style Mobile Navigation preserved as requested */}
        <nav
          aria-label="Mobile Grid Navigation"
          className="md:hidden bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-3 py-3 grid grid-cols-4 gap-2 no-print"
        >
          {orderedNavItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                title={item.label}
                aria-current={active ? 'page' : undefined}
                onClick={() => setActiveTab(item.key)}
                className={`flex flex-col items-center justify-center gap-1.5 px-1.5 py-2.5 rounded-xl border text-center transition-colors cursor-pointer min-h-[60px] ${
                  active
                    ? 'bg-teal-700 border-teal-700 text-white'
                    : 'bg-slate-50 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                }`}
              >
                <Icon
                  className={`w-5 h-5 shrink-0 ${
                    active ? 'text-white' : 'text-teal-700 dark:text-teal-400'
                  }`}
                  aria-hidden="true"
                />
                <span className="text-[11px] font-semibold leading-tight truncate w-full">
                  {item.shortLabel}
                </span>
              </button>
            );
          })}

          <button
            type="button"
            title={t.signOut}
            onClick={handleSignOut}
            className="flex flex-col items-center justify-center gap-1.5 px-1.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 hover:bg-red-50 hover:text-red-700 text-center transition-colors cursor-pointer min-h-[60px]"
          >
            <LogOut className="w-5 h-5 shrink-0 text-slate-500 dark:text-slate-400" aria-hidden="true" />
            <span className="text-[11px] font-semibold leading-tight truncate w-full">
              {t.signOut}
            </span>
          </button>
        </nav>

        <main className="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto">
          {workspaceError && (
            <div
              role="alert"
              className="mb-4 p-3 text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 rounded-lg"
            >
              {workspaceError}
            </div>
          )}

          {!workspace ? (
            <div className="py-16 text-center text-sm text-slate-500">{t.loading}</div>
          ) : (
            <>
              {activeTab === 'dashboard' && (
                <DashboardView
                  workspace={workspace}
                  activeBranchId={activeBranchId}
                  language={language}
                  isOnline={isOnline}
                  offlinePendingCount={offlineQueue.length}
                  quickTiles={quickTiles}
                  onReorderQuickTile={reorderTile}
                  onDragReorderQuickTiles={dragReorderTiles}
                  onNavigate={(tab) => setActiveTab(tab as TabKey)}
                />
              )}

              {activeTab === 'pos' && (
                <PosSalesView
                  workspace={workspace}
                  activeBranchId={activeBranchId}
                  language={language}
                  isOnline={isOnline}
                  onCompleteSale={handleCompleteSale}
                  onProcessRefund={async (p) => {
                    if (demoMode) {
                      setWorkspace((prev) => {
                        if (!prev) return prev;
                        const nowIso = new Date().toISOString();
                        const refId = `ref-${Date.now().toString(36)}`;
                        const refNo = `REF-${Date.now().toString(36).toUpperCase()}`;
                        const accSub =
                          p.paymentChannel === 'pos'
                            ? 'pos'
                            : p.paymentChannel === 'bank_transfer'
                            ? 'bank'
                            : 'cash';
                        const payAcc = prev.accounts.find((a) => a.accountSubtype === accSub);
                        const revAcc = prev.accounts.find((a) => a.accountSubtype === 'sales_revenue');
                        const nextAccounts =
                          payAcc && revAcc
                            ? applyJournalLinesToAccounts(prev.accounts, [
                                { accountId: revAcc.id, debit: p.refundAmount, credit: 0 },
                                { accountId: payAcc.id, debit: 0, credit: p.refundAmount },
                              ])
                            : prev.accounts;
                        return appendDemoAuditLog(
                          {
                            ...prev,
                            accounts: nextAccounts,
                            sales: prev.sales.map((s) =>
                              s.id === p.saleId ? { ...s, paymentStatus: 'refunded' } : s
                            ),
                            refunds: [
                              {
                                id: refId,
                                branchId: p.branchId,
                                saleId: p.saleId,
                                refundNo: refNo,
                                refundDate: nowIso,
                                refundAmount: p.refundAmount.toFixed(2),
                                paymentChannel: p.paymentChannel,
                                stockCondition: p.stockCondition,
                                reason: p.reason,
                                status: 'completed',
                              },
                              ...prev.refunds,
                            ],
                            transactions: payAcc
                              ? [
                                  {
                                    id: `txn-${Date.now().toString(36)}`,
                                    branchId: p.branchId,
                                    accountId: payAcc.id,
                                    referenceNo: refNo,
                                    transactionDate: nowIso,
                                    direction: 'outflow',
                                    paymentChannel: p.paymentChannel,
                                    amount: p.refundAmount.toFixed(2),
                                    description: `Refund ${refNo}`,
                                    sourceModule: 'refunds',
                                    status: 'posted',
                                  },
                                  ...prev.transactions,
                                ]
                              : prev.transactions,
                          },
                          'refunds',
                          'INSERT',
                          refId,
                          { refundNo: refNo, saleId: p.saleId, refundAmount: p.refundAmount }
                        );
                      });
                      return;
                    }
                    if (!sbClient) throw new Error('Supabase not initialized');
                    await rpcProcessRefund(sbClient, p);
                    await loadWorkspace();
                  }}
                />
              )}

              {activeTab === 'inventory' && (
                <InventoryPurchasesView
                  workspace={workspace}
                  activeBranchId={activeBranchId}
                  language={language}
                  onCreateProduct={async (p) => {
                    if (demoMode) {
                      const prodId = `prod-${Date.now().toString(36)}`;
                      setWorkspace((prev) =>
                        prev
                          ? appendDemoAuditLog(
                              {
                                ...prev,
                                products: [
                                  {
                                    id: prodId,
                                    categoryId: p.categoryId || null,
                                    sku: p.sku.toUpperCase(),
                                    barcode: p.barcode || null,
                                    nameEn: p.nameEn,
                                    nameHa: p.nameHa || p.nameEn,
                                    unit: p.unit || 'pcs',
                                    costPrice: String(p.costPrice),
                                    sellingPrice: String(p.sellingPrice),
                                    wholesalePrice: p.wholesalePrice ? String(p.wholesalePrice) : null,
                                    taxRate: '0',
                                    reorderLevel: String(p.reorderLevel ?? 5),
                                    expiryDate: p.expiryDate || null,
                                    trackInventory: true,
                                    isActive: true,
                                  },
                                  ...prev.products,
                                ],
                                inventory: [
                                  {
                                    id: `inv-${Date.now().toString(36)}`,
                                    branchId: p.branchId,
                                    productId: prodId,
                                    quantityOnHand: String(p.initialStock),
                                    damagedQuantity: '0',
                                    averageCost: String(p.costPrice),
                                  },
                                  ...prev.inventory,
                                ],
                              },
                              'products',
                              'INSERT',
                              prodId,
                              { sku: p.sku.toUpperCase(), nameEn: p.nameEn }
                            )
                          : prev
                      );
                      return;
                    }
                    if (!sbClient) throw new Error('Supabase not initialized');
                    await createSupabaseProduct(sbClient, p);
                    await loadWorkspace();
                  }}
                  onUpdateProduct={async (productId, updates) => {
                    if (demoMode) {
                      setWorkspace((prev) =>
                        prev
                          ? applyDemoProductUpdate(prev, productId, {
                              costPrice: String(updates.costPrice),
                              sellingPrice: String(updates.sellingPrice),
                              wholesalePrice:
                                updates.wholesalePrice !== null ? String(updates.wholesalePrice) : null,
                              reorderLevel: String(updates.reorderLevel),
                              expiryDate: updates.expiryDate,
                              isActive: updates.isActive,
                            })
                          : prev
                      );
                      return;
                    }
                    if (!sbClient) throw new Error('Supabase not initialized');
                    await updateSupabaseProduct(sbClient, productId, updates);
                    await loadWorkspace();
                  }}
                  onCreateCategory={async (c) => {
                    if (demoMode) {
                      setWorkspace((prev) =>
                        prev
                          ? {
                              ...prev,
                              categories: [
                                ...prev.categories,
                                {
                                  id: `cat-${Date.now().toString(36)}`,
                                  nameEn: c.nameEn,
                                  nameHa: c.nameHa,
                                },
                              ],
                            }
                          : prev
                      );
                      return;
                    }
                    if (!sbClient) throw new Error('Supabase not initialized');
                    await createSupabaseCategory(sbClient, c);
                    await loadWorkspace();
                  }}
                  onRecordPurchase={async (p) => {
                    if (demoMode) {
                      setWorkspace((prev) => (prev ? applyDemoPurchase(prev, p) : prev));
                      return;
                    }
                    if (!sbClient) throw new Error('Supabase not initialized');
                    await rpcCreatePurchase(sbClient, p);
                    await loadWorkspace();
                  }}
                  onStockCount={async (c) => {
                    const inv = workspace.inventory.find(
                      (i) => i.branchId === c.branchId && i.productId === c.productId
                    );
                    const prod = workspace.products.find((p) => p.id === c.productId);
                    const currentQty = Number(inv?.quantityOnHand ?? 0);
                    const avgCost = Number(inv?.averageCost || prod?.costPrice || 0);
                    if (demoMode) {
                      setWorkspace((prev) => {
                        if (!prev) return prev;
                        const nextInv = prev.inventory.map((i) =>
                          i.branchId === c.branchId && i.productId === c.productId
                            ? { ...i, quantityOnHand: String(c.countedQty) }
                            : i
                        );
                        return {
                          ...prev,
                          inventory: nextInv,
                          stockMovements: [
                            {
                              id: `sm-${Date.now().toString(36)}`,
                              branchId: c.branchId,
                              productId: c.productId,
                              movementType: 'stock_count',
                              quantityChange: String(c.countedQty - currentQty),
                              previousQty: String(currentQty),
                              newQty: String(c.countedQty),
                              referenceNo: `CNT-${Date.now().toString(36).toUpperCase()}`,
                              notes: c.reason,
                              createdAt: new Date().toISOString(),
                            },
                            ...prev.stockMovements,
                          ],
                        };
                      });
                      return;
                    }
                    if (!sbClient) throw new Error('Supabase not initialized');
                    await adjustSupabaseStockCount(sbClient, {
                      ...c,
                      currentQty,
                      averageCost: avgCost,
                    });
                    await loadWorkspace();
                  }}
                  onTransferStock={async (tr) => {
                    if (tr.fromBranchId === tr.toBranchId) {
                      throw new Error('Select two different branches.');
                    }
                    const fromInv = workspace.inventory.find(
                      (i) => i.branchId === tr.fromBranchId && i.productId === tr.productId
                    );
                    const toInv = workspace.inventory.find(
                      (i) => i.branchId === tr.toBranchId && i.productId === tr.productId
                    );
                    const prod = workspace.products.find((p) => p.id === tr.productId);
                    const fromQty = Number(fromInv?.quantityOnHand ?? 0);
                    const toQty = Number(toInv?.quantityOnHand ?? 0);
                    const avgCost = Number(fromInv?.averageCost || prod?.costPrice || 0);

                    if (demoMode) {
                      setWorkspace((prev) => {
                        if (!prev) return prev;
                        const nowIso = new Date().toISOString();
                        const ref = `STR-${Date.now().toString(36).toUpperCase()}`;
                        const nextInv = prev.inventory.map((i) => ({ ...i }));
                        const src = nextInv.find(
                          (i) => i.branchId === tr.fromBranchId && i.productId === tr.productId
                        );
                        if (src) src.quantityOnHand = String(Math.max(0, fromQty - tr.quantity));
                        const dst = nextInv.find(
                          (i) => i.branchId === tr.toBranchId && i.productId === tr.productId
                        );
                        if (dst) {
                          dst.quantityOnHand = String(toQty + tr.quantity);
                        } else {
                          nextInv.push({
                            id: `inv-${Date.now().toString(36)}`,
                            branchId: tr.toBranchId,
                            productId: tr.productId,
                            quantityOnHand: String(tr.quantity),
                            damagedQuantity: '0',
                            averageCost: String(avgCost),
                          });
                        }
                        return {
                          ...prev,
                          inventory: nextInv,
                          stockMovements: [
                            {
                              id: `sm-${Date.now().toString(36)}-a`,
                              branchId: tr.fromBranchId,
                              productId: tr.productId,
                              movementType: 'transfer_out',
                              quantityChange: String(-tr.quantity),
                              previousQty: String(fromQty),
                              newQty: String(Math.max(0, fromQty - tr.quantity)),
                              referenceNo: ref,
                              createdAt: nowIso,
                            },
                            {
                              id: `sm-${Date.now().toString(36)}-b`,
                              branchId: tr.toBranchId,
                              productId: tr.productId,
                              movementType: 'transfer_in',
                              quantityChange: String(tr.quantity),
                              previousQty: String(toQty),
                              newQty: String(toQty + tr.quantity),
                              referenceNo: ref,
                              createdAt: nowIso,
                            },
                            ...prev.stockMovements,
                          ],
                        };
                      });
                      return;
                    }
                    if (!sbClient) throw new Error('Supabase not initialized');
                    await transferSupabaseStock(sbClient, {
                      ...tr,
                      fromQty,
                      toQty,
                      averageCost: avgCost,
                    });
                    await loadWorkspace();
                  }}
                />
              )}

              {activeTab === 'partners' && (
                <PartnersDebtsView
                  workspace={workspace}
                  activeBranchId={activeBranchId}
                  language={language}
                  onCreateCustomer={async (c) => {
                    if (demoMode) {
                      setWorkspace((prev) =>
                        prev
                          ? {
                              ...prev,
                              customers: [
                                {
                                  id: `cust-${Date.now().toString(36)}`,
                                  customerCode: `CUS-${Date.now().toString(36).slice(-4).toUpperCase()}`,
                                  fullName: c.fullName,
                                  phone: c.phone || null,
                                  address: c.address || null,
                                  creditLimit: c.creditLimit.toFixed(2),
                                  currentDebt: '0.00',
                                },
                                ...prev.customers,
                              ],
                            }
                          : prev
                      );
                      return;
                    }
                    if (!sbClient) throw new Error('Supabase not initialized');
                    await createSupabaseCustomer(sbClient, c);
                    await loadWorkspace();
                  }}
                  onCreateSupplier={async (s) => {
                    if (demoMode) {
                      setWorkspace((prev) =>
                        prev
                          ? {
                              ...prev,
                              suppliers: [
                                {
                                  id: `sup-${Date.now().toString(36)}`,
                                  supplierCode: `SUP-${Date.now().toString(36).slice(-4).toUpperCase()}`,
                                  name: s.name,
                                  phone: s.phone || null,
                                  address: s.address || null,
                                  currentBalance: '0.00',
                                },
                                ...prev.suppliers,
                              ],
                            }
                          : prev
                      );
                      return;
                    }
                    if (!sbClient) throw new Error('Supabase not initialized');
                    await createSupabaseSupplier(sbClient, s);
                    await loadWorkspace();
                  }}
                  onCollectReceivable={async (p) => {
                    if (demoMode) {
                      setWorkspace((prev) => {
                        if (!prev) return prev;
                        const sub =
                          p.paymentChannel === 'pos'
                            ? 'pos'
                            : p.paymentChannel === 'bank_transfer'
                            ? 'bank'
                            : 'cash';
                        const payAcc = prev.accounts.find((a) => a.accountSubtype === sub);
                        const arAcc = prev.accounts.find((a) => a.accountSubtype === 'receivables');
                        const nextAccounts =
                          payAcc && arAcc
                            ? applyJournalLinesToAccounts(prev.accounts, [
                                { accountId: payAcc.id, debit: p.amount, credit: 0 },
                                { accountId: arAcc.id, debit: 0, credit: p.amount },
                              ])
                            : prev.accounts;
                        return {
                          ...prev,
                          accounts: nextAccounts,
                          receivables: prev.receivables.map((r) =>
                            r.id === p.receivableId
                              ? {
                                  ...r,
                                  collectedAmount: (Number(r.collectedAmount) + p.amount).toFixed(2),
                                  balanceDue: Math.max(0, Number(r.balanceDue) - p.amount).toFixed(2),
                                  status: Number(r.balanceDue) - p.amount <= 0 ? 'settled' : 'partial',
                                }
                              : r
                          ),
                        };
                      });
                      return;
                    }
                    if (!sbClient) throw new Error('Supabase not initialized');
                    await rpcCollectReceivable(sbClient, p);
                    await loadWorkspace();
                  }}
                  onPayPayable={async (p) => {
                    const target = workspace.payables.find((x) => x.id === p.payableId);
                    if (!target) return;
                    if (demoMode) {
                      setWorkspace((prev) => {
                        if (!prev) return prev;
                        const payAcc = prev.accounts.find(
                          (a) =>
                            a.accountSubtype ===
                            (p.paymentChannel === 'bank_transfer' ? 'bank' : 'cash')
                        );
                        const apAcc = prev.accounts.find((a) => a.accountSubtype === 'payables');
                        const nextAccounts =
                          payAcc && apAcc
                            ? applyJournalLinesToAccounts(prev.accounts, [
                                { accountId: apAcc.id, debit: p.amount, credit: 0 },
                                { accountId: payAcc.id, debit: 0, credit: p.amount },
                              ])
                            : prev.accounts;
                        return {
                          ...prev,
                          accounts: nextAccounts,
                          payables: prev.payables.map((pay) =>
                            pay.id === p.payableId
                              ? {
                                  ...pay,
                                  paidAmount: (Number(pay.paidAmount) + p.amount).toFixed(2),
                                  balanceDue: Math.max(0, Number(pay.balanceDue) - p.amount).toFixed(2),
                                  status: Number(pay.balanceDue) - p.amount <= 0 ? 'settled' : 'partial',
                                }
                              : pay
                          ),
                        };
                      });
                      return;
                    }
                    if (!sbClient) throw new Error('Supabase not initialized');
                    const apAcc = workspace.accounts.find((a) => a.accountSubtype === 'payables');
                    const paymentAcc = workspace.accounts.find(
                      (a) =>
                        a.accountSubtype ===
                        (p.paymentChannel === 'bank_transfer' ? 'bank' : 'cash')
                    );
                    await paySupabasePayable(sbClient, {
                      payableId: target.id,
                      currentPaid: Number(target.paidAmount),
                      originalAmount: Number(target.originalAmount),
                      amount: p.amount,
                      branchId: activeBranchId,
                      payableAccId: apAcc?.id || '',
                      paymentAccId: paymentAcc?.id || '',
                    });
                    await loadWorkspace();
                  }}
                />
              )}

              {activeTab === 'treasury' && (
                <TreasuryCapitalView
                  workspace={workspace}
                  activeBranchId={activeBranchId}
                  language={language}
                  onCreateBankOrPosAccount={async (acc) => {
                    if (demoMode) {
                      setWorkspace((prev) =>
                        prev
                          ? {
                              ...prev,
                              accounts: [
                                ...prev.accounts,
                                {
                                  id: `acc-${Date.now().toString(36)}`,
                                  branchId: null,
                                  code: acc.code,
                                  nameEn: acc.nameEn,
                                  nameHa: acc.nameHa,
                                  accountType: 'asset',
                                  accountSubtype: acc.subtype,
                                  bankName: acc.bankName || null,
                                  accountNumber: acc.accountNumber || null,
                                  posProvider: acc.posProvider || null,
                                  normalBalance: 'debit',
                                  currentBalance: '0.00',
                                  isSystem: false,
                                  isActive: true,
                                },
                              ],
                            }
                          : prev
                      );
                      return;
                    }
                    if (!sbClient) throw new Error('Supabase not initialized');
                    await createSupabaseBankOrPosAccount(sbClient, acc);
                    await loadWorkspace();
                  }}
                  onCreateSavingsAccount={async (s) => {
                    if (demoMode) {
                      setWorkspace((prev) =>
                        prev
                          ? {
                              ...prev,
                              savingsAccounts: [
                                ...prev.savingsAccounts,
                                {
                                  id: `sav-${Date.now().toString(36)}`,
                                  branchId: s.branchId,
                                  ledgerAccountId: s.ledgerAccountId,
                                  accountCode: s.accountCode.toUpperCase(),
                                  title: s.title,
                                  purpose: s.purpose,
                                  targetAmount: String(s.targetAmount),
                                  currentBalance: '0.00',
                                },
                              ],
                            }
                          : prev
                      );
                      return;
                    }
                    if (!sbClient) throw new Error('Supabase not initialized');
                    await createSupabaseSavingsAccount(sbClient, s);
                    await loadWorkspace();
                  }}
                  onSavingsTxn={async (p) => {
                    if (demoMode) {
                      setWorkspace((prev) => {
                        if (!prev) return prev;
                        const savLedger = prev.accounts.find((a) => a.accountSubtype === 'savings');
                        const nextAccounts = savLedger
                          ? applyJournalLinesToAccounts(
                              prev.accounts,
                              p.txnType === 'deposit'
                                ? [
                                    { accountId: savLedger.id, debit: p.amount, credit: 0 },
                                    { accountId: p.counterAccountId, debit: 0, credit: p.amount },
                                  ]
                                : [
                                    { accountId: p.counterAccountId, debit: p.amount, credit: 0 },
                                    { accountId: savLedger.id, debit: 0, credit: p.amount },
                                  ]
                            )
                          : prev.accounts;
                        const nextSav = prev.savingsAccounts.map((sa) =>
                          sa.id === p.savingsAccountId
                            ? {
                                ...sa,
                                currentBalance: (
                                  Number(sa.currentBalance) +
                                  (p.txnType === 'deposit' ? p.amount : -p.amount)
                                ).toFixed(2),
                              }
                            : sa
                        );
                        return {
                          ...prev,
                          accounts: nextAccounts,
                          savingsAccounts: nextSav,
                          savingsTransactions: [
                            {
                              id: `stx-${Date.now().toString(36)}`,
                              savingsAccountId: p.savingsAccountId,
                              referenceNo: `SAV-${Date.now().toString(36).toUpperCase()}`,
                              txnType: p.txnType,
                              amount: p.amount.toFixed(2),
                              txnDate: new Date().toISOString().slice(0, 10),
                            },
                            ...prev.savingsTransactions,
                          ],
                        };
                      });
                      return;
                    }
                    if (!sbClient) throw new Error('Supabase not initialized');
                    await rpcSavingsTxn(sbClient, p);
                    await loadWorkspace();
                  }}
                  onTransfer={async (p) => {
                    if (demoMode) {
                      setWorkspace((prev) =>
                        prev
                          ? {
                              ...prev,
                              accounts: applyJournalLinesToAccounts(prev.accounts, [
                                { accountId: p.toAccountId, debit: p.amount, credit: 0 },
                                { accountId: p.fromAccountId, debit: 0, credit: p.amount },
                              ]),
                              transfers: [
                                {
                                  id: `trf-${Date.now().toString(36)}`,
                                  referenceNo: `TRF-${Date.now().toString(36).toUpperCase()}`,
                                  fromAccountId: p.fromAccountId,
                                  toAccountId: p.toAccountId,
                                  amount: p.amount.toFixed(2),
                                  transferChannel: p.transferChannel,
                                  transferDate: new Date().toISOString(),
                                },
                                ...prev.transfers,
                              ],
                            }
                          : prev
                      );
                      return;
                    }
                    if (!sbClient) throw new Error('Supabase not initialized');
                    await rpcTransferFunds(sbClient, p);
                    await loadWorkspace();
                  }}
                  onRecordExpense={async (p) => {
                    if (demoMode) {
                      setWorkspace((prev) => {
                        if (!prev) return prev;
                        const expAcc = prev.accounts.find(
                          (a) => a.accountSubtype === 'operating_expenses'
                        );
                        const paySub =
                          p.paymentChannel === 'pos'
                            ? 'pos'
                            : p.paymentChannel === 'bank_transfer'
                            ? 'bank'
                            : 'cash';
                        const payAcc = prev.accounts.find((a) => a.accountSubtype === paySub);
                        const nextAccounts =
                          expAcc && payAcc
                            ? applyJournalLinesToAccounts(prev.accounts, [
                                { accountId: expAcc.id, debit: p.amount, credit: 0 },
                                { accountId: payAcc.id, debit: 0, credit: p.amount },
                              ])
                            : prev.accounts;
                        return {
                          ...prev,
                          accounts: nextAccounts,
                          expenses: [
                            {
                              id: `exp-${Date.now().toString(36)}`,
                              branchId: p.branchId,
                              expenseNo: `EXP-${Date.now().toString(36).toUpperCase()}`,
                              category: p.category,
                              title: p.title,
                              amount: p.amount.toFixed(2),
                              paymentChannel: p.paymentChannel,
                              expenseDate: new Date().toISOString().slice(0, 10),
                              vendorName: p.vendorName || null,
                            },
                            ...prev.expenses,
                          ],
                        };
                      });
                      return;
                    }
                    if (!sbClient) throw new Error('Supabase not initialized');
                    await rpcRecordExpense(sbClient, p);
                    await loadWorkspace();
                  }}
                  onCreateShareholder={async (s) => {
                    if (demoMode) {
                      setWorkspace((prev) =>
                        prev
                          ? {
                              ...prev,
                              shareholders: [
                                ...prev.shareholders,
                                {
                                  id: `shr-${Date.now().toString(36)}`,
                                  fullName: s.fullName,
                                  phone: s.phone || null,
                                  ownershipPct: String(s.ownershipPct),
                                  totalContributed: '0.00',
                                  totalWithdrawn: '0.00',
                                },
                              ],
                            }
                          : prev
                      );
                      return;
                    }
                    if (!sbClient) throw new Error('Supabase not initialized');
                    await recordSupabaseShareholder(sbClient, s);
                    await loadWorkspace();
                  }}
                  onRecordInvestment={async (inv) => {
                    if (demoMode) {
                      setWorkspace((prev) => {
                        if (!prev) return prev;
                        const isInflow =
                          inv.entryType === 'initial_capital' ||
                          inv.entryType === 'additional_capital';
                        const nextAccounts = applyJournalLinesToAccounts(
                          prev.accounts,
                          isInflow
                            ? [
                                { accountId: inv.cashOrBankAccId, debit: inv.amount, credit: 0 },
                                { accountId: inv.capitalAccId, debit: 0, credit: inv.amount },
                              ]
                            : [
                                { accountId: inv.capitalAccId, debit: inv.amount, credit: 0 },
                                { accountId: inv.cashOrBankAccId, debit: 0, credit: inv.amount },
                              ]
                        );
                        return {
                          ...prev,
                          accounts: nextAccounts,
                          investments: [
                            {
                              id: `invst-${Date.now().toString(36)}`,
                              branchId: inv.branchId,
                              shareholderId: inv.shareholderId || null,
                              referenceNo: `CAP-${Date.now().toString(36).toUpperCase()}`,
                              entryType: inv.entryType,
                              amount: inv.amount.toFixed(2),
                              entryDate: new Date().toISOString().slice(0, 10),
                              notes: inv.notes || null,
                            },
                            ...prev.investments,
                          ],
                        };
                      });
                      return;
                    }
                    if (!sbClient) throw new Error('Supabase not initialized');
                    await recordSupabaseInvestment(sbClient, inv);
                    await loadWorkspace();
                  }}
                />
              )}

              {activeTab === 'charges' && (
                <BankChargesReconView
                  workspace={workspace}
                  activeBranchId={activeBranchId}
                  language={language}
                  onImportBankStatement={async (st) => {
                    const existingDup = workspace.bankStatements.find(
                      (b) =>
                        b.referenceNo.toLowerCase() === st.referenceNo.toLowerCase() &&
                        Math.abs(Number(b.amount) - st.amount) < 0.01
                    );
                    const matchedTxn = workspace.transactions.find(
                      (tItem) =>
                        tItem.referenceNo.toLowerCase() === st.referenceNo.toLowerCase() ||
                        (tItem.accountId === st.accountId &&
                          tItem.direction === st.direction &&
                          Math.abs(Number(tItem.amount) - st.amount) < 0.01 &&
                          tItem.transactionDate.slice(0, 10) === st.statementDate)
                    );
                    const looksLikeCharge =
                      st.direction === 'outflow' &&
                      /fee|charge|vat|sms|stamp|commission/i.test(st.description);

                    const status: 'unmatched' | 'matched' | 'duplicate' | 'missing_charge' =
                      existingDup
                        ? 'duplicate'
                        : matchedTxn
                        ? 'matched'
                        : looksLikeCharge
                        ? 'missing_charge'
                        : 'unmatched';

                    if (demoMode) {
                      setWorkspace((prev) =>
                        prev
                          ? {
                              ...prev,
                              bankStatements: [
                                {
                                  id: `stmt-${Date.now().toString(36)}`,
                                  branchId: st.branchId,
                                  accountId: st.accountId,
                                  statementDate: st.statementDate,
                                  referenceNo: st.referenceNo,
                                  description: st.description,
                                  direction: st.direction,
                                  amount: st.amount.toFixed(2),
                                  matchedTransactionId: matchedTxn?.id || null,
                                  status,
                                },
                                ...prev.bankStatements,
                              ],
                            }
                          : prev
                      );
                      return;
                    }
                    if (!sbClient) throw new Error('Supabase not initialized');
                    await importSupabaseBankStatement(sbClient, {
                      ...st,
                      matchedTxnId: matchedTxn?.id || null,
                      status,
                    });
                    await loadWorkspace();
                  }}
                  onRecordMissingCharge={async (statementId) => {
                    if (demoMode) {
                      setWorkspace((prev) =>
                        prev ? applyDemoMissingBankCharge(prev, statementId) : prev
                      );
                      return;
                    }
                    if (!sbClient) throw new Error('Supabase not initialized');
                    const stmt = workspace.bankStatements.find((s) => s.id === statementId);
                    if (!stmt) return;
                    const chargeAcc = workspace.accounts.find(
                      (a) => a.accountSubtype === 'bank_charges'
                    );
                    await recordSupabaseMissingBankCharge(sbClient, {
                      statementId: stmt.id,
                      branchId: stmt.branchId || activeBranchId,
                      accountId: stmt.accountId,
                      referenceNo: stmt.referenceNo,
                      description: stmt.description,
                      amount: Number(stmt.amount),
                      bankChargeAccId: chargeAcc?.id || '',
                    });
                    await loadWorkspace();
                  }}
                  onSaveReconciliation={async (payload) => {
                    if (demoMode) {
                      setWorkspace((prev) =>
                        prev ? applyDemoSaveReconciliation(prev, payload) : prev
                      );
                      return;
                    }
                    if (!sbClient) throw new Error('Supabase not initialized');
                    await saveSupabaseReconciliation(sbClient, payload);
                    await loadWorkspace();
                  }}
                />
              )}

              {activeTab === 'accounting' && (
                <AccountingClosingView
                  workspace={workspace}
                  activeBranchId={activeBranchId}
                  language={language}
                  onPostJournal={async (p) => {
                    if (demoMode) {
                      setWorkspace((prev) => (prev ? applyDemoJournal(prev, p) : prev));
                      return;
                    }
                    if (!sbClient) throw new Error('Supabase not initialized');
                    await postSupabaseJournal(sbClient, p);
                    await loadWorkspace();
                  }}
                  onSubmitClosing={async (p) => {
                    if (demoMode) {
                      setWorkspace((prev) => (prev ? applyDemoClosing(prev, p) : prev));
                      return;
                    }
                    if (!sbClient) throw new Error('Supabase not initialized');
                    await rpcSubmitDailyClosing(sbClient, p);
                    await loadWorkspace();
                  }}
                  onApproveClosing={async (closingId) => {
                    if (demoMode) {
                      setWorkspace((prev) =>
                        prev
                          ? appendDemoAuditLog(
                              {
                                ...prev,
                                dailyClosings: prev.dailyClosings.map((dc) =>
                                  dc.id === closingId ? { ...dc, status: 'approved' } : dc
                                ),
                              },
                              'daily_closings',
                              'APPROVE',
                              closingId,
                              { status: 'approved' }
                            )
                          : prev
                      );
                      return;
                    }
                    if (!sbClient) throw new Error('Supabase not initialized');
                    await approveSupabaseClosing(sbClient, closingId);
                    await loadWorkspace();
                  }}
                />
              )}

              {activeTab === 'reports' && (
                <ReportsCenterView
                  workspace={workspace}
                  activeBranchId={activeBranchId}
                  language={language}
                />
              )}

              {activeTab === 'staff' && (
                <StaffBranchesView
                  workspace={workspace}
                  activeBranchId={activeBranchId}
                  language={language}
                  onUpdateStaff={async (staffId, updates) => {
                    if (demoMode) {
                      setWorkspace((prev) =>
                        prev
                          ? appendDemoAuditLog(
                              {
                                ...prev,
                                staff: prev.staff.map((st) =>
                                  st.id === staffId ? { ...st, ...updates } : st
                                ),
                              },
                              'profiles',
                              'UPDATE',
                              staffId,
                              updates as Record<string, unknown>
                            )
                          : prev
                      );
                      return;
                    }
                    if (!sbClient) throw new Error('Supabase not initialized');
                    await updateSupabaseStaff(sbClient, staffId, updates);
                    await loadWorkspace();
                  }}
                  onCreateBranch={async (p) => {
                    if (demoMode) {
                      const brId = `br-${Date.now().toString(36)}`;
                      setWorkspace((prev) =>
                        prev
                          ? appendDemoAuditLog(
                              {
                                ...prev,
                                branches: [
                                  ...prev.branches,
                                  {
                                    id: brId,
                                    code: p.code.toUpperCase(),
                                    name: p.name,
                                    city: p.city,
                                    state: p.state,
                                    isHeadOffice: false,
                                    isActive: true,
                                  },
                                ],
                              },
                              'branches',
                              'INSERT',
                              brId,
                              { code: p.code.toUpperCase(), name: p.name }
                            )
                          : prev
                      );
                      return;
                    }
                    if (!sbClient) throw new Error('Supabase not initialized');
                    await createSupabaseBranch(sbClient, p);
                    await loadWorkspace();
                  }}
                  onClockInShift={async (sh) => {
                    if (demoMode) {
                      setWorkspace((prev) =>
                        prev
                          ? {
                              ...prev,
                              staffShifts: [
                                {
                                  id: `shf-${Date.now().toString(36)}`,
                                  branchId: sh.branchId,
                                  staffId: sh.staffId,
                                  clockInAt: new Date().toISOString(),
                                  openingCash: sh.openingCash.toFixed(2),
                                  status: 'open',
                                },
                                ...prev.staffShifts,
                              ],
                            }
                          : prev
                      );
                      return;
                    }
                    if (!sbClient) throw new Error('Supabase not initialized');
                    await clockInSupabaseShift(sbClient, sh);
                    await loadWorkspace();
                  }}
                  onClockOutShift={async (sh) => {
                    if (demoMode) {
                      setWorkspace((prev) =>
                        prev
                          ? {
                              ...prev,
                              staffShifts: prev.staffShifts.map((s) =>
                                s.id === sh.shiftId
                                  ? {
                                      ...s,
                                      clockOutAt: new Date().toISOString(),
                                      closingCash: sh.closingCash.toFixed(2),
                                      variance: (
                                        sh.closingCash - Number(s.openingCash)
                                      ).toFixed(2),
                                      status: 'closed',
                                    }
                                  : s
                              ),
                            }
                          : prev
                      );
                      return;
                    }
                    if (!sbClient) throw new Error('Supabase not initialized');
                    await clockOutSupabaseShift(sbClient, sh);
                    await loadWorkspace();
                  }}
                />
              )}

              {activeTab === 'settings' && (
                <AiSettingsBackupView
                  workspace={workspace}
                  activeBranchId={activeBranchId}
                  language={language}
                  theme={theme}
                  demoMode={demoMode}
                  offlinePendingCount={offlineQueue.length}
                  onChangeLanguage={handleLanguageChange}
                  onToggleTheme={toggleTheme}
                  onUpdateSettings={async (p) => {
                    if (demoMode) {
                      setWorkspace((prev) =>
                        prev && prev.settings
                          ? appendDemoAuditLog(
                              {
                                ...prev,
                                settings: {
                                  ...prev.settings,
                                  businessName: p.businessName,
                                  defaultLanguage: p.defaultLanguage,
                                  vatRate: String(p.vatRate),
                                  taxEnabled: p.taxEnabled,
                                  autoDeductBankCharges: p.autoDeductBankCharges,
                                  allowNegativeStock: p.allowNegativeStock,
                                  receiptHeader: p.receiptHeader,
                                  receiptFooter: p.receiptFooter,
                                  receiptPaperSize: p.receiptPaperSize,
                                },
                              },
                              'settings',
                              'UPDATE',
                              prev.settings.id,
                              { businessName: p.businessName, vatRate: p.vatRate }
                            )
                          : prev
                      );
                      return;
                    }
                    if (!sbClient) throw new Error('Supabase not initialized');
                    await updateSupabaseSettings(sbClient, workspace.settings?.id, p);
                    await loadWorkspace();
                  }}
                  onSaveChargeRule={async (p) => {
                    if (demoMode) {
                      const ruleId = `rule-${Date.now().toString(36)}`;
                      setWorkspace((prev) =>
                        prev
                          ? appendDemoAuditLog(
                              {
                                ...prev,
                                bankChargeRules: [
                                  {
                                    id: ruleId,
                                    branchId: null,
                                    ruleCode: p.ruleCode,
                                    ruleNameEn: p.ruleNameEn,
                                    ruleNameHa: p.ruleNameHa,
                                    chargeCategory: p.chargeCategory,
                                    appliesToChannel: p.appliesToChannel,
                                    appliesDirection: p.appliesDirection,
                                    calculationType: p.calculationType,
                                    flatAmount: String(p.flatAmount),
                                    percentageRate: String(p.percentageRate),
                                    applyVat: p.applyVat,
                                    vatRate: String(p.vatRate),
                                    minAmount: String(p.minAmount),
                                    minCharge: '0',
                                    effectiveFrom: p.effectiveFrom,
                                    isActive: true,
                                  },
                                  ...prev.bankChargeRules,
                                ],
                              },
                              'bank_charge_rules',
                              'INSERT',
                              ruleId,
                              { ruleCode: p.ruleCode }
                            )
                          : prev
                      );
                      return;
                    }
                    if (!sbClient) throw new Error('Supabase not initialized');
                    await saveSupabaseChargeRule(sbClient, p);
                    await loadWorkspace();
                  }}
                  onRestoreBackup={(restored) => {
                    setWorkspace(restored);
                  }}
                />
              )}
            </>
          )}
        </main>
      </div>
    </div>
  );
}
