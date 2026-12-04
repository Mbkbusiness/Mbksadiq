import { useState, type FormEvent } from 'react';
import { Building2, Globe, KeyRound, Mail, Moon, Play, ShieldCheck, Sun } from 'lucide-react';
import { TRANSLATIONS, type AppLanguage } from '../lib/i18n';

interface SignInViewProps {
  language: AppLanguage;
  theme: 'light' | 'dark';
  supabaseReady: boolean;
  onChangeLanguage: (lang: AppLanguage) => void;
  onToggleTheme: () => void;
  onEmailSignIn: (email: string, password: string) => Promise<void>;
  onEmailSignUp: (fullName: string, email: string, password: string) => Promise<void>;
  onForgotPassword: (email: string) => Promise<void>;
  onGoogleSignIn: () => Promise<void>;
  onEnterDemo: () => void;
  loading: boolean;
  error: string | null;
  info: string | null;
}

export function SignInView({
  language,
  theme,
  supabaseReady,
  onChangeLanguage,
  onToggleTheme,
  onEmailSignIn,
  onEmailSignUp,
  onForgotPassword,
  onGoogleSignIn,
  onEnterDemo,
  loading,
  error,
  info,
}: SignInViewProps) {
  const t = TRANSLATIONS[language];
  const [mode, setMode] = useState<'signin' | 'signup' | 'forgot'>('signin');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (mode === 'signin') {
      await onEmailSignIn(email.trim(), password);
    } else if (mode === 'signup') {
      await onEmailSignUp(fullName.trim(), email.trim(), password);
    } else {
      await onForgotPassword(email.trim());
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col justify-between">
      <header className="w-full border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3 whitespace-nowrap shrink-0">
            <Building2 className="w-5 h-5 text-teal-700 dark:text-teal-400" aria-hidden="true" />
            <span className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-white">
              {t.appName}
            </span>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={theme === 'dark' ? t.lightMode : t.darkMode}
              className="p-2 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            <div
              className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg"
              role="group"
              aria-label={t.languageLabel}
            >
              {(['ha', 'en', 'ar'] as AppLanguage[]).map((lang) => (
                <button
                  key={lang}
                  type="button"
                  onClick={() => onChangeLanguage(lang)}
                  className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    language === lang
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {lang === 'ha' ? t.hausa : lang === 'en' ? t.english : t.arabic}
                </button>
              ))}
            </div>
          </div>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-4 sm:px-6 py-8">
        <div className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <section className="lg:col-span-6 p-8 sm:p-10 flex flex-col justify-between bg-slate-900 text-white">
            <div>
              <p className="text-xs font-medium text-teal-300 tracking-wide">
                {t.ownerLabel} · {t.currency}
              </p>
              <h1 className="mt-3 font-display text-3xl sm:text-4xl font-bold tracking-tight leading-tight text-balance">
                {t.appName}
              </h1>
              <p className="mt-4 text-sm sm:text-base text-slate-300 leading-relaxed max-w-lg">
                {t.subtitle}
              </p>
            </div>

            <div className="mt-10 pt-6 border-t border-slate-800 grid grid-cols-2 gap-6 text-xs text-slate-300">
              <div>
                <div className="font-semibold text-white">
                  {language === 'ha'
                    ? 'Lissafin Double-Entry'
                    : language === 'ar'
                    ? 'المحاسبة المزدوجة'
                    : 'Double-Entry Ledger'}
                </div>
                <div className="mt-1 text-slate-400">
                  {language === 'ha'
                    ? 'Debit da Credit suna daidaituwa ta atomatik a Supabase.'
                    : language === 'ar'
                    ? 'توازن تلقائي للمدين والدائن عبر جميع المعاملات السحابية.'
                    : 'Balanced debits and credits enforced across every posting.'}
                </div>
              </div>
              <div>
                <div className="font-semibold text-white">
                  {language === 'ha'
                    ? 'Kuɗin Banki & Offline Sync'
                    : language === 'ar'
                    ? 'رسوم البنك والمزامنة'
                    : 'Dynamic Charges & Offline'}
                </div>
                <div className="mt-1 text-slate-400">
                  {language === 'ha'
                    ? 'Cire kuɗin banki/POS ta atomatik da aiki ba tare da intanet ba.'
                    : language === 'ar'
                    ? 'خصم تلقائي لرسوم البنك ونقاط البيع مع العمل دون إنترنت.'
                    : 'Automated NGN bank/POS charge rules with offline queue sync.'}
                </div>
              </div>
            </div>
          </section>

          <section className="lg:col-span-6 p-8 sm:p-10 flex flex-col justify-center bg-white dark:bg-slate-900">
            <div className="flex items-center gap-2 text-teal-700 dark:text-teal-400 text-xs font-semibold">
              <ShieldCheck className="w-4 h-4" aria-hidden="true" />
              <span>
                {language === 'ha'
                  ? 'Haɗin Supabase Cloud & Tsaro'
                  : language === 'ar'
                  ? 'مصادقة Supabase والأمان السحابي'
                  : 'Supabase Auth & Enterprise RLS'}
              </span>
            </div>

            <h2 className="mt-3 font-display text-2xl font-bold text-slate-900 dark:text-white">
              {t.signInTitle}
            </h2>
            <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              {t.signInDesc}
            </p>

            {!supabaseReady && (
              <div className="mt-4 p-3.5 text-xs text-amber-900 dark:text-amber-200 bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 rounded-lg leading-relaxed">
                {t.supabaseSetupBanner}
              </div>
            )}

            {error && (
              <div
                role="alert"
                className="mt-4 p-3 text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 rounded-lg"
              >
                {error}
              </div>
            )}

            {info && (
              <div className="mt-4 p-3 text-xs text-teal-800 dark:text-teal-200 bg-teal-50 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-800 rounded-lg">
                {info}
              </div>
            )}

            <div className="mt-5 flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
              <button
                type="button"
                onClick={() => setMode('signin')}
                className={`flex-1 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                  mode === 'signin'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                {t.signInButton}
              </button>
              <button
                type="button"
                onClick={() => setMode('signup')}
                className={`flex-1 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                  mode === 'signup'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                {t.signUpButton}
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-4 space-y-3">
              {mode === 'signup' && (
                <div>
                  <label htmlFor="auth-fullname" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    {t.fullNameLabel}
                  </label>
                  <input
                    id="auth-fullname"
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Malam Sadiq"
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-600"
                  />
                </div>
              )}

              <div>
                <label htmlFor="auth-email" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  {t.emailLabel}
                </label>
                <input
                  id="auth-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@mbksadiq.com"
                  className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
              </div>

              {mode !== 'forgot' && (
                <div>
                  <label htmlFor="auth-password" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    {t.passwordLabel}
                  </label>
                  <input
                    id="auth-password"
                    type="password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-600"
                  />
                </div>
              )}

              <button
                type="submit"
                disabled={loading || !supabaseReady}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-50 rounded-lg transition-colors cursor-pointer"
              >
                {mode === 'forgot' ? (
                  <Mail className="w-4 h-4" aria-hidden="true" />
                ) : (
                  <KeyRound className="w-4 h-4" aria-hidden="true" />
                )}
                <span>
                  {loading
                    ? t.signingIn
                    : mode === 'signin'
                    ? t.signInButton
                    : mode === 'signup'
                    ? t.signUpButton
                    : t.forgotPasswordButton}
                </span>
              </button>

              {mode !== 'forgot' ? (
                <button
                  type="button"
                  onClick={() => setMode('forgot')}
                  className="text-xs font-medium text-teal-700 dark:text-teal-400 hover:underline cursor-pointer"
                >
                  {t.forgotPasswordButton}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setMode('signin')}
                  className="text-xs font-medium text-slate-600 dark:text-slate-400 hover:underline cursor-pointer"
                >
                  {t.signInButton}
                </button>
              )}
            </form>

            <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={onGoogleSignIn}
                disabled={loading || !supabaseReady}
                className="inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-50 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
              >
                <Globe className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{t.googleSignInButton}</span>
              </button>

              <button
                type="button"
                onClick={onEnterDemo}
                className="inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-teal-800 dark:text-teal-200 bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-800 hover:bg-teal-100 dark:hover:bg-teal-900/60 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
              >
                <Play className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{t.demoModeButton}</span>
              </button>
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}
