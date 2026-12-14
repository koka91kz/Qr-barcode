export interface ParsedShippingLabel {
  recipientName: string;
  recipientPhone?: string;
  trackingNumber: string;
  goodsDescription: string;
  originCountry: string;
  weightKg?: number;
  destinationCity?: string;
  logisticsProvider?: string;
}

const API_BASE = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '');

export async function parseShippingLabelFromImage(
  imageBase64: string
): Promise<ParsedShippingLabel | null> {
  try {
    const res = await fetch(`${API_BASE}/api/parse-shipping-label`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ imageBase64 }),
    });

    if (res.ok) {
      const json = await res.json();
      if (json.success && json.data) {
        return json.data;
      }
    }
  } catch (err) {
    console.warn('Backend label parsing request failed:', err);
  }

  // Fallback client simulated detection
  return null;
}

export async function parseShippingLabelFromText(
  labelText: string
): Promise<ParsedShippingLabel> {
  try {
    const res = await fetch(`${API_BASE}/api/parse-shipping-label`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ labelText }),
    });

    if (res.ok) {
      const json = await res.json();
      if (json.success && json.data) {
        return json.data;
      }
    }
  } catch {
    // ignore
  }

  // Client-side regex for Chinese parcel labels
  const raw = labelText.trim();
  let recipientName = 'Получатель посылки';
  let recipientPhone = '';
  let trackingNumber = 'LP' + Date.now().toString().slice(-12);

  const nameMatch =
    raw.match(/(?:To|Consignee|收件人|Receiver|Получатель|Deliver to)[：:\s]+([^\r\n,;]{2,45})/i) ||
    raw.match(/Name[：:\s]+([^\r\n,;]{2,45})/i);
  if (nameMatch) recipientName = nameMatch[1].trim();

  const phoneMatch = raw.match(/(?:\+?7|8|\+?86|\+?996|\+?375|\+?998)[\s-]?\(?\d{3}\)?[\s-]?\d{3}[\s-]?\d{2}[\s-]?\d{2}/);
  if (phoneMatch) recipientPhone = phoneMatch[0].trim();

  const trackMatch = raw.match(/\b(LP\w{10,20}|YT\d{10,18}|SF\d{10,18}|VR\d{10,18}|[A-Z]{2}\d{9}CN|\d{14})\b/i);
  if (trackMatch) trackingNumber = trackMatch[1];

  return {
    recipientName,
    recipientPhone,
    trackingNumber,
    goodsDescription: 'Товар из Китая (Карго)',
    originCountry: 'Китай',
    logisticsProvider: 'Cainiao / Карго',
  };
}

// Typical Chinese shipping label presets for instant testing
export const CHINA_SHIPPING_PRESETS: Array<{
  title: string;
  subtitle: string;
  provider: string;
  data: ParsedShippingLabel;
  sampleLabelText: string;
}> = [
  {
    title: '🇨🇳 Cainiao / AliExpress (Иванов И.И.)',
    subtitle: 'Посылка: Смартфон + чехол, трек LP005829183719CN',
    provider: 'Cainiao Global',
    sampleLabelText: `CAINIAO GLOBAL EXPRESS
From: Shenzhen, Guangdong, China
To: IVANOV IVAN PETROVICH
Phone: +7 (916) 123-45-67
City: Moscow, Russian Federation
Tracking: LP005829183719CN
Content: Smartphone & Protection Case
Weight: 0.45 kg`,
    data: {
      recipientName: 'IVANOV IVAN (Иванов Иван)',
      recipientPhone: '+7 (916) 123-45-67',
      trackingNumber: 'LP005829183719CN',
      goodsDescription: 'Смартфон и чехол (Шэньчжэнь)',
      originCountry: 'Китай',
      weightKg: 0.45,
      destinationCity: 'Москва',
      logisticsProvider: 'Cainiao Logistics',
    },
  },
  {
    title: '🇨🇳 YunExpress Карго (Петрова Е.С.)',
    subtitle: 'Посылка: Текстиль / Одежда, трек YT24091827364',
    provider: 'YunExpress',
    sampleLabelText: `YUNEXPRESS AIR CARGO
Consignee: PETROVA ELENA SERGEEVNA
Tel: +7 (925) 555-44-33
Address: Lenina str 14, St. Petersburg
Waybill: YT24091827364
Description: Casual Clothes / Cotton Jackets
Weight: 1.80 kg`,
    data: {
      recipientName: 'PETROVA ELENA (Петрова Елена)',
      recipientPhone: '+7 (925) 555-44-33',
      trackingNumber: 'YT24091827364',
      goodsDescription: 'Одежда и текстиль (Гуанчжоу)',
      originCountry: 'Китай',
      weightKg: 1.8,
      destinationCity: 'Санкт-Петербург',
      logisticsProvider: 'YunExpress',
    },
  },
  {
    title: '🇨🇳 SF Express Карго (Смирнов А.В.)',
    subtitle: 'Посылка: Дрон DJI + запчасти, трек SF1482930182',
    provider: 'SF International',
    sampleLabelText: `SF INTERNATIONAL CARGO
收件人 (Consignee): SMIRNOV ALEKSEY
Phone: +7 (903) 777-88-99
Tracking No: SF1482930182
Commodity: DJI Drone Quadcopter Accessories
Origin: Yiwu, Zhejiang, China
Weight: 2.35 kg`,
    data: {
      recipientName: 'SMIRNOV ALEKSEY (Смирнов Алексей)',
      recipientPhone: '+7 (903) 777-88-99',
      trackingNumber: 'SF1482930182',
      goodsDescription: 'Квадрокоптер DJI и аксессуары (Иу)',
      originCountry: 'Китай',
      weightKg: 2.35,
      destinationCity: 'Казань',
      logisticsProvider: 'SF Express',
    },
  },
  {
    title: '🇨🇳 China Post EMS (Кока Деньги)',
    subtitle: 'Посылка: Электроника и часы, трек EE019283746CN',
    provider: 'China Post EMS',
    sampleLabelText: `CHINA POST EMS AIR MAIL
To: KOKA MONEY
Tel: +7 (999) 000-11-22
Tracking: EE019283746CN
Item: Smart Watch & Bluetooth Audio
Weight: 0.65 kg`,
    data: {
      recipientName: 'KOKA MONEY',
      recipientPhone: '+7 (999) 000-11-22',
      trackingNumber: 'EE019283746CN',
      goodsDescription: 'Умные часы и аудиоэлектроника',
      originCountry: 'Китай',
      weightKg: 0.65,
      destinationCity: 'Москва',
      logisticsProvider: 'China Post EMS',
    },
  },
];
