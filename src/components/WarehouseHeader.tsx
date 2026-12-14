import React from 'react';
import {
  FileSpreadsheet,
  QrCode,
  Package,
  Sparkles,
  History,
  Barcode
} from 'lucide-react';
import { PWAInstallButton } from './PWAInstallButton';
import { AppUpdateButton } from './AppUpdateButton';

interface WarehouseHeaderProps {
  activeTab: 'scanner' | 'inventory' | 'generator' | 'logs';
  setActiveTab: (tab: 'scanner' | 'inventory' | 'generator' | 'logs') => void;
  onDownloadExcel: () => void;
  totalItemsCount: number;
  hasAppUpdate: boolean;
  isCheckingUpdate: boolean;
  isDownloadingUpdate: boolean;
  onOpenUpdateModal: () => void;
}

export const WarehouseHeader: React.FC<WarehouseHeaderProps> = ({
  activeTab,
  setActiveTab,
  onDownloadExcel,
  totalItemsCount,
  hasAppUpdate,
  isCheckingUpdate,
  isDownloadingUpdate,
  onOpenUpdateModal,
}) => {
  return (
    <header className="flex items-center justify-between gap-2 sm:gap-8 px-3 sm:px-6 pt-[max(0.625rem,env(safe-area-inset-top))] pb-2.5 sm:py-3.5 border-b border-slate-800 bg-slate-950/90 backdrop-blur-md sticky top-0 z-40">
      {/* Zone 1: Single text element wordmark */}
      <div className="flex items-center gap-2 shrink-0">
        <div className="w-8 h-8 rounded-lg bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
          <Barcode className="w-4 h-4" />
        </div>
        <button
          onClick={() => setActiveTab('scanner')}
          className="text-base sm:text-lg font-bold tracking-tight text-white hover:text-emerald-400 transition-colors whitespace-nowrap shrink-0 text-left cursor-pointer"
        >
          КаргоСклад
        </button>
      </div>

      {/* Zone 2: Concise single-line nav links (desktop/tablet) */}
      <nav className="hidden md:flex items-center gap-6 text-sm font-medium">
        <button
          onClick={() => setActiveTab('scanner')}
          className={`flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            activeTab === 'scanner'
              ? 'text-emerald-400 font-semibold'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <QrCode className="w-4 h-4" />
          <span>Сканер грузов (Камера)</span>
        </button>

        <button
          onClick={() => setActiveTab('inventory')}
          className={`flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            activeTab === 'inventory'
              ? 'text-emerald-400 font-semibold'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <Package className="w-4 h-4" />
          <span>Складской Реестр ({totalItemsCount})</span>
        </button>

        <button
          onClick={() => setActiveTab('generator')}
          className={`flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            activeTab === 'generator'
              ? 'text-emerald-400 font-semibold'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <Sparkles className="w-4 h-4" />
          <span>Печать Штрих-кодов</span>
        </button>

        <button
          onClick={() => setActiveTab('logs')}
          className={`flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            activeTab === 'logs'
              ? 'text-emerald-400 font-semibold'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <History className="w-4 h-4" />
          <span>История операций</span>
        </button>
      </nav>

      {/* Zone 3: Update + Install PWA + Primary action */}
      <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
        <AppUpdateButton
          hasUpdate={hasAppUpdate}
          isChecking={isCheckingUpdate}
          isDownloading={isDownloadingUpdate}
          onClick={onOpenUpdateModal}
        />
        <PWAInstallButton />
        <button
          onClick={onDownloadExcel}
          className="flex items-center gap-1.5 px-3 sm:px-3.5 min-h-[40px] sm:min-h-[42px] text-xs font-bold text-slate-950 bg-emerald-400 active:scale-[0.98] hover:bg-emerald-300 rounded-xl transition-all shadow-md cursor-pointer whitespace-nowrap shrink-0"
        >
          <FileSpreadsheet className="w-3.5 h-3.5" />
          <span>Excel / WA</span>
        </button>
      </div>
    </header>
  );
};
