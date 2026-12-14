import React from 'react';
import { InventoryItem } from '../types/inventory';
import { History, Package, UserCheck, Truck, ArrowRight, Calendar } from 'lucide-react';

interface MovementHistoryViewProps {
  items: InventoryItem[];
}

export const MovementHistoryView: React.FC<MovementHistoryViewProps> = ({ items }) => {
  // Aggregate all history entries from all items, sorted chronologically
  const allLogs = items.flatMap((item) =>
    (item.history || []).map((h) => ({
      ...h,
      itemName: item.name,
      barcode: item.barcode,
      flag: item.flag,
      country: item.country,
      currentStatus: item.status,
    }))
  ).sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());

  const getActionBadge = (action: string) => {
    switch (action) {
      case 'arrival':
        return {
          icon: <Package className="w-4 h-4 text-blue-400" />,
          label: 'Приход из-за рубежа',
          bg: 'bg-blue-500/10 text-blue-400 border-blue-500/30',
        };
      case 'to_stock':
        return {
          icon: <Package className="w-4 h-4 text-emerald-400" />,
          label: 'Размещен на складе',
          bg: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30',
        };
      case 'dispatch':
        return {
          icon: <Truck className="w-4 h-4 text-amber-400" />,
          label: 'Выход / Отгрузка',
          bg: 'bg-amber-500/10 text-amber-400 border-amber-500/30',
        };
      case 'handed_over':
        return {
          icon: <UserCheck className="w-4 h-4 text-purple-400" />,
          label: 'Отдал клиенту',
          bg: 'bg-purple-500/10 text-purple-400 border-purple-500/30',
        };
      default:
        return {
          icon: <History className="w-4 h-4 text-slate-400" />,
          label: 'Операция',
          bg: 'bg-slate-800 text-slate-300 border-slate-700',
        };
    }
  };

  return (
    <div className="space-y-5">
      <div className="bg-slate-900/60 border border-slate-800 rounded-2xl p-5">
        <h3 className="text-base font-bold text-white flex items-center gap-2">
          <History className="w-5 h-5 text-emerald-400" />
          <span>Хронологический Журнал Движения (Приход ➔ Выход ➔ Отдал)</span>
        </h3>
        <p className="text-xs text-slate-400 mt-1">
          История каждой операции над грузами из США, Китая, России и других стран с фиксацией времени и получателей.
        </p>
      </div>

      <div className="space-y-2.5">
        {allLogs.length === 0 ? (
          <div className="p-12 text-center bg-slate-900/40 border border-slate-800 rounded-2xl text-slate-500 text-xs">
            Операций в журнале пока нет.
          </div>
        ) : (
          allLogs.map((log, index) => {
            const badge = getActionBadge(log.action);
            return (
              <div
                key={log.id || index}
                className="p-4 rounded-xl bg-slate-900/60 border border-slate-800 hover:border-slate-700 transition-colors flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3"
              >
                <div className="flex items-start gap-3">
                  <div className="p-2 rounded-lg bg-slate-950 border border-slate-800 shrink-0 mt-0.5">
                    {badge.icon}
                  </div>
                  <div>
                    <div className="flex items-center gap-2 flex-wrap mb-1">
                      <span
                        className={`text-[10px] font-semibold px-2 py-0.5 rounded border ${badge.bg}`}
                      >
                        {badge.label}
                      </span>
                      <span className="text-xs text-slate-500 font-mono">
                        {new Date(log.timestamp).toLocaleString('ru-RU')}
                      </span>
                    </div>

                    <div className="text-sm font-bold text-white flex items-center gap-2">
                      <span>{log.flag}</span>
                      <span>{log.itemName}</span>
                      <span className="text-xs text-slate-500 font-mono">
                        ({log.barcode})
                      </span>
                    </div>

                    <p className="text-xs text-slate-300 mt-0.5">
                      {log.statusLabel}
                    </p>

                    {log.recipient && (
                      <div className="text-xs text-purple-300 font-medium mt-1 flex items-center gap-1.5">
                        <UserCheck className="w-3.5 h-3.5" />
                        <span>Кому отдал: {log.recipient}</span>
                      </div>
                    )}
                  </div>
                </div>

                <div className="self-end sm:self-center font-mono text-xs text-slate-400 bg-slate-950 px-3 py-1.5 rounded-lg border border-slate-800">
                  {log.quantity} шт.
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
