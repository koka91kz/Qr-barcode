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

const LEGACY_DEMO_IDS = new Set([
  'item_cn_yunda',
  'item_cn_1',
  'item_cn_2',
]);

const LEGACY_DEMO_BARCODES = new Set([
  'SF1482930182',
  'EE019283746CN',
  'LP00548291038472',
  'YT8849201938471',
  '1Z999AA10123456784',
  '4607089123456',
]);

const LEGACY_DEMO_TEXT_REGEX =
  /(?:смирнов\s*а\.?\s*в\.?|smirnov\s*aleksey|кока\s*деньги|koka\s*money|petrova\s*elena|петрова\s*елена|иванов\s*иван|87073512073|dji\s*drone\s*quadcopter)/i;

export function isLegacyDemoRecord(item: any): boolean {
  if (!item || typeof item !== 'object') return true;
  const id = String(item.id || '');
  const barcode = String(item.barcode || '').trim().toUpperCase();
  const combined = `${item.name || ''} ${item.recipient || ''} ${item.phone || ''} ${item.notes || ''}`;

  if (LEGACY_DEMO_IDS.has(id)) return true;
  if (/^(?:item_\d+|item_(?:cn|ru|us|eu|kz)_[a-z0-9_]+|demo_[a-z0-9_]+)$/i.test(id)) return true;
  if (LEGACY_DEMO_BARCODES.has(barcode)) return true;
  if (LEGACY_DEMO_TEXT_REGEX.test(combined)) return true;
  return false;
}

export function loadInventory(): InventoryItem[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        const cleaned = parsed.filter((item) => !isLegacyDemoRecord(item));
        if (cleaned.length !== parsed.length) {
          saveInventory(cleaned);
        }
        return cleaned;
      }
    }
  } catch (err) {
    console.warn('Failed to load inventory from storage:', err);
  }
  return [];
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
