import React, { useState } from 'react';
import {
  History,
  Trash2,
  ExternalLink,
  ShieldCheck,
  ShieldAlert,
  AlertTriangle,
  Download,
  Search,
  Eye
} from 'lucide-react';
import { ScanItem, ThreatLevel } from '../types/security';

interface ScanHistoryProps {
  history: ScanItem[];
  onSelectScan: (item: ScanItem) => void;
  onClearHistory: () => void;
  onDeleteItem: (id: string) => void;
}

export const ScanHistory: React.FC<ScanHistoryProps> = ({
  history,
  onSelectScan,
  onClearHistory,
  onDeleteItem,
}) => {
  const [filterLevel, setFilterLevel] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const filtered = history.filter((item) => {
    if (filterLevel !== 'all' && item.threatLevel !== filterLevel) {
      return false;
    }
    if (searchQuery.trim()) {
      return item.content.toLowerCase().includes(searchQuery.toLowerCase());
    }
    return true;
  });

  const exportJson = () => {
    const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(history, null, 2));
    const downloadAnchor = document.createElement('a');
    downloadAnchor.setAttribute('href', dataStr);
    downloadAnchor.setAttribute('download', `qr_guard_audit_log_${Date.now()}.json`);
    downloadAnchor.click();
  };

  const getBadge = (level: ThreatLevel) => {
    switch (level) {
      case 'critical':
      case 'danger':
        return {
          icon: <ShieldAlert className="w-3.5 h-3.5 text-red-400" />,
          label: 'Опасно',
          color: 'text-red-400 bg-red-500/10 border-red-500/30',
        };
      case 'suspicious':
        return {
          icon: <AlertTriangle className="w-3.5 h-3.5 text-amber-400" />,
          label: 'Подозрительно',
          color: 'text-amber-400 bg-amber-500/10 border-amber-500/30',
        };
      default:
        return {
          icon: <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />,
          label: 'Безопасно',
          color: 'text-emerald-400 bg-emerald-500/10 border-emerald-500/30',
        };
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Controls */}
      <div className="bg-slate-900/60 border border-slate-800 rounded-xl p-4 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2 flex-1">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-3" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Поиск по ссылке или содержимому..."
              className="w-full bg-slate-950 border border-slate-800 rounded-lg pl-8 pr-3 py-1.5 text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:border-emerald-400"
            />
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-950 border border-slate-800 rounded-lg">
            {['all', 'safe', 'suspicious', 'danger'].map((lvl) => (
              <button
                key={lvl}
                onClick={() => setFilterLevel(lvl)}
                className={`px-2.5 py-1 text-xs rounded transition-colors cursor-pointer capitalize ${
                  filterLevel === lvl
                    ? 'bg-slate-800 text-white font-medium'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {lvl === 'all'
                  ? 'Все'
                  : lvl === 'safe'
                  ? 'Безопасные'
                  : lvl === 'suspicious'
                  ? 'Подозрительные'
                  : 'Опасные'}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2 self-end sm:self-auto">
          {history.length > 0 && (
            <>
              <button
                onClick={exportJson}
                className="flex items-center gap-1 px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs rounded-lg transition-colors cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Экспорт JSON</span>
              </button>
              <button
                onClick={onClearHistory}
                className="flex items-center gap-1 px-3 py-1.5 bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 text-xs rounded-lg transition-colors cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Очистить</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* History List */}
      {filtered.length === 0 ? (
        <div className="p-12 text-center bg-slate-900/40 border border-slate-800 rounded-2xl space-y-2">
          <History className="w-8 h-8 text-slate-600 mx-auto" />
          <h4 className="text-sm font-semibold text-slate-300">
            {history.length === 0
              ? 'История сканирований пуста'
              : 'Нет записей, соответствующих фильтру'}
          </h4>
          <p className="text-xs text-slate-500 max-w-sm mx-auto">
            Отсканируйте QR-код или штрих-код через камеру, файл или введите ссылку вручную для фиксации в журнале безопасности.
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {filtered.map((item) => {
            const badge = getBadge(item.threatLevel);
            return (
              <div
                key={item.id}
                className="p-4 rounded-xl bg-slate-900/60 border border-slate-800 hover:border-slate-700 transition-all flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 group"
              >
                <div className="flex items-start gap-3 flex-1 min-w-0">
                  <div className="p-2 rounded-lg bg-slate-950 border border-slate-800 shrink-0">
                    {badge.icon}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 mb-1 flex-wrap">
                      <span
                        className={`text-[10px] px-2 py-0.5 rounded font-mono border ${badge.color}`}
                      >
                        {badge.label} · {item.score}/100
                      </span>
                      <span className="text-xs text-slate-500 font-mono">
                        {new Date(item.timestamp).toLocaleString()}
                      </span>
                    </div>

                    <p className="font-mono text-xs text-slate-200 truncate select-all">
                      {item.content}
                    </p>

                    {item.analysis.verdict && (
                      <p className="text-[11px] text-slate-400 mt-0.5 line-clamp-1">
                        {item.analysis.verdict}
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2 self-end sm:self-center shrink-0">
                  <button
                    onClick={() => onSelectScan(item)}
                    className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 text-xs font-semibold rounded-lg transition-colors cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>Отчёт угроз</span>
                  </button>
                  <button
                    onClick={() => onDeleteItem(item.id)}
                    className="p-1.5 text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 rounded-lg transition-colors cursor-pointer"
                    title="Удалить запись"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
