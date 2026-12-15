import React, { useState } from 'react';
import {
  CurrencyCode,
  InventoryItem,
  ItemStatus,
  PaymentStatus,
  WarehouseTariffSettings,
} from '../types/inventory';
import { X, Plus, Package } from 'lucide-react';
import { KNOWN_COUNTRIES, detectCountryFromBarcode } from '../utils/barcodeCountryDetector';
import { calculateTariffCost } from '../utils/inventoryStorage';
import { normalizeWhatsAppPhone } from '../utils/excelService';

interface AddNewItemModalProps {
  isOpen: boolean;
  tariffSettings: WarehouseTariffSettings;
  onClose: () => void;
  onAdd: (item: InventoryItem) => void;
}

export const AddNewItemModal: React.FC<AddNewItemModalProps> = ({
  isOpen,
  tariffSettings,
  onClose,
  onAdd,
}) => {
  if (!isOpen) return null;

  const [barcode, setBarcode] = useState('');
  const [name, setName] = useState('');
  const [country, setCountry] = useState('Китай');
  const [flag, setFlag] = useState('🇨🇳');
  const [status, setStatus] = useState<ItemStatus>('inbound');
  const [quantity, setQuantity] = useState(1);
  const [weightKg, setWeightKg] = useState('');
  const [price, setPrice] = useState('');
  const [currency, setCurrency] = useState<CurrencyCode>(tariffSettings.defaultCurrency);
  const [paymentStatus, setPaymentStatus] = useState<PaymentStatus>('unpaid');
  const [recipient, setRecipient] = useState('');
  const [phone, setPhone] = useState('');
  const [clientCode, setClientCode] = useState('');
  const [warehouseLocation, setWarehouseLocation] = useState('Стеллаж A-01');
  const [notes, setNotes] = useState('');

  const handleBarcodeChange = (val: string) => {
    setBarcode(val);
    if (val.trim().length >= 3) {
      const detected = detectCountryFromBarcode(val);
      if (detected.code !== 'UNKNOWN') {
        setCountry(detected.name);
        setFlag(detected.flag);
      }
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
    if (!name.trim()) return;

    const numericPrice = price ? Number(price) : undefined;
    const newItem: InventoryItem = {
      id: `manual_${Date.now()}`,
      barcode: barcode.trim() || `CARGO-${Date.now().toString().slice(-6)}`,
      name: name.trim(),
      country,
      countryCode: country === 'Китай' ? 'CN' : 'CUSTOM',
      flag,
      status,
      quantity: Number(quantity) || 1,
      weightKg: weightKg ? Number(weightKg) : undefined,
      price: numericPrice,
      currency,
      paymentStatus,
      paidAmount: paymentStatus === 'paid' && numericPrice ? numericPrice : 0,
      inboundDate: new Date().toISOString(),
      outboundDate: status === 'delivered' ? new Date().toISOString() : undefined,
      recipient: recipient.trim(),
      phone: normalizeWhatsAppPhone(phone) || undefined,
      clientCode: clientCode.trim().toUpperCase() || undefined,
      warehouseLocation: warehouseLocation.trim(),
      notes: notes.trim(),
      history: [
        {
          id: `h_${Date.now()}`,
          timestamp: new Date().toISOString(),
          action: status === 'delivered' ? 'handed_over' : 'arrival',
          statusLabel:
            status === 'delivered'
              ? `Отдал: ${recipient || 'Клиент'}`
              : `Принят на склад (${country})`,
          quantity: Number(quantity) || 1,
          recipient: recipient.trim() || undefined,
        },
      ],
    };

    onAdd(newItem);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/80 backdrop-blur-sm">
      <div className="bg-slate-900 border-t sm:border border-slate-800 rounded-t-3xl sm:rounded-2xl max-w-lg w-full p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:p-6 space-y-4 shadow-2xl overflow-y-auto max-h-[92dvh]">
        <div className="w-10 h-1 rounded-full bg-slate-700 mx-auto -mt-1 sm:hidden" />

        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <div className="flex items-center gap-2 min-w-0">
            <Package className="w-5 h-5 text-emerald-400 shrink-0" />
            <h3 className="text-base font-bold text-white truncate">
              Добавить Посылку в Реестр
            </h3>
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
          <div>
            <label className="block text-slate-300 font-medium mb-1">
              Штрих-код / Трек-номер:
            </label>
            <input
              type="text"
              value={barcode}
              onChange={(e) => handleBarcodeChange(e.target.value)}
              placeholder="465837303070476, LP00..., YT..."
              className="w-full min-h-[44px] bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-base sm:text-xs text-slate-200 font-mono focus:outline-none focus:border-emerald-400"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-slate-300 font-medium mb-1">
                Наименование товара:
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Сборное карго, одежда, электроника..."
                className="w-full min-h-[44px] bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-base sm:text-xs text-slate-200 focus:outline-none focus:border-emerald-400"
              />
            </div>

            <div>
              <label className="block text-slate-300 font-medium mb-1">
                Страна происхождения:
              </label>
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

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div>
              <label className="block text-slate-300 font-medium mb-1">Получатель:</label>
              <input
                type="text"
                value={recipient}
                onChange={(e) => setRecipient(e.target.value)}
                placeholder="Имя клиента"
                className="w-full min-h-[44px] bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-base sm:text-xs text-slate-200 focus:outline-none focus:border-emerald-400"
              />
            </div>
            <div>
              <label className="block text-slate-300 font-medium mb-1">Телефон WhatsApp:</label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+7 700 000 00 00"
                className="w-full min-h-[44px] bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-base sm:text-xs text-slate-200 font-mono focus:outline-none focus:border-[#25D366]"
              />
            </div>
            <div>
              <label className="block text-slate-300 font-medium mb-1">Карго-код:</label>
              <input
                type="text"
                value={clientCode}
                onChange={(e) => setClientCode(e.target.value.toUpperCase())}
                placeholder="Код на этикетке"
                className="w-full min-h-[44px] bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-base sm:text-xs text-emerald-300 font-mono uppercase focus:outline-none focus:border-emerald-400"
              />
            </div>
          </div>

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
                placeholder="Авто"
                className="w-full min-h-[44px] bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-base sm:text-xs text-emerald-300 font-mono focus:outline-none focus:border-emerald-400"
              />
            </div>
            <div>
              <label className="block text-slate-400 mb-1">Валюта / Оплата:</label>
              <div className="flex gap-1">
                <select
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
                  className="w-16 min-h-[44px] bg-slate-950 border border-slate-800 rounded-xl px-1.5 py-2 text-base sm:text-xs text-slate-200 font-mono"
                >
                  <option value="KZT">₸</option>
                  <option value="RUB">₽</option>
                  <option value="USD">$</option>
                </select>
                <select
                  value={paymentStatus}
                  onChange={(e) => setPaymentStatus(e.target.value as PaymentStatus)}
                  className="flex-1 min-h-[44px] bg-slate-950 border border-slate-800 rounded-xl px-1.5 py-2 text-base sm:text-xs text-slate-200"
                >
                  <option value="unpaid">Долг</option>
                  <option value="paid">Опл</option>
                </select>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div>
              <label className="block text-slate-300 font-medium mb-1">Статус:</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as ItemStatus)}
                className="w-full min-h-[44px] bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-base sm:text-xs text-slate-200 focus:outline-none focus:border-emerald-400"
              >
                <option value="inbound">📥 Приход</option>
                <option value="in_stock">📦 На Складе</option>
                <option value="dispatched">📤 Выход</option>
                <option value="delivered">🤝 Отдал</option>
              </select>
            </div>
            <div>
              <label className="block text-slate-400 mb-1">Место на складе:</label>
              <input
                type="text"
                value={warehouseLocation}
                onChange={(e) => setWarehouseLocation(e.target.value)}
                placeholder="Стеллаж A-01"
                className="w-full min-h-[44px] bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-base sm:text-xs text-slate-200 focus:outline-none focus:border-emerald-400"
              />
            </div>
            <div>
              <label className="block text-slate-400 mb-1">Заметки:</label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Партия, рейс"
                className="w-full min-h-[44px] bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-base sm:text-xs text-slate-200 focus:outline-none focus:border-emerald-400"
              />
            </div>
          </div>

          <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2.5 pt-3 border-t border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-4 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-300 font-medium rounded-xl cursor-pointer"
            >
              Отмена
            </button>
            <button
              type="submit"
              className="min-h-[48px] px-5 py-2.5 bg-emerald-400 active:scale-[0.98] hover:bg-emerald-300 text-slate-950 font-bold rounded-xl cursor-pointer flex items-center justify-center gap-1.5 shadow-md"
            >
              <Plus className="w-4 h-4" />
              <span>Добавить в базу</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
