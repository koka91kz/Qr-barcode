export interface ParsedShippingLabel {
  recipientName: string;
  recipientPhone?: string;
  clientCode?: string;
  trackingNumber: string;
  goodsDescription: string;
  originCountry: string;
  weightKg?: number;
  quantity?: number;
  destinationCity?: string;
  logisticsProvider?: string;
}

const API_BASE = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '');

export function extractPhoneAndCodeFromRecipient(raw: string): {
  cleanName: string;
  phone: string;
  clientCode: string;
} {
  const input = (raw || '').trim();
  if (!input) return { cleanName: '', phone: '', clientCode: '' };

  let phone = '';
  const phoneMatch = input.match(
    /(?:\+?7|8|\+?86|\+?996|\+?375|\+?998)[\s-]?\(?\d{3}\)?[\s-]?\d{3}[\s-]?\d{2}[\s-]?\d{2}|\b(?:87\d{9}|77\d{9}|1[3-9]\d{9})\b/
  );
  if (phoneMatch) {
    let digits = phoneMatch[0].replace(/[^\d]/g, '');
    if (digits.length === 11 && digits.startsWith('8')) {
      digits = `7${digits.slice(1)}`;
    }
    phone = digits;
  }

  let clientCode = '';
  const codeMatch = input.match(/\b([A-Z]{2,6}\d{1,5}(?:-[A-Z0-9]+)?)\b/);
  if (codeMatch) {
    clientCode = codeMatch[1];
  }

  const cleanName = input
    .replace(/\((?:[^)]*\d{5,}[^)]*)\)/g, '')
    .replace(/(?:\+?7|8|\+?86|\+?996|\+?375|\+?998)[\s-]?\(?\d{3}\)?[\s-]?\d{3}[\s-]?\d{2}[\s-]?\d{2}|\b(?:87\d{9}|77\d{9}|1[3-9]\d{9})\b/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim();

  return {
    cleanName: cleanName || input,
    phone,
    clientCode,
  };
}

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
    // fallback below
  }

  const raw = labelText.trim();
  let recipientName = 'Получатель посылки';
  let recipientPhone = '';
  let clientCode = '';
  let trackingNumber = 'LP' + Date.now().toString().slice(-12);
  let quantity = 1;

  // Match cargo marker line like "入仓号: 汝BKS1 Marina 87073512073"
  const warehouseLineMatch = raw.match(/(?:入仓号|入库号|唛头|To|Consignee|收件人|Receiver|Получатель)[：:\s]+([^\r\n]{2,80})/i);
  if (warehouseLineMatch) {
    const parsed = extractPhoneAndCodeFromRecipient(warehouseLineMatch[1].replace(/^[汝库]\s*/, ''));
    recipientName = parsed.cleanName || warehouseLineMatch[1].trim();
    if (parsed.phone) recipientPhone = parsed.phone;
    if (parsed.clientCode) clientCode = parsed.clientCode;
  }

  if (!recipientPhone) {
    const phoneMatch = raw.match(
      /(?:\+?7|8|\+?86|\+?996|\+?375|\+?998)[\s-]?\(?\d{3}\)?[\s-]?\d{3}[\s-]?\d{2}[\s-]?\d{2}|\b(87\d{9}|77\d{9}|1[3-9]\d{9})\b/
    );
    if (phoneMatch) recipientPhone = (phoneMatch[1] || phoneMatch[0]).trim();
  }

  const qtyMatch = raw.match(/(?:【|总计[：:]|\b)(\d{1,3})\s*(?:件|шт|pcs)/i);
  if (qtyMatch) {
    quantity = Math.max(1, parseInt(qtyMatch[1], 10) || 1);
  }

  const trackMatch = raw.match(
    /\b(LP\w{10,20}|YT\d{10,18}|JT\d{10,18}|SF\d{10,18}|VR\d{10,18}|[A-Z]{2}\d{9}CN|\d{14,16})\b/i
  );
  if (trackMatch) trackingNumber = trackMatch[1];

  return {
    recipientName,
    recipientPhone,
    clientCode,
    trackingNumber,
    goodsDescription: 'Товар из Китая (Карго)',
    originCountry: 'Китай',
    quantity,
    logisticsProvider: 'Yunda / Cainiao / Карго',
  };
}

export const CHINA_SHIPPING_PRESETS: Array<{
  title: string;
  subtitle: string;
  provider: string;
  data: ParsedShippingLabel;
  sampleLabelText: string;
}> = [
  {
    title: '🇨🇳 Yunda Express Карго (BKS1 Marina · 3 шт.)',
    subtitle: 'Реальный формат Иу-склад: трек 465837303070476, тел. 87073512073',
    provider: 'Yunda Express (韵达)',
    sampleLabelText: `韵达快递 YUNDA EXPRESS
4658 3730 3070 476
浙江省金华市义乌市荷叶塘工业区268库房
入仓号: 汝BKS1 Marina 87073512073
【3件】 总计：3件`,
    data: {
      recipientName: 'Marina',
      recipientPhone: '77073512073',
      clientCode: 'BKS1',
      trackingNumber: '465837303070476',
      goodsDescription: 'Сборное карго (Иу, 3 места)',
      originCountry: 'Китай',
      quantity: 3,
      weightKg: 4.2,
      destinationCity: 'Алматы / Казахстан',
      logisticsProvider: 'Yunda Express (韵达)',
    },
  },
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
      recipientPhone: '79161234567',
      clientCode: 'MSK01',
      trackingNumber: 'LP005829183719CN',
      goodsDescription: 'Смартфон и чехол (Шэньчжэнь)',
      originCountry: 'Китай',
      quantity: 1,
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
Tel: +7 (701) 555-44-33
Waybill: YT24091827364
Description: Casual Clothes / Cotton Jackets
Weight: 1.80 kg`,
    data: {
      recipientName: 'PETROVA ELENA (Петрова Елена)',
      recipientPhone: '77015554433',
      clientCode: 'ALA22',
      trackingNumber: 'YT24091827364',
      goodsDescription: 'Одежда и текстиль (Гуанчжоу)',
      originCountry: 'Китай',
      quantity: 2,
      weightKg: 1.8,
      destinationCity: 'Алматы',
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
      recipientPhone: '79037778899',
      clientCode: 'KZN07',
      trackingNumber: 'SF1482930182',
      goodsDescription: 'Квадрокоптер DJI и аксессуары (Иу)',
      originCountry: 'Китай',
      quantity: 1,
      weightKg: 2.35,
      destinationCity: 'Казань',
      logisticsProvider: 'SF Express',
    },
  },
];
