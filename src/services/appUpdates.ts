import { useSyncExternalStore } from 'react';
import { registerSW } from 'virtual:pwa-register';

export type UpdateStatusTone = 'idle' | 'info' | 'success' | 'warning' | 'error';

export interface AppUpdatesSnapshot {
  currentVersion: string;
  buildId: string;
  latestVersion: string | null;
  updateAvailable: boolean;
  offlineReady: boolean;
  checking: boolean;
  updating: boolean;
  dismissedBanner: boolean;
  lastCheckedAt: number | null;
  statusMessage: string | null;
  statusTone: UpdateStatusTone;
}

interface VersionPayload {
  version?: string;
  buildId?: string;
}

const CURRENT_VERSION = typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '2.1.0';
const CURRENT_BUILD_ID = typeof __APP_BUILD_ID__ !== 'undefined' ? __APP_BUILD_ID__ : 'dev';
const AUTO_CHECK_INTERVAL_MS = 20 * 60 * 1000;
const FOCUS_THROTTLE_MS = 60 * 1000;

let state: AppUpdatesSnapshot = {
  currentVersion: CURRENT_VERSION,
  buildId: CURRENT_BUILD_ID,
  latestVersion: null,
  updateAvailable: false,
  offlineReady: false,
  checking: false,
  updating: false,
  dismissedBanner: false,
  lastCheckedAt: null,
  statusMessage: null,
  statusTone: 'idle',
};

const listeners = new Set<() => void>();
let initialized = false;
let registrationRef: ServiceWorkerRegistration | null = null;
let updateSwFn: ((reloadPage?: boolean) => Promise<void>) | null = null;
let reloading = false;
let lastAutoCheckAt = 0;

function emit(patch: Partial<AppUpdatesSnapshot>): void {
  state = { ...state, ...patch };
  listeners.forEach((listener) => listener());
}

function triggerReloadOnce(): void {
  if (reloading || typeof window === 'undefined') return;
  reloading = true;
  window.location.reload();
}

async function fetchLatestVersion(): Promise<VersionPayload | null> {
  if (typeof fetch === 'undefined') return null;
  try {
    const res = await fetch(`/version.json?t=${Date.now()}`, {
      cache: 'no-store',
      headers: {
        'Cache-Control': 'no-cache',
      },
    });
    if (!res.ok) return null;
    const data = (await res.json()) as VersionPayload;
    return data && typeof data === 'object' ? data : null;
  } catch {
    return null;
  }
}

export async function checkForUpdates(options?: { manual?: boolean }): Promise<boolean> {
  const manual = Boolean(options?.manual);
  if (state.checking || state.updating) return state.updateAvailable;

  emit({
    checking: true,
    ...(manual
      ? {
          statusMessage: 'Verificando se existe uma nova versão...',
          statusTone: 'info' as UpdateStatusTone,
        }
      : {}),
  });

  let foundUpdate = state.updateAvailable;
  let detectedVersion: string | null = state.latestVersion;
  let networkFailed = false;

  try {
    const [remote] = await Promise.all([
      fetchLatestVersion(),
      (async () => {
        if (!registrationRef && typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
          try {
            const existing = await navigator.serviceWorker.getRegistration();
            if (existing) registrationRef = existing;
          } catch {
            // Ignore SW lookup failures
          }
        }
        if (registrationRef) {
          try {
            await registrationRef.update();
          } catch {
            // Offline or SW update temporarily unavailable
          }
        }
      })(),
    ]);

    if (remote?.version) {
      detectedVersion = remote.version;
    }

    if (
      remote?.buildId &&
      CURRENT_BUILD_ID !== 'dev' &&
      remote.buildId !== CURRENT_BUILD_ID
    ) {
      foundUpdate = true;
    } else if (!remote && !registrationRef) {
      networkFailed = true;
    }

    if (registrationRef?.waiting) {
      foundUpdate = true;
    }
  } catch {
    networkFailed = true;
  }

  const now = Date.now();
  lastAutoCheckAt = now;

  if (foundUpdate) {
    emit({
      checking: false,
      updateAvailable: true,
      latestVersion: detectedVersion ?? state.latestVersion,
      dismissedBanner: false,
      lastCheckedAt: now,
      statusMessage: detectedVersion
        ? `Nova atualização disponível (v${detectedVersion}). Toque em Atualizar agora.`
        : 'Nova atualização disponível. Toque em Atualizar agora.',
      statusTone: 'warning',
    });
    return true;
  }

  if (manual) {
    if (networkFailed) {
      emit({
        checking: false,
        lastCheckedAt: now,
        statusMessage: 'Sem conexão para verificar atualizações agora. Tente novamente.',
        statusTone: 'error',
      });
    } else {
      emit({
        checking: false,
        lastCheckedAt: now,
        statusMessage: `Você já está na versão mais recente (v${CURRENT_VERSION}).`,
        statusTone: 'success',
      });
    }
  } else {
    emit({
      checking: false,
      lastCheckedAt: now,
    });
  }

  return false;
}

export async function applyUpdate(): Promise<void> {
  if (state.updating) return;

  emit({
    updating: true,
    statusMessage: 'Aplicando atualização e recarregando o aplicativo...',
    statusTone: 'info',
  });

  // Safety timer ensures reload even inside restricted WebViews or iframes
  const safetyTimer =
    typeof window !== 'undefined' ? window.setTimeout(triggerReloadOnce, 2200) : null;

  try {
    // Ask waiting Service Worker to take over immediately
    if (registrationRef?.waiting) {
      registrationRef.waiting.postMessage({ type: 'SKIP_WAITING' });
    } else if (updateSwFn) {
      await updateSwFn(true);
    }

    // Clear stale app caches (keep fonts intact for instant typography)
    if (typeof caches !== 'undefined') {
      try {
        const keys = await caches.keys();
        await Promise.all(
          keys
            .filter((k) => !k.includes('google-fonts') && !k.includes('gstatic-fonts'))
            .map((k) => caches.delete(k))
        );
      } catch {
        // Ignore cache cleanup errors
      }
    }

    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      try {
        const reg = await navigator.serviceWorker.getRegistration();
        if (reg?.waiting) {
          reg.waiting.postMessage({ type: 'SKIP_WAITING' });
        } else if (!registrationRef) {
          if (safetyTimer !== null) window.clearTimeout(safetyTimer);
          triggerReloadOnce();
        }
      } catch {
        if (safetyTimer !== null) window.clearTimeout(safetyTimer);
        triggerReloadOnce();
      }
    } else {
      if (safetyTimer !== null) window.clearTimeout(safetyTimer);
      triggerReloadOnce();
    }
  } catch {
    if (safetyTimer !== null) window.clearTimeout(safetyTimer);
    triggerReloadOnce();
  }
}

export function dismissUpdateBanner(): void {
  emit({ dismissedBanner: true });
}

export function initAppUpdates(): void {
  if (initialized || typeof window === 'undefined') return;
  initialized = true;

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (state.updating) {
        triggerReloadOnce();
      }
    });
  }

  try {
    updateSwFn = registerSW({
      immediate: true,
      onNeedRefresh() {
        emit({
          updateAvailable: true,
          dismissedBanner: false,
          statusMessage: 'Nova atualização disponível. Toque em Atualizar agora.',
          statusTone: 'warning',
        });
      },
      onOfflineReady() {
        emit({
          offlineReady: true,
        });
      },
      onRegisteredSW(_swUrl, registration) {
        if (registration) {
          registrationRef = registration;
          if (registration.waiting) {
            emit({
              updateAvailable: true,
              dismissedBanner: false,
              statusMessage: 'Nova atualização disponível. Toque em Atualizar agora.',
              statusTone: 'warning',
            });
          }
        }
      },
    });
  } catch {
    // Fallback cleanly when Service Workers are unsupported
  }

  // Initial silent check shortly after load
  window.setTimeout(() => {
    void checkForUpdates({ manual: false });
  }, 5000);

  // Automatic periodic check
  window.setInterval(() => {
    if (document.visibilityState === 'visible') {
      void checkForUpdates({ manual: false });
    }
  }, AUTO_CHECK_INTERVAL_MS);

  // Automatic check when user returns to the app/tab
  const handleResume = () => {
    if (document.visibilityState !== 'visible') return;
    if (Date.now() - lastAutoCheckAt < FOCUS_THROTTLE_MS) return;
    void checkForUpdates({ manual: false });
  };
  document.addEventListener('visibilitychange', handleResume);
  window.addEventListener('online', () => {
    void checkForUpdates({ manual: false });
  });
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot(): AppUpdatesSnapshot {
  return state;
}

export function useAppUpdates(): AppUpdatesSnapshot & {
  checkForUpdates: (options?: { manual?: boolean }) => Promise<boolean>;
  applyUpdate: () => Promise<void>;
  dismissUpdateBanner: () => void;
} {
  const snapshot = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  return {
    ...snapshot,
    checkForUpdates,
    applyUpdate,
    dismissUpdateBanner,
  };
}
