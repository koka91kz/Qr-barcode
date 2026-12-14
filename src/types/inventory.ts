export type ItemStatus = 'inbound' | 'in_stock' | 'dispatched' | 'delivered';

export interface ItemMovementLog {
  id: string;
  timestamp: string;
  action: 'arrival' | 'to_stock' | 'dispatch' | 'handed_over';
  statusLabel: string;
  quantity: number;
  recipient?: string;
  note?: string;
}

export interface InventoryItem {
  id: string;
  barcode: string;
  name: string;
  country: string;
  countryCode: string;
  flag: string;
  status: ItemStatus;
  quantity: number;
  weightKg?: number;
  price?: number;
  currency: 'RUB' | 'USD' | 'CNY' | 'EUR';
  inboundDate: string;
  outboundDate?: string;
  recipient?: string;
  warehouseLocation?: string;
  trackingNumber?: string;
  notes?: string;
  history: ItemMovementLog[];
}

export interface CountryOrigin {
  name: string;
  code: string;
  flag: string;
  source: string;
}

export interface InventoryStats {
  totalItems: number;
  inboundCount: number;
  inStockCount: number;
  dispatchedCount: number;
  deliveredCount: number; // Отдал клиенту
  totalQuantity: number;
  countriesCount: number;
  topCountries: Array<{ country: string; flag: string; count: number }>;
}
