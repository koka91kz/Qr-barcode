import React, { useMemo, useState } from 'react';
import {
  Users,
  Search,
  MessageCircle,
  UserCheck,
  CheckCircle2,
  FileSpreadsheet,
  ChevronDown,
  ChevronUp,
  Phone,
  Package,
  Scale,
  Wallet
} from 'lucide-react';
import { CurrencyCode, InventoryItem } from '../types/inventory';
import {
  extractNormalizedPhone,
  formatMoney,
} from '../utils/inventoryStorage';
import { normalizeWhatsAppPhone, STATUS_LABELS } from '../utils/excelService';

interface ClientsViewProps {
  items: InventoryItem[];
  defaultCurrency: CurrencyCode;
  onUpdateItem: (item: InventoryItem) => void;
  onOpenMovementModal: (item: InventoryItem) => void;
  onOpenExportModal: (subsetItems?: InventoryItem[]) => void;
}

interface ClientGroup {
  key: string;
  displayName: string;
  clientCode: string;
  phone: string;
  items: InventoryItem[];
  activeItems: InventoryItem[];
  deliveredCount: number;
  totalQty: number;
  totalWeightKg: number;
  totalPrice: number;
  debtAmount: number;
  currency: CurrencyCode;
}

type ClientFilter = 'all' | 'active' | 'debt';

export const ClientsView: React.FC<ClientsViewProps> = ({
  items,
  defaultCurrency,
  onUpdateItem,
  onOpenMovementModal,
  onOpenExportModal,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [filterMode, setFilterMode] = useState<ClientFilter>('all');
  const [expandedKeys, setExpandedKeys] = useState<Set<string>>(new Set());
  const [confirmHandoverKey, setConfirmHandoverKey] = useState<string | null>(null);
  const [actionNotice, setActionNotice] = useState<string | null>(null);

  const clientGroups = useMemo<ClientGroup[]>(() => {
    const map = new Map<string, ClientGroup>();

    for (const item of items) {
      const phone = extractNormalizedPhone(item);
      const code = (item.clientCode || '').trim().toUpperCase();
      const rawName = (item.recipient || '').trim();

      let key = 'unassigned';
      if (phone) {
        key = `ph:${phone}`;
      } else if (code) {
        key = `cd:${code}`;
      } else if (rawName) {
        key = `nm:${rawName.toLowerCase()}`;
      }

      let group = map.get(key);
      if (!group) {
        group = {
          key,
          displayName: rawName || (code ? `Клиент ${code}` : phone ? `+${phone}` : 'Без получателя'),
          clientCode: code,
          phone,
          items: [],
          activeItems: [],
          deliveredCount: 0,
          totalQty: 0,
          totalWeightKg: 0,
          totalPrice: 0,
          debtAmount: 0,
          currency: item.currency || defaultCurrency,
        };
        map.set(key, group);
      }

      if (!group.clientCode && code) group.clientCode = code;
      if (!group.phone && phone) group.phone = phone;
      if ((group.displayName === 'Без получателя' || group.displayName.startsWith('+')) && rawName) {
        group.displayName = rawName;
      }

      group.items.push(item);
      if (item.status !== 'delivered') {
        group.activeItems.push(item);
      } else {
        group.deliveredCount += 1;
      }

      group.totalQty += item.quantity || 1;
      group.totalWeightKg += item.weightKg || 0;

      const price = item.price || 0;
      group.totalPrice += price;
      const paid =
        item.paymentStatus === 'paid'
          ? price
          : Math.min(price, item.paidAmount || 0);
      group.debtAmount += Math.max(0, price - paid);
    }

    return Array.from(map.values()).sort((a, b) => {
      if (a.key === 'unassigned') return 1;
      if (b.key === 'unassigned') return -1;
      if (b.activeItems.length !== a.activeItems.length) {
        return b.activeItems.length - a.activeItems.length;
      }
      return b.debtAmount - a.debtAmount;
    });
  }, [items, defaultCurrency]);

  const filteredGroups = useMemo(() => {
    return clientGroups.filter((g) => {
      if (filterMode === 'active' && g.activeItems.length === 0) return false;
      if (filterMode === 'debt' && g.debtAmount <= 0) return false;

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matchName = g.displayName.toLowerCase().includes(q);
        const matchCode = g.clientCode.toLowerCase().includes(q);
        const matchPhone = g.phone.includes(q.replace(/[^\d]/g, '') || q);
        const matchTrack = g.items.some((i) => i.barcode.toLowerCase().includes(q));
        return matchName || matchCode || matchPhone || matchTrack;
      }
      return true;
    });
  }, [clientGroups, filterMode, searchQuery]);

  const toggleExpand = (key: string) => {
    setExpandedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const buildConsolidatedWhatsAppUrl = (group: ClientGroup): string => {
    const cleanPhone = normalizeWhatsAppPhone(group.phone);
    const targetItems = group.activeItems.length > 0 ? group.activeItems : group.items;
    const targetQty = targetItems.reduce((acc, i) => acc + (i.quantity || 1), 0);
    const targetWeight = targetItems.reduce((acc, i) => acc + (i.weightKg || 0), 0);

    const lines: string[] = [
      `Здравствуйте, ${group.displayName}!`,
      group.clientCode ? `Код клиента: *${group.clientCode}*` : '',
      `По вашим посылкам (${targetItems.length} трек., ${targetQty} мест${targetWeight > 0 ? `, ${targetWeight.toFixed(1)} кг` : ''}):`,
      '',
    ].filter(Boolean);

    targetItems.slice(0, 15).forEach((item, idx) => {
      const shelf = item.warehouseLocation ? ` | Полка: ${item.warehouseLocation}` : '';
      const weight = item.weightKg ? ` | ${item.weightKg} кг` : '';
      lines.push(
        `${idx + 1}. ${item.flag} ${item.country} *${item.barcode}* (${item.quantity} шт.${weight}) — ${STATUS_LABELS[item.status]}${shelf}`
      );
    });

    if (targetItems.length > 15) {
      lines.push(`...и ещё ${targetItems.length - 15} поз.`);
    }

    if (group.debtAmount > 0) {
      lines.push('');
      lines.push(`К оплате: *${formatMoney(group.debtAmount, group.currency)}*`);
    } else if (group.totalPrice > 0) {
      lines.push('');
      lines.push('Оплата: Оплачено.');
    }

    const text = lines.join('\n');
    return cleanPhone
      ? `https://wa.me/${cleanPhone}?text=${encodeURIComponent(text)}`
      : `https://wa.me/?text=${encodeURIComponent(text)}`;
  };

  const handleMarkClientPaid = (group: ClientGroup) => {
    let updatedCount = 0;
    const now = new Date().toISOString();
    for (const item of group.items) {
      if (item.paymentStatus !== 'paid') {
        onUpdateItem({
          ...item,
          paymentStatus: 'paid',
          paidAmount: item.price || 0,
          history: [
            ...item.history,
            {
              id: `h_pay_${Date.now()}_${item.id}`,
              timestamp: now,
              action: item.status === 'delivered' ? 'handed_over' : 'to_stock',
              statusLabel: `Оплачено (${formatMoney(item.price || 0, item.currency)})`,
              quantity: item.quantity,
              recipient: group.displayName,
            },
          ],
        });
        updatedCount++;
      }
    }
    if (updatedCount > 0) {
      setActionNotice(`Оплата подтверждена для ${group.displayName} (${updatedCount} поз.).`);
      setTimeout(() => setActionNotice(null), 3500);
    }
  };

  const handleHandoverAllClientParcels = (group: ClientGroup) => {
    if (confirmHandoverKey !== group.key) {
      setConfirmHandoverKey(group.key);
      setTimeout(() => setConfirmHandoverKey((cur) => (cur === group.key ? null : cur)), 4000);
      return;
    }

    const now = new Date().toISOString();
    let issued = 0;
    for (const item of group.activeItems) {
      onUpdateItem({
        ...item,
        status: 'delivered',
        outboundDate: now,
        recipient: item.recipient || group.displayName,
        history: [
          ...item.history,
          {
            id: `h_cli_${Date.now()}_${item.id}`,
            timestamp: now,
            action: 'handed_over',
            statusLabel: `Выдано клиенту: ${group.displayName}`,
            quantity: item.quantity,
            recipient: group.displayName,
          },
        ],
      });
      issued++;
    }
    setConfirmHandoverKey(null);
    if (issued > 0) {
      setActionNotice(`Выданы все активные посылки клиента ${group.displayName} (${issued} трек.).`);
      setTimeout(() => setActionNotice(null), 4000);
    }
  };

  const totalDebt = clientGroups.reduce((acc, g) => acc + g.debtAmount, 0);
  const clientsWithActive = clientGroups.filter((g) => g.activeItems.length > 0).length;

  return (
    <div className="space-y-5">
      {/* Header & Summary */}
      <div className="bg-slate-900/60 border border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-4">
          <div>
            <h2 className="text-lg font-bold text-white flex items-center gap-2">
              <Users className="w-5 h-5 text-emerald-400" />
              <span>Клиенты и сводка в WhatsApp</span>
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Автогруппировка посылок по номеру телефона, карго-коду и имени получателя.
            </p>
          </div>

          <div className="flex items-center gap-4 text-xs">
            <div className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-800">
              <span className="text-slate-400 block text-[10px]">Клиентов с грузом</span>
              <span className="font-mono font-bold text-emerald-400 tabular-nums text-sm">
                {clientsWithActive} / {clientGroups.length}
              </span>
            </div>
            <div className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-800">
              <span className="text-slate-400 block text-[10px]">Общий долг</span>
              <span className="font-mono font-bold text-amber-400 tabular-nums text-sm">
                {formatMoney(totalDebt, defaultCurrency)}
              </span>
            </div>
          </div>
        </div>

        {/* Filter & Search */}
        <div className="flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
          <div className="flex items-center gap-1 p-1 bg-slate-950 border border-slate-800 rounded-xl overflow-x-auto">
            {[
              { id: 'all', label: `Все (${clientGroups.length})` },
              { id: 'active', label: `Ожидают выдачи (${clientsWithActive})` },
              { id: 'debt', label: 'Есть долг' },
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setFilterMode(tab.id as ClientFilter)}
                className={`px-3 min-h-[40px] text-xs rounded-lg whitespace-nowrap transition-colors cursor-pointer ${
                  filterMode === tab.id
                    ? 'bg-slate-800 text-white font-semibold'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative flex-1 md:max-w-xs">
            <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Имя, телефон, карго-код, трек..."
              className="w-full min-h-[44px] bg-slate-950 border border-slate-800 rounded-xl pl-9 pr-3 py-2 text-base sm:text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-400"
            />
          </div>
        </div>
      </div>

      {actionNotice && (
        <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
          <span>{actionNotice}</span>
        </div>
      )}

      {/* Client Cards */}
      {filteredGroups.length === 0 ? (
        <div className="p-10 text-center rounded-2xl bg-slate-900/50 border border-slate-800 text-slate-500 text-xs">
          <Users className="w-8 h-8 text-slate-600 mx-auto mb-2" />
          <div>Клиенты по вашему фильтру не найдены</div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {filteredGroups.map((group) => {
            const isExpanded = expandedKeys.has(group.key);
            const isConfirming = confirmHandoverKey === group.key;
            const waUrl = buildConsolidatedWhatsAppUrl(group);

            return (
              <div
                key={group.key}
                className="bg-slate-900/60 border border-slate-800 rounded-2xl p-4 sm:p-5 space-y-3.5 flex flex-col justify-between"
              >
                <div className="space-y-3">
                  {/* Top Info Row */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="text-base font-bold text-white truncate">
                          {group.displayName}
                        </h3>
                        {group.clientCode && (
                          <span className="font-mono text-xs font-bold text-emerald-400 bg-emerald-500/10 border border-emerald-500/30 px-2 py-0.5 rounded-md">
                            {group.clientCode}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-3 text-xs text-slate-400 mt-1 flex-wrap">
                        {group.phone ? (
                          <span className="flex items-center gap-1 font-mono text-sky-300">
                            <Phone className="w-3 h-3" />+{group.phone}
                          </span>
                        ) : (
                          <span className="text-slate-500">Телефон не указан</span>
                        )}
                        <span className="text-slate-600">·</span>
                        <span>
                          Активных:{' '}
                          <strong className="text-white tabular-nums">
                            {group.activeItems.length}
                          </strong>{' '}
                          из {group.items.length}
                        </span>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      {group.debtAmount > 0 ? (
                        <div className="text-xs font-bold text-amber-400 font-mono tabular-nums">
                          Долг: {formatMoney(group.debtAmount, group.currency)}
                        </div>
                      ) : (
                        <div className="text-xs font-semibold text-emerald-400">
                          {group.totalPrice > 0 ? 'Оплачено' : 'Без начислений'}
                        </div>
                      )}
                      {group.totalPrice > 0 && (
                        <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                          Всего: {formatMoney(group.totalPrice, group.currency)}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Compact Metrics */}
                  <div className="grid grid-cols-3 gap-2 p-2.5 rounded-xl bg-slate-950/80 border border-slate-800/80 text-xs">
                    <div className="flex items-center gap-1.5 text-slate-300">
                      <Package className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                      <span className="font-mono font-bold tabular-nums">{group.totalQty} шт.</span>
                    </div>
                    <div className="flex items-center gap-1.5 text-slate-300">
                      <Scale className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                      <span className="font-mono font-bold tabular-nums">
                        {group.totalWeightKg.toFixed(1)} кг
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 text-slate-300 justify-end">
                      <Wallet className="w-3.5 h-3.5 text-purple-400 shrink-0" />
                      <span className="font-mono text-[11px] tabular-nums">
                        Выдано: {group.deliveredCount}
                      </span>
                    </div>
                  </div>

                  {/* Preview of tracks / Expandable full list */}
                  <div className="space-y-1.5">
                    <button
                      type="button"
                      onClick={() => toggleExpand(group.key)}
                      className="w-full flex items-center justify-between text-xs text-slate-400 hover:text-white py-1 cursor-pointer"
                    >
                      <span>
                        Треки ({group.items.length}):{' '}
                        <span className="font-mono text-slate-300">
                          {group.items
                            .slice(0, 2)
                            .map((i) => i.barcode.slice(-6))
                            .join(', ')}
                          {group.items.length > 2 ? '…' : ''}
                        </span>
                      </span>
                      {isExpanded ? (
                        <ChevronUp className="w-4 h-4" />
                      ) : (
                        <ChevronDown className="w-4 h-4" />
                      )}
                    </button>

                    {isExpanded && (
                      <div className="space-y-1.5 pt-1 border-t border-slate-800 max-h-56 overflow-y-auto">
                        {group.items.map((item) => (
                          <div
                            key={item.id}
                            onClick={() => onOpenMovementModal(item)}
                            className="p-2.5 rounded-xl bg-slate-950 border border-slate-800 hover:border-slate-700 flex items-center justify-between gap-2 text-xs cursor-pointer"
                          >
                            <div className="min-w-0">
                              <div className="font-mono text-emerald-400 font-semibold truncate">
                                {item.flag} {item.barcode}
                              </div>
                              <div className="text-[11px] text-slate-400 truncate">
                                {item.name} · {item.warehouseLocation || 'Без полки'}
                              </div>
                            </div>
                            <div className="text-right shrink-0 font-mono text-[11px]">
                              <div className="text-white">{item.quantity} шт.</div>
                              <div
                                className={
                                  item.status === 'delivered' ? 'text-purple-400' : 'text-sky-400'
                                }
                              >
                                {STATUS_LABELS[item.status]}
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {/* Actions Footer */}
                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-800/70">
                  <a
                    href={waUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex-1 min-w-[165px] min-h-[44px] px-3 bg-[#25D366] hover:bg-[#22c35e] text-slate-950 font-bold text-xs rounded-xl flex items-center justify-center gap-1.5 shadow-sm transition-all"
                  >
                    <MessageCircle className="w-4 h-4 shrink-0" />
                    <span>WhatsApp (все коробки)</span>
                  </a>

                  {group.debtAmount > 0 && (
                    <button
                      type="button"
                      onClick={() => handleMarkClientPaid(group)}
                      className="min-h-[44px] px-3 bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/35 text-xs font-semibold rounded-xl flex items-center gap-1.5 cursor-pointer"
                    >
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      <span>Оплачено</span>
                    </button>
                  )}

                  {group.activeItems.length > 0 && (
                    <button
                      type="button"
                      onClick={() => handleHandoverAllClientParcels(group)}
                      className={`min-h-[44px] px-3 text-xs font-bold rounded-xl flex items-center gap-1.5 cursor-pointer transition-colors ${
                        isConfirming
                          ? 'bg-purple-500 text-white'
                          : 'bg-purple-500/20 hover:bg-purple-500/30 text-purple-300 border border-purple-500/30'
                      }`}
                    >
                      <UserCheck className="w-4 h-4 shrink-0" />
                      <span>
                        {isConfirming
                          ? `Подтвердить (${group.activeItems.length})`
                          : 'Выдать все'}
                      </span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => onOpenExportModal(group.items)}
                    className="min-h-[44px] min-w-[44px] px-3 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium rounded-xl flex items-center justify-center gap-1.5 cursor-pointer"
                    title="Выгрузить посылки клиента в Excel / CSV"
                  >
                    <FileSpreadsheet className="w-4 h-4 text-emerald-400" />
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
