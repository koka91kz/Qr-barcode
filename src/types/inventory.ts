export type ItemStatus = 'inbound' | 'in_stock' | 'dispatched' | 'delivered';

export type PaymentStatus = 'unpaid' | 'partial' | 'paid';

export type CurrencyCode = 'RUB' | 'KZT' | 'USD' | 'CNY' | 'EUR';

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
  currency: CurrencyCode;
  inboundDate: string;
  outboundDate?: string;
  recipient?: string;
  phone?: string;
  clientCode?: string;
  paymentStatus?: PaymentStatus;
  paidAmount?: number;
  warehouseLocation?: string;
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
  deliveredCount: number;
  totalQuantity: number;
  countriesCount: number;
  topCountries: Array<{ country: string; flag: string; count: number }>;
  totalWeightKg: number;
  unpaidAmount: number;
  paidAmount: number;
}

export interface WarehouseTariffSettings {
  ratePerKgUsd: number;
  usdToKzt: number;
  usdToRub: number;
  defaultCurrency: 'KZT' | 'RUB' | 'USD';
  autoCalculateCost: boolean;
}
