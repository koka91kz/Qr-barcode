import { useState, useEffect, useCallback, useRef } from 'react';
import {
  AppVersionInfo,
  AppliedUpdateRecord,
  initAppServiceWorker,
  getLocalBuildInfo,
  getSavedAppliedUpdate,
  saveAppliedUpdate,
  consumePendingUpdateNotice,
  fetchServerAppVersion,
  getSessionBaselineBuildId,
  triggerServiceWorkerCheck,
  downloadAndInstallAppUpdate,
} from '../utils/appUpdateService';

export function useAppUpdate() {
  const [localInfo] = useState<AppVersionInfo>(() => getLocalBuildInfo());
  const [appliedUpdate, setAppliedUpdate] = useState<AppliedUpdateRecord | null>(() => {
    const pending = consumePendingUpdateNotice();
    if (pending) return pending;
    const saved = getSavedAppliedUpdate();
    if (saved) return saved;
    const boot = getLocalBuildInfo();
    const initial: AppliedUpdateRecord = {
      buildId: boot.buildId,
      builtAt: boot.builtAt,
      appliedAt: boot.builtAt,
      changes: boot.changes,
    };
    saveAppliedUpdate(initial);
    return initial;
  });

  const [justUpdatedNotice, setJustUpdatedNotice] = useState<AppliedUpdateRecord | null>(() => {
    // Only show banner if an explicit update just finished before reload
    const saved = getSavedAppliedUpdate();
    if (!saved) return null;
    const appliedMs = new Date(saved.appliedAt).getTime();
    if (!Number.isNaN(appliedMs) && Date.now() - appliedMs < 15000) {
      return saved;
    }
    return null;
  });

  const [serverInfo, setServerInfo] = useState<AppVersionInfo | null>(null);
  const [swHasUpdate, setSwHasUpdate] = useState(false);
  const [isChecking, setIsChecking] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);
  const [downloadProgress, setDownloadProgress] = useState(0);
  const [downloadStage, setDownloadStage] = useState('');
  const [lastCheckedAt, setLastCheckedAt] = useState<string | null>(null);
  const [checkMessage, setCheckMessage] = useState<string | null>(null);

  const lastAutoCheckRef = useRef<number>(0);

  const checkForUpdates = useCallback(
    async (manual = false) => {
      if (!navigator.onLine) {
        if (manual) {
          setCheckMessage('Нет подключения к интернету. Проверка обновлений недоступна.');
        }
        return false;
      }

      if (!manual && Date.now() - lastAutoCheckRef.current < 15000) {
        return false;
      }
      lastAutoCheckRef.current = Date.now();

      setIsChecking(true);
      if (manual) setCheckMessage(null);

      try {
        const [fetchedServer, swFound] = await Promise.all([
          fetchServerAppVersion(),
          triggerServiceWorkerCheck(),
        ]);

        if (fetchedServer) {
          setServerInfo(fetchedServer);
        }
        if (swFound) {
          setSwHasUpdate(true);
        }

        const nowIso = new Date().toISOString();
        setLastCheckedAt(nowIso);

        const baselineId = getSessionBaselineBuildId(fetchedServer);
        const versionChanged = Boolean(
          fetchedServer && fetchedServer.buildId !== baselineId
        );
        const available = swFound || versionChanged;

        if (manual) {
          setCheckMessage(
            available
              ? 'Найдено новое обновление! Нажмите «Скачать обновление».'
              : 'У вас уже установлена последняя версия приложения.'
          );
        }

        return available;
      } finally {
        setIsChecking(false);
      }
    },
    []
  );

  useEffect(() => {
    initAppServiceWorker(() => {
      setSwHasUpdate(true);
    });

    // Check on startup
    void checkForUpdates(false);

    // Check whenever user returns to app on iPhone or Android
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        void checkForUpdates(false);
      }
    };

    const handleOnline = () => {
      void checkForUpdates(false);
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('online', handleOnline);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('online', handleOnline);
    };
  }, [checkForUpdates]);

  const startDownloadUpdate = useCallback(async () => {
    if (!navigator.onLine) {
      setCheckMessage('Нет интернета — подключитесь к сети для скачивания обновления.');
      return;
    }

    setIsDownloading(true);
    setDownloadProgress(5);
    setDownloadStage('Подготовка к скачиванию...');
    setCheckMessage(null);

    try {
      await downloadAndInstallAppUpdate(serverInfo, (percent, stage) => {
        setDownloadProgress(percent);
        setDownloadStage(stage);
      });
    } catch {
      setIsDownloading(false);
      setCheckMessage('Не удалось скачать обновление. Попробуйте ещё раз.');
    }
  }, [serverInfo]);

  const baselineId = getSessionBaselineBuildId(serverInfo);
  const hasServerUpdate = Boolean(serverInfo && serverInfo.buildId !== baselineId);
  const hasUpdate = swHasUpdate || hasServerUpdate;

  const dismissJustUpdatedNotice = useCallback(() => {
    setJustUpdatedNotice(null);
  }, []);

  return {
    localInfo,
    appliedUpdate,
    serverInfo,
    hasUpdate,
    isChecking,
    isDownloading,
    downloadProgress,
    downloadStage,
    lastCheckedAt,
    checkMessage,
    justUpdatedNotice,
    checkForUpdates,
    startDownloadUpdate,
    dismissJustUpdatedNotice,
  };
}
