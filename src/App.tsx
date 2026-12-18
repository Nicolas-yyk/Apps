import React, { useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import {
  CalendarDays,
  CreditCard,
  FileText,
  Settings,
  WifiOff,
} from 'lucide-react';
import { AgendaView } from './components/AgendaView';
import { AuthScreen } from './components/AuthScreen';
import { BillingView, type BillingStatusData } from './components/BillingView';
import { PWAInstallBanner, PWAInstallButton } from './components/PWAInstallButton';
import { QuotesView } from './components/QuotesView';
import { SettingsView, type AgendaViewMode } from './components/SettingsView';
import { auth } from './firebase';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import {
  deleteAppointmentFromCloud,
  ensureUserProfile,
  saveAppointmentToCloud,
  subscribeUserAppointments,
  type UserTrialProfile,
} from './services/firestoreAgenda';
import {
  deleteClientFromCloud,
  deleteQuoteFromCloud,
  loadCompanyProfile,
  saveClientToCloud,
  saveCompanyProfileToCloud,
  saveQuoteToCloud,
  subscribeUserClients,
  subscribeUserQuotes,
} from './services/firestoreQuotes';
import {
  Appointment,
  loadAppointments,
  saveAppointments,
} from './types/agenda';
import {
  EMPTY_COMPANY_PROFILE,
  type CompanyProfile,
  type Quote,
  type QuoteClient,
} from './types/quotes';
import {
  checkLocalMorningFallbackNotification,
  disableDailyMorningPush,
  enableDailyMorningPush,
  enableNtfyChannel,
  fetchNotificationSettings,
  sendTestNtfyNotification,
  sendTestPushNotification,
  syncAppointmentsForNotifications,
  updateNotificationSchedule,
  type NotificationSettingsState,
} from './services/notifications';

type ActiveTab = 'agenda' | 'quotes' | 'billing' | 'settings';

const THEME_STORAGE_KEY = 'agenda-tecnica-theme';
const VIEW_MODE_KEY = 'agenda-tecnica-view-mode';

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [trialProfile, setTrialProfile] = useState<UserTrialProfile | null>(null);
  const [billing, setBilling] = useState<BillingStatusData | null>(null);
  const [profileLoading, setProfileLoading] = useState(false);

  const [activeTab, setActiveTab] = useState<ActiveTab>('agenda');
  const [settingsFromQuotes, setSettingsFromQuotes] = useState(false);
  const [agendaViewMode, setAgendaViewMode] = useState<AgendaViewMode>(() => {
    try {
      return localStorage.getItem(VIEW_MODE_KEY) === 'calendar' ? 'calendar' : 'list';
    } catch {
      return 'list';
    }
  });
  const [items, setItems] = useState<Appointment[]>(() => loadAppointments());
  const [companyProfile, setCompanyProfile] = useState<CompanyProfile>(EMPTY_COMPANY_PROFILE);
  const [clients, setClients] = useState<QuoteClient[]>([]);
  const [quotes, setQuotes] = useState<Quote[]>([]);
  const [notificationSettings, setNotificationSettings] =
    useState<NotificationSettingsState | null>(null);
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(THEME_STORAGE_KEY);
      if (saved === 'dark') return true;
      if (saved === 'light') return false;
      return window.matchMedia('(prefers-color-scheme: dark)').matches;
    } catch {
      return false;
    }
  });

  const migratedLocalRef = useRef<string | null>(null);
  const isOnline = useOnlineStatus();

  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem(THEME_STORAGE_KEY, darkMode ? 'dark' : 'light');
    } catch {
      // Ignore storage errors
    }
  }, [darkMode]);

  const handleChangeAgendaViewMode = useCallback((next: AgendaViewMode) => {
    setAgendaViewMode(next);
    try {
      localStorage.setItem(VIEW_MODE_KEY, next);
    } catch {
      // Ignore storage errors
    }
  }, []);

  const fetchBillingStatus = useCallback(async (currentUser: User) => {
    try {
      const token = await currentUser.getIdToken();
      const res = await fetch('/api/billing/status', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = (await res.json()) as BillingStatusData;
        setBilling(data);
      }
    } catch {
      // Keep fallback state when offline
    }
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (fbUser) => {
      setUser(fbUser);
      setAuthReady(true);
      if (!fbUser) {
        setTrialProfile(null);
        setBilling(null);
        setCompanyProfile(EMPTY_COMPANY_PROFILE);
        setClients([]);
        setQuotes([]);
        setNotificationSettings(null);
        migratedLocalRef.current = null;
      }
    });
    return unsub;
  }, []);

  useEffect(() => {
    if (!authReady || !user || !user.emailVerified) return;

    let active = true;
    setProfileLoading(true);

    Promise.all([
      ensureUserProfile(user),
      fetchBillingStatus(user),
      fetchNotificationSettings(user),
    ])
      .then(([profile, , notifSettings]) => {
        if (!active) return;
        setTrialProfile(profile);
        if (notifSettings) setNotificationSettings(notifSettings);
      })
      .finally(() => {
        if (active) setProfileLoading(false);
      });

    return () => {
      active = false;
    };
  }, [authReady, user, fetchBillingStatus]);

  useEffect(() => {
    if (!authReady || !user || !user.emailVerified) return;

    const uid = user.uid;
    const unsub = subscribeUserAppointments(uid, (cloudItems) => {
      if (migratedLocalRef.current !== uid) {
        migratedLocalRef.current = uid;
        const localOnly = loadAppointments();
        if (cloudItems.length === 0 && localOnly.length > 0) {
          void Promise.all(localOnly.map((it) => saveAppointmentToCloud(uid, it, false)));
          return;
        }
      }
      setItems(cloudItems);
      saveAppointments(cloudItems);
    });

    return unsub;
  }, [authReady, user]);

  useEffect(() => {
    if (!authReady || !user || !user.emailVerified) return;

    const timer = window.setTimeout(() => {
      void syncAppointmentsForNotifications(user, items);
    }, 600);

    return () => window.clearTimeout(timer);
  }, [authReady, user, items]);

  useEffect(() => {
    const enabled = Boolean(notificationSettings?.enabled);
    if (!enabled) return;

    const hour = notificationSettings?.notifyHour ?? 7;
    const minute = notificationSettings?.notifyMinute ?? 0;

    void checkLocalMorningFallbackNotification(items, enabled, hour, minute);
    const intervalId = window.setInterval(() => {
      void checkLocalMorningFallbackNotification(items, enabled, hour, minute);
    }, 60 * 1000);

    return () => window.clearInterval(intervalId);
  }, [
    items,
    notificationSettings?.enabled,
    notificationSettings?.notifyHour,
    notificationSettings?.notifyMinute,
  ]);

  useEffect(() => {
    if (!authReady || !user || !user.emailVerified) return;

    let active = true;
    loadCompanyProfile(user.uid)
      .then((profile) => {
        if (active) setCompanyProfile(profile);
      })
      .catch(() => {
        // Keep default empty profile on transient failure
      });

    const unsubClients = subscribeUserClients(user.uid, setClients);
    const unsubQuotes = subscribeUserQuotes(user.uid, setQuotes);

    return () => {
      active = false;
      unsubClients();
      unsubQuotes();
    };
  }, [authReady, user]);

  const handleVerifiedRefresh = async () => {
    if (!auth.currentUser) return;
    await auth.currentUser.reload();
    const refreshed = auth.currentUser;
    setUser(refreshed ? ({ ...refreshed } as User) : null);
  };

  const handleSaveItem = async (nextItem: Appointment) => {
    const exists = items.some((x) => x.id === nextItem.id);
    setItems((prev) => {
      const updated = exists
        ? prev.map((x) => (x.id === nextItem.id ? nextItem : x))
        : [...prev, nextItem];
      saveAppointments(updated);
      return updated;
    });
    if (user?.uid && user.emailVerified) {
      await saveAppointmentToCloud(user.uid, nextItem, exists);
    }
  };

  const handleDeleteItem = async (id: string) => {
    setItems((prev) => {
      const updated = prev.filter((x) => x.id !== id);
      saveAppointments(updated);
      return updated;
    });
    if (user?.uid && user.emailVerified) {
      await deleteAppointmentFromCloud(user.uid, id);
    }
  };

  const handleRestoreItems = (imported: Appointment[]): number => {
    const existingIds = new Set(items.map((i) => i.id));
    const toAdd = imported.filter(
      (i) => i && typeof i.id === 'string' && typeof i.nome === 'string' && !existingIds.has(i.id)
    );
    if (toAdd.length === 0) return 0;
    const updated = [...items, ...toAdd];
    saveAppointments(updated);
    setItems(updated);
    if (user?.uid && user.emailVerified) {
      void Promise.all(toAdd.map((it) => saveAppointmentToCloud(user.uid, it, false)));
    }
    return toAdd.length;
  };

  const handleSaveCompany = async (profile: CompanyProfile) => {
    setCompanyProfile(profile);
    if (user?.uid && user.emailVerified) {
      await saveCompanyProfileToCloud(user.uid, profile);
    }
  };

  const handleSaveClient = async (client: QuoteClient) => {
    const exists = clients.some((c) => c.id === client.id);
    setClients((prev) => {
      const next = exists
        ? prev.map((c) => (c.id === client.id ? client : c))
        : [...prev, client];
      next.sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
      return next;
    });
    if (user?.uid && user.emailVerified) {
      await saveClientToCloud(user.uid, client, exists);
    }
  };

  const handleDeleteClient = async (clientId: string) => {
    setClients((prev) => prev.filter((c) => c.id !== clientId));
    if (user?.uid && user.emailVerified) {
      await deleteClientFromCloud(user.uid, clientId);
    }
  };

  const handleSaveQuote = async (quote: Quote) => {
    const exists = quotes.some((q) => q.id === quote.id);
    setQuotes((prev) => {
      const next = exists
        ? prev.map((q) => (q.id === quote.id ? quote : q))
        : [quote, ...prev];
      return next;
    });
    if (user?.uid && user.emailVerified) {
      await saveQuoteToCloud(user.uid, quote, exists);
    }
  };

  const handleDeleteQuote = async (quoteId: string) => {
    setQuotes((prev) => prev.filter((q) => q.id !== quoteId));
    if (user?.uid && user.emailVerified) {
      await deleteQuoteFromCloud(user.uid, quoteId);
    }
  };

  const selectTab = (next: ActiveTab, fromQuotes = false) => {
    setSettingsFromQuotes(next === 'settings' && fromQuotes);
    setActiveTab(next);
  };

  if (!authReady) {
    return (
      <div className="min-h-dvh bg-[#f5f6f8] dark:bg-[#12151b] flex flex-col items-center justify-center gap-3 p-4">
        <img
          src="/assets/aistudio/nk_icone_fundo_preto_redondo_ac7afd34.png"
          alt="Logo NK"
          className="w-14 h-14 rounded-full object-cover ring-1 ring-amber-400/40"
        />
        <p className="text-sm font-medium text-slate-600 dark:text-slate-400">
          Carregando sua conta...
        </p>
      </div>
    );
  }

  if (!user || !user.emailVerified) {
    return (
      <AuthScreen
        unverifiedUser={user && !user.emailVerified ? user : null}
        onVerifiedRefresh={handleVerifiedRefresh}
      />
    );
  }

  const trialActive = trialProfile?.trialActive ?? true;
  const isPaidActive = billing?.planStatus === 'active';
  const hasFullAccess = trialActive || isPaidActive;
  const effectiveTab: ActiveTab =
    !hasFullAccess && activeTab !== 'billing' && activeTab !== 'settings' ? 'billing' : activeTab;

  return (
    <div className="min-h-dvh bg-[#f5f6f8] dark:bg-[#12151b] text-[#1b1f27] dark:text-[#eceef2] flex flex-col">
      <header className="bg-white/95 dark:bg-[#1b2029]/95 border-b border-slate-200 dark:border-slate-800 sm:sticky sm:top-0 z-30 backdrop-blur-md">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4 sm:gap-8">
          <div className="flex items-center gap-2.5 shrink-0">
            <img
              src="/assets/aistudio/nk_icone_fundo_preto_redondo_ac7afd34.png"
              alt="Logo NK"
              className="w-8 h-8 rounded-full object-cover ring-1 ring-amber-400/40 shrink-0"
            />
            <span className="text-base sm:text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap">
              Agenda Técnica
            </span>
          </div>

          <nav className="hidden sm:flex items-center gap-6" aria-label="Navegação principal">
            <button
              type="button"
              onClick={() => selectTab('agenda')}
              className={`min-h-[40px] px-1 text-sm font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                effectiveTab === 'agenda'
                  ? 'border-[#1f5fd6] text-[#1f5fd6] dark:border-[#5b9bff] dark:text-[#5b9bff]'
                  : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              Agenda
            </button>
            <button
              type="button"
              onClick={() => selectTab('quotes')}
              className={`min-h-[40px] px-1 text-sm font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                effectiveTab === 'quotes'
                  ? 'border-[#1f5fd6] text-[#1f5fd6] dark:border-[#5b9bff] dark:text-[#5b9bff]'
                  : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              Orçamentos
            </button>
            <button
              type="button"
              onClick={() => selectTab('billing')}
              className={`min-h-[40px] px-1 text-sm font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                effectiveTab === 'billing'
                  ? 'border-[#1f5fd6] text-[#1f5fd6] dark:border-[#5b9bff] dark:text-[#5b9bff]'
                  : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              Assinatura
            </button>
            <button
              type="button"
              onClick={() => selectTab('settings')}
              className={`min-h-[40px] px-1 text-sm font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                effectiveTab === 'settings'
                  ? 'border-[#1f5fd6] text-[#1f5fd6] dark:border-[#5b9bff] dark:text-[#5b9bff]'
                  : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              Configurações
            </button>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton compact />
          </div>
        </div>
      </header>

      <PWAInstallBanner variant="bar" />

      {!profileLoading && trialProfile && !isPaidActive && effectiveTab !== 'billing' && (
        <div className="bg-[#1f5fd6]/8 dark:bg-[#5b9bff]/10 border-b border-slate-200 dark:border-slate-800">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-2 flex items-center justify-between gap-3 text-xs">
            <span className="text-slate-700 dark:text-slate-200 truncate">
              {trialActive
                ? `Teste grátis de 7 dias: ${trialProfile.trialRemainingDays} ${
                    trialProfile.trialRemainingDays === 1 ? 'dia restante' : 'dias restantes'
                  } · Depois R$ 9,80/mês`
                : 'Período gratuito encerrado · Renove por R$ 9,80/mês'}
            </span>
            <button
              type="button"
              onClick={() => selectTab('billing')}
              className="font-semibold text-[#1f5fd6] dark:text-[#5b9bff] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              Assinar agora
            </button>
          </div>
        </div>
      )}

      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 py-5 sm:py-7 pb-24 sm:pb-10">
        {effectiveTab === 'agenda' ? (
          <AgendaView
            items={items}
            viewMode={agendaViewMode}
            onChangeViewMode={handleChangeAgendaViewMode}
            onSaveItem={handleSaveItem}
            onDeleteItem={handleDeleteItem}
            onRestoreItems={handleRestoreItems}
          />
        ) : effectiveTab === 'quotes' ? (
          <QuotesView
            company={companyProfile}
            clients={clients}
            quotes={quotes}
            onOpenCompanySettings={() => selectTab('settings', true)}
            onSaveClient={handleSaveClient}
            onDeleteClient={handleDeleteClient}
            onSaveQuote={handleSaveQuote}
            onDeleteQuote={handleDeleteQuote}
          />
        ) : effectiveTab === 'billing' ? (
          <BillingView
            user={user}
            trialEndsAt={trialProfile?.trialEndsAt ?? null}
            trialRemainingDays={trialProfile?.trialRemainingDays ?? 7}
            trialActive={trialActive}
            billing={billing}
            onRefreshBilling={() => fetchBillingStatus(user)}
          />
        ) : (
          <SettingsView
            user={user}
            darkMode={darkMode}
            onChangeDarkMode={setDarkMode}
            agendaViewMode={agendaViewMode}
            onChangeAgendaViewMode={handleChangeAgendaViewMode}
            notificationSettings={notificationSettings}
            onEnableNotifications={async (hour, minute) => {
              if (!user) return;
              const next = await enableDailyMorningPush(user, items, hour, minute);
              setNotificationSettings(next);
            }}
            onEnableDirectPhoneChannel={async (hour, minute) => {
              if (!user) return;
              const next = await enableNtfyChannel(user, items, hour, minute);
              setNotificationSettings(next);
            }}
            onUpdateNotificationTime={async (hour, minute) => {
              if (!user) return;
              const next = await updateNotificationSchedule(user, hour, minute);
              setNotificationSettings(next);
            }}
            onDisableNotifications={async () => {
              if (!user) return;
              await disableDailyMorningPush(user);
              setNotificationSettings((prev) =>
                prev
                  ? {
                      ...prev,
                      enabled: false,
                      pushEnabled: false,
                      ntfyEnabled: false,
                      ntfyTopic: null,
                      subscriptionCount: 0,
                    }
                  : {
                      enabled: false,
                      pushEnabled: false,
                      ntfyEnabled: false,
                      ntfyTopic: null,
                      notifyHour: 7,
                      notifyMinute: 0,
                      timeZone: 'America/Sao_Paulo',
                      subscriptionCount: 0,
                      lastSentDate: null,
                    }
              );
            }}
            onSendTestNotification={async () => {
              if (!user) return;
              const mode = notificationSettings?.pushEnabled
                ? 'push'
                : notificationSettings?.ntfyEnabled
                ? 'ntfy'
                : 'local';
              await sendTestPushNotification(user, mode);
            }}
            onSendTestNtfy={async () => {
              if (!user) return;
              await sendTestNtfyNotification(user);
            }}
            company={companyProfile}
            onSaveCompany={handleSaveCompany}
            items={items}
            onRestoreItems={handleRestoreItems}
            onSignOut={() => signOut(auth)}
            openedFromQuotes={settingsFromQuotes}
            onReturnToQuotes={() => selectTab('quotes')}
          />
        )}
      </main>

      {!isOnline && (
        <div className="fixed bottom-20 sm:bottom-5 left-4 z-40 inline-flex items-center gap-2 rounded-xl bg-amber-600 px-3.5 py-2 text-xs font-semibold text-white shadow-lg">
          <WifiOff className="w-3.5 h-3.5 shrink-0" />
          <span>Modo offline — dados salvos no aparelho</span>
        </div>
      )}

      <nav
        className="sm:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-[#1b2029]/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 pb-safe"
        aria-label="Navegação inferior"
      >
        <div className="grid grid-cols-4 h-16">
          <button
            type="button"
            onClick={() => selectTab('agenda')}
            className={`flex flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors cursor-pointer ${
              effectiveTab === 'agenda'
                ? 'text-[#1f5fd6] dark:text-[#5b9bff]'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            <CalendarDays className="w-5 h-5" />
            <span>Agenda</span>
          </button>

          <button
            type="button"
            onClick={() => selectTab('quotes')}
            className={`flex flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors cursor-pointer ${
              effectiveTab === 'quotes'
                ? 'text-[#1f5fd6] dark:text-[#5b9bff]'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            <FileText className="w-5 h-5" />
            <span>Orçamentos</span>
          </button>

          <button
            type="button"
            onClick={() => selectTab('billing')}
            className={`flex flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors cursor-pointer ${
              effectiveTab === 'billing'
                ? 'text-[#1f5fd6] dark:text-[#5b9bff]'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            <CreditCard className="w-5 h-5" />
            <span>Assinatura</span>
          </button>

          <button
            type="button"
            onClick={() => selectTab('settings')}
            className={`flex flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors cursor-pointer ${
              effectiveTab === 'settings'
                ? 'text-[#1f5fd6] dark:text-[#5b9bff]'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            <Settings className="w-5 h-5" />
            <span>Ajustes</span>
          </button>
        </div>
      </nav>
    </div>
  );
}
