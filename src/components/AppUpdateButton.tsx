import React from 'react';
import { RefreshCw } from 'lucide-react';

interface AppUpdateButtonProps {
  hasUpdate: boolean;
  isChecking: boolean;
  isDownloading: boolean;
  onClick: () => void;
}

export const AppUpdateButton: React.FC<AppUpdateButtonProps> = ({
  hasUpdate,
  isChecking,
  isDownloading,
  onClick,
}) => {
  return (
    <button
      onClick={onClick}
      className={`relative flex items-center justify-center gap-1.5 px-2.5 sm:px-3 min-h-[40px] sm:min-h-[42px] text-xs font-semibold rounded-xl border transition-all active:scale-[0.97] cursor-pointer whitespace-nowrap shrink-0 ${
        hasUpdate
          ? 'bg-emerald-500/15 border-emerald-400/50 text-emerald-300 hover:bg-emerald-500/25'
          : 'bg-slate-900 border-slate-700 text-slate-300 hover:bg-slate-800 hover:text-white'
      }`}
      title={hasUpdate ? 'Доступно обновление — нажмите, чтобы скачать' : 'Проверить и скачать обновление'}
      aria-label="Обновить приложение"
    >
      <RefreshCw className={`w-3.5 h-3.5 shrink-0 ${isChecking || isDownloading ? 'animate-spin' : ''}`} />
      <span className="hidden sm:inline">{hasUpdate ? 'Обновить!' : 'Обновить'}</span>
      {hasUpdate && (
        <span
          className="w-2 h-2 rounded-sm bg-emerald-400 animate-pulse shrink-0"
          aria-hidden="true"
        />
      )}
    </button>
  );
};
