import React, { useState } from 'react';
import {
  CurrencyCode,
  InventoryItem,
  ItemStatus,
  PaymentStatus,
  WarehouseTariffSettings,
} from '../types/inventory';
import { Check, X, UserCheck, Package, Truck, MessageCircle } from 'lucide-react';
import { KNOWN_COUNTRIES } from '../utils/barcodeCountryDetector';
import { calculateTariffCost } from '../utils/inventoryStorage';
import { buildParcelWhatsAppLink, normalizeWhatsAppPhone } from '../utils/excelService';

interface MovementModalProps {
  item: InventoryItem | null;
  isOpen: boolean;
  tariffSettings: WarehouseTariffSettings;
  onClose: () => void;
  onSave: (updatedItem: InventoryItem) => void;
}

export const MovementModal: React.FC<MovementModalProps> = ({
  item,
  isOpen,
  tariffSettings,
  onClose,
  onSave,
}) => {
  if (!isOpen || !item) return null;

  const [status, setStatus] = useState<ItemStatus>(item.status);
  const [name, setName] = useState(item.name);
  const [quantity, setQuantity] = useState(item.quantity);
  const [weightKg, setWeightKg] = useState(item.weightKg !== undefined ? String(item.weightKg) : '');
  const [price, setPrice] = useState(item.price !== undefined ? String(item.price) : '');
  const [currency, setCurrency] = useState<CurrencyCode>(item.currency || tariffSettings.defaultCurrency);
  const [paymentStatus, setPaymentStatus] = useState<PaymentStatus>(item.paymentStatus || 'unpaid');
  const [paidAmount, setPaidAmount] = useState(item.paidAmount !== undefined ? String(item.paidAmount) : '');
  const [recipient, setRecipient] = useState(item.recipient || '');
  const [phone, setPhone] = useState(item.phone || '');
  const [clientCode, setClientCode] = useState(item.clientCode || '');
  const [warehouseLocation, setWarehouseLocation] = useState(item.warehouseLocation || '');
  const [notes, setNotes] = useState(item.notes || '');
  const [country, setCountry] = useState(item.country);
  const [flag, setFlag] = useState(item.flag);

  const handleStatusChange = (newStatus: ItemStatus) => {
    setStatus(newStatus);
    if (newStatus === 'delivered' && !recipient) {
      setRecipient('Клиент (Самовывоз / Курьер)');
    }
  };

  const handleWeightChange = (val: string) => {
    setWeightKg(val);
    const w = parseFloat(val);
    if (tariffSettings.autoCalculateCost && !Number.isNaN(w) && w > 0) {
      setPrice(String(calculateTariffCost(w, tariffSettings)));
      setCurrency(tariffSettings.defaultCurrency);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    const isDeliveredNow = status === 'delivered' && item.status !== 'delivered';
    const isDispatchedNow = status === 'dispatched' && item.status !== 'dispatched';
    const numericPrice = price ? Number(price) : undefined;
    const finalPaidAmount =
      paymentStatus === 'paid'
        ? numericPrice || 0
        : paymentStatus === 'partial'
        ? Number(paidAmount) || 0
        : 0;

    const updatedItem: InventoryItem = {
      ...item,
      name: name.trim() || item.name,
      status,
      quantity: Number(quantity) || 1,
      weightKg: weightKg ? Number(weightKg) : undefined,
      price: numericPrice,
      currency,
      paymentStatus,
      paidAmount: finalPaidAmount,
      recipient: recipient.trim(),
      phone: normalizeWhatsAppPhone(phone) || undefined,
      clientCode: clientCode.trim().toUpperCase() || undefined,
      warehouseLocation: warehouseLocation.trim(),
      notes: notes.trim(),
      country,
      flag,
      outboundDate: isDeliveredNow || isDispatchedNow ? new Date().toISOString() : item.outboundDate,
      history: [
        ...item.history,
        {
          id: `h_${Date.now()}`,
          timestamp: new Date().toISOString(),
          action:
            status === 'delivered'
              ? 'handed_over'
              : status === 'dispatched'
              ? 'dispatch'
              : status === 'in_stock'
              ? 'to_stock'
              : 'arrival',
          statusLabel:
            status === 'delivered'
              ? `Отдал получателю: ${recipient || 'Клиент'}`
              : status === 'dispatched'
              ? 'Отгружен со склада'
              : status === 'in_stock'
              ? `Размещён на складе (${warehouseLocation || 'Склад'})`
              : 'Приход из-за рубежа',
          quantity: Number(quantity) || 1,
          recipient: recipient.trim() || undefined,
        },
      ],
    };

    onSave(updatedItem);
    onClose();
  };

  const previewWaLink = buildParcelWhatsAppLink({
    ...item,
    status,
    recipient,
    phone,
    quantity: Number(quantity) || 1,
    price: price ? Number(price) : undefined,
    currency,
    paymentStatus,
    paidAmount: paymentStatus === 'paid' ? Number(price) || 0 : Number(paidAmount) || 0,
  });

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/80 backdrop-blur-sm">
      <div className="bg-slate-900 border-t sm:border border-slate-800 rounded-t-3xl sm:rounded-2xl max-w-lg w-full p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:p-6 space-y-4 shadow-2xl overflow-y-auto max-h-[92dvh]">
        <div className="w-10 h-1 rounded-full bg-slate-700 mx-auto -mt-1 sm:hidden" />

        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <div className="min-w-0 pr-2">
            <span className="text-[11px] font-mono uppercase text-emerald-400">
              Статус и Движение Посылки
            </span>
            <h3 className="text-base font-bold text-white truncate">
              {item.flag} {item.name}
            </h3>
            <span className="text-xs text-slate-400 font-mono block truncate">
              Трек / код: {item.barcode}
            </span>
          </div>
          <button
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-slate-800/70 hover:bg-slate-800 text-slate-400 hover:text-white cursor-pointer shrink-0"
            aria-label="Закрыть"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 text-xs">
          {/* Status Lifecycle Selector */}
          <div>
            <label className="block text-slate-300 font-semibold mb-2">
              Статус товара:
            </label>
            <div className="grid grid-cols-2 gap-2">
              {[
                { id: 'inbound' as ItemStatus, label: 'Приход', sub: 'Из-за границы', icon: Package, color: 'text-blue-400', active: 'bg-blue-500/20 border-blue-500 text-blue-300' },
                { id: 'in_stock' as ItemStatus, label: 'На Складе', sub: 'На полке', icon: Package, color: 'text-emerald-400', active: 'bg-emerald-500/20 border-emerald-500 text-emerald-300' },
                { id: 'dispatched' as ItemStatus, label: 'Выход', sub: 'В пути', icon: Truck, color: 'text-amber-400', active: 'bg-amber-500/20 border-amber-500 text-amber-300' },
                { id: 'delivered' as ItemStatus, label: 'Отдал Клиенту', sub: 'Вручено', icon: UserCheck, color: 'text-purple-400', active: 'bg-purple-500/20 border-purple-500 text-purple-300' },
              ].map((st) => {
                const Icon = st.icon;
                return (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => handleStatusChange(st.id)}
                    className={`p-3 min-h-[52px] rounded-xl border text-left flex items-center gap-2.5 transition-all cursor-pointer active:scale-[0.98] ${
                      status === st.id
                        ? `${st.active} font-semibold shadow-sm`
                        : 'bg-slate-950 border-slate-800 text-slate-400 hover:border-slate-700'
                    }`}
                  >
                    <Icon className={`w-4 h-4 ${st.color} shrink-0`} />
                    <div>
                      <div className="text-xs">{st.label}</div>
                      <div className="text-[10px] text-slate-500">{st.sub}</div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Recipient, Phone, Cargo Code */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div>
              <label className="block text-slate-300 font-semibold mb-1">Получатель:</label>
              <input
                type="text"
                value={recipient}
                onChange={(e) => setRecipient(e.target.value)}
                placeholder="Имя / ФИО"
                className="w-full min-h-[44px] bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-base sm:text-xs text-slate-200 focus:outline-none focus:border-emerald-400"
              />
            </div>
            <div>
              <label className="block text-slate-300 font-semibold mb-1">Телефон WhatsApp:</label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+7 700 000 00 00"
                className="w-full min-h-[44px] bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-base sm:text-xs text-slate-200 font-mono focus:outline-none focus:border-[#25D366]"
              />
            </div>
            <div>
              <label className="block text-slate-300 font-semibold mb-1">Карго-код:</label>
              <input
                type="text"
                value={clientCode}
                onChange={(e) => setClientCode(e.target.value.toUpperCase())}
                placeholder="Код на этикетке"
                className="w-full min-h-[44px] bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-base sm:text-xs text-emerald-300 font-mono uppercase focus:outline-none focus:border-emerald-400"
              />
            </div>
          </div>

          {/* Name & Country */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-slate-400 mb-1">Наименование товара:</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full min-h-[44px] bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-base sm:text-xs text-slate-200 focus:outline-none focus:border-emerald-400"
              />
            </div>
            <div>
              <label className="block text-slate-400 mb-1">Страна происхождения:</label>
              <select
                value={country}
                onChange={(e) => {
                  const sel = Object.values(KNOWN_COUNTRIES).find((c) => c.name === e.target.value);
                  setCountry(e.target.value);
                  if (sel) setFlag(sel.flag);
                }}
                className="w-full min-h-[44px] bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-base sm:text-xs text-slate-200 focus:outline-none focus:border-emerald-400"
              >
                {Object.values(KNOWN_COUNTRIES).map((c, i) => (
                  <option key={i} value={c.name}>
                    {c.flag} {c.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Quantity, Weight, Price, Currency */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div>
              <label className="block text-slate-400 mb-1">Кол-во (шт):</label>
              <input
                type="number"
                min="1"
                value={quantity}
                onChange={(e) => setQuantity(Number(e.target.value))}
                className="w-full min-h-[44px] bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-base sm:text-xs text-slate-200 font-mono focus:outline-none focus:border-emerald-400"
              />
            </div>
            <div>
              <label className="block text-slate-400 mb-1">Вес (кг):</label>
              <input
                type="number"
                step="0.05"
                value={weightKg}
                onChange={(e) => handleWeightChange(e.target.value)}
                placeholder="0.0"
                className="w-full min-h-[44px] bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-base sm:text-xs text-slate-200 font-mono focus:outline-none focus:border-emerald-400"
              />
            </div>
            <div>
              <label className="block text-slate-400 mb-1">Стоимость:</label>
              <input
                type="number"
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                placeholder="0"
                className="w-full min-h-[44px] bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-base sm:text-xs text-emerald-300 font-mono focus:outline-none focus:border-emerald-400"
              />
            </div>
            <div>
              <label className="block text-slate-400 mb-1">Валюта:</label>
              <select
                value={currency}
                onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
                className="w-full min-h-[44px] bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-base sm:text-xs text-slate-200 font-mono focus:outline-none focus:border-emerald-400"
              >
                <option value="KZT">₸ KZT</option>
                <option value="RUB">₽ RUB</option>
                <option value="USD">$ USD</option>
                <option value="CNY">¥ CNY</option>
              </select>
            </div>
          </div>

          {/* Payment status */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 p-3 rounded-xl bg-slate-950 border border-slate-800">
            <div>
              <label className="block text-slate-300 font-semibold mb-1">Статус оплаты:</label>
              <div className="flex gap-1.5">
                {[
                  { id: 'unpaid' as PaymentStatus, label: 'Долг' },
                  { id: 'partial' as PaymentStatus, label: 'Частично' },
                  { id: 'paid' as PaymentStatus, label: 'Оплачено' },
                ].map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setPaymentStatus(p.id)}
                    className={`flex-1 min-h-[38px] rounded-lg border text-xs font-semibold cursor-pointer ${
                      paymentStatus === p.id
                        ? p.id === 'paid'
                          ? 'bg-emerald-500/20 border-emerald-500 text-emerald-300'
                          : p.id === 'partial'
                          ? 'bg-amber-500/20 border-amber-500 text-amber-300'
                          : 'bg-rose-500/20 border-rose-500 text-rose-300'
                        : 'bg-slate-900 border-slate-800 text-slate-400'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>
            {paymentStatus === 'partial' && (
              <div>
                <label className="block text-slate-400 mb-1">Оплачено сумма:</label>
                <input
                  type="number"
                  min="0"
                  value={paidAmount}
                  onChange={(e) => setPaidAmount(e.target.value)}
                  className="w-full min-h-[38px] bg-slate-900 border border-slate-700 rounded-lg px-3 py-1.5 text-base sm:text-xs text-white font-mono focus:outline-none focus:border-emerald-400"
                />
              </div>
            )}
          </div>

          {/* Warehouse Shelf & Notes */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-slate-400 mb-1">Место на складе:</label>
              <input
                type="text"
                value={warehouseLocation}
                onChange={(e) => setWarehouseLocation(e.target.value)}
                placeholder="Стеллаж A-01, Полка 2"
                className="w-full min-h-[44px] bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-base sm:text-xs text-slate-200 focus:outline-none focus:border-emerald-400"
              />
            </div>
            <div>
              <label className="block text-slate-400 mb-1">Примечание:</label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Номер рейса, состояние"
                className="w-full min-h-[44px] bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-base sm:text-xs text-slate-200 focus:outline-none focus:border-emerald-400"
              />
            </div>
          </div>

          <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-between gap-2.5 pt-3 border-t border-slate-800">
            <a
              href={previewWaLink}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[44px] px-4 py-2 bg-[#25D366]/15 hover:bg-[#25D366]/25 text-[#25D366] border border-[#25D366]/40 font-bold rounded-xl flex items-center justify-center gap-1.5"
            >
              <MessageCircle className="w-4 h-4" />
              <span>Написать в WhatsApp</span>
            </a>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[44px] px-4 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-300 font-medium rounded-xl cursor-pointer"
              >
                Отмена
              </button>
              <button
                type="submit"
                className="min-h-[48px] flex-1 px-5 py-2.5 bg-emerald-400 active:scale-[0.98] hover:bg-emerald-300 text-slate-950 font-bold rounded-xl cursor-pointer flex items-center justify-center gap-1.5 shadow-sm"
              >
                <Check className="w-4 h-4" />
                <span>Сохранить</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
