import React, { useMemo, useState } from 'react';
import {
  Search,
  UserCheck,
  QrCode,
  CheckCircle2,
  MessageCircle,
  Package,
  MapPin,
  Phone,
  X
} from 'lucide-react';
import { CurrencyCode, InventoryItem } from '../types/inventory';
import { extractNormalizedPhone, formatMoney } from '../utils/inventoryStorage';
import { normalizeWhatsAppPhone, STATUS_LABELS } from '../utils/excelService';

interface QuickIssueViewProps {
  items: InventoryItem[];
  defaultCurrency: CurrencyCode;
  onUpdateItem: (item: InventoryItem) => void;
  onOpenScanner: () => void;
  onOpenMovementModal: (item: InventoryItem) => void;
}

interface IssuedReceipt {
  recipientName: string;
  phone: string;
  count: number;
  totalQty: number;
  paidMarked: boolean;
  totalAmountText: string;
  barcodes: string[];
}

export const QuickIssueView: React.FC<QuickIssueViewProps> = ({
  items,
  defaultCurrency,
  onUpdateItem,
  onOpenScanner,
  onOpenMovementModal,
}) => {
  const [query, setQuery] = useState('');
  const [includeDelivered, setIncludeDelivered] = useState(false);
  const [markPaidOnIssue, setMarkPaidOnIssue] = useState(true);
  const [lastReceipt, setLastReceipt] = useState<IssuedReceipt | null>(null);

  const readyPool = useMemo(
    () => items.filter((i) => (includeDelivered ? true : i.status !== 'delivered')),
    [items, includeDelivered]
  );

  const matchedItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) {
      return readyPool.slice(0, 30);
    }
    const qDigits = q.replace(/[^\d]/g, '');

    return readyPool.filter((item) => {
      const barcodeLower = item.barcode.toLowerCase();
      const recipientLower = (item.recipient || '').toLowerCase();
      const codeLower = (item.clientCode || '').toLowerCase();
      const phone = extractNormalizedPhone(item);
      const nameLower = item.name.toLowerCase();

      if (barcodeLower.includes(q)) return true;
      if (codeLower.includes(q)) return true;
      if (recipientLower.includes(q)) return true;
      if (nameLower.includes(q)) return true;
      if (qDigits && qDigits.length >= 2 && phone.includes(qDigits)) return true;
      return false;
    });
  }, [readyPool, query]);

  const activeMatched = useMemo(
    () => matchedItems.filter((i) => i.status !== 'delivered'),
    [matchedItems]
  );

  const issueParcels = (targets: InventoryItem[]) => {
    if (targets.length === 0) return;
    const now = new Date().toISOString();
    let totalAmount = 0;
    let currency: CurrencyCode = defaultCurrency;
    let bestPhone = '';
    let bestName = 'Клиент';

    for (const item of targets) {
      const ph = extractNormalizedPhone(item);
      if (!bestPhone && ph) bestPhone = ph;
      if (item.recipient && bestName === 'Клиент') bestName = item.recipient;
      if (item.price) {
        totalAmount += item.price;
        currency = item.currency || defaultCurrency;
      }

      const nextPaymentStatus = markPaidOnIssue
        ? 'paid'
        : item.paymentStatus || 'unpaid';
      const nextPaidAmount = markPaidOnIssue
        ? item.price || item.paidAmount || 0
        : item.paidAmount || 0;

      onUpdateItem({
        ...item,
        status: 'delivered',
        outboundDate: now,
        recipient: item.recipient || bestName,
        paymentStatus: nextPaymentStatus,
        paidAmount: nextPaidAmount,
        history: [
          ...item.history,
          {
            id: `h_issue_${Date.now()}_${item.id}`,
            timestamp: now,
            action: 'handed_over',
            statusLabel: markPaidOnIssue
              ? 'Быстрая выдача + оплата подтверждена'
              : 'Быстрая выдача клиенту',
            quantity: item.quantity,
            recipient: item.recipient || bestName,
          },
        ],
      });
    }

    setLastReceipt({
      recipientName: bestName,
      phone: bestPhone,
      count: targets.length,
      totalQty: targets.reduce((acc, i) => acc + (i.quantity || 1), 0),
      paidMarked: markPaidOnIssue,
      totalAmountText: totalAmount > 0 ? formatMoney(totalAmount, currency) : '',
      barcodes: targets.map((t) => t.barcode),
    });
  };

  const buildReceiptWhatsAppUrl = (receipt: IssuedReceipt): string => {
    const cleanPhone = normalizeWhatsAppPhone(receipt.phone);
    const tracks = receipt.barcodes.slice(0, 8).join(', ');
    const more = receipt.barcodes.length > 8 ? ` и ещё ${receipt.barcodes.length - 8}` : '';
    const payLine = receipt.totalAmountText
      ? receipt.paidMarked
        ? `Оплата: ${receipt.totalAmountText} (Оплачено).`
        : `Сумма: ${receipt.totalAmountText} (Ожидает оплаты).`
      : '';

    const text = `Здравствуйте, ${receipt.recipientName}! Выдано посылок: ${receipt.count} трек. (${receipt.totalQty} мест). Треки: ${tracks}${more}. ${payLine} Спасибо, что выбираете нас!`.trim();

    return cleanPhone
      ? `https://wa.me/${cleanPhone}?text=${encodeURIComponent(text)}`
      : `https://wa.me/?text=${encodeURIComponent(text)}`;
  };

  return (
    <div className="space-y-5">
      {/* Search & Controls */}
      <div className="bg-slate-900/60 border border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-white flex items-center gap-2">
              <UserCheck className="w-5 h-5 text-purple-400" />
              <span>Быстрая выдача клиенту</span>
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Введите последние 4 цифры трека или телефона, карго-код или имя получателя.
            </p>
          </div>

          <button
            type="button"
            onClick={onOpenScanner}
            className="min-h-[44px] px-3.5 bg-slate-800 hover:bg-slate-700 text-emerald-400 text-xs font-bold rounded-xl flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
          >
            <QrCode className="w-4 h-4" />
            <span>Сканировать камерой</span>
          </button>
        </div>

        <div className="relative">
          <Search className="w-5 h-5 text-emerald-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Последние 4 цифры трека, телефон, код или имя..."
            className="w-full min-h-[50px] bg-slate-950 border border-emerald-500/40 rounded-2xl pl-11 pr-11 py-3 text-base text-white placeholder-slate-500 focus:outline-none focus:border-emerald-400 shadow-inner"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-white cursor-pointer"
              aria-label="Очистить поиск"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
          <label className="flex items-center gap-2 text-slate-200 cursor-pointer select-none min-h-[36px]">
            <input
              type="checkbox"
              checked={markPaidOnIssue}
              onChange={(e) => setMarkPaidOnIssue(e.target.checked)}
              className="w-4 h-4 accent-emerald-400 cursor-pointer"
            />
            <span>Сразу отмечать «Оплачено» при выдаче</span>
          </label>

          <label className="flex items-center gap-2 text-slate-400 cursor-pointer select-none min-h-[36px]">
            <input
              type="checkbox"
              checked={includeDelivered}
              onChange={(e) => setIncludeDelivered(e.target.checked)}
              className="w-4 h-4 accent-purple-400 cursor-pointer"
            />
            <span>Показывать уже выданные</span>
          </label>
        </div>

        {/* Batch issue bar when narrowed down by search */}
        {query.trim() && activeMatched.length > 1 && (
          <div className="p-3.5 rounded-xl bg-purple-500/15 border border-purple-500/35 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="text-xs text-purple-100">
              Найдено к выдаче по запросу «<strong className="text-white">{query}</strong>»:{' '}
              <strong className="font-mono text-purple-300">{activeMatched.length}</strong> посылок (
              {activeMatched.reduce((a, i) => a + (i.quantity || 1), 0)} мест)
            </div>
            <button
              type="button"
              onClick={() => issueParcels(activeMatched)}
              className="min-h-[44px] px-4 bg-purple-500 hover:bg-purple-400 text-white text-xs font-bold rounded-xl flex items-center justify-center gap-1.5 cursor-pointer shadow-md"
            >
              <UserCheck className="w-4 h-4" />
              <span>Выдать все ({activeMatched.length})</span>
            </button>
          </div>
        )}
      </div>

      {/* Confirmation Receipt Banner */}
      {lastReceipt && (
        <div className="p-4 rounded-2xl bg-emerald-500/15 border border-emerald-500/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 text-xs">
            <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
            <div>
              <div className="font-bold text-white text-sm">
                Выдано: {lastReceipt.recipientName} ({lastReceipt.count} трек., {lastReceipt.totalQty} шт.)
              </div>
              <div className="text-emerald-200/90 mt-0.5">
                {lastReceipt.totalAmountText
                  ? `${lastReceipt.totalAmountText} · ${lastReceipt.paidMarked ? 'Оплачено' : 'В долг'}`
                  : 'Статус обновлён на «Отдал клиенту»'}
              </div>
            </div>
          </div>

          <a
            href={buildReceiptWhatsAppUrl(lastReceipt)}
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-[44px] px-4 bg-[#25D366] hover:bg-[#22c35e] text-slate-950 font-bold text-xs rounded-xl flex items-center justify-center gap-1.5 shrink-0"
          >
            <MessageCircle className="w-4 h-4" />
            <span>Чек в WhatsApp</span>
          </a>
        </div>
      )}

      {/* Results List */}
      {matchedItems.length === 0 ? (
        <div className="p-10 text-center rounded-2xl bg-slate-900/40 border border-slate-800 text-slate-500 text-xs">
          <Package className="w-8 h-8 text-slate-600 mx-auto mb-2" />
          <div>Посылок по запросу «{query}» не найдено</div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {matchedItems.map((item) => {
            const phone = extractNormalizedPhone(item);
            const isDelivered = item.status === 'delivered';
            const debt =
              item.paymentStatus === 'paid'
                ? 0
                : Math.max(0, (item.price || 0) - (item.paidAmount || 0));

            return (
              <div
                key={item.id}
                className={`p-4 rounded-2xl border transition-colors space-y-3 ${
                  isDelivered
                    ? 'bg-slate-900/30 border-slate-800/70 opacity-75'
                    : 'bg-slate-900/70 border-slate-800 hover:border-slate-700'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span>{item.flag}</span>
                      <span className="font-mono text-xs font-bold text-emerald-400 select-all">
                        {item.barcode}
                      </span>
                      {item.clientCode && (
                        <span className="font-mono text-[11px] font-bold text-sky-300 bg-sky-500/10 px-1.5 py-0.5 rounded">
                          {item.clientCode}
                        </span>
                      )}
                    </div>
                    <div className="text-sm font-bold text-white mt-0.5 truncate">
                      {item.recipient || 'Получатель не указан'}
                    </div>
                    <div className="text-xs text-slate-400 truncate">{item.name}</div>
                  </div>

                  <div className="text-right shrink-0 font-mono text-xs">
                    <div className="font-bold text-white tabular-nums">{item.quantity} шт.</div>
                    {item.weightKg && (
                      <div className="text-[11px] text-slate-400 tabular-nums">
                        {item.weightKg} кг
                      </div>
                    )}
                    {item.price ? (
                      <div
                        className={`text-[11px] font-bold tabular-nums ${
                          debt > 0 ? 'text-amber-400' : 'text-emerald-400'
                        }`}
                      >
                        {debt > 0
                          ? `Долг: ${formatMoney(debt, item.currency)}`
                          : 'Оплачено'}
                      </div>
                    ) : null}
                  </div>
                </div>

                <div className="flex items-center justify-between text-xs text-slate-400 bg-slate-950/70 rounded-xl px-3 py-2 gap-2">
                  <span className="flex items-center gap-1 truncate">
                    <MapPin className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    <span className="truncate">{item.warehouseLocation || 'Полка не указана'}</span>
                  </span>
                  {phone && (
                    <span className="flex items-center gap-1 font-mono text-sky-300 shrink-0">
                      <Phone className="w-3 h-3" />+{phone}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  {!isDelivered ? (
                    <button
                      type="button"
                      onClick={() => issueParcels([item])}
                      className="flex-1 min-h-[44px] bg-purple-500 hover:bg-purple-400 active:scale-[0.98] text-white text-xs font-bold rounded-xl flex items-center justify-center gap-1.5 cursor-pointer shadow-sm"
                    >
                      <UserCheck className="w-4 h-4" />
                      <span>Выдать сейчас</span>
                    </button>
                  ) : (
                    <div className="flex-1 min-h-[44px] bg-purple-500/10 border border-purple-500/25 text-purple-300 text-xs font-semibold rounded-xl flex items-center justify-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4" />
                      <span>{STATUS_LABELS[item.status]}</span>
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => onOpenMovementModal(item)}
                    className="min-h-[44px] px-3.5 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium rounded-xl cursor-pointer"
                  >
                    Детали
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
