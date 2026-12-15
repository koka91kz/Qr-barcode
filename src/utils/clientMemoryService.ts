import { InventoryItem } from '../types/inventory';
import { normalizeWhatsAppPhone } from './excelService';

const CLIENT_PROFILES_KEY = 'cargo_client_profiles_v1';

export interface ClientProfileMemory {
  recipient: string;
  phone?: string;
  clientCode?: string;
  updatedAt: string;
}

export interface BarcodeMemoryEntry {
  barcode: string;
  recipient: string;
  phone?: string;
  clientCode?: string;
  weightKg?: number;
  country?: string;
  countryCode?: string;
  flag?: string;
  name?: string;
  updatedAt: string;
}

interface StoredMemoryState {
  byBarcode: Record<string, BarcodeMemoryEntry>;
  byClientCode: Record<string, ClientProfileMemory>;
  byPhone: Record<string, ClientProfileMemory>;
  byName: Record<string, ClientProfileMemory>;
}

function loadMemoryState(): StoredMemoryState {
  try {
    const raw = localStorage.getItem(CLIENT_PROFILES_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        byBarcode: parsed?.byBarcode || {},
        byClientCode: parsed?.byClientCode || {},
        byPhone: parsed?.byPhone || {},
        byName: parsed?.byName || {},
      };
    }
  } catch {
    // ignore
  }
  return { byBarcode: {}, byClientCode: {}, byPhone: {}, byName: {} };
}

function saveMemoryState(state: StoredMemoryState): void {
  try {
    localStorage.setItem(CLIENT_PROFILES_KEY, JSON.stringify(state));
  } catch {
    // ignore quota errors
  }
}

export function rememberParcelClientMemory(item: Partial<InventoryItem>): void {
  const recipient = (item.recipient || '').trim();
  const phone = normalizeWhatsAppPhone(item.phone);
  const clientCode = (item.clientCode || '').trim().toUpperCase();
  const barcode = (item.barcode || '').trim().toUpperCase();

  if (!recipient && !phone && !clientCode) return;

  const state = loadMemoryState();
  const now = new Date().toISOString();

  if (barcode && (recipient || phone || clientCode)) {
    state.byBarcode[barcode] = {
      barcode,
      recipient,
      phone: phone || undefined,
      clientCode: clientCode || undefined,
      weightKg: item.weightKg,
      country: item.country,
      countryCode: item.countryCode,
      flag: item.flag,
      name: item.name,
      updatedAt: now,
    };
  }

  const profile: ClientProfileMemory = {
    recipient: recipient || clientCode || phone,
    phone: phone || undefined,
    clientCode: clientCode || undefined,
    updatedAt: now,
  };

  if (clientCode) {
    state.byClientCode[clientCode] = {
      ...state.byClientCode[clientCode],
      ...profile,
      recipient: recipient || state.byClientCode[clientCode]?.recipient || clientCode,
      phone: phone || state.byClientCode[clientCode]?.phone,
    };
  }

  if (phone) {
    state.byPhone[phone] = {
      ...state.byPhone[phone],
      ...profile,
      recipient: recipient || state.byPhone[phone]?.recipient || phone,
      clientCode: clientCode || state.byPhone[phone]?.clientCode,
    };
  }

  if (recipient && recipient.toLowerCase() !== 'клиент') {
    state.byName[recipient.toLowerCase()] = {
      ...state.byName[recipient.toLowerCase()],
      ...profile,
      phone: phone || state.byName[recipient.toLowerCase()]?.phone,
      clientCode: clientCode || state.byName[recipient.toLowerCase()]?.clientCode,
    };
  }

  saveMemoryState(state);
}

export function syncClientMemoryFromItems(items: InventoryItem[]): void {
  for (const item of items) {
    rememberParcelClientMemory(item);
  }
}

export interface ClientLookupResult {
  recipient?: string;
  phone?: string;
  clientCode?: string;
  weightKg?: number;
  country?: string;
  countryCode?: string;
  flag?: string;
  name?: string;
  matchReason?: string;
}

export function lookupClientByBarcodeOrOcr(
  query: {
    barcode?: string;
    clientCode?: string;
    phone?: string;
    recipient?: string;
  },
  items: InventoryItem[] = []
): ClientLookupResult | null {
  const cleanBarcode = (query.barcode || '').trim().toUpperCase();
  const cleanCode = (query.clientCode || '').trim().toUpperCase();
  const cleanPhone = normalizeWhatsAppPhone(query.phone);
  const cleanName = (query.recipient || '').trim().toLowerCase();

  const state = loadMemoryState();

  // 1. Exact barcode match in current inventory / imported manifest first
  if (cleanBarcode) {
    const existingItem = items.find(
      (i) => i.barcode.trim().toUpperCase() === cleanBarcode && (i.recipient || i.phone || i.clientCode || i.weightKg)
    );
    if (existingItem) {
      return {
        recipient: existingItem.recipient,
        phone: existingItem.phone,
        clientCode: existingItem.clientCode,
        weightKg: existingItem.weightKg,
        country: existingItem.country,
        countryCode: existingItem.countryCode,
        flag: existingItem.flag,
        name: existingItem.name,
        matchReason: 'Совпадение по штрих-коду в реестре',
      };
    }

    const memByBarcode = state.byBarcode[cleanBarcode];
    if (memByBarcode) {
      return {
        ...memByBarcode,
        matchReason: 'Совпадение по ранее отсканированному штрих-коду',
      };
    }
  }

  // 2. Match by cargo code (either from OCR or embedded inside barcode like BKS1-12345)
  const codeCandidates = new Set<string>();
  if (cleanCode) codeCandidates.add(cleanCode);
  if (cleanBarcode) {
    for (const knownCode of Object.keys(state.byClientCode)) {
      if (knownCode.length >= 3 && cleanBarcode.includes(knownCode)) {
        codeCandidates.add(knownCode);
      }
    }
    for (const item of items) {
      const c = (item.clientCode || '').trim().toUpperCase();
      if (c.length >= 3 && cleanBarcode.includes(c)) {
        codeCandidates.add(c);
      }
    }
  }

  for (const code of codeCandidates) {
    const itemMatch = items.find(
      (i) => (i.clientCode || '').trim().toUpperCase() === code && (i.recipient || i.phone)
    );
    if (itemMatch) {
      return {
        recipient: itemMatch.recipient,
        phone: itemMatch.phone,
        clientCode: code,
        matchReason: `Определён по карго-коду ${code}`,
      };
    }
    if (state.byClientCode[code]) {
      const m = state.byClientCode[code];
      return {
        recipient: m.recipient,
        phone: m.phone,
        clientCode: code,
        matchReason: `Определён по карго-коду ${code}`,
      };
    }
  }

  // 3. Match by phone number
  if (cleanPhone) {
    const itemMatch = items.find(
      (i) => normalizeWhatsAppPhone(i.phone) === cleanPhone && (i.recipient || i.clientCode)
    );
    if (itemMatch) {
      return {
        recipient: itemMatch.recipient,
        phone: cleanPhone,
        clientCode: itemMatch.clientCode,
        matchReason: 'Определён по номеру телефона',
      };
    }
    if (state.byPhone[cleanPhone]) {
      const m = state.byPhone[cleanPhone];
      return {
        recipient: m.recipient,
        phone: cleanPhone,
        clientCode: m.clientCode,
        matchReason: 'Определён по номеру телефона',
      };
    }
  }

  // 4. Match by recipient name
  if (cleanName && cleanName.length >= 2) {
    const itemMatch = items.find(
      (i) => (i.recipient || '').trim().toLowerCase() === cleanName && (i.phone || i.clientCode)
    );
    if (itemMatch) {
      return {
        recipient: itemMatch.recipient,
        phone: itemMatch.phone,
        clientCode: itemMatch.clientCode,
        matchReason: 'Подставлен телефон клиента из базы',
      };
    }
    if (state.byName[cleanName]) {
      const m = state.byName[cleanName];
      return {
        recipient: m.recipient,
        phone: m.phone,
        clientCode: m.clientCode,
        matchReason: 'Подставлен телефон клиента из базы',
      };
    }
  }

  return null;
}
