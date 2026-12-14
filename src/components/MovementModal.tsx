import React, { useState } from 'react';
import { InventoryItem, ItemStatus } from '../types/inventory';
import { Check, X, ArrowRight, UserCheck, Package, Truck, Calendar } from 'lucide-react';
import { KNOWN_COUNTRIES } from '../utils/barcodeCountryDetector';

interface MovementModalProps {
  item: InventoryItem | null;
  isOpen: boolean;
  onClose: () => void;
  onSave: (updatedItem: InventoryItem) => void;
}

export const MovementModal: React.FC<MovementModalProps> = ({
  item,
  isOpen,
  onClose,
  onSave,
}) => {
  if (!isOpen || !item) return null;

  const [status, setStatus] = useState<ItemStatus>(item.status);
  const [name, setName] = useState(item.name);
  const [quantity, setQuantity] = useState(item.quantity);
  const [weightKg, setWeightKg] = useState(item.weightKg || '');
  const [price, setPrice] = useState(item.price || '');
  const [recipient, setRecipient] = useState(item.recipient || '');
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

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    const isDeliveredNow = status === 'delivered' && item.status !== 'delivered';
    const isDispatchedNow = status === 'dispatched' && item.status !== 'dispatched';

    const updatedItem: InventoryItem = {
      ...item,
      name: name.trim() || item.name,
      status,
      quantity: Number(quantity) || 1,
      weightKg: weightKg ? Number(weightKg) : undefined,
      price: price ? Number(price) : undefined,
      recipient: recipient.trim(),
      warehouseLocation: warehouseLocation.trim(),
      notes: notes.trim(),
      country,
      flag,
      outboundDate: isDeliveredNow || isDispatchedNow
        ? new Date().toISOString()
        : item.outboundDate,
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

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-fade-in">
      <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-lg w-full p-6 space-y-5 shadow-2xl overflow-y-auto max-h-[90vh]">
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <div>
            <span className="text-[11px] font-mono uppercase text-emerald-400">
              Движение и Жизненный Цикл Товара
            </span>
            <h3 className="text-base font-bold text-white truncate max-w-sm">
              {item.flag} {item.name}
            </h3>
            <span className="text-xs text-slate-400 font-mono">
              Штрих-код: {item.barcode}
            </span>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 text-xs">
          {/* Status Lifecycle Selector */}
          <div>
            <label className="block text-slate-300 font-semibold mb-2">
              Выберите Статус Товара:
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => handleStatusChange('inbound')}
                className={`p-2.5 rounded-xl border text-left flex items-center gap-2.5 transition-all cursor-pointer ${
                  status === 'inbound'
                    ? 'bg-blue-500/20 border-blue-500 text-blue-300 font-semibold shadow-sm'
                    : 'bg-slate-950 border-slate-800 text-slate-400 hover:border-slate-700'
                }`}
              >
                <Package className="w-4 h-4 text-blue-400 shrink-0" />
                <div>
                  <div className="text-xs">Приход</div>
                  <div className="text-[10px] text-slate-500">Поступил из-за границы</div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => handleStatusChange('in_stock')}
                className={`p-2.5 rounded-xl border text-left flex items-center gap-2.5 transition-all cursor-pointer ${
                  status === 'in_stock'
                    ? 'bg-emerald-500/20 border-emerald-500 text-emerald-300 font-semibold shadow-sm'
                    : 'bg-slate-950 border-slate-800 text-slate-400 hover:border-slate-700'
                }`}
              >
                <Package className="w-4 h-4 text-emerald-400 shrink-0" />
                <div>
                  <div className="text-xs">На Складе</div>
                  <div className="text-[10px] text-slate-500">В наличии на полке</div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => handleStatusChange('dispatched')}
                className={`p-2.5 rounded-xl border text-left flex items-center gap-2.5 transition-all cursor-pointer ${
                  status === 'dispatched'
                    ? 'bg-amber-500/20 border-amber-500 text-amber-300 font-semibold shadow-sm'
                    : 'bg-slate-950 border-slate-800 text-slate-400 hover:border-slate-700'
                }`}
              >
                <Truck className="w-4 h-4 text-amber-400 shrink-0" />
                <div>
                  <div className="text-xs">Выход</div>
                  <div className="text-[10px] text-slate-500">Отгружен / В пути</div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => handleStatusChange('delivered')}
                className={`p-2.5 rounded-xl border text-left flex items-center gap-2.5 transition-all cursor-pointer ${
                  status === 'delivered'
                    ? 'bg-purple-500/20 border-purple-500 text-purple-300 font-semibold shadow-sm'
                    : 'bg-slate-950 border-slate-800 text-slate-400 hover:border-slate-700'
                }`}
              >
                <UserCheck className="w-4 h-4 text-purple-400 shrink-0" />
                <div>
                  <div className="text-xs">Отдал Клиенту</div>
                  <div className="text-[10px] text-slate-500">Вручен получателю</div>
                </div>
              </button>
            </div>
          </div>

          {/* Recipient / Delivery field (highlighted when status is 'delivered') */}
          <div className={status === 'delivered' ? 'p-3 bg-purple-950/20 rounded-xl border border-purple-500/30' : ''}>
            <label className="block text-slate-300 font-semibold mb-1">
              {status === 'delivered' ? 'Кому отдал (ФИО клиента / Курьер):' : 'Получатель / Клиент:'}
            </label>
            <input
              type="text"
              value={recipient}
              onChange={(e) => setRecipient(e.target.value)}
              placeholder="ФИО клиента, телефон или название компании..."
              className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200 focus:outline-none focus:border-emerald-400"
            />
          </div>

          {/* Name & Country */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-slate-400 mb-1">Наименование товара:</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200 focus:outline-none focus:border-emerald-400"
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
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200 focus:outline-none focus:border-emerald-400"
              >
                {Object.values(KNOWN_COUNTRIES).map((c, i) => (
                  <option key={i} value={c.name}>
                    {c.flag} {c.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Quantity, Weight, Price */}
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-slate-400 mb-1">Количество (шт):</label>
              <input
                type="number"
                min="1"
                value={quantity}
                onChange={(e) => setQuantity(Number(e.target.value))}
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200 font-mono focus:outline-none focus:border-emerald-400"
              />
            </div>
            <div>
              <label className="block text-slate-400 mb-1">Вес (кг):</label>
              <input
                type="number"
                step="0.1"
                value={weightKg}
                onChange={(e) => setWeightKg(e.target.value)}
                placeholder="0.0"
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200 font-mono focus:outline-none focus:border-emerald-400"
              />
            </div>
            <div>
              <label className="block text-slate-400 mb-1">Цена (руб):</label>
              <input
                type="number"
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                placeholder="0"
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200 font-mono focus:outline-none focus:border-emerald-400"
              />
            </div>
          </div>

          {/* Warehouse Shelf & Notes */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-slate-400 mb-1">Место на складе:</label>
              <input
                type="text"
                value={warehouseLocation}
                onChange={(e) => setWarehouseLocation(e.target.value)}
                placeholder="Стеллаж A-01, Полка 2"
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200 focus:outline-none focus:border-emerald-400"
              />
            </div>
            <div>
              <label className="block text-slate-400 mb-1">Примечание / Трек:</label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Номер рейса, пломба, состояние"
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200 focus:outline-none focus:border-emerald-400"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg cursor-pointer"
            >
              Отмена
            </button>
            <button
              type="submit"
              className="px-5 py-2 bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold rounded-lg cursor-pointer flex items-center gap-1.5 shadow-sm"
            >
              <Check className="w-4 h-4" />
              <span>Сохранить в реестр</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
