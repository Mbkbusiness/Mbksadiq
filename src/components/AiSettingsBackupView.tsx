import { useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import { Bell, Download, Moon, Send, Smartphone, Sparkles, Sun, Upload } from 'lucide-react';
import { formatNaira, TRANSLATIONS, type AppLanguage } from '../lib/i18n';
import { computeDailyOverview, computeFinancialOverview } from '../lib/erpAnalytics';
import { buildWorkspaceNotifications } from '../lib/notifications';
import { usePWAInstall } from '../hooks/usePWAInstall';
import type { WorkspacePayload } from '../types/erp';

interface AiSettingsBackupViewProps {
  workspace: WorkspacePayload;
  activeBranchId: string;
  language: AppLanguage;
  theme: 'light' | 'dark';
  demoMode: boolean;
  offlinePendingCount: number;
  onChangeLanguage: (lang: AppLanguage) => void;
  onToggleTheme: () => void;
  onUpdateSettings: (payload: {
    businessName: string;
    defaultLanguage: 'ha' | 'en' | 'ar';
    vatRate: number;
    taxEnabled: boolean;
    autoDeductBankCharges: boolean;
    allowNegativeStock: boolean;
    receiptHeader: string;
    receiptFooter: string;
    receiptPaperSize: '58mm' | '80mm' | 'A4';
  }) => Promise<void>;
  onSaveChargeRule: (payload: {
    ruleCode: string;
    ruleNameEn: string;
    ruleNameHa: string;
    chargeCategory: string;
    appliesToChannel: string;
    appliesDirection: string;
    calculationType: 'flat' | 'percentage' | 'hybrid';
    flatAmount: number;
    percentageRate: number;
    applyVat: boolean;
    vatRate: number;
    minAmount: number;
    effectiveFrom: string;
  }) => Promise<void>;
  onRestoreBackup: (restored: WorkspacePayload) => void;
}

export function AiSettingsBackupView({
  workspace,
  activeBranchId,
  language,
  theme,
  demoMode,
  offlinePendingCount,
  onChangeLanguage,
  onToggleTheme,
  onUpdateSettings,
  onSaveChargeRule,
  onRestoreBackup,
}: AiSettingsBackupViewProps) {
  const t = TRANSLATIONS[language];
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();

  const [subTab, setSubTab] = useState<'ai' | 'notifications' | 'backup' | 'settings'>('ai');

  // AI Assistant state
  const [aiQuestion, setAiQuestion] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiAnswer, setAiAnswer] = useState<string | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);

  // Settings form state
  const [businessName, setBusinessName] = useState(
    workspace.settings?.businessName || 'MBKSADIQ BUSINESS PRO'
  );
  const [defaultLanguage, setDefaultLanguage] = useState<'ha' | 'en' | 'ar'>(
    workspace.settings?.defaultLanguage || language
  );
  const [vatRate, setVatRate] = useState(workspace.settings?.vatRate || '7.5');
  const [taxEnabled, setTaxEnabled] = useState(workspace.settings?.taxEnabled ?? true);
  const [autoDeductBankCharges, setAutoDeductBankCharges] = useState(
    workspace.settings?.autoDeductBankCharges ?? true
  );
  const [allowNegativeStock, setAllowNegativeStock] = useState(
    workspace.settings?.allowNegativeStock ?? false
  );
  const [receiptHeader, setReceiptHeader] = useState(
    workspace.settings?.receiptHeader || 'MBKSADIQ BUSINESS PRO'
  );
  const [receiptFooter, setReceiptFooter] = useState(
    workspace.settings?.receiptFooter || 'Thank you for your patronage'
  );
  const [receiptPaperSize, setReceiptPaperSize] = useState<'58mm' | '80mm' | 'A4'>(
    workspace.settings?.receiptPaperSize || '80mm'
  );

  // Charge Rule form state
  const [ruleCode, setRuleCode] = useState('BANK_TRF_2026');
  const [ruleNameEn, setRuleNameEn] = useState('Bank Transfer Fee');
  const [ruleNameHa, setRuleNameHa] = useState('Kuɗin Transfer na Banki');
  const [chargeCategory, setChargeCategory] = useState('transfer');
  const [appliesToChannel, setAppliesToChannel] = useState('bank_transfer');
  const [appliesDirection, setAppliesDirection] = useState('outflow');
  const [calculationType, setCalculationType] = useState<'flat' | 'percentage' | 'hybrid'>('flat');
  const [flatAmount, setFlatAmount] = useState('25');
  const [percentageRate, setPercentageRate] = useState('0');
  const [applyVat, setApplyVat] = useState(true);
  const [ruleVatRate, setRuleVatRate] = useState('7.5');
  const [minAmount, setMinAmount] = useState('1');
  const [effectiveFrom, setEffectiveFrom] = useState(new Date().toISOString().slice(0, 10));

  // Backup restore preview state
  const [restoreCandidate, setRestoreCandidate] = useState<WorkspacePayload | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const notifications = useMemo(
    () => buildWorkspaceNotifications(workspace, language, offlinePendingCount),
    [workspace, language, offlinePendingCount]
  );

  const askAi = async (customPrompt?: string) => {
    const q = (customPrompt ?? aiQuestion).trim();
    if (!q) return;
    setAiLoading(true);
    setAiError(null);
    setAiAnswer(null);

    const overview = computeFinancialOverview(workspace, activeBranchId);
    const daily = computeDailyOverview(workspace);

    const contextSnapshot = {
      businessName: workspace.settings?.businessName || 'MBKSADIQ BUSINESS PRO',
      currency: 'NGN (₦)',
      branches: workspace.branches.map((b) => ({ code: b.code, name: b.name })),
      financialOverview: overview,
      dailyOverview: daily,
      accounts: workspace.accounts.map((a) => ({
        code: a.code,
        nameEn: a.nameEn,
        subtype: a.accountSubtype,
        balance: a.currentBalance,
      })),
      productsCount: workspace.products.length,
      salesCount: workspace.sales.length,
      bankChargesCount: workspace.bankCharges.length,
      alerts: notifications.slice(0, 10),
    };

    try {
      const res = await fetch('/api/ai/assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: q,
          language,
          context: contextSnapshot,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json?.error || 'AI service unavailable');
      }
      setAiAnswer(json.answer);
      if (!customPrompt) setAiQuestion('');
    } catch (e: any) {
      setAiError(e?.message || 'Unable to contact AI Assistant');
    } finally {
      setAiLoading(false);
    }
  };

  const handleDownloadBackup = () => {
    const json = JSON.stringify(workspace, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `mbksadiq-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setMsg('Full workspace backup JSON downloaded.');
  };

  const handleBackupFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErr(null);
    setMsg(null);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as WorkspacePayload;
      if (!parsed.accounts || !parsed.products || !parsed.branches) {
        throw new Error('Invalid MBKSADIQ backup file structure.');
      }
      setRestoreCandidate(parsed);
    } catch (e: any) {
      setErr(e?.message || 'Could not parse backup file.');
    }
  };

  const handleSaveSettings = async (e: FormEvent) => {
    e.preventDefault();
    setMsg(null);
    setErr(null);
    try {
      await onUpdateSettings({
        businessName,
        defaultLanguage,
        vatRate: Number(vatRate) || 7.5,
        taxEnabled,
        autoDeductBankCharges,
        allowNegativeStock,
        receiptHeader,
        receiptFooter,
        receiptPaperSize,
      });
      setMsg('Settings updated.');
    } catch (e: any) {
      setErr(e?.message || 'Update failed');
    }
  };

  const handleSaveRule = async (e: FormEvent) => {
    e.preventDefault();
    setMsg(null);
    setErr(null);
    try {
      await onSaveChargeRule({
        ruleCode,
        ruleNameEn,
        ruleNameHa,
        chargeCategory,
        appliesToChannel,
        appliesDirection,
        calculationType,
        flatAmount: Number(flatAmount) || 0,
        percentageRate: Number(percentageRate) || 0,
        applyVat,
        vatRate: Number(ruleVatRate) || 7.5,
        minAmount: Number(minAmount) || 0,
        effectiveFrom,
      });
      setMsg('Dynamic bank charge rule saved.');
    } catch (e: any) {
      setErr(e?.message || 'Rule save failed');
    }
  };

  const samplePrompts =
    language === 'ha'
      ? [
          'Ba ni taƙaitaccen riba da asara da kuɗin da ke akwai yanzu.',
          'Waɗanne kaya ne suka kusa ƙarewa ko expiry?',
          'Nawa aka cire na kuɗin banki da POS?',
        ]
      : language === 'ar'
      ? [
          'أعطني ملخص الأرباح والأموال المتاحة حالياً.',
          'ما هي المنتجات التي قاربت على النفاد؟',
          'كم إجمالي رسوم البنك ونقاط البيع المقتطعة؟',
        ]
      : [
          'Give me a profit, cash, and available money summary.',
          'Which products have low stock or upcoming expiry?',
          'How much has been deducted in bank & POS charges?',
        ];

  return (
    <div className="space-y-6">
      {err && (
        <div
          role="alert"
          className="p-3 text-xs font-medium text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 rounded-lg"
        >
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
          { id: 'ai', label: language === 'ha' ? 'AI Mai Taimakon Kasuwanci' : language === 'ar' ? 'مساعد الذكاء التجاري' : 'AI Business Assistant' },
          { id: 'notifications', label: `${language === 'ha' ? 'Sanarwa' : language === 'ar' ? 'التنبيهات' : 'Notifications'} (${notifications.length})` },
          { id: 'backup', label: language === 'ha' ? 'Backup, Restore & PWA' : language === 'ar' ? 'النسخ الاحتياطي والتثبيت' : 'Backup, Restore & PWA' },
          { id: 'settings', label: t.businessSettings },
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

      {subTab === 'ai' && (
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
          <div className="flex items-center gap-2 text-teal-700 dark:text-teal-400">
            <Sparkles className="w-5 h-5" aria-hidden="true" />
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
              {language === 'ha'
                ? 'AI Mai Binciken Bayanan Kasuwanci'
                : language === 'ar'
                ? 'مساعد الأعمال الذكي (مرتبط بقاعدة البيانات)'
                : 'AI Business Assistant (Strictly Grounded in Live Data)'}
            </h3>
          </div>

          <div className="flex flex-wrap gap-2">
            {samplePrompts.map((prompt) => (
              <button
                key={prompt}
                type="button"
                onClick={() => askAi(prompt)}
                className="px-3 py-1.5 text-xs font-medium bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-teal-600 rounded-lg text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                {prompt}
              </button>
            ))}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              askAi();
            }}
            className="flex flex-col sm:flex-row gap-2.5"
          >
            <input
              type="text"
              value={aiQuestion}
              onChange={(e) => setAiQuestion(e.target.value)}
              placeholder={
                language === 'ha'
                  ? 'Yi tambaya game da riba, bashi, sito ko kashe-kashe...'
                  : language === 'ar'
                  ? 'اسأل عن الأرباح أو المخزون أو الديون...'
                  : 'Ask a financial or inventory question...'
              }
              className="flex-1 px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
            />
            <button
              type="submit"
              disabled={aiLoading || !aiQuestion.trim()}
              className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-50 rounded-lg cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" aria-hidden="true" />
              <span>
                {aiLoading
                  ? t.loading
                  : language === 'ha'
                  ? 'Tambayi AI'
                  : language === 'ar'
                  ? 'اسأل الذكاء'
                  : 'Ask AI'}
              </span>
            </button>
          </form>

          {aiError && (
            <div className="p-3 text-xs text-amber-800 dark:text-amber-200 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 rounded-lg">
              {aiError}
            </div>
          )}

          {aiAnswer && (
            <div className="p-4 bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-lg text-sm text-slate-800 dark:text-slate-100 whitespace-pre-wrap leading-relaxed">
              {aiAnswer}
            </div>
          )}
        </section>
      )}

      {subTab === 'notifications' && (
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center gap-2">
            <Bell className="w-4 h-4 text-teal-700 dark:text-teal-400" />
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Notifications Center ({notifications.length})
            </h3>
          </div>
          {notifications.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">{t.noData}</div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {notifications.map((n) => (
                <div key={n.id} className="px-5 py-3.5 flex items-start justify-between gap-4">
                  <div>
                    <div
                      className={`text-sm font-semibold ${
                        n.severity === 'critical'
                          ? 'text-red-600 dark:text-red-400'
                          : n.severity === 'warning'
                          ? 'text-amber-700 dark:text-amber-400'
                          : 'text-slate-900 dark:text-white'
                      }`}
                    >
                      {n.title}
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5">{n.detail}</div>
                  </div>
                  <span className="text-xs font-mono-num text-slate-400">{n.category}</span>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {subTab === 'backup' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Cloud Backup & JSON Restore
            </h3>
            <p className="text-xs text-slate-500">
              Export a complete encrypted-schema JSON snapshot of all branches, ledgers, inventory, sales, and bank charge rules, or verify & restore a previous backup.
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={handleDownloadBackup}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>Download Full JSON Backup</span>
              </button>

              <label className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-lg cursor-pointer">
                <Upload className="w-4 h-4" />
                <span>Verify / Restore Backup File</span>
                <input
                  type="file"
                  accept="application/json"
                  onChange={handleBackupFileChange}
                  className="hidden"
                />
              </label>
            </div>

            {restoreCandidate && (
              <div className="p-4 bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-lg space-y-2 text-xs">
                <div className="font-semibold text-slate-900 dark:text-white">
                  Backup Verified: {restoreCandidate.branches.length} branches ·{' '}
                  {restoreCandidate.products.length} products · {restoreCandidate.sales.length} sales
                </div>
                {demoMode ? (
                  <button
                    type="button"
                    onClick={() => {
                      onRestoreBackup(restoreCandidate);
                      setRestoreCandidate(null);
                      setMsg('Workspace restored from backup snapshot.');
                    }}
                    className="px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 dark:bg-teal-700 rounded cursor-pointer"
                  >
                    Apply Restore to Workspace
                  </button>
                ) : (
                  <div className="text-slate-500">
                    Cloud Supabase workspace is live; import validated successfully. Switch to Demo Preview to test point-in-time snapshot restore safely.
                  </div>
                )}
              </div>
            )}
          </section>

          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
            <div className="flex items-center gap-2">
              <Smartphone className="w-5 h-5 text-teal-700 dark:text-teal-400" />
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                {t.installApp}
              </h3>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Install MBKSADIQ BUSINESS PRO directly onto Android, iPhone, Tablet, or Windows/Mac desktop for instant offline POS queue access and full-screen workspace mode.
            </p>
            {isInstalled ? (
              <div className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                Installed as Standalone App (PWA Active)
              </div>
            ) : isInstallable ? (
              <button
                type="button"
                onClick={install}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-slate-900 dark:bg-teal-700 rounded-lg cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>{t.installApp}</span>
              </button>
            ) : isIOS ? (
              <div className="text-xs text-slate-600 dark:text-slate-300">
                On iPhone / iPad Safari: tap Share button, then choose “Add to Home Screen”.
              </div>
            ) : (
              <div className="text-xs text-slate-500">
                Use your browser’s Install App icon in the address bar (or Chrome menu → Install MBKSADIQ BUSINESS PRO) to install offline.
              </div>
            )}
          </section>
        </div>
      )}

      {subTab === 'settings' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <form
            onSubmit={handleSaveSettings}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                {t.businessSettings}
              </h3>
              <button
                type="button"
                onClick={onToggleTheme}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold border border-slate-200 dark:border-slate-700 rounded-lg cursor-pointer"
              >
                {theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
                <span>{theme === 'dark' ? t.lightMode : t.darkMode}</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Business Name
                </label>
                <input
                  value={businessName}
                  onChange={(e) => setBusinessName(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  {t.languageLabel}
                </label>
                <select
                  value={defaultLanguage}
                  onChange={(e) => {
                    const next = e.target.value as AppLanguage;
                    setDefaultLanguage(next);
                    onChangeLanguage(next);
                  }}
                  className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                >
                  <option value="ha">{t.hausa}</option>
                  <option value="en">{t.english}</option>
                  <option value="ar">{t.arabic}</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  VAT Rate (%)
                </label>
                <input
                  type="number"
                  step="0.1"
                  value={vatRate}
                  onChange={(e) => setVatRate(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono-num bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Receipt Paper Size
                </label>
                <select
                  value={receiptPaperSize}
                  onChange={(e) => setReceiptPaperSize(e.target.value as any)}
                  className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                >
                  <option value="80mm">80mm Thermal</option>
                  <option value="58mm">58mm Thermal</option>
                  <option value="A4">A4 Invoice</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Receipt Header
                </label>
                <input
                  value={receiptHeader}
                  onChange={(e) => setReceiptHeader(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Receipt Footer
                </label>
                <input
                  value={receiptFooter}
                  onChange={(e) => setReceiptFooter(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
            </div>

            <div className="space-y-2 text-xs">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={taxEnabled}
                  onChange={(e) => setTaxEnabled(e.target.checked)}
                />
                <span>Enable VAT / Tax calculation</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoDeductBankCharges}
                  onChange={(e) => setAutoDeductBankCharges(e.target.checked)}
                />
                <span>Auto-deduct dynamic bank & POS charges</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={allowNegativeStock}
                  onChange={(e) => setAllowNegativeStock(e.target.checked)}
                />
                <span>Allow selling when stock reaches zero</span>
              </label>
            </div>

            <button
              type="submit"
              className="px-4 py-2 text-xs font-semibold text-white bg-teal-700 rounded-lg cursor-pointer"
            >
              {t.save}
            </button>
          </form>

          <form
            onSubmit={handleSaveRule}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3 h-fit"
          >
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
              {t.addChargeRule}
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                required
                value={ruleCode}
                onChange={(e) => setRuleCode(e.target.value)}
                placeholder="Rule Code"
                className="px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              />
              <input
                required
                value={ruleNameEn}
                onChange={(e) => setRuleNameEn(e.target.value)}
                placeholder="Rule Name (EN)"
                className="px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              />
              <input
                required
                value={ruleNameHa}
                onChange={(e) => setRuleNameHa(e.target.value)}
                placeholder="Rule Name (HA)"
                className="px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              />
              <select
                value={chargeCategory}
                onChange={(e) => setChargeCategory(e.target.value)}
                className="px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              >
                <option value="transfer">Transfer Fee</option>
                <option value="pos">POS Fee</option>
                <option value="stamp_duty">Stamp Duty</option>
                <option value="sms_alert">SMS Alert</option>
                <option value="maintenance">Maintenance Fee</option>
              </select>
              <select
                value={appliesToChannel}
                onChange={(e) => setAppliesToChannel(e.target.value)}
                className="px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              >
                <option value="bank_transfer">Bank Transfer</option>
                <option value="pos">POS Terminal</option>
                <option value="all_bank">All Bank Channels</option>
              </select>
              <select
                value={appliesDirection}
                onChange={(e) => setAppliesDirection(e.target.value)}
                className="px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              >
                <option value="outflow">Outflow</option>
                <option value="inflow">Inflow</option>
                <option value="both">Both</option>
              </select>
              <select
                value={calculationType}
                onChange={(e) => setCalculationType(e.target.value as any)}
                className="px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              >
                <option value="flat">Flat Fee ({formatNaira(flatAmount)})</option>
                <option value="percentage">Percentage</option>
                <option value="hybrid">Flat + Percentage</option>
              </select>
              <input
                type="number"
                step="0.01"
                value={flatAmount}
                onChange={(e) => setFlatAmount(e.target.value)}
                placeholder="Flat ₦"
                className="px-3 py-2 text-sm font-mono-num bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              />
              <input
                type="number"
                step="0.01"
                value={percentageRate}
                onChange={(e) => setPercentageRate(e.target.value)}
                placeholder="Rate %"
                className="px-3 py-2 text-sm font-mono-num bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              />
              <input
                type="number"
                value={minAmount}
                onChange={(e) => setMinAmount(e.target.value)}
                placeholder="Min Txn Amount (₦)"
                className="px-3 py-2 text-sm font-mono-num bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              />
              <input
                type="date"
                value={effectiveFrom}
                onChange={(e) => setEffectiveFrom(e.target.value)}
                className="px-3 py-2 text-sm font-mono-num bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              />
              <div className="flex items-center gap-2 text-xs">
                <input
                  id="rule-vat"
                  type="checkbox"
                  checked={applyVat}
                  onChange={(e) => setApplyVat(e.target.checked)}
                />
                <label htmlFor="rule-vat">Apply VAT</label>
                <input
                  type="number"
                  step="0.1"
                  value={ruleVatRate}
                  onChange={(e) => setRuleVatRate(e.target.value)}
                  className="w-16 px-2 py-1 text-xs font-mono-num bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded"
                />
                <span>%</span>
              </div>
            </div>
            <button
              type="submit"
              className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 dark:bg-teal-700 rounded-lg cursor-pointer"
            >
              {t.addChargeRule}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
