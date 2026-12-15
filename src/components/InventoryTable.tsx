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
  Share2,
  CheckSquare,
  Square,
  DollarSign,
  Scale,
  MessageCircle,
  FileText,
  Phone
} from 'lucide-react';
import { CurrencyCode, InventoryItem, ItemStatus, InventoryStats } from '../types/inventory';
import {
  STATUS_LABELS,
  buildParcelWhatsAppLink,
  exportInventoryToCsvBom,
  parseExcelFile,
} from '../utils/excelService';
import { formatMoney } from '../utils/inventoryStorage';

interface InventoryTableProps {
  items: InventoryItem[];
  stats: InventoryStats;
  defaultCurrency?: CurrencyCode;
  onUpdateItem: (item: InventoryItem) => void;
  onDeleteItem: (id: string) => void;
  onClearAll?: () => void;
  onOpenMovementModal: (item: InventoryItem) => void;
  onOpenAddNewModal: () => void;
  onImportItems: (items: InventoryItem[]) => void;
  onOpenExportModal: (subsetItems?: InventoryItem[]) => void;
}

type SortField = 'inboundDate' | 'name' | 'country' | 'quantity' | 'price' | 'status';
type SortOrder = 'asc' | 'desc';

export const InventoryTable: React.FC<InventoryTableProps> = ({
  items,
  stats,
  defaultCurrency = 'KZT',
  onUpdateItem,
  onDeleteItem,
  onClearAll,
  onOpenMovementModal,
  onOpenAddNewModal,
  onImportItems,
  onOpenExportModal,
}) => {
  const [filterStatus, setFilterStatus] = useState<string>('all');
  const [filterCountry, setFilterCountry] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [importNotice, setImportNotice] = useState<string | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [csvNotice, setCsvNotice] = useState<string | null>(null);

  // Mobile-friendly handover bottom sheet (replaces browser prompt)
  const [handoverMode, setHandoverMode] = useState<'single' | 'bulk' | null>(null);
  const [handoverTarget, setHandoverTarget] = useState<InventoryItem | null>(null);
  const [handoverRecipientInput, setHandoverRecipientInput] = useState('');
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const [confirmBulkDelete, setConfirmBulkDelete] = useState(false);
  const [confirmClearAll, setConfirmClearAll] = useState(false);

  // Sorting
  const [sortField, setSortField] = useState<SortField>('inboundDate');
  const [sortOrder, setSortOrder] = useState<SortOrder>('desc');

  // Multi-selection for bulk operations
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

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
      const matchPhone = (item.phone || '').toLowerCase().includes(q);
      const matchCode = (item.clientCode || '').toLowerCase().includes(q);
      const matchNotes = (item.notes || '').toLowerCase().includes(q);
      return (
        matchName ||
        matchBarcode ||
        matchCountry ||
        matchRecipient ||
        matchPhone ||
        matchCode ||
        matchNotes
      );
    }
    return true;
  });

  // Sort filtered items
  const sortedItems = [...filteredItems].sort((a, b) => {
    let aVal: any = a[sortField];
    let bVal: any = b[sortField];

    if (sortField === 'inboundDate') {
      aVal = new Date(a.inboundDate).getTime();
      bVal = new Date(b.inboundDate).getTime();
    } else if (sortField === 'quantity' || sortField === 'price') {
      aVal = aVal || 0;
      bVal = bVal || 0;
    } else {
      aVal = (aVal || '').toString().toLowerCase();
      bVal = (bVal || '').toString().toLowerCase();
    }

    if (aVal < bVal) return sortOrder === 'asc' ? -1 : 1;
    if (aVal > bVal) return sortOrder === 'asc' ? 1 : -1;
    return 0;
  });

  const toggleSort = (field: SortField) => {
    if (sortField === field) {
      setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortOrder('desc');
    }
  };

  const toggleSelectAll = () => {
    if (selectedIds.size === sortedItems.length && sortedItems.length > 0) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(sortedItems.map((i) => i.id)));
    }
  };

  const toggleSelectItem = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleExport = (subsetOnly: boolean = false) => {
    const target = subsetOnly && selectedIds.size > 0
      ? items.filter((i) => selectedIds.has(i.id))
      : items;
    onOpenExportModal(target);
  };

  // Bulk Handover ("Отдать все выбранные") via bottom sheet
  const handleBulkHandover = () => {
    if (selectedIds.size === 0) return;
    setHandoverTarget(null);
    setHandoverRecipientInput('Клиент (Партия)');
    setHandoverMode('bulk');
  };

  // Bulk Delete
  const handleBulkDelete = () => {
    if (selectedIds.size === 0) return;
    if (!confirmBulkDelete) {
      setConfirmBulkDelete(true);
      setTimeout(() => setConfirmBulkDelete(false), 4000);
      return;
    }
    selectedIds.forEach((id) => onDeleteItem(id));
    setSelectedIds(new Set());
    setConfirmBulkDelete(false);
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setImportError(null);
    if (e.target.files && e.target.files[0]) {
      try {
        const imported = await parseExcelFile(e.target.files[0]);
        if (imported.length > 0) {
          onImportItems(imported);
          setImportNotice(`Успешно импортировано ${imported.length} позиций из Excel!`);
          setTimeout(() => setImportNotice(null), 4000);
        }
      } catch {
        setImportError('Не удалось прочитать Excel файл. Проверьте формат (.xlsx / .xls / .csv).');
      }
    }
  };

  // Quick single handover via bottom sheet
  const handleQuickHandover = (item: InventoryItem) => {
    setHandoverTarget(item);
    setHandoverRecipientInput(item.recipient || 'Клиент (Самовывоз)');
    setHandoverMode('single');
  };

  const submitHandover = (e: React.FormEvent) => {
    e.preventDefault();
    const finalName = handoverRecipientInput.trim() || 'Клиент';

    if (handoverMode === 'single' && handoverTarget) {
      const updated: InventoryItem = {
        ...handoverTarget,
        status: 'delivered',
        recipient: finalName,
        outboundDate: new Date().toISOString(),
        history: [
          ...handoverTarget.history,
          {
            id: `h_${Date.now()}`,
            timestamp: new Date().toISOString(),
            action: 'handed_over',
            statusLabel: `Отдал клиенту: ${finalName}`,
            quantity: handoverTarget.quantity,
            recipient: finalName,
          },
        ],
      };
      onUpdateItem(updated);
    } else if (handoverMode === 'bulk') {
      for (const item of items) {
        if (selectedIds.has(item.id)) {
          const updated: InventoryItem = {
            ...item,
            status: 'delivered',
            recipient: finalName,
            outboundDate: new Date().toISOString(),
            history: [
              ...item.history,
              {
                id: `h_bulk_${Date.now()}_${item.id}`,
                timestamp: new Date().toISOString(),
                action: 'handed_over',
                statusLabel: `Массово отдал клиенту: ${finalName}`,
                quantity: item.quantity,
                recipient: finalName,
              },
            ],
          };
          onUpdateItem(updated);
        }
      }
      setSelectedIds(new Set());
    }

    setHandoverMode(null);
    setHandoverTarget(null);
  };

  const handleTogglePayment = (item: InventoryItem) => {
    const isPaid = item.paymentStatus === 'paid';
    const nextStatus = isPaid ? 'unpaid' : 'paid';
    const nextPaid = isPaid ? 0 : item.price || 0;
    onUpdateItem({
      ...item,
      paymentStatus: nextStatus,
      paidAmount: nextPaid,
      history: [
        ...item.history,
        {
          id: `h_pay_${Date.now()}`,
          timestamp: new Date().toISOString(),
          action: item.status === 'delivered' ? 'handed_over' : 'to_stock',
          statusLabel: nextStatus === 'paid' ? 'Оплата подтверждена' : 'Возвращено в долг',
          quantity: item.quantity,
          recipient: item.recipient,
        },
      ],
    });
  };

  const handleQuickCsvExport = async (preferShare: boolean = false) => {
    const target = selectedIds.size > 0 ? items.filter((i) => selectedIds.has(i.id)) : items;
    const res = await exportInventoryToCsvBom(target, undefined, preferShare);
    if (res.success) {
      setCsvNotice(`CSV (UTF-8 BOM): ${res.locationDescription}`);
      setTimeout(() => setCsvNotice(null), 5000);
    }
  };

  const uniqueCountries = Array.from(new Set(items.map((i) => i.country))).filter(Boolean);

  // Compute table totals
  const totalShownQty = sortedItems.reduce((acc, i) => acc + (i.quantity || 1), 0);
  const totalShownWeight = sortedItems.reduce((acc, i) => acc + (i.weightKg || 0), 0);
  const totalShownPrice = sortedItems.reduce((acc, i) => acc + (i.price || 0), 0);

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
          <div className="text-xs text-slate-400">Вес и долги</div>
          <div className="text-lg font-bold font-mono text-white tabular-nums mt-1">
            {(stats.totalWeightKg || 0).toFixed(1)} кг
          </div>
          <div className="text-[11px] font-mono text-amber-400 tabular-nums mt-0.5">
            Долг: {formatMoney(stats.unpaidAmount || 0, defaultCurrency)}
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

          {/* Primary Universal Excel & WhatsApp Controls */}
          <div className="grid grid-cols-2 sm:flex items-center gap-2 flex-wrap">
            <button
              onClick={() => handleExport(false)}
              className="flex items-center justify-center gap-1.5 px-3.5 min-h-[44px] bg-emerald-400 active:scale-[0.98] hover:bg-emerald-300 text-slate-950 font-bold text-xs rounded-xl shadow-md transition-all cursor-pointer"
            >
              <Download className="w-4 h-4 shrink-0" />
              <span>Сохранить Excel</span>
            </button>

            <button
              onClick={() => void handleQuickCsvExport(false)}
              className="flex items-center justify-center gap-1.5 px-3 min-h-[44px] bg-slate-800 hover:bg-slate-700 text-sky-300 border border-sky-500/30 text-xs font-semibold rounded-xl transition-colors cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5 shrink-0" />
              <span>CSV (UTF-8)</span>
            </button>

            <button
              onClick={() => handleExport(false)}
              className="flex items-center justify-center gap-1.5 px-3.5 min-h-[44px] bg-[#25D366]/15 active:scale-[0.98] hover:bg-[#25D366]/25 text-[#25D366] border border-[#25D366]/40 text-xs font-bold rounded-xl transition-colors cursor-pointer"
            >
              <MessageCircle className="w-4 h-4 shrink-0" />
              <span>WhatsApp</span>
            </button>

            <label className="flex items-center justify-center gap-1.5 px-3 min-h-[44px] bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium rounded-xl cursor-pointer transition-colors">
              <Upload className="w-3.5 h-3.5 shrink-0" />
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
              className="flex items-center justify-center gap-1.5 px-3 min-h-[44px] bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium rounded-xl cursor-pointer transition-colors"
            >
              <Plus className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <span>Добавить</span>
            </button>

            {onClearAll && items.length > 0 && (
              <button
                onClick={() => {
                  if (!confirmClearAll) {
                    setConfirmClearAll(true);
                    setTimeout(() => setConfirmClearAll(false), 4000);
                    return;
                  }
                  onClearAll();
                  setSelectedIds(new Set());
                  setConfirmClearAll(false);
                }}
                className={`flex items-center justify-center gap-1.5 px-3 min-h-[44px] text-xs font-semibold rounded-xl cursor-pointer transition-colors ${
                  confirmClearAll
                    ? 'bg-rose-500 text-white'
                    : 'bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/30'
                }`}
              >
                <Trash2 className="w-3.5 h-3.5 shrink-0" />
                <span>{confirmClearAll ? 'Точно очистить всё?' : 'Очистить реестр'}</span>
              </button>
            )}
          </div>
        </div>

        {csvNotice && (
          <div className="p-3 rounded-xl bg-sky-500/10 border border-sky-500/30 text-sky-200 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
              <span>{csvNotice}</span>
            </div>
            <button
              type="button"
              onClick={() => void handleQuickCsvExport(true)}
              className="px-3 min-h-[36px] rounded-lg bg-sky-500/20 hover:bg-sky-500/30 text-sky-200 font-semibold flex items-center justify-center gap-1 cursor-pointer shrink-0"
            >
              <Share2 className="w-3.5 h-3.5" />
              <span>Поделиться</span>
            </button>
          </div>
        )}

        {importNotice && (
          <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
            <span>{importNotice}</span>
          </div>
        )}

        {importError && (
          <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs flex items-center justify-between gap-2">
            <span>{importError}</span>
            <button onClick={() => setImportError(null)} className="underline cursor-pointer">
              Ок
            </button>
          </div>
        )}

        {/* Bulk Action Toolbar (Appears when items are checked) */}
        {selectedIds.size > 0 && (
          <div className="p-3 bg-emerald-950/30 border border-emerald-500/40 rounded-xl flex flex-wrap items-center justify-between gap-3 animate-fade-in text-xs">
            <div className="flex items-center gap-2 text-white font-medium">
              <CheckSquare className="w-4 h-4 text-emerald-400" />
              <span>Выбрано позиций: <strong>{selectedIds.size}</strong></span>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <button
                onClick={handleBulkHandover}
                className="flex items-center gap-1.5 px-3 min-h-[40px] bg-purple-500 hover:bg-purple-400 text-white font-semibold rounded-xl shadow-sm transition-colors cursor-pointer"
              >
                <UserCheck className="w-3.5 h-3.5" />
                <span>Отдать выбранные</span>
              </button>

              <button
                onClick={() => handleExport(true)}
                className="flex items-center gap-1.5 px-3 min-h-[40px] bg-slate-800 hover:bg-slate-700 text-emerald-400 rounded-xl transition-colors cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Excel / WhatsApp</span>
              </button>

              <button
                onClick={handleBulkDelete}
                className={`flex items-center gap-1.5 px-3 min-h-[40px] rounded-xl transition-colors cursor-pointer ${
                  confirmBulkDelete
                    ? 'bg-rose-500 text-white font-bold'
                    : 'bg-rose-500/20 hover:bg-rose-500/30 text-rose-300'
                }`}
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{confirmBulkDelete ? 'Точно удалить?' : 'Удалить'}</span>
              </button>
            </div>
          </div>
        )}

        {/* Filters and Search Row */}
        <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
          {/* Status Tabs */}
          <div className="flex items-center gap-1 p-1 bg-slate-950 border border-slate-800 rounded-xl overflow-x-auto">
            {[
              { id: 'all', label: 'Все' },
              { id: 'inbound', label: '📥 Приход' },
              { id: 'in_stock', label: '📦 Склад' },
              { id: 'dispatched', label: '📤 Выход' },
              { id: 'delivered', label: '🤝 Отдал' },
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setFilterStatus(tab.id)}
                className={`px-3 min-h-[40px] text-xs rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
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
              <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Поиск: товар, трек, имя..."
                className="w-full min-h-[42px] bg-slate-950 border border-slate-800 rounded-xl pl-8 pr-3 py-2 text-base sm:text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:border-emerald-400"
              />
            </div>

            <select
              value={filterCountry}
              onChange={(e) => setFilterCountry(e.target.value)}
              className="min-h-[42px] bg-slate-950 border border-slate-800 rounded-xl px-2.5 py-2 text-base sm:text-xs text-slate-300 focus:outline-none focus:border-emerald-400"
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

        {/* MOBILE TOUCH CARGO CARDS (Phone viewports < 768px) */}
        <div className="md:hidden space-y-3">
          {sortedItems.length === 0 ? (
            <div className="py-10 text-center text-slate-500 bg-slate-950/50 rounded-2xl border border-slate-800">
              <Package className="w-8 h-8 text-slate-600 mx-auto mb-2" />
              <div className="text-xs">Товаров не найдено</div>
            </div>
          ) : (
            sortedItems.map((item) => {
              const badge = getStatusBadge(item.status);
              const isChecked = selectedIds.has(item.id);
              return (
                <div
                  key={item.id}
                  className={`p-4 rounded-2xl border transition-all space-y-3 ${
                    isChecked
                      ? 'bg-emerald-950/25 border-emerald-500/50'
                      : 'bg-slate-950/80 border-slate-800'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={() => toggleSelectItem(item.id)}
                        className="mt-1 w-5 h-5 rounded accent-emerald-400 cursor-pointer shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-base">{item.flag}</span>
                          <span className="font-mono text-xs font-bold text-emerald-400 select-all">
                            {item.barcode}
                          </span>
                        </div>
                        <div className="text-sm font-bold text-white mt-0.5 leading-snug">
                          {item.name}
                        </div>
                      </div>
                    </div>

                    <span
                      className={`shrink-0 px-2.5 py-1 rounded-full text-[11px] font-medium border ${badge.classes}`}
                    >
                      {badge.label}
                    </span>
                  </div>

                  {/* Recipient & Metrics Row */}
                  <div className="flex items-center justify-between text-xs text-slate-400 bg-slate-900/70 rounded-xl p-2.5 gap-2">
                    <div className="min-w-0 pr-2">
                      <span className="text-[10px] text-slate-500 block">
                        Получатель {item.clientCode ? `· Код: ${item.clientCode}` : ''}:
                      </span>
                      <span className={item.recipient ? 'text-purple-300 font-semibold truncate block' : 'text-slate-600'}>
                        {item.recipient || 'Не указан'}
                      </span>
                      {item.phone && (
                        <span className="text-[10px] font-mono text-sky-300 flex items-center gap-1 mt-0.5">
                          <Phone className="w-2.5 h-2.5" />+{item.phone}
                        </span>
                      )}
                    </div>
                    <div className="text-right font-mono shrink-0">
                      <span className="text-white font-bold">{item.quantity} шт.</span>
                      {item.weightKg && (
                        <span className="text-[10px] text-slate-400 block">{item.weightKg} кг</span>
                      )}
                      {item.price ? (
                        <button
                          type="button"
                          onClick={() => handleTogglePayment(item)}
                          className={`text-[10px] font-bold block ml-auto mt-0.5 underline cursor-pointer ${
                            item.paymentStatus === 'paid' ? 'text-emerald-400' : 'text-amber-400'
                          }`}
                        >
                          {formatMoney(item.price, item.currency)} ·{' '}
                          {item.paymentStatus === 'paid' ? 'Оплачено' : 'Долг'}
                        </button>
                      ) : null}
                    </div>
                  </div>

                  {/* Touch Action Buttons (>= 44px height) */}
                  <div className="flex items-center gap-2 pt-0.5 flex-wrap">
                    <a
                      href={buildParcelWhatsAppLink(item)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex-1 min-h-[44px] bg-[#25D366]/20 active:scale-[0.98] hover:bg-[#25D366]/30 text-[#25D366] border border-[#25D366]/40 text-xs font-bold rounded-xl flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                    >
                      <MessageCircle className="w-4 h-4 shrink-0" />
                      <span>WhatsApp</span>
                    </a>

                    {item.status !== 'delivered' && (
                      <button
                        onClick={() => handleQuickHandover(item)}
                        className="flex-1 min-h-[44px] bg-purple-500/20 active:scale-[0.98] hover:bg-purple-500/30 text-purple-300 border border-purple-500/30 text-xs font-bold rounded-xl flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <UserCheck className="w-4 h-4" />
                        <span>Отдал</span>
                      </button>
                    )}

                    <button
                      onClick={() => onOpenMovementModal(item)}
                      className="min-h-[44px] px-3 bg-slate-800 active:scale-[0.98] hover:bg-slate-700 text-slate-200 text-xs font-semibold rounded-xl flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <Edit3 className="w-4 h-4" />
                      <span>Изменить</span>
                    </button>

                    <button
                      onClick={() => {
                        if (pendingDeleteId === item.id) {
                          onDeleteItem(item.id);
                          setPendingDeleteId(null);
                        } else {
                          setPendingDeleteId(item.id);
                          setTimeout(() => setPendingDeleteId((cur) => (cur === item.id ? null : cur)), 3500);
                        }
                      }}
                      className={`min-h-[44px] px-3 rounded-xl flex items-center justify-center gap-1 cursor-pointer transition-colors ${
                        pendingDeleteId === item.id
                          ? 'bg-rose-500 text-white text-xs font-bold'
                          : 'min-w-[44px] bg-slate-900 hover:bg-rose-500/15 text-slate-400 hover:text-rose-400 border border-slate-800'
                      }`}
                      aria-label="Удалить"
                    >
                      <Trash2 className="w-4 h-4 shrink-0" />
                      {pendingDeleteId === item.id && <span>Точно?</span>}
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* DESKTOP DATA GRID TABLE (>= 768px) */}
        <div className="hidden md:block overflow-x-auto rounded-xl border border-slate-800">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="bg-slate-950/90 text-slate-400 border-b border-slate-800 font-medium select-none">
                <th className="py-3 px-3 w-10 text-center">
                  <input
                    type="checkbox"
                    checked={selectedIds.size === sortedItems.length && sortedItems.length > 0}
                    onChange={toggleSelectAll}
                    className="rounded accent-emerald-400 cursor-pointer"
                  />
                </th>
                <th className="py-3 px-2 w-10 text-center">№</th>
                <th
                  onClick={() => toggleSort('name')}
                  className="py-3 px-3 cursor-pointer hover:text-white transition-colors"
                >
                  <div className="flex items-center gap-1">
                    <span>Штрих-код / Наименование</span>
                    <ArrowUpDown className="w-3 h-3 text-slate-500" />
                  </div>
                </th>
                <th
                  onClick={() => toggleSort('country')}
                  className="py-3 px-3 cursor-pointer hover:text-white transition-colors"
                >
                  <div className="flex items-center gap-1">
                    <span>Страна</span>
                    <ArrowUpDown className="w-3 h-3 text-slate-500" />
                  </div>
                </th>
                <th
                  onClick={() => toggleSort('status')}
                  className="py-3 px-3 cursor-pointer hover:text-white transition-colors"
                >
                  <div className="flex items-center gap-1">
                    <span>Статус</span>
                    <ArrowUpDown className="w-3 h-3 text-slate-500" />
                  </div>
                </th>
                <th
                  onClick={() => toggleSort('quantity')}
                  className="py-3 px-3 text-right cursor-pointer hover:text-white transition-colors"
                >
                  <div className="flex items-center justify-end gap-1">
                    <span>Кол-во</span>
                    <ArrowUpDown className="w-3 h-3 text-slate-500" />
                  </div>
                </th>
                <th
                  onClick={() => toggleSort('inboundDate')}
                  className="py-3 px-3 cursor-pointer hover:text-white transition-colors"
                >
                  <div className="flex items-center gap-1">
                    <span>Дата прихода</span>
                    <ArrowUpDown className="w-3 h-3 text-slate-500" />
                  </div>
                </th>
                <th className="py-3 px-3">Кому отдал</th>
                <th className="py-3 px-3 text-right">Действия</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60 bg-slate-900/30">
              {sortedItems.length === 0 ? (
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
                sortedItems.map((item, idx) => {
                  const badge = getStatusBadge(item.status);
                  const isChecked = selectedIds.has(item.id);

                  return (
                    <tr
                      key={item.id}
                      className={`hover:bg-slate-800/40 transition-colors group ${
                        isChecked ? 'bg-emerald-950/20' : ''
                      }`}
                    >
                      <td className="py-3 px-3 text-center">
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => toggleSelectItem(item.id)}
                          className="rounded accent-emerald-400 cursor-pointer"
                        />
                      </td>

                      <td className="py-3 px-2 text-slate-500 text-center font-mono tabular-nums">
                        {idx + 1}
                      </td>

                      <td className="py-3 px-3 font-medium text-white max-w-[240px]">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono text-emerald-400 text-xs font-semibold select-all">
                            {item.barcode}
                          </span>
                          {item.clientCode && (
                            <span className="font-mono text-[10px] font-bold text-sky-300 bg-sky-500/10 px-1.5 py-0.5 rounded">
                              {item.clientCode}
                            </span>
                          )}
                        </div>
                        <div className="truncate text-slate-200 mt-0.5" title={item.name}>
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
                        {item.price ? (
                          <button
                            type="button"
                            onClick={() => handleTogglePayment(item)}
                            title="Нажмите чтобы переключить статус оплаты"
                            className={`text-[10px] font-bold block ml-auto cursor-pointer hover:underline ${
                              item.paymentStatus === 'paid' ? 'text-emerald-400' : 'text-amber-400'
                            }`}
                          >
                            {formatMoney(item.price, item.currency)}{' '}
                            {item.paymentStatus === 'paid' ? '✓' : '(долг)'}
                          </button>
                        ) : null}
                      </td>

                      <td className="py-3 px-3 font-mono text-slate-400 whitespace-nowrap tabular-nums text-[11px]">
                        {new Date(item.inboundDate).toLocaleDateString()}
                      </td>

                      <td className="py-3 px-3 text-slate-300 max-w-[175px] truncate">
                        {item.recipient || item.phone ? (
                          <div>
                            <span className="text-purple-300 font-semibold block truncate">
                              {item.recipient || 'Клиент'}
                            </span>
                            {item.phone && (
                              <span className="text-[10px] text-sky-300 font-mono block">
                                +{item.phone}
                              </span>
                            )}
                            {item.outboundDate && (
                              <span className="text-[10px] text-slate-500 font-mono">
                                {new Date(item.outboundDate).toLocaleDateString()}
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className="text-slate-600">—</span>
                        )}
                      </td>

                      <td className="py-3 px-3 text-right whitespace-nowrap">
                        <div className="flex items-center justify-end gap-1.5">
                          <a
                            href={buildParcelWhatsAppLink(item)}
                            target="_blank"
                            rel="noopener noreferrer"
                            title="Отправить статус посылки в WhatsApp"
                            className="px-2 py-1 bg-[#25D366]/15 hover:bg-[#25D366]/25 text-[#25D366] border border-[#25D366]/35 text-[11px] font-semibold rounded-lg transition-colors flex items-center gap-1"
                          >
                            <MessageCircle className="w-3 h-3" />
                            <span>WA</span>
                          </a>

                          {/* Fast "Отдал" button */}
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
                              if (pendingDeleteId === item.id) {
                                onDeleteItem(item.id);
                                setPendingDeleteId(null);
                              } else {
                                setPendingDeleteId(item.id);
                                setTimeout(() => setPendingDeleteId((cur) => (cur === item.id ? null : cur)), 3500);
                              }
                            }}
                            title="Удалить"
                            className={`p-1.5 rounded-md transition-colors cursor-pointer flex items-center gap-1 ${
                              pendingDeleteId === item.id
                                ? 'bg-rose-500 text-white text-[10px] font-bold px-2'
                                : 'text-slate-500 hover:text-rose-400 hover:bg-rose-500/10'
                            }`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            {pendingDeleteId === item.id && <span>Удалить?</span>}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>

            {/* TOTALS FOOTER ROW */}
            {sortedItems.length > 0 && (
              <tfoot>
                <tr className="bg-slate-950/80 border-t-2 border-slate-800 text-xs font-semibold text-slate-300">
                  <td colSpan={5} className="py-3 px-3 text-right text-slate-400">
                    ИТОГО ПО СПИСКУ:
                  </td>
                  <td className="py-3 px-3 text-right font-mono text-emerald-400 tabular-nums">
                    <div>{totalShownQty} шт.</div>
                    {totalShownWeight > 0 && (
                      <div className="text-[10px] text-slate-400">{totalShownWeight.toFixed(1)} кг</div>
                    )}
                    {totalShownPrice > 0 && (
                      <div className="text-[10px] text-amber-400">
                        {formatMoney(totalShownPrice, defaultCurrency)}
                      </div>
                    )}
                  </td>
                  <td colSpan={3} className="py-3 px-3 text-slate-500 text-[11px]">
                    {sortedItems.length} позиций готово к выгрузке
                  </td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>

        {/* Table Footer info & 1-click Download */}
        <div className="flex flex-col sm:flex-row items-center justify-between text-xs text-slate-500 pt-2 gap-2">
          <div>
            Показано: <span className="text-white font-mono">{sortedItems.length}</span> из{' '}
            <span className="text-white font-mono">{items.length}</span> товаров
          </div>
          <button
            onClick={() => handleExport(false)}
            className="text-emerald-400 hover:underline flex items-center gap-1 font-semibold cursor-pointer min-h-[44px]"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Сохранить на телефон или отправить в WhatsApp</span>
          </button>
        </div>
      </div>

      {/* MOBILE BOTTOM-SHEET HANDOVER DIALOG (Replaces native window.prompt) */}
      {handoverMode && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/80 backdrop-blur-sm animate-fade-in">
          <form
            onSubmit={submitHandover}
            className="bg-slate-900 border-t sm:border border-slate-800 rounded-t-3xl sm:rounded-2xl max-w-md w-full p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:p-6 space-y-4 shadow-2xl"
          >
            <div className="w-10 h-1 rounded-full bg-slate-700 mx-auto -mt-1 sm:hidden" />

            <div>
              <span className="text-[11px] font-mono uppercase text-purple-400">
                Выдача посылки клиенту
              </span>
              <h4 className="text-base font-bold text-white mt-0.5">
                {handoverMode === 'bulk'
                  ? `Отдать ${selectedIds.size} выбранных посылок`
                  : handoverTarget?.name}
              </h4>
              {handoverTarget && (
                <div className="text-xs font-mono text-emerald-400 mt-0.5">
                  Трек: {handoverTarget.barcode}
                </div>
              )}
            </div>

            <div>
              <label className="block text-xs text-slate-300 font-medium mb-1.5">
                Кому отдано (имя получателя или курьер):
              </label>
              <input
                type="text"
                autoFocus
                value={handoverRecipientInput}
                onChange={(e) => setHandoverRecipientInput(e.target.value)}
                placeholder="Имя или телефон клиента..."
                className="w-full min-h-[46px] bg-slate-950 border border-purple-500/40 rounded-xl px-3.5 py-2 text-base sm:text-sm text-white focus:outline-none focus:border-purple-400"
              />
            </div>

            <div className="flex flex-col-reverse sm:flex-row gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => {
                  setHandoverMode(null);
                  setHandoverTarget(null);
                }}
                className="min-h-[44px] flex-1 bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-medium rounded-xl cursor-pointer"
              >
                Отмена
              </button>
              <button
                type="submit"
                className="min-h-[48px] flex-1 bg-purple-500 active:scale-[0.98] hover:bg-purple-400 text-white text-xs font-bold rounded-xl cursor-pointer flex items-center justify-center gap-1.5 shadow-lg"
              >
                <UserCheck className="w-4 h-4" />
                <span>Подтвердить выдачу</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
