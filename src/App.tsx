import React, { useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import { AgendaView } from './components/AgendaView';
import { AppShell, type NavSection } from './components/AppShell';
import { AppointmentModal } from './components/AppointmentModal';
import { AuthScreen } from './components/AuthScreen';
import { BillingView, type BillingStatusData } from './components/BillingView';
import { DashboardView } from './components/DashboardView';
import { MoreView } from './components/MoreView';
import { QuoteModal } from './components/QuoteModal';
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

const THEME_STORAGE_KEY = 'agenda-tecnica-theme';
const VIEW_MODE_KEY = 'agenda-tecnica-view-mode';

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [trialProfile, setTrialProfile] = useState<UserTrialProfile | null>(null);
  const [billing, setBilling] = useState<BillingStatusData | null>(null);
  const [profileLoading, setProfileLoading] = useState(false);

  const [activeSection, setActiveSection] = useState<NavSection>('home');
  const [settingsFromQuotes, setSettingsFromQuotes] = useState(false);
  const [openNewClientSignal, setOpenNewClientSignal] = useState(0);

  // Shared quick modals triggered directly from Dashboard
  const [dashAppointmentModalOpen, setDashAppointmentModalOpen] = useState(false);
  const [dashEditingAppointment, setDashEditingAppointment] =
    useState<Appointment | null>(null);
  const [dashQuoteModalOpen, setDashQuoteModalOpen] = useState(false);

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

    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', darkMode ? '#0B1220' : '#F4F7FB');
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

  const navigateTo = (next: NavSection, fromQuotes = false) => {
    setSettingsFromQuotes(next === 'settings' && fromQuotes);
    setActiveSection(next);
  };

  if (!authReady) {
    return (
      <div className="min-h-dvh bg-[#F4F7FB] dark:bg-[#0B1220] flex flex-col items-center justify-center gap-3 p-4">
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
  const effectiveSection: NavSection =
    !hasFullAccess &&
    activeSection !== 'billing' &&
    activeSection !== 'settings' &&
    activeSection !== 'more'
      ? 'billing'
      : activeSection;

  return (
    <>
      <AppShell
        user={user}
        activeSection={effectiveSection}
        onNavigate={(section) => navigateTo(section)}
        darkMode={darkMode}
        onToggleDarkMode={() => setDarkMode((prev) => !prev)}
        isOnline={isOnline}
        trialProfile={trialProfile}
        billing={billing}
        profileLoading={profileLoading}
        onSignOut={() => void signOut(auth)}
      >
        {effectiveSection === 'home' ? (
          <DashboardView
            user={user}
            company={companyProfile}
            items={items}
            clients={clients}
            quotes={quotes}
            trialProfile={trialProfile}
            billing={billing}
            darkMode={darkMode}
            onToggleDarkMode={() => setDarkMode((prev) => !prev)}
            onNavigate={(section) => navigateTo(section)}
            onNewAppointment={() => {
              setDashEditingAppointment(null);
              setDashAppointmentModalOpen(true);
            }}
            onOpenAppointment={(item) => {
              setDashEditingAppointment(item);
              setDashAppointmentModalOpen(true);
            }}
            onNewQuote={() => setDashQuoteModalOpen(true)}
            onNewClient={() => {
              setOpenNewClientSignal((n) => n + 1);
              navigateTo('clients');
            }}
          />
        ) : effectiveSection === 'agenda' ? (
          <AgendaView
            items={items}
            viewMode={agendaViewMode}
            onChangeViewMode={handleChangeAgendaViewMode}
            onSaveItem={handleSaveItem}
            onDeleteItem={handleDeleteItem}
            onRestoreItems={handleRestoreItems}
          />
        ) : effectiveSection === 'clients' ? (
          <QuotesView
            forcedSection="clients"
            openClientFormSignal={openNewClientSignal}
            company={companyProfile}
            clients={clients}
            quotes={quotes}
            onOpenCompanySettings={() => navigateTo('settings', true)}
            onSaveClient={handleSaveClient}
            onDeleteClient={handleDeleteClient}
            onSaveQuote={handleSaveQuote}
            onDeleteQuote={handleDeleteQuote}
          />
        ) : effectiveSection === 'quotes' ? (
          <QuotesView
            forcedSection="quotes"
            company={companyProfile}
            clients={clients}
            quotes={quotes}
            onOpenCompanySettings={() => navigateTo('settings', true)}
            onSaveClient={handleSaveClient}
            onDeleteClient={handleDeleteClient}
            onSaveQuote={handleSaveQuote}
            onDeleteQuote={handleDeleteQuote}
          />
        ) : effectiveSection === 'more' ? (
          <MoreView
            user={user}
            darkMode={darkMode}
            onChangeDarkMode={setDarkMode}
            trialProfile={trialProfile}
            billing={billing}
            onNavigate={(section) => navigateTo(section)}
            onSignOut={() => signOut(auth)}
          />
        ) : effectiveSection === 'billing' ? (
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
            onReturnToQuotes={() => navigateTo('quotes')}
          />
        )}
      </AppShell>

      <AppointmentModal
        isOpen={dashAppointmentModalOpen}
        editingItem={dashEditingAppointment}
        onClose={() => {
          setDashAppointmentModalOpen(false);
          setDashEditingAppointment(null);
        }}
        onSave={(saved) => {
          void handleSaveItem(saved);
        }}
        onDelete={(id) => {
          void handleDeleteItem(id);
        }}
      />

      <QuoteModal
        isOpen={dashQuoteModalOpen}
        editingQuote={null}
        existingQuotes={quotes}
        clients={clients}
        company={companyProfile}
        onClose={() => setDashQuoteModalOpen(false)}
        onSaveQuote={handleSaveQuote}
        onDeleteQuote={handleDeleteQuote}
        onCreateClient={handleSaveClient}
      />
    </>
  );
}
