import React from 'react';
import {
  FileSpreadsheet,
  QrCode,
  Package,
  Sparkles,
  History,
  Barcode,
  Users,
  UserCheck,
  Cloud,
  Calculator
} from 'lucide-react';
import { PWAInstallButton } from './PWAInstallButton';
import { AppUpdateButton } from './AppUpdateButton';

export type AppTab = 'scanner' | 'inventory' | 'clients' | 'issue' | 'generator' | 'logs';

interface WarehouseHeaderProps {
  activeTab: AppTab;
  setActiveTab: (tab: AppTab) => void;
  onDownloadExcel: () => void;
  totalItemsCount: number;
  hasAppUpdate: boolean;
  isCheckingUpdate: boolean;
  isDownloadingUpdate: boolean;
  onOpenUpdateModal: () => void;
  isCloudConnected: boolean;
  onOpenCloudModal: () => void;
  onOpenTariffModal: () => void;
  tariffLabel: string;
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
  isCloudConnected,
  onOpenCloudModal,
  onOpenTariffModal,
  tariffLabel,
}) => {
  return (
    <header className="flex items-center justify-between gap-2 lg:gap-4 px-3 sm:px-5 pt-[max(0.55rem,env(safe-area-inset-top))] pb-2 sm:py-3 border-b border-slate-800 bg-slate-950/90 backdrop-blur-md sticky top-0 z-40">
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
      <nav className="hidden md:flex items-center gap-3 lg:gap-5 text-xs lg:text-sm font-medium overflow-x-auto no-scrollbar">
        <button
          onClick={() => setActiveTab('scanner')}
          className={`flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            activeTab === 'scanner'
              ? 'text-emerald-400 font-semibold'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <QrCode className="w-4 h-4" />
          <span>Сканер</span>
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
          <span>Реестр ({totalItemsCount})</span>
        </button>

        <button
          onClick={() => setActiveTab('clients')}
          className={`flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            activeTab === 'clients'
              ? 'text-emerald-400 font-semibold'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <Users className="w-4 h-4" />
          <span>Клиенты</span>
        </button>

        <button
          onClick={() => setActiveTab('issue')}
          className={`flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            activeTab === 'issue'
              ? 'text-purple-400 font-semibold'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <UserCheck className="w-4 h-4" />
          <span>Выдача</span>
        </button>

        <button
          onClick={() => setActiveTab('generator')}
          className={`hidden lg:flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            activeTab === 'generator'
              ? 'text-emerald-400 font-semibold'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <Sparkles className="w-4 h-4" />
          <span>Этикетки</span>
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
          <span>История</span>
        </button>
      </nav>

      {/* Zone 3: Cloud Sync + Tariff + Update + Install PWA + Primary action */}
      <div className="flex items-center gap-1.5 shrink-0">
        <button
          onClick={onOpenTariffModal}
          title="Тариф $/кг и курс валют"
          className="hidden sm:flex items-center gap-1 px-2.5 min-h-[38px] rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300 text-xs font-mono cursor-pointer whitespace-nowrap shrink-0"
        >
          <Calculator className="w-3.5 h-3.5 text-emerald-400" />
          <span>{tariffLabel}</span>
        </button>

        <button
          onClick={onOpenCloudModal}
          title="Облачная синхронизация нескольких устройств"
          className={`flex items-center gap-1.5 px-2.5 min-h-[38px] rounded-xl border text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0 ${
            isCloudConnected
              ? 'bg-sky-500/15 border-sky-500/40 text-sky-300'
              : 'bg-slate-900 hover:bg-slate-800 border-slate-800 text-slate-300'
          }`}
        >
          <Cloud className="w-3.5 h-3.5 shrink-0" />
          <span className="hidden sm:inline">{isCloudConnected ? 'Облако' : 'Войти'}</span>
        </button>

        <AppUpdateButton
          hasUpdate={hasAppUpdate}
          isChecking={isCheckingUpdate}
          isDownloading={isDownloadingUpdate}
          onClick={onOpenUpdateModal}
        />
        <PWAInstallButton />
        <button
          onClick={onDownloadExcel}
          className="flex items-center gap-1.5 px-2.5 sm:px-3 min-h-[38px] sm:min-h-[40px] text-xs font-bold text-slate-950 bg-emerald-400 active:scale-[0.98] hover:bg-emerald-300 rounded-xl transition-all shadow-md cursor-pointer whitespace-nowrap shrink-0"
        >
          <FileSpreadsheet className="w-3.5 h-3.5" />
          <span className="hidden xs:inline sm:inline">Excel</span>
        </button>
      </div>
    </header>
  );
};
