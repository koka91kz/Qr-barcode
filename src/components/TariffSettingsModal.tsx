import React, { useState, useEffect } from 'react';
import { X, Calculator, Check } from 'lucide-react';
import { WarehouseTariffSettings } from '../types/inventory';
import { calculateTariffCost, formatMoney } from '../utils/inventoryStorage';

interface TariffSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  settings: WarehouseTariffSettings;
  onSave: (next: WarehouseTariffSettings) => void;
}

export const TariffSettingsModal: React.FC<TariffSettingsModalProps> = ({
  isOpen,
  onClose,
  settings,
  onSave,
}) => {
  const [ratePerKgUsd, setRatePerKgUsd] = useState(String(settings.ratePerKgUsd));
  const [usdToKzt, setUsdToKzt] = useState(String(settings.usdToKzt));
  const [usdToRub, setUsdToRub] = useState(String(settings.usdToRub));
  const [defaultCurrency, setDefaultCurrency] = useState<'KZT' | 'RUB' | 'USD'>(
    settings.defaultCurrency
  );
  const [autoCalculateCost, setAutoCalculateCost] = useState(settings.autoCalculateCost);

  useEffect(() => {
    if (isOpen) {
      setRatePerKgUsd(String(settings.ratePerKgUsd));
      setUsdToKzt(String(settings.usdToKzt));
      setUsdToRub(String(settings.usdToRub));
      setDefaultCurrency(settings.defaultCurrency);
      setAutoCalculateCost(settings.autoCalculateCost);
    }
  }, [isOpen, settings]);

  if (!isOpen) return null;

  const previewSettings: WarehouseTariffSettings = {
    ratePerKgUsd: Math.max(0, Number(ratePerKgUsd) || 0),
    usdToKzt: Math.max(1, Number(usdToKzt) || 500),
    usdToRub: Math.max(1, Number(usdToRub) || 98),
    defaultCurrency,
    autoCalculateCost,
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave(previewSettings);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-black/80 backdrop-blur-sm">
      <div className="bg-slate-900 border-t sm:border border-slate-800 rounded-t-3xl sm:rounded-2xl max-w-md w-full p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:p-6 space-y-4 shadow-2xl">
        <div className="w-10 h-1 bg-slate-700 rounded-full mx-auto -mt-1 sm:hidden" />

        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400">
              <Calculator className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-white">Тариф и курс валют</h3>
              <p className="text-[11px] text-slate-400">
                Автоматический расчёт стоимости по весу посылки
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl hover:bg-slate-800 text-slate-400 hover:text-white cursor-pointer"
            aria-label="Закрыть"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 text-xs">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-slate-300 font-medium mb-1">
                Тариф за 1 кг ($ USD):
              </label>
              <input
                type="number"
                step="0.1"
                min="0"
                value={ratePerKgUsd}
                onChange={(e) => setRatePerKgUsd(e.target.value)}
                className="w-full min-h-[44px] bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-base sm:text-xs text-white font-mono focus:outline-none focus:border-emerald-400"
              />
            </div>
            <div>
              <label className="block text-slate-300 font-medium mb-1">
                Основная валюта склада:
              </label>
              <select
                value={defaultCurrency}
                onChange={(e) => setDefaultCurrency(e.target.value as 'KZT' | 'RUB' | 'USD')}
                className="w-full min-h-[44px] bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-base sm:text-xs text-white font-mono focus:outline-none focus:border-emerald-400"
              >
                <option value="KZT">₸ Тенге (KZT)</option>
                <option value="RUB">₽ Рубль (RUB)</option>
                <option value="USD">$ Доллар (USD)</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-slate-400 mb-1">Курс $1 → ₸ (KZT):</label>
              <input
                type="number"
                step="1"
                min="1"
                value={usdToKzt}
                onChange={(e) => setUsdToKzt(e.target.value)}
                className="w-full min-h-[44px] bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-base sm:text-xs text-slate-200 font-mono focus:outline-none focus:border-emerald-400"
              />
            </div>
            <div>
              <label className="block text-slate-400 mb-1">Курс $1 → ₽ (RUB):</label>
              <input
                type="number"
                step="0.5"
                min="1"
                value={usdToRub}
                onChange={(e) => setUsdToRub(e.target.value)}
                className="w-full min-h-[44px] bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-base sm:text-xs text-slate-200 font-mono focus:outline-none focus:border-emerald-400"
              />
            </div>
          </div>

          <label className="flex items-center justify-between p-3 rounded-xl bg-slate-950 border border-slate-800 cursor-pointer">
            <span className="text-slate-200 font-medium">
              Считать стоимость автоматически при вводе веса
            </span>
            <input
              type="checkbox"
              checked={autoCalculateCost}
              onChange={(e) => setAutoCalculateCost(e.target.checked)}
              className="w-5 h-5 accent-emerald-400 cursor-pointer"
            />
          </label>

          <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-between text-xs">
            <span className="text-emerald-200">Пример расчёта (1 кг / 3 кг):</span>
            <span className="font-mono font-bold text-emerald-400 tabular-nums">
              {formatMoney(calculateTariffCost(1, previewSettings), defaultCurrency)} ·{' '}
              {formatMoney(calculateTariffCost(3, previewSettings), defaultCurrency)}
            </span>
          </div>

          <div className="flex gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 min-h-[44px] bg-slate-800 hover:bg-slate-700 text-slate-300 font-medium rounded-xl cursor-pointer"
            >
              Отмена
            </button>
            <button
              type="submit"
              className="flex-1 min-h-[46px] bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold rounded-xl cursor-pointer flex items-center justify-center gap-1.5"
            >
              <Check className="w-4 h-4" />
              <span>Сохранить тариф</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
