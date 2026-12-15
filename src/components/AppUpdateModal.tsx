import React from 'react';
import {
  X,
  RefreshCw,
  Download,
  CheckCircle2,
  Clock,
  Sparkles,
  Smartphone,
  AlertCircle,
} from 'lucide-react';
import {
  AppVersionInfo,
  AppliedUpdateRecord,
  formatDateTimeRu,
  isNativeCapacitorApp,
} from '../utils/appUpdateService';

interface AppUpdateModalProps {
  isOpen: boolean;
  onClose: () => void;
  localInfo: AppVersionInfo;
  appliedUpdate: AppliedUpdateRecord | null;
  serverInfo: AppVersionInfo | null;
  hasUpdate: boolean;
  isChecking: boolean;
  isDownloading: boolean;
  downloadProgress: number;
  downloadStage: string;
  lastCheckedAt: string | null;
  checkMessage: string | null;
  onCheckNow: () => void;
  onDownloadUpdate: () => void;
}

export const AppUpdateModal: React.FC<AppUpdateModalProps> = ({
  isOpen,
  onClose,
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
  onCheckNow,
  onDownloadUpdate,
}) => {
  if (!isOpen) return null;

  const displayChanges =
    serverInfo?.changes && serverInfo.changes.length > 0
      ? serverInfo.changes
      : appliedUpdate?.changes && appliedUpdate.changes.length > 0
      ? appliedUpdate.changes
      : localInfo.changes;

  const installedDateStr = formatDateTimeRu(appliedUpdate?.appliedAt || localInfo.builtAt);
  const serverDateStr = formatDateTimeRu(serverInfo?.builtAt || localInfo.builtAt);
  const isNative = isNativeCapacitorApp();

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/80 backdrop-blur-sm">
      <div className="bg-slate-900 border-t sm:border border-slate-800 rounded-t-3xl sm:rounded-2xl max-w-lg w-full max-h-[90dvh] flex flex-col shadow-2xl overflow-hidden">
        <div className="w-10 h-1 rounded-full bg-slate-700 mx-auto mt-2.5 sm:hidden shrink-0" />

        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800 shrink-0">
          <div className="flex items-center gap-2.5">
            <div
              className={`w-9 h-9 rounded-xl flex items-center justify-center border ${
                hasUpdate
                  ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-400'
                  : 'bg-slate-800 border-slate-700 text-slate-300'
              }`}
            >
              <RefreshCw className={`w-4 h-4 ${isChecking || isDownloading ? 'animate-spin' : ''}`} />
            </div>
            <div>
              <h3 className="text-base font-bold text-white">Обновление КаргоСклад</h3>
              <p className="text-[11px] text-slate-400">
                iPhone (iOS 16–18+) и Android · Автообновление данных
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            disabled={isDownloading}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-slate-800 text-slate-400 hover:text-white disabled:opacity-50 cursor-pointer"
            aria-label="Закрыть"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-4">
          {/* Version & Date/Time comparison */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 space-y-1.5">
              <div className="flex items-center gap-1.5 text-[11px] text-slate-400 font-medium">
                <Smartphone className="w-3.5 h-3.5 text-slate-400" />
                <span>На телефоне сейчас</span>
              </div>
              <div className="text-xs font-bold text-white">{installedDateStr}</div>
              <div className="text-[11px] text-slate-500 font-mono">
                Сборка: {localInfo.buildId}
              </div>
            </div>

            <div
              className={`p-3.5 rounded-xl border space-y-1.5 ${
                hasUpdate
                  ? 'bg-emerald-500/10 border-emerald-500/40'
                  : 'bg-slate-950 border-slate-800'
              }`}
            >
              <div className="flex items-center justify-between gap-1.5 text-[11px] font-medium">
                <span className={hasUpdate ? 'text-emerald-300' : 'text-slate-400'}>
                  На сервере
                </span>
                {hasUpdate ? (
                  <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-400">
                    Новое
                  </span>
                ) : (
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                )}
              </div>
              <div className="text-xs font-bold text-white">{serverDateStr}</div>
              <div className="text-[11px] text-slate-400 font-mono">
                {serverInfo ? `Версия: ${serverInfo.buildId}` : 'Ожидание ответа сервера...'}
              </div>
            </div>
          </div>

          {/* Check status message */}
          {checkMessage && !isDownloading && (
            <div
              className={`p-3 rounded-xl border text-xs flex items-center gap-2.5 ${
                hasUpdate
                  ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-200'
                  : 'bg-slate-950 border-slate-800 text-slate-300'
              }`}
            >
              {hasUpdate ? (
                <Sparkles className="w-4 h-4 text-emerald-400 shrink-0" />
              ) : (
                <AlertCircle className="w-4 h-4 text-slate-400 shrink-0" />
              )}
              <span>{checkMessage}</span>
            </div>
          )}

          {/* Download progress */}
          {isDownloading && (
            <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/30 space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-emerald-300">{downloadStage}</span>
                <span className="font-mono font-bold text-emerald-400">{downloadProgress}%</span>
              </div>
              <div className="w-full h-2.5 bg-slate-950 rounded-lg overflow-hidden border border-slate-800">
                <div
                  className="h-full bg-emerald-400 transition-all duration-300"
                  style={{ width: `${downloadProgress}%` }}
                />
              </div>
            </div>
          )}

          {/* Changelog: What was updated + date & time */}
          <div className="rounded-xl bg-slate-950 border border-slate-800 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold text-white flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-emerald-400" />
                <span>Что обновилось</span>
              </h4>
              {lastCheckedAt && (
                <span className="text-[10px] text-slate-500 flex items-center gap-1">
                  <Clock className="w-3 h-3" />
                  Проверено: {formatDateTimeRu(lastCheckedAt)}
                </span>
              )}
            </div>

            {displayChanges.length > 0 ? (
              <ul className="space-y-2">
                {displayChanges.map((change, idx) => (
                  <li
                    key={`${change.title}-${idx}`}
                    className="flex items-start justify-between gap-3 text-xs border-b border-slate-900 last:border-b-0 pb-2 last:pb-0"
                  >
                    <div className="flex items-start gap-2 text-slate-200">
                      <span className="w-1.5 h-1.5 rounded-sm bg-emerald-400 mt-1.5 shrink-0" />
                      <span>{change.title}</span>
                    </div>
                    <span className="text-[10px] text-slate-400 font-mono whitespace-nowrap shrink-0 mt-0.5">
                      {formatDateTimeRu(change.updatedAt)}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-xs text-slate-400">
                Все модули приложения (сканер, реестр, Excel и WhatsApp) синхронизированы.
              </p>
            )}
          </div>

          <p className="text-[11px] text-slate-400 leading-relaxed">
            {isNative
              ? 'Вы используете установленный APK/IPA пакет: код интерфейса зашит внутрь файла приложения. Чтобы получить новые функции, скачайте свежий APK или используйте PWA-версию в браузере (она обновляется автоматически).'
              : 'Сохранённые штрих-коды, получатели и история посылок на телефоне полностью сохраняются после обновления.'}
          </p>
        </div>

        {/* Footer Actions */}
        <div className="p-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] border-t border-slate-800 bg-slate-900 flex flex-col sm:flex-row gap-2.5 shrink-0">
          {isNative ? (
            <>
              <a
                href="https://koka91kz.github.io/Qr-barcode/"
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-center gap-2 min-h-[46px] px-4 rounded-xl border border-slate-700 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold sm:w-auto w-full"
              >
                <span>Открыть PWA (автообновл.)</span>
              </a>
              <a
                href="https://github.com/koka91kz/Qr-barcode/releases/download/mobile-latest/CargoSklad-Android.apk"
                target="_blank"
                rel="noopener noreferrer"
                className="flex-1 flex items-center justify-center gap-2 min-h-[48px] px-5 rounded-xl font-bold text-sm bg-emerald-400 hover:bg-emerald-300 text-slate-950 shadow-lg"
              >
                <Download className="w-4 h-4" />
                <span>Скачать новый APK</span>
              </a>
            </>
          ) : (
            <>
              <button
                onClick={onCheckNow}
                disabled={isChecking || isDownloading}
                className="flex items-center justify-center gap-2 min-h-[46px] px-4 rounded-xl border border-slate-700 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold disabled:opacity-50 cursor-pointer sm:w-auto w-full"
              >
                <RefreshCw className={`w-4 h-4 ${isChecking ? 'animate-spin' : ''}`} />
                <span>{isChecking ? 'Проверка...' : 'Проверить'}</span>
              </button>

              <button
                onClick={onDownloadUpdate}
                disabled={isDownloading}
                className={`flex-1 flex items-center justify-center gap-2 min-h-[48px] px-5 rounded-xl font-bold text-sm transition-all active:scale-[0.98] disabled:opacity-60 cursor-pointer ${
                  hasUpdate
                    ? 'bg-emerald-400 hover:bg-emerald-300 text-slate-950 shadow-lg shadow-emerald-500/20'
                    : 'bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/40'
                }`}
              >
                <Download className="w-4 h-4" />
                <span>
                  {isDownloading
                    ? `Скачивание ${downloadProgress}%...`
                    : hasUpdate
                    ? 'Скачать обновление'
                    : 'Скачать и обновить сейчас'}
                </span>
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
