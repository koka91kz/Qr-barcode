import React, { useState } from 'react';
import {
  FileSpreadsheet,
  Upload,
  Plus,
  Search,
  Filter,
  CheckCircle2,
  Trash2,
  Edit3,
  UserCheck,
  Package,
  Truck,
  ArrowUpDown,
  Download,
  AlertCircle
} from 'lucide-react';
import { InventoryItem, ItemStatus, InventoryStats } from '../types/inventory';
import { STATUS_LABELS, exportInventoryToExcel, parseExcelFile } from '../utils/excelService';

interface InventoryTableProps {
  items: InventoryItem[];
  stats: InventoryStats;
  onUpdateItem: (item: InventoryItem) => void;
  onDeleteItem: (id: string) => void;
  onOpenMovementModal: (item: InventoryItem) => void;
  onOpenAddNewModal: () => void;
  onImportItems: (items: InventoryItem[]) => void;
}

export const InventoryTable: React.FC<InventoryTableProps> = ({
  items,
  stats,
  onUpdateItem,
  onDeleteItem,
  onOpenMovementModal,
  onOpenAddNewModal,
  onImportItems,
}) => {
  const [filterStatus, setFilterStatus] = useState<string>('all');
  const [filterCountry, setFilterCountry] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [isExporting, setIsExporting] = useState(false);
  const [importNotice, setImportNotice] = useState<string | null>(null);

  // Filter items
  const filteredItems = items.filter((item) => {
    if (filterStatus !== 'all' && item.status !== filterStatus) return false;
    if (filterCountry !== 'all' && item.country !== filterCountry) return false;

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const matchName = item.name.toLowerCase().includes(q);
      const matchBarcode = item.barcode.toLowerCase().includes(q);
      const matchCountry = item.country.toLowerCase().includes(q);
      const matchRecipient = (item.recipient || '').toLowerCase().includes(q);
      const matchNotes = (item.notes || '').toLowerCase().includes(q);
      return matchName || matchBarcode || matchCountry || matchRecipient || matchNotes;
    }
    return true;
  });

  const handleExport = () => {
    setIsExporting(true);
    exportInventoryToExcel(items, 'Reestr_Sklad_Import');
    setTimeout(() => setIsExporting(false), 1500);
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      try {
        const imported = await parseExcelFile(e.target.files[0]);
        if (imported.length > 0) {
          onImportItems(imported);
          setImportNotice(`Успешно импортировано ${imported.length} позиций из Excel!`);
          setTimeout(() => setImportNotice(null), 4000);
        }
      } catch (err) {
        alert('Ошибка при чтении Excel файла: проверьте формат.');
      }
    }
  };

  // One-click quick "Отдал клиенту"
  const handleQuickHandover = (item: InventoryItem) => {
    const recipientName = prompt(
      `Кому отдан товар "${item.name}" (штрих-код ${item.barcode})?`,
      item.recipient || 'Клиент (Самовывоз)'
    );

    if (recipientName !== null) {
      const updated: InventoryItem = {
        ...item,
        status: 'delivered',
        recipient: recipientName.trim() || 'Клиент',
        outboundDate: new Date().toISOString(),
        history: [
          ...item.history,
          {
            id: `h_${Date.now()}`,
            timestamp: new Date().toISOString(),
            action: 'handed_over',
            statusLabel: `Отдал клиенту: ${recipientName.trim() || 'Клиент'}`,
            quantity: item.quantity,
            recipient: recipientName.trim() || 'Клиент',
          },
        ],
      };
      onUpdateItem(updated);
    }
  };

  const uniqueCountries = Array.from(new Set(items.map((i) => i.country))).filter(Boolean);

  const getStatusBadge = (status: ItemStatus) => {
    switch (status) {
      case 'inbound':
        return {
          label: 'Приход (Поступил)',
          classes: 'bg-blue-500/10 text-blue-400 border-blue-500/30',
        };
      case 'in_stock':
        return {
          label: 'На Складе',
          classes: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30',
        };
      case 'dispatched':
        return {
          label: 'Выход (Отгружен)',
          classes: 'bg-amber-500/10 text-amber-400 border-amber-500/30',
        };
      case 'delivered':
        return {
          label: 'Отдал (Вручен)',
          classes: 'bg-purple-500/10 text-purple-400 border-purple-500/30',
        };
    }
  };

  return (
    <div className="space-y-6">
      {/* KPI Stats Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        <div className="p-4 bg-slate-900/60 rounded-xl border border-slate-800">
          <div className="text-xs text-slate-400">Всего позиций</div>
          <div className="text-2xl font-bold font-mono text-white tabular-nums mt-1">
            {stats.totalItems}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            {stats.totalQuantity} шт. в базе
          </div>
        </div>

        <div className="p-4 bg-slate-900/60 rounded-xl border border-slate-800">
          <div className="text-xs text-blue-400">📥 Приход (Новые)</div>
          <div className="text-2xl font-bold font-mono text-blue-400 tabular-nums mt-1">
            {stats.inboundCount}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">Ожидают размещения</div>
        </div>

        <div className="p-4 bg-slate-900/60 rounded-xl border border-slate-800">
          <div className="text-xs text-emerald-400">📦 На Складе</div>
          <div className="text-2xl font-bold font-mono text-emerald-400 tabular-nums mt-1">
            {stats.inStockCount}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">Готовы к выдаче</div>
        </div>

        <div className="p-4 bg-slate-900/60 rounded-xl border border-slate-800">
          <div className="text-xs text-purple-400">🤝 Отдал Клиентам</div>
          <div className="text-2xl font-bold font-mono text-purple-400 tabular-nums mt-1">
            {stats.deliveredCount}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">Вручено получателям</div>
        </div>

        <div className="p-4 bg-slate-900/60 rounded-xl border border-slate-800 col-span-2 sm:col-span-1">
          <div className="text-xs text-slate-400">География грузов</div>
          <div className="text-base font-bold text-white mt-1 flex items-center gap-1.5 flex-wrap">
            {stats.topCountries.slice(0, 4).map((c, i) => (
              <span key={i} title={`${c.country}: ${c.count} шт.`}>
                {c.flag}
              </span>
            ))}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            {stats.countriesCount} стран(ы)
          </div>
        </div>
      </div>

      {/* Main Table Controls & Universal Excel Buttons */}
      <div className="bg-slate-900/60 border border-slate-800 rounded-2xl p-5 space-y-4">
        {/* Action Header */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4 border-b border-slate-800 pb-4">
          <div>
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <FileSpreadsheet className="w-5 h-5 text-emerald-400" />
              <span>Единый Складской Реестр Зарубежных Товаров</span>
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Полный цикл: Приход из-за рубежа ➔ Размещение на складе ➔ Выход ➔ Отдал клиенту.
            </p>
          </div>

          {/* Primary Universal Excel Controls */}
          <div className="flex items-center gap-2.5 flex-wrap">
            <button
              onClick={handleExport}
              disabled={isExporting}
              className="flex items-center gap-2 px-4 py-2 bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold text-xs rounded-xl shadow-md transition-all cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>{isExporting ? 'Сохранение...' : 'Скачать Excel (.xlsx)'}</span>
            </button>

            <label className="flex items-center gap-1.5 px-3 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium rounded-xl cursor-pointer transition-colors">
              <Upload className="w-3.5 h-3.5" />
              <span>Импорт Excel</span>
              <input
                type="file"
                accept=".xlsx, .xls, .csv"
                onChange={handleImportFile}
                className="hidden"
              />
            </label>

            <button
              onClick={onOpenAddNewModal}
              className="flex items-center gap-1.5 px-3 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium rounded-xl cursor-pointer transition-colors"
            >
              <Plus className="w-3.5 h-3.5 text-emerald-400" />
              <span>Добавить вручную</span>
            </button>
          </div>
        </div>

        {importNotice && (
          <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
            <span>{importNotice}</span>
          </div>
        )}

        {/* Filters and Search Row */}
        <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
          {/* Status Tabs */}
          <div className="flex items-center gap-1 p-1 bg-slate-950 border border-slate-800 rounded-xl overflow-x-auto">
            {[
              { id: 'all', label: 'Все товары' },
              { id: 'inbound', label: '📥 Приход' },
              { id: 'in_stock', label: '📦 На складе' },
              { id: 'dispatched', label: '📤 Выход' },
              { id: 'delivered', label: '🤝 Отдал' },
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setFilterStatus(tab.id)}
                className={`px-3 py-1.5 text-xs rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                  filterStatus === tab.id
                    ? 'bg-slate-800 text-white font-semibold shadow-sm'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Search & Country dropdown */}
          <div className="flex items-center gap-2">
            <div className="relative flex-1 sm:w-64">
              <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-2.5" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Поиск по названию, треку, получателю..."
                className="w-full bg-slate-950 border border-slate-800 rounded-lg pl-8 pr-3 py-1.5 text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:border-emerald-400"
              />
            </div>

            <select
              value={filterCountry}
              onChange={(e) => setFilterCountry(e.target.value)}
              className="bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-slate-300 focus:outline-none focus:border-emerald-400"
            >
              <option value="all">Все страны</option>
              {uniqueCountries.map((c, i) => (
                <option key={i} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* HIGH DENSITY DATA GRID TABLE */}
        <div className="overflow-x-auto rounded-xl border border-slate-800">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="bg-slate-950/90 text-slate-400 border-b border-slate-800 font-medium">
                <th className="py-3 px-3 w-12 text-center">№</th>
                <th className="py-3 px-3">Штрих-код / Трек</th>
                <th className="py-3 px-3">Наименование</th>
                <th className="py-3 px-3">Страна</th>
                <th className="py-3 px-3">Статус</th>
                <th className="py-3 px-3 text-right">Кол-во</th>
                <th className="py-3 px-3">Дата прихода</th>
                <th className="py-3 px-3">Кому отдал</th>
                <th className="py-3 px-3 text-right">Действия</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60 bg-slate-900/30">
              {filteredItems.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-12 text-center text-slate-500">
                    <Package className="w-8 h-8 text-slate-600 mx-auto mb-2" />
                    <div>Товаров с выбранными параметрами не найдено</div>
                    <div className="text-[11px] text-slate-600 mt-1">
                      Отсканируйте штрих-код камеры или добавьте запись вручную
                    </div>
                  </td>
                </tr>
              ) : (
                filteredItems.map((item, idx) => {
                  const badge = getStatusBadge(item.status);
                  return (
                    <tr
                      key={item.id}
                      className="hover:bg-slate-800/40 transition-colors group"
                    >
                      <td className="py-3 px-3 text-slate-500 text-center font-mono tabular-nums">
                        {idx + 1}
                      </td>

                      <td className="py-3 px-3 font-mono text-slate-200 select-all font-semibold">
                        {item.barcode}
                      </td>

                      <td className="py-3 px-3 font-medium text-white max-w-[220px]">
                        <div className="truncate" title={item.name}>
                          {item.name}
                        </div>
                        {item.warehouseLocation && (
                          <div className="text-[10px] text-slate-500 font-mono">
                            {item.warehouseLocation}
                          </div>
                        )}
                      </td>

                      <td className="py-3 px-3 text-slate-300 whitespace-nowrap">
                        <span className="mr-1.5">{item.flag}</span>
                        <span>{item.country}</span>
                      </td>

                      <td className="py-3 px-3 whitespace-nowrap">
                        <span
                          className={`inline-block px-2.5 py-0.5 rounded-full text-[11px] font-medium border ${badge.classes}`}
                        >
                          {badge.label}
                        </span>
                      </td>

                      <td className="py-3 px-3 text-right font-mono text-slate-200 tabular-nums">
                        {item.quantity} шт.
                        {item.weightKg && (
                          <span className="text-[10px] text-slate-500 block">
                            {item.weightKg} кг
                          </span>
                        )}
                      </td>

                      <td className="py-3 px-3 font-mono text-slate-400 whitespace-nowrap tabular-nums text-[11px]">
                        {new Date(item.inboundDate).toLocaleDateString()}
                      </td>

                      <td className="py-3 px-3 text-slate-300 max-w-[160px] truncate">
                        {item.recipient ? (
                          <span className="text-purple-300 font-medium">
                            {item.recipient}
                          </span>
                        ) : (
                          <span className="text-slate-600">—</span>
                        )}
                      </td>

                      <td className="py-3 px-3 text-right whitespace-nowrap">
                        <div className="flex items-center justify-end gap-1.5">
                          {/* If not yet delivered, show fast "Отдал" button */}
                          {item.status !== 'delivered' && (
                            <button
                              onClick={() => handleQuickHandover(item)}
                              title="Отдать клиенту"
                              className="px-2 py-1 bg-purple-500/20 hover:bg-purple-500/30 text-purple-300 text-[11px] font-semibold rounded-lg transition-colors flex items-center gap-1 cursor-pointer"
                            >
                              <UserCheck className="w-3 h-3" />
                              <span>Отдал</span>
                            </button>
                          )}

                          <button
                            onClick={() => onOpenMovementModal(item)}
                            title="Редактировать статус / движение"
                            className="p-1 text-slate-400 hover:text-white hover:bg-slate-800 rounded-md transition-colors cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>

                          <button
                            onClick={() => {
                              if (confirm(`Удалить товар "${item.name}" из реестра?`)) {
                                onDeleteItem(item.id);
                              }
                            }}
                            title="Удалить"
                            className="p-1 text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 rounded-md transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Table Footer info */}
        <div className="flex items-center justify-between text-xs text-slate-500 pt-2">
          <div>
            Показано: <span className="text-white font-mono">{filteredItems.length}</span> из{' '}
            <span className="text-white font-mono">{items.length}</span> товаров
          </div>
          <button
            onClick={handleExport}
            className="text-emerald-400 hover:underline flex items-center gap-1 font-semibold cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Экспортировать этот список в Excel (.xlsx)</span>
          </button>
        </div>
      </div>
    </div>
  );
};
