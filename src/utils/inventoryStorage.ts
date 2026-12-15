import {
  CurrencyCode,
  InventoryItem,
  InventoryStats,
  WarehouseTariffSettings,
} from '../types/inventory';

const STORAGE_KEY = 'cargo_inventory_items_v2';
const TARIFF_KEY = 'cargo_tariff_settings_v1';

export const DEFAULT_TARIFF_SETTINGS: WarehouseTariffSettings = {
  ratePerKgUsd: 4.5,
  usdToKzt: 500,
  usdToRub: 98,
  defaultCurrency: 'KZT',
  autoCalculateCost: true,
};

export function loadTariffSettings(): WarehouseTariffSettings {
  try {
    const raw = localStorage.getItem(TARIFF_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        ratePerKgUsd: Number(parsed.ratePerKgUsd) >= 0 ? Number(parsed.ratePerKgUsd) : DEFAULT_TARIFF_SETTINGS.ratePerKgUsd,
        usdToKzt: Number(parsed.usdToKzt) >= 1 ? Number(parsed.usdToKzt) : DEFAULT_TARIFF_SETTINGS.usdToKzt,
        usdToRub: Number(parsed.usdToRub) >= 1 ? Number(parsed.usdToRub) : DEFAULT_TARIFF_SETTINGS.usdToRub,
        defaultCurrency:
          parsed.defaultCurrency === 'RUB' || parsed.defaultCurrency === 'USD'
            ? parsed.defaultCurrency
            : 'KZT',
        autoCalculateCost: parsed.autoCalculateCost !== false,
      };
    }
  } catch {
    // ignore
  }
  return DEFAULT_TARIFF_SETTINGS;
}

export function saveTariffSettings(settings: WarehouseTariffSettings): void {
  try {
    localStorage.setItem(TARIFF_KEY, JSON.stringify(settings));
  } catch {
    // ignore
  }
}

export function calculateTariffCost(
  weightKg: number,
  settings: WarehouseTariffSettings
): number {
  if (!Number.isFinite(weightKg) || weightKg <= 0) return 0;
  const usdCost = weightKg * (settings.ratePerKgUsd || 0);
  if (settings.defaultCurrency === 'USD') {
    return Math.round(usdCost * 100) / 100;
  }
  if (settings.defaultCurrency === 'RUB') {
    return Math.round(usdCost * (settings.usdToRub || 98));
  }
  return Math.round(usdCost * (settings.usdToKzt || 500));
}

export function getCurrencySymbol(currency?: CurrencyCode | string): string {
  switch (currency) {
    case 'KZT':
      return '₸';
    case 'USD':
      return '$';
    case 'CNY':
      return '¥';
    case 'EUR':
      return '€';
    default:
      return '₽';
  }
}

export function formatMoney(amount: number | undefined, currency?: CurrencyCode | string): string {
  if (amount === undefined || amount === null || Number.isNaN(amount)) return '0';
  return `${Math.round(amount).toLocaleString('ru-RU')} ${getCurrencySymbol(currency)}`;
}

export function extractNormalizedPhone(item: Pick<InventoryItem, 'phone' | 'recipient'>): string {
  const source = `${item.phone || ''} ${item.recipient || ''}`;
  const m = source.match(
    /(?:\+?7|8|\+?86|\+?996|\+?375|\+?998)[\s-]?\(?\d{3}\)?[\s-]?\d{3}[\s-]?\d{2}[\s-]?\d{2}|\b(?:87\d{9}|77\d{9}|1[3-9]\d{9})\b/
  );
  if (!m) return '';
  let digits = m[0].replace(/[^\d]/g, '');
  if (digits.length === 11 && digits.startsWith('8')) {
    digits = `7${digits.slice(1)}`;
  }
  return digits;
}

const INITIAL_DEMO_ITEMS: InventoryItem[] = [
  {
    id: 'item_cn_yunda',
    barcode: '465837303070476',
    name: 'Сборное карго (Иу, 3 места)',
    country: 'Китай',
    countryCode: 'CN',
    flag: '🇨🇳',
    status: 'in_stock',
    quantity: 3,
    weightKg: 4.2,
    price: 9450,
    currency: 'KZT',
    inboundDate: new Date().toISOString(),
    recipient: 'Marina',
    phone: '77073512073',
    clientCode: 'BKS1',
    paymentStatus: 'unpaid',
    paidAmount: 0,
    warehouseLocation: 'Стеллаж A-01',
    notes: 'Yunda Express · 入仓号: BKS1 Marina',
    history: [
      {
        id: 'h_cn_yunda',
        timestamp: new Date().toISOString(),
        action: 'arrival',
        statusLabel: 'Приход из Китая (BKS1 Marina, 3 шт.)',
        quantity: 3,
        recipient: 'Marina',
      },
    ],
  },
  {
    id: 'item_cn_1',
    barcode: 'LP005829183719CN',
    name: 'Электроника и Смартфон (Cainiao)',
    country: 'Китай',
    countryCode: 'CN',
    flag: '🇨🇳',
    status: 'inbound',
    quantity: 1,
    weightKg: 0.45,
    price: 2200,
    currency: 'RUB',
    inboundDate: new Date().toISOString(),
    recipient: 'Иванов Иван',
    phone: '79161234567',
    clientCode: 'MSK01',
    paymentStatus: 'unpaid',
    paidAmount: 0,
    warehouseLocation: 'Зона приемки Китая',
    notes: 'Шэньчжэнь Cainiao Global',
    history: [
      {
        id: 'h_cn_1',
        timestamp: new Date().toISOString(),
        action: 'arrival',
        statusLabel: 'Приход из Китая (Иванов Иван)',
        quantity: 1,
        recipient: 'Иванов Иван',
      },
    ],
  },
  {
    id: 'item_cn_2',
    barcode: 'YT24091827364',
    name: 'Текстиль и Одежда (YunExpress Карго)',
    country: 'Китай',
    countryCode: 'CN',
    flag: '🇨🇳',
    status: 'in_stock',
    quantity: 2,
    weightKg: 2.1,
    price: 4725,
    currency: 'KZT',
    inboundDate: new Date(Date.now() - 1 * 24 * 60 * 60 * 1000).toISOString(),
    recipient: 'Петрова Елена',
    phone: '77015554433',
    clientCode: 'ALA22',
    paymentStatus: 'paid',
    paidAmount: 4725,
    warehouseLocation: 'Стеллаж B-02',
    notes: 'Гуанчжоу авиа',
    history: [
      {
        id: 'h_cn_2',
        timestamp: new Date(Date.now() - 1 * 24 * 60 * 60 * 1000).toISOString(),
        action: 'arrival',
        statusLabel: 'Принят на склад (Петрова Елена)',
        quantity: 2,
        recipient: 'Петрова Елена',
      },
    ],
  },
];

export function loadInventory(): InventoryItem[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed;
      }
    }
  } catch (err) {
    console.warn('Failed to load inventory from storage:', err);
  }
  return INITIAL_DEMO_ITEMS;
}

export function saveInventory(items: InventoryItem[]) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  } catch (err) {
    console.warn('Failed to save inventory to storage:', err);
  }
}

export function calculateInventoryStats(items: InventoryItem[]): InventoryStats {
  const totalItems = items.length;
  let inboundCount = 0;
  let inStockCount = 0;
  let dispatchedCount = 0;
  let deliveredCount = 0;
  let totalQuantity = 0;
  let totalWeightKg = 0;
  let unpaidAmount = 0;
  let paidAmount = 0;
  const countryMap: Record<string, { flag: string; count: number }> = {};

  for (const item of items) {
    totalQuantity += item.quantity || 1;
    totalWeightKg += item.weightKg || 0;

    const itemPrice = item.price || 0;
    const paid =
      item.paymentStatus === 'paid'
        ? itemPrice
        : Math.min(itemPrice, item.paidAmount || 0);
    paidAmount += paid;
    unpaidAmount += Math.max(0, itemPrice - paid);

    if (item.status === 'inbound') inboundCount++;
    else if (item.status === 'in_stock') inStockCount++;
    else if (item.status === 'dispatched') dispatchedCount++;
    else if (item.status === 'delivered') deliveredCount++;

    const c = item.country || 'Импорт';
    if (!countryMap[c]) {
      countryMap[c] = { flag: item.flag || '🌐', count: 0 };
    }
    countryMap[c].count += item.quantity || 1;
  }

  const topCountries = Object.entries(countryMap)
    .map(([country, data]) => ({
      country,
      flag: data.flag,
      count: data.count,
    }))
    .sort((a, b) => b.count - a.count);

  return {
    totalItems,
    inboundCount,
    inStockCount,
    dispatchedCount,
    deliveredCount,
    totalQuantity,
    countriesCount: Object.keys(countryMap).length,
    topCountries,
    totalWeightKg,
    unpaidAmount,
    paidAmount,
  };
}

let sharedAudioCtx: AudioContext | null = null;

export function playScanBeep() {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(45);
    }
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    if (!sharedAudioCtx) {
      sharedAudioCtx = new AudioCtx();
    }
    if (sharedAudioCtx.state === 'suspended') {
      sharedAudioCtx.resume().catch(() => {});
    }

    const osc = sharedAudioCtx.createOscillator();
    const gain = sharedAudioCtx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1750, sharedAudioCtx.currentTime);
    gain.gain.setValueAtTime(0.2, sharedAudioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, sharedAudioCtx.currentTime + 0.12);
    osc.connect(gain);
    gain.connect(sharedAudioCtx.destination);
    osc.start();
    osc.stop(sharedAudioCtx.currentTime + 0.12);
  } catch {
    // ignore if audio not supported
  }
}
