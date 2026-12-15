import { detectCountryFromBarcodeAndText } from './barcodeCountryDetector';

export interface ParsedShippingLabel {
  recipientName: string;
  recipientPhone?: string;
  clientCode?: string;
  trackingNumber: string;
  goodsDescription: string;
  originCountry: string;
  originCountryCode?: string;
  originFlag?: string;
  weightKg?: number;
  quantity?: number;
  destinationCity?: string;
  logisticsProvider?: string;
  rawOcrText?: string;
}

const API_BASE = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '');

export function normalizePhoneDigits(rawPhone: string): string {
  let digits = (rawPhone || '').replace(/[^\d]/g, '');
  if (digits.length === 11 && digits.startsWith('8')) {
    digits = `7${digits.slice(1)}`;
  } else if (digits.length === 10 && (digits.startsWith('7') || digits.startsWith('9'))) {
    digits = `7${digits}`;
  }
  return digits;
}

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
    phone = normalizePhoneDigits(phoneMatch[0]);
  }

  let clientCode = '';
  const codeMatch = input.match(/\b([A-Z]{2,6}\d{1,5}(?:-[A-Z0-9]+)?)\b/i);
  if (codeMatch) {
    clientCode = codeMatch[1].toUpperCase();
  }

  const cleanName = input
    .replace(/\((?:[^)]*\d{5,}[^)]*)\)/g, '')
    .replace(
      /(?:\+?7|8|\+?86|\+?996|\+?375|\+?998)[\s-]?\(?\d{3}\)?[\s-]?\d{3}[\s-]?\d{2}[\s-]?\d{2}|\b(?:87\d{9}|77\d{9}|1[3-9]\d{9})\b/g,
      ''
    )
    .replace(clientCode ? new RegExp(`\\b${clientCode}\\b`, 'gi') : /$^/, '')
    .replace(/^[汝库收件人:\s-]+/, '')
    .replace(/\s{2,}/g, ' ')
    .trim();

  return {
    cleanName: cleanName || '',
    phone,
    clientCode,
  };
}

/**
 * Pure client-side regex + heuristic shipping label parser.
 * Used both on offline Tesseract OCR text and when user pastes label text manually.
 */
export function parseShippingLabelTextLocally(
  labelText: string,
  fallbackBarcode?: string
): ParsedShippingLabel {
  const raw = (labelText || '').trim();
  let recipientName = '';
  let recipientPhone = '';
  let clientCode = '';
  let trackingNumber = fallbackBarcode || '';
  let quantity = 1;
  let weightKg: number | undefined;

  // 1. Tracking number
  const compactDigitsText = raw.replace(/(\d)\s+(?=\d)/g, '$1');
  if (!trackingNumber) {
    const trackMatch = compactDigitsText.match(
      /\b(LP\w{10,20}|YT\d{10,18}|JT\d{10,18}|SF\d{10,18}|VR\d{10,18}|[A-Z]{2}\d{9}CN|46\d{12,14}|\d{14,16})\b/i
    );
    if (trackMatch) {
      trackingNumber = trackMatch[1].toUpperCase();
    }
  }

  // 2. Cargo marker line (e.g. "入仓号: 汝BKS1 Marina 87073512073" / "收件人" / "To:" / "Consignee:")
  const warehouseLineMatch = raw.match(
    /(?:入仓号|入库号|唛头|To|Consignee|收件人|收货人|Receiver|Получатель)[：:\s]+([^\r\n]{2,100})/i
  );
  if (warehouseLineMatch) {
    const parsedLine = extractPhoneAndCodeFromRecipient(
      warehouseLineMatch[1].replace(/^[汝库]\s*/, '')
    );
    recipientName = parsedLine.cleanName;
    if (parsedLine.phone) recipientPhone = parsedLine.phone;
    if (parsedLine.clientCode) clientCode = parsedLine.clientCode;
  }

  // 3. Scan full text for phone if still missing
  if (!recipientPhone) {
    const phoneMatch = raw.match(
      /(?:\+?7|8|\+?86|\+?996|\+?375|\+?998)[\s-]?\(?\d{3}\)?[\s-]?\d{3}[\s-]?\d{2}[\s-]?\d{2}|\b(87\d{9}|77\d{9}|1[3-9]\d{9})\b/
    );
    if (phoneMatch) {
      recipientPhone = normalizePhoneDigits(phoneMatch[1] || phoneMatch[0]);
    }
  }

  // 4. Scan full text for cargo client code if still missing (2-6 letters + 1-4 digits, excluding known track prefixes)
  if (!clientCode) {
    const codeCandidates = raw.match(/\b([A-Z]{2,5}\d{1,4})\b/gi) || [];
    for (const candidate of codeCandidates) {
      const upper = candidate.toUpperCase();
      if (!/^(LP|YT|JT|SF|VR|SY|AS|CN|RU|KZ)\d/.test(upper)) {
        clientCode = upper;
        break;
      }
    }
  }

  // 5. Fallback recipient name detection near phone or client code line
  if (!recipientName && (recipientPhone || clientCode)) {
    const lines = raw.split(/\r?\n/);
    for (const line of lines) {
      if (
        (recipientPhone && line.replace(/[^\d]/g, '').includes(recipientPhone.slice(-7))) ||
        (clientCode && line.toUpperCase().includes(clientCode))
      ) {
        const extracted = extractPhoneAndCodeFromRecipient(line);
        if (extracted.cleanName && extracted.cleanName.length >= 2) {
          recipientName = extracted.cleanName;
          break;
        }
      }
    }
  }

  // 6. Quantity (e.g. 【3件】, 总计：3件, 3 шт, 3 pcs)
  const qtyMatch = raw.match(/(?:【|总计[：:\s]*|\b)(\d{1,3})\s*(?:件|шт|pcs|мест)/i);
  if (qtyMatch) {
    quantity = Math.max(1, parseInt(qtyMatch[1], 10) || 1);
  }

  // 7. Weight
  const weightMatch = raw.match(/(\d+(?:[.,]\d+)?)\s*(?:kg|кг)\b/i);
  if (weightMatch) {
    const w = parseFloat(weightMatch[1].replace(',', '.'));
    if (!Number.isNaN(w) && w > 0) weightKg = w;
  }

  const detectedCountry = detectCountryFromBarcodeAndText(trackingNumber || '', raw);

  return {
    recipientName,
    recipientPhone,
    clientCode,
    trackingNumber: trackingNumber || '',
    goodsDescription:
      detectedCountry.code === 'CN' ? 'Карго из Китая' : detectedCountry.code === 'UNKNOWN' ? '' : `Посылка (${detectedCountry.name})`,
    originCountry: detectedCountry.code === 'UNKNOWN' ? '' : detectedCountry.name,
    originCountryCode: detectedCountry.code,
    originFlag: detectedCountry.flag,
    weightKg,
    quantity,
    logisticsProvider: detectedCountry.source,
    rawOcrText: raw,
  };
}

/**
 * Offline browser OCR using Tesseract.js when offline or backend AI is unreachable.
 */
async function runOfflineTesseractOcr(
  imageBase64: string,
  fallbackBarcode?: string
): Promise<ParsedShippingLabel | null> {
  const tryWithLangs = async (langs: string[]): Promise<ParsedShippingLabel | null> => {
    const { createWorker } = await import('tesseract.js');
    const worker = await createWorker(langs, 1, {
      logger: () => {},
    });
    try {
      const {
        data: { text },
      } = await worker.recognize(imageBase64);
      if (text && text.trim().length > 2) {
        return parseShippingLabelTextLocally(text, fallbackBarcode);
      }
      return null;
    } finally {
      await worker.terminate();
    }
  };

  try {
    return await tryWithLangs(['eng', 'rus']);
  } catch {
    try {
      return await tryWithLangs(['eng']);
    } catch (err) {
      console.warn('Offline Tesseract OCR unavailable:', err);
      return null;
    }
  }
}

export async function parseShippingLabelFromImage(
  imageBase64: string,
  fallbackBarcode?: string
): Promise<ParsedShippingLabel | null> {
  // 1. Online: Gemini Vision API via backend
  if (typeof navigator === 'undefined' || navigator.onLine) {
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 7500);
      const res = await fetch(`${API_BASE}/api/parse-shipping-label`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ imageBase64, fallbackBarcode }),
        signal: controller.signal,
      });
      clearTimeout(timeoutId);

      if (res.ok) {
        const json = await res.json();
        if (json.success && json.usedVision && json.data) {
          const data = json.data as ParsedShippingLabel;
          const country = detectCountryFromBarcodeAndText(
            data.trackingNumber || fallbackBarcode || '',
            `${data.originCountry || ''} ${data.logisticsProvider || ''} ${data.recipientName || ''}`
          );
          return {
            ...data,
            recipientPhone: data.recipientPhone ? normalizePhoneDigits(data.recipientPhone) : '',
            originCountry: country.code !== 'UNKNOWN' ? country.name : data.originCountry || '',
            originCountryCode: country.code,
            originFlag: country.flag,
          };
        }
      }
    } catch (err) {
      console.warn('Online Gemini label OCR failed, falling back to offline OCR:', err);
    }
  }

  // 2. Offline / API fallback: local Tesseract OCR + regex label parser
  return runOfflineTesseractOcr(imageBase64, fallbackBarcode);
}

export async function parseShippingLabelFromText(
  labelText: string,
  fallbackBarcode?: string
): Promise<ParsedShippingLabel> {
  if (typeof navigator === 'undefined' || navigator.onLine) {
    try {
      const res = await fetch(`${API_BASE}/api/parse-shipping-label`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ labelText, fallbackBarcode }),
      });

      if (res.ok) {
        const json = await res.json();
        if (json.success && json.data) {
          const data = json.data as ParsedShippingLabel;
          return {
            ...data,
            recipientPhone: data.recipientPhone ? normalizePhoneDigits(data.recipientPhone) : '',
          };
        }
      }
    } catch {
      // fall through to local parser
    }
  }

  return parseShippingLabelTextLocally(labelText, fallbackBarcode);
}
