import { registerSW } from 'virtual:pwa-register';

export interface AppChangeEntry {
  title: string;
  updatedAt: string;
}

export interface AppVersionInfo {
  buildId: string;
  builtAt: string;
  changes: AppChangeEntry[];
  mode?: 'production' | 'development';
}

export interface AppliedUpdateRecord {
  buildId: string;
  builtAt: string;
  appliedAt: string;
  changes: AppChangeEntry[];
}

const APPLIED_UPDATE_KEY = 'cargo_applied_update_v1';
const PENDING_NOTICE_KEY = 'cargo_pending_update_notice_v1';
const BASELINE_DEV_BUILD_KEY = 'cargo_baseline_dev_build_v1';

const API_BASE = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '');

let swRegistration: ServiceWorkerRegistration | undefined;
let updateSWFn: ((reloadPage?: boolean) => Promise<void>) | null = null;
let swInitialized = false;
let needRefreshCallback: (() => void) | null = null;

export function formatDateTimeRu(isoString?: string): string {
  if (!isoString) return '—';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('ru-RU', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).format(date);
}

export function getLocalBuildInfo(): AppVersionInfo {
  const buildId = typeof __APP_BUILD_ID__ !== 'undefined' ? __APP_BUILD_ID__ : 'local';
  const builtAt =
    typeof __APP_BUILT_AT__ !== 'undefined' ? __APP_BUILT_AT__ : new Date().toISOString();
  const changes =
    typeof __APP_BUILD_CHANGES__ !== 'undefined' && Array.isArray(__APP_BUILD_CHANGES__)
      ? __APP_BUILD_CHANGES__
      : [];

  return {
    buildId,
    builtAt,
    changes,
    mode: import.meta.env.PROD ? 'production' : 'development',
  };
}

export function getSavedAppliedUpdate(): AppliedUpdateRecord | null {
  try {
    const raw = localStorage.getItem(APPLIED_UPDATE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as AppliedUpdateRecord;
  } catch {
    return null;
  }
}

export function saveAppliedUpdate(record: AppliedUpdateRecord): void {
  try {
    localStorage.setItem(APPLIED_UPDATE_KEY, JSON.stringify(record));
  } catch {
    // ignore storage quota errors
  }
}

export function consumePendingUpdateNotice(): AppliedUpdateRecord | null {
  try {
    const raw = localStorage.getItem(PENDING_NOTICE_KEY);
    if (!raw) return null;
    localStorage.removeItem(PENDING_NOTICE_KEY);
    const parsed = JSON.parse(raw) as AppliedUpdateRecord;
    saveAppliedUpdate(parsed);
    return parsed;
  } catch {
    return null;
  }
}

export function initAppServiceWorker(onNeedRefresh?: () => void): void {
  if (onNeedRefresh) {
    needRefreshCallback = onNeedRefresh;
  }
  if (swInitialized || !('serviceWorker' in navigator)) {
    return;
  }
  swInitialized = true;

  // In dev mode, proactively clear any previously registered dev-sw or stale caches
  // so code updates always appear immediately without old cached bundles.
  if (!import.meta.env.PROD) {
    void navigator.serviceWorker.getRegistrations().then(async (regs) => {
      if (regs.length > 0) {
        await Promise.all(regs.map((r) => r.unregister()));
        if ('caches' in window) {
          const keys = await caches.keys();
          await Promise.all(keys.map((k) => caches.delete(k)));
        }
        window.location.reload();
      }
    }).catch(() => {});
    return;
  }

  let reloading = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (reloading) return;
    reloading = true;
    window.location.reload();
  });

  updateSWFn = registerSW({
    immediate: true,
    onNeedRefresh() {
      needRefreshCallback?.();
      if (updateSWFn) {
        void updateSWFn(true);
      }
    },
    onRegisteredSW(_swUrl, registration) {
      swRegistration = registration;
      if (registration) {
        void registration.update();
      }
    },
  });
}

export async function fetchServerAppVersion(): Promise<AppVersionInfo | null> {
  try {
    const url = `${API_BASE}/api/app-version?t=${Date.now()}`;
    const res = await fetch(url, {
      method: 'GET',
      cache: 'no-store',
      headers: {
        'Cache-Control': 'no-cache',
      },
    });
    if (!res.ok) return null;
    const json = await res.json();
    if (!json?.success || !json?.buildId) return null;

    return {
      buildId: String(json.buildId),
      builtAt: String(json.builtAt || new Date().toISOString()),
      changes: Array.isArray(json.changes) ? json.changes : [],
      mode: json.mode === 'production' ? 'production' : 'development',
    };
  } catch {
    return null;
  }
}

export function getSessionBaselineBuildId(serverInfo: AppVersionInfo | null): string {
  if (import.meta.env.PROD) {
    return getLocalBuildInfo().buildId;
  }
  try {
    const existing = sessionStorage.getItem(BASELINE_DEV_BUILD_KEY);
    if (existing) return existing;
    if (serverInfo?.buildId) {
      sessionStorage.setItem(BASELINE_DEV_BUILD_KEY, serverInfo.buildId);
      return serverInfo.buildId;
    }
  } catch {
    // ignore
  }
  return getLocalBuildInfo().buildId;
}

export function resetSessionBaselineBuildId(newBuildId: string): void {
  if (import.meta.env.PROD) return;
  try {
    sessionStorage.setItem(BASELINE_DEV_BUILD_KEY, newBuildId);
  } catch {
    // ignore
  }
}

export function isNativeCapacitorApp(): boolean {
  const win = window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } };
  return Boolean(win.Capacitor?.isNativePlatform?.());
}

export async function triggerServiceWorkerCheck(): Promise<boolean> {
  if (!('serviceWorker' in navigator)) return false;
  try {
    const reg = swRegistration || (await navigator.serviceWorker.getRegistration());
    if (!reg) return false;
    swRegistration = reg;
    await reg.update();
    return Boolean(reg.waiting || reg.installing);
  } catch {
    return false;
  }
}

export async function downloadAndInstallAppUpdate(
  serverInfo: AppVersionInfo | null,
  onProgress: (percent: number, stage: string) => void
): Promise<void> {
  onProgress(15, 'Подключение к серверу обновлений...');
  const latestServer = serverInfo || (await fetchServerAppVersion());

  onProgress(35, 'Проверка обновлений для iPhone и Android...');
  if ('serviceWorker' in navigator) {
    try {
      const reg = swRegistration || (await navigator.serviceWorker.getRegistration());
      if (reg) {
        swRegistration = reg;
        await reg.update();
      }
    } catch {
      // continue with cache refresh
    }
  }

  onProgress(60, 'Скачивание новых файлов приложения...');
  if (navigator.onLine && 'caches' in window) {
    try {
      const cacheKeys = await caches.keys();
      await Promise.all(cacheKeys.map((key) => caches.delete(key)));
    } catch {
      // ignore cache clear issues
    }
  }

  if (navigator.onLine) {
    try {
      const baseUrl = import.meta.env.BASE_URL || '/';
      await fetch(`${window.location.origin}${baseUrl}?update_ts=${Date.now()}`, {
        cache: 'reload',
      });
    } catch {
      // ignore fetch preload issues
    }
  }

  if (isNativeCapacitorApp()) {
    onProgress(100, 'Для обновления APK установите новый установочный пакет...');
    window.location.href = 'https://github.com/koka91kz/Qr-barcode/releases/download/mobile-latest/CargoSklad-Android.apk';
    return;
  }

  onProgress(85, 'Установка обновления...');
  const localInfo = getLocalBuildInfo();
  const appliedRecord: AppliedUpdateRecord = {
    buildId: latestServer?.buildId || localInfo.buildId,
    builtAt: latestServer?.builtAt || localInfo.builtAt,
    appliedAt: new Date().toISOString(),
    changes:
      latestServer?.changes && latestServer.changes.length > 0
        ? latestServer.changes
        : localInfo.changes,
  };

  try {
    localStorage.setItem(PENDING_NOTICE_KEY, JSON.stringify(appliedRecord));
    saveAppliedUpdate(appliedRecord);
    if (latestServer?.buildId) {
      resetSessionBaselineBuildId(latestServer.buildId);
    }
  } catch {
    // ignore storage errors
  }

  onProgress(100, 'Готово! Перезапуск приложения...');

  // Activate waiting service worker if present
  if (swRegistration?.waiting) {
    try {
      swRegistration.waiting.postMessage({ type: 'SKIP_WAITING' });
    } catch {
      // ignore
    }
  }

  if (updateSWFn) {
    try {
      await updateSWFn(true);
    } catch {
      // fallback to hard reload below
    }
  }

  // Ensure reload executes cleanly on iOS Safari & Android Chrome
  setTimeout(() => {
    window.location.reload();
  }, 350);
}
