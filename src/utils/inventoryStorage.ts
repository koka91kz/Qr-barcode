import { InventoryItem, InventoryStats, ItemStatus, ItemMovementLog } from '../types/inventory';
import { detectCountryFromBarcode } from './barcodeCountryDetector';

const STORAGE_KEY = 'cargo_inventory_items_v2';

const INITIAL_DEMO_ITEMS: InventoryItem[] = [
  {
    id: 'item_cn_1',
    barcode: 'LP005829183719CN',
    name: 'Электроника и Смартфон (AliExpress Cainiao)',
    country: 'Китай',
    countryCode: 'CN',
    flag: '🇨🇳',
    status: 'inbound',
    quantity: 1,
    weightKg: 0.45,
    price: 18500,
    currency: 'RUB',
    inboundDate: new Date().toISOString(),
    recipient: 'IVANOV IVAN (Иванов Иван)',
    warehouseLocation: 'Зона приемки Китая',
    notes: 'Шэньчжэнь Cainiao Global, получатель распознан с накладной',
    history: [
      {
        id: 'h_cn_1',
        timestamp: new Date().toISOString(),
        action: 'arrival',
        statusLabel: 'Приход из Китая (Получатель: IVANOV IVAN)',
        quantity: 1,
        recipient: 'IVANOV IVAN (Иванов Иван)',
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
    quantity: 3,
    weightKg: 2.1,
    price: 8200,
    currency: 'RUB',
    inboundDate: new Date(Date.now() - 1 * 24 * 60 * 60 * 1000).toISOString(),
    recipient: 'PETROVA ELENA (Петрова Елена)',
    warehouseLocation: 'Стеллаж B-02',
    notes: 'Гуанчжоу авиа, получатель распознан с посылки',
    history: [
      {
        id: 'h_cn_2',
        timestamp: new Date(Date.now() - 1 * 24 * 60 * 60 * 1000).toISOString(),
        action: 'arrival',
        statusLabel: 'Принят на склад (Получатель: PETROVA ELENA)',
        quantity: 3,
        recipient: 'PETROVA ELENA (Петрова Елена)',
      },
    ],
  },
  {
    id: 'item_cn_3',
    barcode: 'SF1482930182',
    name: 'DJI Mini Квадрокоптер и аксессуары (SF Express)',
    country: 'Китай',
    countryCode: 'CN',
    flag: '🇨🇳',
    status: 'delivered',
    quantity: 1,
    weightKg: 1.8,
    price: 42000,
    currency: 'RUB',
    inboundDate: new Date(Date.now() - 4 * 24 * 60 * 60 * 1000).toISOString(),
    outboundDate: new Date(Date.now() - 1 * 24 * 60 * 60 * 1000).toISOString(),
    recipient: 'SMIRNOV ALEKSEY (Смирнов Алексей)',
    warehouseLocation: 'Выдано',
    notes: 'Иу карго, успешно вручено клиенту',
    history: [
      {
        id: 'h_cn_3a',
        timestamp: new Date(Date.now() - 4 * 24 * 60 * 60 * 1000).toISOString(),
        action: 'arrival',
        statusLabel: 'Приход из Китая',
        quantity: 1,
      },
      {
        id: 'h_cn_3b',
        timestamp: new Date(Date.now() - 1 * 24 * 60 * 60 * 1000).toISOString(),
        action: 'handed_over',
        statusLabel: 'Отдал клиенту SMIRNOV ALEKSEY',
        quantity: 1,
        recipient: 'SMIRNOV ALEKSEY (Смирнов Алексей)',
      },
    ],
  },
  {
    id: 'item_2',
    barcode: '690123456789',
    name: 'DJI Mini Дрон с камерой 4K',
    country: 'Китай',
    countryCode: 'CN',
    flag: '🇨🇳',
    status: 'in_stock',
    quantity: 12,
    weightKg: 4.8,
    price: 36500,
    currency: 'RUB',
    inboundDate: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString(),
    warehouseLocation: 'Стеллаж B-12',
    notes: 'Шэньчжэнь, карго авиаперевозка',
    history: [
      {
        id: 'h2',
        timestamp: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString(),
        action: 'arrival',
        statusLabel: 'Приход из Китая',
        quantity: 12,
      },
    ],
  },
  {
    id: 'item_3',
    barcode: '460700123456',
    name: 'Комплект промышленной фурнитуры и крепежа',
    country: 'Россия',
    countryCode: 'RU',
    flag: '🇷🇺',
    status: 'inbound',
    quantity: 50,
    weightKg: 28.5,
    price: 14500,
    currency: 'RUB',
    inboundDate: new Date().toISOString(),
    warehouseLocation: 'Зона приемки',
    notes: 'Поставка из Москвы, ожидает размещения на складе',
    history: [
      {
        id: 'h3',
        timestamp: new Date().toISOString(),
        action: 'arrival',
        statusLabel: 'Приход из России',
        quantity: 50,
      },
    ],
  },
  {
    id: 'item_4',
    barcode: '868123456789',
    name: 'Текстиль премиум класса (Хлопок 100%)',
    country: 'Турция',
    countryCode: 'TR',
    flag: '🇹🇷',
    status: 'delivered',
    quantity: 8,
    weightKg: 15.0,
    price: 24000,
    currency: 'RUB',
    inboundDate: new Date(Date.now() - 6 * 24 * 60 * 60 * 1000).toISOString(),
    outboundDate: new Date(Date.now() - 1 * 24 * 60 * 60 * 1000).toISOString(),
    recipient: 'ИП Смирнов А.В. (Курьер CDEK)',
    warehouseLocation: 'Выдано',
    notes: 'Стамбул карго, полностью оплачено и выдано',
    history: [
      {
        id: 'h4_1',
        timestamp: new Date(Date.now() - 6 * 24 * 60 * 60 * 1000).toISOString(),
        action: 'arrival',
        statusLabel: 'Приход из Турции',
        quantity: 8,
      },
      {
        id: 'h4_2',
        timestamp: new Date(Date.now() - 1 * 24 * 60 * 60 * 1000).toISOString(),
        action: 'handed_over',
        statusLabel: 'Отдал клиенту ИП Смирнов А.В.',
        quantity: 8,
        recipient: 'ИП Смирнов А.В. (Курьер CDEK)',
      },
    ],
  },
  {
    id: 'item_5',
    barcode: '400123456789',
    name: 'Автозапчасти Bosch Оригинал',
    country: 'Германия',
    countryCode: 'DE',
    flag: '🇩🇪',
    status: 'dispatched',
    quantity: 4,
    weightKg: 6.2,
    price: 42000,
    currency: 'RUB',
    inboundDate: new Date(Date.now() - 4 * 24 * 60 * 60 * 1000).toISOString(),
    outboundDate: new Date().toISOString(),
    recipient: 'Автосервис "Драйв" (Отгрузка)',
    warehouseLocation: 'Зона отгрузки',
    notes: 'DHL экспресс из Мюнхена',
    history: [
      {
        id: 'h5',
        timestamp: new Date(Date.now() - 4 * 24 * 60 * 60 * 1000).toISOString(),
        action: 'arrival',
        statusLabel: 'Приход из Германии',
        quantity: 4,
      },
      {
        id: 'h5_2',
        timestamp: new Date().toISOString(),
        action: 'dispatch',
        statusLabel: 'Выход со склада / На доставке',
        quantity: 4,
        recipient: 'Автосервис "Драйв"',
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
  const countryMap: Record<string, { flag: string; count: number }> = {};

  for (const item of items) {
    totalQuantity += item.quantity || 1;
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
  };
}

let sharedAudioCtx: AudioContext | null = null;

export function playScanBeep() {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(45);
    }
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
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
