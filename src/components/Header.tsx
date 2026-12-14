import React from 'react';
import { ShieldAlert, QrCode, GitBranch, History, Sparkles } from 'lucide-react';

interface HeaderProps {
  activeTab: 'scanner' | 'auditor' | 'githubFinder' | 'generator' | 'history';
  setActiveTab: (tab: 'scanner' | 'auditor' | 'githubFinder' | 'generator' | 'history') => void;
  onRunAudit: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  activeTab,
  setActiveTab,
  onRunAudit,
}) => {
  return (
    <header className="flex items-center justify-between gap-8 px-6 py-4 border-b border-slate-800 bg-slate-950/80 backdrop-blur-md sticky top-0 z-40">
      {/* Zone 1: Single text element wordmark */}
      <div className="flex items-center gap-2.5 shrink-0">
        <div className="w-8 h-8 rounded-lg bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
          <ShieldAlert className="w-4 h-4" />
        </div>
        <button
          onClick={() => setActiveTab('scanner')}
          className="text-lg font-bold tracking-tight text-white hover:text-emerald-400 transition-colors whitespace-nowrap shrink-0 text-left cursor-pointer"
        >
          QR Guard
        </button>
      </div>

      {/* Zone 2: Concise single-line nav links */}
      <nav className="hidden md:flex items-center gap-5 text-sm font-medium">
        <button
          onClick={() => setActiveTab('scanner')}
          className={`flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            activeTab === 'scanner'
              ? 'text-emerald-400 font-semibold'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <QrCode className="w-4 h-4" />
          <span>Сканер Кодов</span>
        </button>
        <button
          onClick={() => setActiveTab('githubFinder')}
          className={`flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            activeTab === 'githubFinder'
              ? 'text-emerald-400 font-semibold'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <GitBranch className="w-4 h-4" />
          <span>Баркод в GitHub</span>
        </button>
        <button
          onClick={() => setActiveTab('auditor')}
          className={`flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            activeTab === 'auditor'
              ? 'text-emerald-400 font-semibold'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <ShieldAlert className="w-4 h-4" />
          <span>Ревизия Проекта</span>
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
          <span>Генератор</span>
        </button>
        <button
          onClick={() => setActiveTab('history')}
          className={`flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            activeTab === 'history'
              ? 'text-emerald-400 font-semibold'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <History className="w-4 h-4" />
          <span>Журнал</span>
        </button>
      </nav>

      {/* Zone 3: 1 primary action */}
      <div className="flex items-center gap-3 shrink-0">
        <button
          onClick={() => {
            setActiveTab('auditor');
            onRunAudit();
          }}
          className="flex items-center gap-2 px-3.5 py-1.5 text-xs font-semibold text-emerald-950 bg-emerald-400 hover:bg-emerald-300 rounded-lg transition-colors whitespace-nowrap shrink-0 shadow-sm cursor-pointer"
        >
          <ShieldAlert className="w-3.5 h-3.5" />
          <span>Найти вред в хаке</span>
        </button>
      </div>
    </header>
  );
};
