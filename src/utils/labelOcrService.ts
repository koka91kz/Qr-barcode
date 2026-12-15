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

const API_BASE = ((import.meta as any).env?.VITE_API_BASE_URL || '').replace(/\/$/, '');

export function normalizePhoneDigits(rawPhone: string): string {
  let digits = (rawPhone || '').replace(/[^\d]/g, '');
  if (digits.length === 11 && digits.startsWith('8')) {
    digits = `7${digits.slice(1)}`;
  } else if (digits.length === 10 && (digits.startsWith('7') || digits.startsWith('9'))) {
    digits = `7${digits}`;
  }
  return digits;
}

function joinSplitOcrWords(fragment: string): string {
  // Join single OCR split inside a Latin/Cyrillic name right before a phone, e.g. "Mar ina" -> "Marina"
  return fragment
    .replace(/\b([A-ZА-ЯЁ][a-zа-яё]{1,5})\s+([a-zа-яё]{2,7})\b/g, (full, left: string, right: string) => {
      // Avoid joining real prepositions/words like "To me", "No id"
      if (['to', 'for', 'by', 'at', 'in', 'on', 'of', 'from'].includes(left.toLowerCase())) {
        return full;
      }
      return `${left}${right}`;
    })
    .replace(/\s{2,}/g, ' ')
    .trim();
}

export function extractPhoneAndCodeFromRecipient(raw: string): {
  cleanName: string;
  phone: string;
  clientCode: string;
} {
  const input = (raw || '').trim();
  if (!input) return { cleanName: '', phone: '', clientCode: '' };

  let phone = '';
  const phoneMatch =
    input.match(/(?:\+?7|8)[\s-]?\(?[79]\d{2}\)?[\s-]?\d{3}[\s-]?\d{2}[\s-]?\d{2}/) ||
    input.match(/\b(?:87\d{9}|77\d{9}|89\d{9}|79\d{9})\b/) ||
    input.match(/(?:\+?86|\+?996|\+?375|\+?998)[\s-]?\(?\d{2,3}\)?[\s-]?\d{3}[\s-]?\d{2,4}/);

  if (phoneMatch) {
    phone = normalizePhoneDigits(phoneMatch[0]);
  }

  let clientCode = '';
  const codeMatch = input.match(/(?:^|[^A-Z])([A-Z]{2,6}\d{1,5}(?:-[A-Z0-9]+)?)(?:\b|$)/);
  if (codeMatch && !/^(LP|YT|JT|SF|VR|SY|AS|CN|RU|KZ)\d/.test(codeMatch[1])) {
    clientCode = codeMatch[1].toUpperCase();
  }

  let beforePhone = phoneMatch
    ? input.slice(0, phoneMatch.index).trim()
    : input;

  beforePhone = joinSplitOcrWords(beforePhone);

  let cleanName = '';
  if (clientCode) {
    const idx = beforePhone.toUpperCase().lastIndexOf(clientCode);
    if (idx >= 0) {
      cleanName = beforePhone.slice(idx + clientCode.length).trim();
    }
  }

  if (!cleanName) {
    cleanName = beforePhone
      .replace(/\((?:[^)]*\d{5,}[^)]*)\)/g, '')
      .replace(/^[汝库收件人:\s-]+/, '')
      .replace(/^[^A-Za-zА-Яа-яЁё]+/, '')
      .trim();

    // If OCR left prefix garbage tokens on the same line (e.g. "JX 4 #89 2 26004 Hen"), keep trailing 1-2 name words
    const trailingName = cleanName.match(
      /([A-ZА-ЯЁ][A-Za-zА-Яа-яЁё-]{1,25}(?:\s+[A-ZА-ЯЁ][A-Za-zА-Яа-яЁё-]{1,25})?)$/
    );
    if (trailingName) {
      cleanName = trailingName[1].trim();
    }
  }

  return {
    cleanName: cleanName || '',
    phone,
    clientCode,
  };
}

/**
 * Pure client-side regex + heuristic shipping label parser.
 * Tuned for Yunda / Cainiao / ZTO / STO Chinese cargo stickers & offline Tesseract OCR.
 */
export function parseShippingLabelTextLocally(
  labelText: string,
  fallbackBarcode?: string
): ParsedShippingLabel {
  const raw = (labelText || '').trim();
  let recipientName = '';
  let recipientPhone = '';
  let clientCode = '';
  let trackingNumber = (fallbackBarcode || '').trim();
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

  // 2. Prioritize real client phone numbers (KZ 87.../77..., RU 89.../79..., +7...)
  // Avoid picking Yunda's masked privacy forwarding number ("隐私号码 19590849287转1166")!
  const lines = raw.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  let matchedPhoneLine = '';

  const priorityPhoneRegex =
    /(?:\+?7|8)[\s-]?\(?[79]\d{2}\)?[\s-]?\d{3}[\s-]?\d{2}[\s-]?\d{2}|\b(?:87\d{9}|77\d{9}|89\d{9}|79\d{9})\b/;

  for (const line of lines) {
    const m = line.match(priorityPhoneRegex);
    if (m) {
      recipientPhone = normalizePhoneDigits(m[0]);
      matchedPhoneLine = line;
      break;
    }
  }

  // Also check compact digits inside lines in case OCR inserted a single space inside phone (e.g. "8707 3512073")
  if (!recipientPhone) {
    for (const line of lines) {
      const noSpaceDigits = line.replace(/(\d)\s+(?=\d)/g, '$1');
      const m = noSpaceDigits.match(/\b(87\d{9}|77\d{9}|89\d{9}|79\d{9})\b/);
      if (m) {
        recipientPhone = normalizePhoneDigits(m[1]);
        matchedPhoneLine = line;
        break;
      }
    }
  }

  // 3. Extract cargo code & recipient name from the phone line first (handles "aH4BKS1 Marina 87073512073")
  if (matchedPhoneLine) {
    const normalizedLine = joinSplitOcrWords(
      matchedPhoneLine.replace(/(\d)\s+(?=\d)/g, '$1')
    );
    const phoneTokenMatch = normalizedLine.match(
      /(?:\+?7|8)[\s-]?\(?[79]\d{2}\)?[\s-]?\d{3}[\s-]?\d{2}[\s-]?\d{2}|\b(?:87\d{9}|77\d{9}|89\d{9}|79\d{9})\b/
    );
    const beforePhone = phoneTokenMatch && phoneTokenMatch.index !== undefined
      ? normalizedLine.slice(0, phoneTokenMatch.index).trim()
      : normalizedLine;

    // Pattern A: "...BKS1 Marina" (even with noisy prefix like "aH4BKS1" or "汝BKS1")
    const codeAndNameMatch = beforePhone.match(
      /(?:^|[^A-Z])([A-Z]{2,5}\d{1,4})\s+([A-ZА-ЯЁ][A-Za-zА-Яа-яЁё-]{1,25}(?:\s+[A-ZА-ЯЁ][A-Za-zА-Яа-яЁё-]{1,25})?)\s*$/
    );
    if (codeAndNameMatch) {
      const candCode = codeAndNameMatch[1].toUpperCase();
      if (!/^(LP|YT|JT|SF|VR|SY|AS|CN|RU|KZ)\d/.test(candCode)) {
        clientCode = candCode;
      }
      recipientName = codeAndNameMatch[2].trim();
    } else {
      // Pattern B: "...Marina" without cargo code detected
      const nameOnlyMatch = beforePhone.match(
        /([A-ZА-ЯЁ][A-Za-zА-Яа-яЁё-]{1,25}(?:\s+[A-ZА-ЯЁ][A-Za-zА-Яа-яЁё-]{1,25})?)\s*$/
      );
      if (nameOnlyMatch) {
        recipientName = nameOnlyMatch[1].trim();
      }
      const fallbackCode = beforePhone.match(/(?:^|[^A-Z])([A-Z]{2,5}\d{1,4})(?:\b|$)/);
      if (fallbackCode && !/^(LP|YT|JT|SF|VR|SY|AS|CN|RU|KZ)\d/.test(fallbackCode[1])) {
        clientCode = fallbackCode[1].toUpperCase();
      }
    }
  }

  // 4. Explicit label markers ("入仓号:", "收件人:", "To:", "Consignee:") across same or next line
  if (!recipientName) {
    const warehouseLineMatch = raw.match(
      /(?:入仓号|入库号|唛头|To|Consignee|收件人|收货人|Receiver|Получатель)[：:\s]*\r?\n?\s*([^\r\n]{2,100})/i
    );
    if (warehouseLineMatch) {
      const parsedLine = extractPhoneAndCodeFromRecipient(
        warehouseLineMatch[1].replace(/^[汝库]\s*/, '')
      );
      if (parsedLine.cleanName) recipientName = parsedLine.cleanName;
      if (!recipientPhone && parsedLine.phone) recipientPhone = parsedLine.phone;
      if (!clientCode && parsedLine.clientCode) clientCode = parsedLine.clientCode;
    }
  }

  // 5. Fallback non-privacy phone (only if still missing; skip 195.../privacy lines with 转)
  if (!recipientPhone) {
    for (const line of lines) {
      if (/(?:隐私|转\s*\d{3,5})/.test(line)) continue;
      const m = line.match(/(?:\+?86|\+?996|\+?375|\+?998)[\s-]?\(?\d{2,3}\)?[\s-]?\d{3}[\s-]?\d{2,4}/);
      if (m) {
        recipientPhone = normalizePhoneDigits(m[0]);
        break;
      }
    }
  }

  // 6. Cargo client code scan across full text if still missing
  if (!clientCode) {
    const codeCandidates = raw.match(/(?:^|[^A-Z])([A-Z]{2,5}\d{1,4})(?:\b|$)/g) || [];
    for (const candidate of codeCandidates) {
      const m = candidate.match(/([A-Z]{2,5}\d{1,4})/);
      if (!m) continue;
      const upper = m[1].toUpperCase();
      // Exclude courier prefixes & Yunda sorting codes like J767 / A2610
      if (!/^(LP|YT|JT|SF|VR|SY|AS|CN|RU|KZ|J\d|A\d)/.test(upper)) {
        clientCode = upper;
        break;
      }
    }
  }

  // 7. Quantity (e.g. 【3件】, 总计：3件, 3 шт, 3 pcs)
  const qtyMatch = raw.match(/(?:【|总计[：:\s]*|\b)(\d{1,3})\s*(?:件|шт|pcs|мест)/i);
  if (qtyMatch) {
    quantity = Math.max(1, parseInt(qtyMatch[1], 10) || 1);
  }

  // 8. Weight (kg / кг / g / г)
  const kgMatch = raw.match(/(\d+(?:[.,]\d+)?)\s*(?:kg|кг)\b/i);
  if (kgMatch) {
    const w = parseFloat(kgMatch[1].replace(',', '.'));
    if (!Number.isNaN(w) && w > 0 && w < 1000) weightKg = w;
  } else {
    const gMatch = raw.match(/\b(\d{2,4})\s*(?:g|гр|г)\b/i);
    if (gMatch) {
      const g = parseFloat(gMatch[1]);
      if (!Number.isNaN(g) && g >= 50 && g <= 50000) {
        weightKg = Math.round((g / 1000) * 100) / 100;
      }
    }
  }

  const detectedCountry = detectCountryFromBarcodeAndText(trackingNumber || '', raw);

  return {
    recipientName,
    recipientPhone,
    clientCode,
    trackingNumber: trackingNumber || '',
    goodsDescription:
      detectedCountry.code === 'CN'
        ? 'Карго из Китая'
        : detectedCountry.code === 'UNKNOWN'
        ? ''
        : `Посылка (${detectedCountry.name})`,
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
 * Resizes an image to max 1400px (faster backend API upload) and produces
 * gentle integral-image locally normalized full & bottom-recipient crops for Tesseract OCR.
 */
async function prepareImageForOcr(imageBase64: string): Promise<{
  compactUploadBase64: string;
  fullNormalizedPng: string;
  recipientZonePng: string;
}> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const maxWidth = 1500;
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));

        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) {
          resolve({
            compactUploadBase64: imageBase64,
            fullNormalizedPng: imageBase64,
            recipientZonePng: imageBase64,
          });
          return;
        }

        ctx.drawImage(img, 0, 0, w, h);
        const compactUploadBase64 = canvas.toDataURL('image/jpeg', 0.85);

        const imgData = ctx.getImageData(0, 0, w, h);
        const data = imgData.data;
        const gray = new Uint8Array(w * h);
        for (let p = 0, idx = 0; p < data.length; p += 4, idx++) {
          gray[idx] = Math.round(0.299 * data[p] + 0.587 * data[p + 1] + 0.114 * data[p + 2]);
        }

        // O(W*H) integral image for shadow-free gentle illumination normalization
        const W1 = w + 1;
        const integ = new Float64Array(W1 * (h + 1));
        for (let y = 0; y < h; y++) {
          let rowSum = 0;
          const off = y * w;
          const ioff = (y + 1) * W1;
          const poff = y * W1;
          for (let x = 0; x < w; x++) {
            rowSum += gray[off + x];
            integ[ioff + x + 1] = integ[poff + x + 1] + rowSum;
          }
        }

        const r = Math.max(18, Math.round(w * 0.019));
        for (let y = 0; y < h; y++) {
          const y0 = Math.max(0, y - r);
          const y1 = Math.min(h - 1, y + r);
          for (let x = 0; x < w; x++) {
            const x0 = Math.max(0, x - r);
            const x1 = Math.min(w - 1, x + r);
            const cnt = (x1 - x0 + 1) * (y1 - y0 + 1);
            const s =
              integ[(y1 + 1) * W1 + (x1 + 1)] -
              integ[y0 * W1 + (x1 + 1)] -
              integ[(y1 + 1) * W1 + x0] +
              integ[y0 * W1 + x0];
            const mean = Math.max(20, s / cnt);
            const norm = (gray[y * w + x] / mean) * 225;
            const val = Math.max(0, Math.min(255, Math.round((norm - 105) * 1.45 + 100)));
            const p = (y * w + x) * 4;
            data[p] = val;
            data[p + 1] = val;
            data[p + 2] = val;
            data[p + 3] = 255;
          }
        }

        ctx.putImageData(imgData, 0, 0);
        const fullNormalizedPng = canvas.toDataURL('image/png');

        // Lower-middle recipient zone (skips horizontal barcode wall above it)
        const rx = Math.round(w * 0.08);
        const ry = Math.round(h * 0.48);
        const rw = Math.max(1, Math.round(w * 0.84));
        const rh = Math.max(1, Math.round(h * 0.46));
        const roiCanvas = document.createElement('canvas');
        roiCanvas.width = rw;
        roiCanvas.height = rh;
        const roiCtx = roiCanvas.getContext('2d');
        if (roiCtx) {
          roiCtx.drawImage(canvas, rx, ry, rw, rh, 0, 0, rw, rh);
        }
        const recipientZonePng = roiCanvas.toDataURL('image/png');

        resolve({
          compactUploadBase64,
          fullNormalizedPng,
          recipientZonePng,
        });
      } catch {
        resolve({
          compactUploadBase64: imageBase64,
          fullNormalizedPng: imageBase64,
          recipientZonePng: imageBase64,
        });
      }
    };
    img.onerror = () => {
      resolve({
        compactUploadBase64: imageBase64,
        fullNormalizedPng: imageBase64,
        recipientZonePng: imageBase64,
      });
    };
    img.src = imageBase64;
  });
}

/**
 * Offline browser OCR using Tesseract.js with adaptive shadow normalization & dual-pass scanning.
 */
async function runOfflineTesseractOcr(
  fullNormalizedPng: string,
  recipientZonePng: string,
  fallbackBarcode?: string
): Promise<ParsedShippingLabel | null> {
  try {
    const { createWorker, PSM } = await import('tesseract.js');
    const worker = await createWorker('eng', 1, {
      logger: () => {},
    });

    try {
      await worker.setParameters({ tessedit_pageseg_mode: PSM.SPARSE_TEXT });
      const resFull = await worker.recognize(fullNormalizedPng);

      await worker.setParameters({ tessedit_pageseg_mode: PSM.AUTO });
      const resZone = await worker.recognize(recipientZonePng);

      // Put recipientZone lines first so client line matches take precedence cleanly
      const combinedText = [resZone?.data?.text || '', resFull?.data?.text || '']
        .filter((t) => t.trim().length > 0)
        .join('\n');

      if (combinedText.trim().length > 2) {
        return parseShippingLabelTextLocally(combinedText, fallbackBarcode);
      }
      return null;
    } finally {
      await worker.terminate();
    }
  } catch (err) {
    console.warn('Offline Tesseract OCR unavailable:', err);
    return null;
  }
}

export async function parseShippingLabelFromImage(
  imageBase64: string,
  fallbackBarcode?: string
): Promise<ParsedShippingLabel | null> {
  const prepared =
    typeof document !== 'undefined'
      ? await prepareImageForOcr(imageBase64)
      : {
          compactUploadBase64: imageBase64,
          fullNormalizedPng: imageBase64,
          recipientZonePng: imageBase64,
        };

  // 1. Online: Gemini Vision API via backend (with compact <=1500px JPEG so upload never times out)
  if (typeof navigator === 'undefined' || navigator.onLine) {
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 7500);
      const res = await fetch(`${API_BASE}/api/parse-shipping-label`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64: prepared.compactUploadBase64,
          fallbackBarcode,
        }),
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

  // 2. Offline / API fallback: adaptive local Tesseract OCR + regex label parser
  return runOfflineTesseractOcr(
    prepared.fullNormalizedPng,
    prepared.recipientZonePng,
    fallbackBarcode
  );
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
