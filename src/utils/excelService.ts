import * as XLSX from 'xlsx';
import { CurrencyCode, InventoryItem, ItemStatus, PaymentStatus } from '../types/inventory';

export const STATUS_LABELS: Record<ItemStatus, string> = {
  inbound: 'Приход (Поступил)',
  in_stock: 'На складе',
  dispatched: 'Выход (Отгружен)',
  delivered: 'Отдал (Вручен клиенту)',
};

export const PAYMENT_LABELS: Record<PaymentStatus, string> = {
  unpaid: 'Не оплачено (Долг)',
  partial: 'Частично оплачено',
  paid: 'Оплачено',
};

export interface SaveLocationResult {
  success: boolean;
  method: 'folder_picker' | 'browser_download' | 'share_sheet';
  fileName: string;
  locationDescription: string;
}

export function detectDeviceDownloadFolder(): {
  device: string;
  folderPath: string;
  hint: string;
} {
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  if (/iPhone|iPad|iPod/i.test(ua)) {
    return {
      device: 'iPhone / iPad',
      folderPath: 'Приложение «Файлы» → Загрузки',
      hint: 'Откройте на iPhone синюю иконку «Файлы» (Files) → вкладка «Обзор» → папка «Загрузки».',
    };
  }
  return {
    device: 'Телефон (Android / Смартфон)',
    folderPath: 'Мои файлы → Загрузки (Download)',
    hint: 'Откройте приложение «Мои файлы» или «Файлы» на телефоне → папка «Загрузки» (Download).',
  };
}

function formatItemRows(items: InventoryItem[]) {
  return items.map((item, index) => ({
    '№': index + 1,
    'Штрих-код / Трек-номер': item.barcode,
    'Карго-код': item.clientCode || '',
    'Наименование товара': item.name,
    'Страна происхождения': `${item.flag} ${item.country}`,
    'Текущий статус': STATUS_LABELS[item.status] || item.status,
    'Количество (шт)': item.quantity,
    'Вес (кг)': item.weightKg ? Number(item.weightKg) : '',
    'Стоимость': item.price ? Number(item.price) : '',
    'Валюта': item.currency,
    'Оплата': PAYMENT_LABELS[item.paymentStatus || 'unpaid'],
    'Оплачено': item.paidAmount ? Number(item.paidAmount) : 0,
    'Дата прихода': item.inboundDate ? new Date(item.inboundDate).toLocaleString('ru-RU') : '',
    'Дата выдачи (отдал)': item.outboundDate ? new Date(item.outboundDate).toLocaleString('ru-RU') : '',
    'Кому отдал (Получатель)': item.recipient || '',
    'Телефон (WhatsApp)': item.phone || '',
    'Место на складе': item.warehouseLocation || '',
    'Примечание / Заметки': item.notes || '',
  }));
}

export function buildExcelWorkbook(items: InventoryItem[]): XLSX.WorkBook {
  const workbook = XLSX.utils.book_new();

  // 1. Sheet 1: Все товары
  const allSheet = XLSX.utils.json_to_sheet(formatItemRows(items));
  setSheetColumnWidths(allSheet);
  XLSX.utils.book_append_sheet(workbook, allSheet, 'Все Товары');

  // 2. Sheet 2: Приход
  const inboundItems = items.filter((i) => i.status === 'inbound');
  if (inboundItems.length > 0) {
    const inboundSheet = XLSX.utils.json_to_sheet(formatItemRows(inboundItems));
    setSheetColumnWidths(inboundSheet);
    XLSX.utils.book_append_sheet(workbook, inboundSheet, 'Приход (Новые)');
  }

  // 3. Sheet 3: На Складе
  const stockItems = items.filter((i) => i.status === 'in_stock');
  if (stockItems.length > 0) {
    const stockSheet = XLSX.utils.json_to_sheet(formatItemRows(stockItems));
    setSheetColumnWidths(stockSheet);
    XLSX.utils.book_append_sheet(workbook, stockSheet, 'На Складе (Остатки)');
  }

  // 4. Sheet 4: Выход и Отдал
  const deliveredItems = items.filter((i) => i.status === 'delivered' || i.status === 'dispatched');
  if (deliveredItems.length > 0) {
    const deliveredSheet = XLSX.utils.json_to_sheet(formatItemRows(deliveredItems));
    setSheetColumnWidths(deliveredSheet);
    XLSX.utils.book_append_sheet(workbook, deliveredSheet, 'Выход и Отдал');
  }

  return workbook;
}

export function createExcelBlob(items: InventoryItem[]): Blob {
  const workbook = buildExcelWorkbook(items);
  const wbout = XLSX.write(workbook, { bookType: 'xlsx', type: 'array', cellStyles: true });
  return new Blob([wbout], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet;charset=utf-8',
  });
}

function escapeCsvCell(value: unknown): string {
  const str = String(value ?? '').replace(/\r?\n/g, ' ');
  if (str.includes(';') || str.includes('"') || str.includes(',')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Creates a CSV Blob with UTF-8 BOM (\uFEFF) so Excel on iPhone, Android, Windows & Mac
 * renders Russian Cyrillic and Chinese characters cleanly without encoding garbling.
 */
export function createCsvBomBlob(items: InventoryItem[]): Blob {
  const rows = formatItemRows(items);
  const headers =
    rows.length > 0
      ? Object.keys(rows[0])
      : [
          '№',
          'Штрих-код / Трек-номер',
          'Карго-код',
          'Наименование товара',
          'Страна происхождения',
          'Текущий статус',
          'Количество (шт)',
          'Вес (кг)',
          'Стоимость',
          'Валюта',
          'Оплата',
          'Кому отдал (Получатель)',
          'Телефон (WhatsApp)',
        ];

  const lines: string[] = [headers.map(escapeCsvCell).join(';')];
  for (const row of rows) {
    lines.push(
      headers.map((key) => escapeCsvCell((row as Record<string, unknown>)[key])).join(';')
    );
  }

  const csvContent = '\uFEFF' + lines.join('\r\n');
  return new Blob([csvContent], { type: 'text/csv;charset=utf-8' });
}

export async function exportInventoryToCsvBom(
  items: InventoryItem[],
  customFileName?: string,
  preferShareSheet: boolean = false
): Promise<SaveLocationResult> {
  const dateStr = new Date().toISOString().slice(0, 10);
  const cleanName = customFileName?.trim()
    ? customFileName.trim().endsWith('.csv')
      ? customFileName.trim()
      : `${customFileName.trim().replace(/\.xlsx$/i, '')}.csv`
    : `Sklad_Kody_${dateStr}.csv`;

  const blob = createCsvBomBlob(items);
  const deviceInfo = detectDeviceDownloadFolder();

  if (preferShareSheet && canShareFilesInBrowser()) {
    try {
      const file = new File([blob], cleanName, { type: 'text/csv;charset=utf-8' });
      if (!navigator.canShare || navigator.canShare({ files: [file] })) {
        await navigator.share({
          title: 'Реестр кодов КаргоСклад (CSV UTF-8)',
          text: `Список отсканированных кодов (${items.length} поз.)`,
          files: [file],
        });
        return {
          success: true,
          method: 'share_sheet',
          fileName: cleanName,
          locationDescription: `Файл "${cleanName}" передан через системное меню «Поделиться».`,
        };
      }
    } catch (err: any) {
      if (err?.name === 'AbortError') {
        return {
          success: false,
          method: 'share_sheet',
          fileName: cleanName,
          locationDescription: 'Отправка отменена.',
        };
      }
    }
  }

  if (typeof window !== 'undefined' && 'showSaveFilePicker' in window) {
    try {
      const handle = await (window as any).showSaveFilePicker({
        suggestedName: cleanName,
        types: [
          {
            description: 'CSV файл (UTF-8 BOM для Excel)',
            accept: { 'text/csv': ['.csv'] },
          },
        ],
      });
      const writable = await handle.createWritable();
      await writable.write(blob);
      await writable.close();
      return {
        success: true,
        method: 'folder_picker',
        fileName: handle.name || cleanName,
        locationDescription: `Сохранено в выбранную папку: "${handle.name || cleanName}"`,
      };
    } catch (err: any) {
      if (err?.name === 'AbortError') {
        return {
          success: false,
          method: 'folder_picker',
          fileName: cleanName,
          locationDescription: 'Выбор папки отменён.',
        };
      }
    }
  }

  triggerBlobDownload(blob, cleanName);
  return {
    success: true,
    method: 'browser_download',
    fileName: cleanName,
    locationDescription: `${deviceInfo.folderPath} (${cleanName})`,
  };
}

export async function exportInventoryToExcel(
  items: InventoryItem[],
  fileNamePrefix: string = 'Sklad_Import_Tovar'
): Promise<{ fileName: string; nativeShared: boolean }> {
  const workbook = buildExcelWorkbook(items);
  const dateStr = new Date().toISOString().slice(0, 10);
  const fullFileName = fileNamePrefix.endsWith('.xlsx')
    ? fileNamePrefix
    : `${fileNamePrefix}_${dateStr}.xlsx`;

  const blob = createExcelBlob(items);
  const file = new File([blob], fullFileName, {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });

  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      if (!navigator.canShare || navigator.canShare({ files: [file] })) {
        await navigator.share({
          title: 'Складской реестр (Excel)',
          text: `Реестр посылок КаргоСклад (${items.length} поз.)`,
          files: [file],
        });
        return { fileName: fullFileName, nativeShared: true };
      }
    } catch (err: any) {
      if (err?.name === 'AbortError') {
        return { fileName: fullFileName, nativeShared: false };
      }
    }
  }

  try {
    XLSX.writeFile(workbook, fullFileName, { compression: true });
  } catch {
    triggerBlobDownload(blob, fullFileName);
  }
  return { fileName: fullFileName, nativeShared: false };
}

function triggerBlobDownload(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

export async function saveExcelChoosingLocation(
  items: InventoryItem[],
  customFileName: string
): Promise<SaveLocationResult> {
  const cleanName = customFileName.trim().endsWith('.xlsx')
    ? customFileName.trim()
    : `${customFileName.trim() || 'Sklad_Tovary'}.xlsx`;

  const blob = createExcelBlob(items);
  const deviceInfo = detectDeviceDownloadFolder();

  if (typeof window !== 'undefined' && 'showSaveFilePicker' in window) {
    try {
      const handle = await (window as any).showSaveFilePicker({
        suggestedName: cleanName,
        types: [
          {
            description: 'Файл Excel (.xlsx)',
            accept: {
              'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': ['.xlsx'],
            },
          },
        ],
      });
      const writable = await handle.createWritable();
      await writable.write(blob);
      await writable.close();

      return {
        success: true,
        method: 'folder_picker',
        fileName: handle.name || cleanName,
        locationDescription: `Сохранено в выбранную вами папку под именем "${handle.name || cleanName}"`,
      };
    } catch (err: any) {
      if (err?.name === 'AbortError') {
        return {
          success: false,
          method: 'folder_picker',
          fileName: cleanName,
          locationDescription: 'Выбор папки отменён пользователем.',
        };
      }
    }
  }

  triggerBlobDownload(blob, cleanName);
  return {
    success: true,
    method: 'browser_download',
    fileName: cleanName,
    locationDescription: `${deviceInfo.folderPath} (${cleanName})`,
  };
}

export function canShareFilesInBrowser(): boolean {
  try {
    if (typeof navigator === 'undefined' || typeof navigator.share !== 'function') {
      return false;
    }
    if (typeof window !== 'undefined' && window.self !== window.top) {
      return false;
    }
    if (typeof navigator.canShare === 'function') {
      const probe = new File([''], 'probe.xlsx', {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      });
      return navigator.canShare({ files: [probe] });
    }
    return false;
  } catch {
    return false;
  }
}

export async function shareExcelFileMobile(
  items: InventoryItem[],
  customFileName: string = 'Sklad_Import'
): Promise<{ shared: boolean; reason?: 'cancelled' | 'not_supported' | 'fallback_needed' }> {
  try {
    const cleanName = customFileName.trim().endsWith('.xlsx')
      ? customFileName.trim()
      : `${customFileName.trim()}_${new Date().toISOString().slice(0, 10)}.xlsx`;

    const blob = createExcelBlob(items);
    const file = new File([blob], cleanName, {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });

    if (typeof navigator !== 'undefined' && navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({
        title: 'Складской реестр штрих-кодов (Excel)',
        text: `Реестр товаров (${items.length} поз.) — прикреплено в формате Excel (.xlsx)`,
        files: [file],
      });
      return { shared: true };
    }
    return { shared: false, reason: 'not_supported' };
  } catch (err: any) {
    if (err?.name === 'AbortError') {
      return { shared: false, reason: 'cancelled' };
    }
    return { shared: false, reason: 'fallback_needed' };
  }
}

export function buildWhatsAppReportText(items: InventoryItem[]): string {
  const dateStr = new Date().toLocaleDateString('ru-RU');
  const lines: string[] = [
    `📦 *Реестр посылок и штрих-кодов (${dateStr})*`,
    `Всего позиций: ${items.length}`,
    '',
  ];

  const maxToInclude = 25;
  items.slice(0, maxToInclude).forEach((item, idx) => {
    const statusShort =
      item.status === 'inbound'
        ? '📥 Приход'
        : item.status === 'in_stock'
        ? '📦 На складе'
        : item.status === 'dispatched'
        ? '📤 Выход'
        : '🤝 Отдал';

    const recipientPart = item.recipient ? ` | Получатель: *${item.recipient}*` : '';
    lines.push(
      `${idx + 1}. ${item.flag} *${item.barcode}* — ${item.name} (${item.quantity} шт.) [${statusShort}]${recipientPart}`
    );
  });

  if (items.length > maxToInclude) {
    lines.push('');
    lines.push(`...и ещё ${items.length - maxToInclude} поз. (полный список в Excel файле).`);
  }

  return lines.join('\n');
}

export function normalizeWhatsAppPhone(phoneNumber?: string): string {
  let digits = (phoneNumber || '').replace(/[^\d]/g, '');
  if (digits.length === 11 && digits.startsWith('8')) {
    digits = `7${digits.slice(1)}`;
  } else if (digits.length === 10 && (digits.startsWith('7') || digits.startsWith('9'))) {
    digits = `7${digits}`;
  }
  return digits;
}

export function extractParcelPhone(item: Pick<InventoryItem, 'phone' | 'recipient'>): string {
  const rawPhone =
    item.phone ||
    (item.recipient || '').match(
      /(?:\+?7|8|\+?86|\+?996|\+?375|\+?998)[\s-]?\(?\d{3}\)?[\s-]?\d{3}[\s-]?\d{2}[\s-]?\d{2}|\b(?:87\d{9}|77\d{9}|1[3-9]\d{9})\b/
    )?.[0] ||
    '';
  return normalizeWhatsAppPhone(rawPhone);
}

export function buildParcelWhatsAppText(item: InventoryItem): string {
  const statusText =
    item.status === 'inbound'
      ? 'Приход (поступила на склад)'
      : item.status === 'in_stock'
      ? 'На складе (готова к выдаче)'
      : item.status === 'dispatched'
      ? 'Выход (в пути)'
      : 'Отдал клиенту (выдано)';

  const cleanName = (item.recipient || 'Клиент').replace(/\s*\(.*?\)\s*/g, '').trim();
  const countryPart = `${item.flag || '🌐'} ${item.country || 'Импорт'}`;
  const codePart = item.clientCode ? ` (код: ${item.clientCode})` : '';
  const debtPart =
    item.price && item.paymentStatus !== 'paid'
      ? ` К оплате: ${Math.max(0, item.price - (item.paidAmount || 0)).toLocaleString('ru-RU')} ${item.currency}.`
      : item.paymentStatus === 'paid'
      ? ' Оплачено.'
      : '';

  return `Здравствуйте, ${cleanName || 'Клиент'}!${codePart} Ваша посылка (${countryPart}, трек: ${item.barcode}, кол-во: ${item.quantity} шт.) поступила на склад. Статус: ${statusText}.${debtPart}`;
}

export function buildParcelWhatsAppLink(item: InventoryItem): string {
  const cleanPhone = extractParcelPhone(item);
  const text = buildParcelWhatsAppText(item);
  return cleanPhone
    ? `https://wa.me/${cleanPhone}?text=${encodeURIComponent(text)}`
    : `https://wa.me/?text=${encodeURIComponent(text)}`;
}

export function buildWhatsAppUrls(
  items: InventoryItem[],
  phoneNumber?: string
): { webUrl: string; appUrl: string; cleanPhone: string } {
  const text =
    items.length === 1
      ? buildParcelWhatsAppText(items[0])
      : buildWhatsAppReportText(items);
  const fallbackPhone =
    items.length === 1 ? extractParcelPhone(items[0]) : '';
  const cleanPhone = normalizeWhatsAppPhone(phoneNumber) || fallbackPhone;
  const params = new URLSearchParams();
  if (cleanPhone) params.set('phone', cleanPhone);
  params.set('text', text);

  return {
    webUrl: cleanPhone
      ? `https://wa.me/${cleanPhone}?text=${encodeURIComponent(text)}`
      : `https://wa.me/?text=${encodeURIComponent(text)}`,
    appUrl: `whatsapp://send?${params.toString()}`,
    cleanPhone,
  };
}

export function buildWhatsAppUrl(items: InventoryItem[], phoneNumber?: string): string {
  return buildWhatsAppUrls(items, phoneNumber).webUrl;
}

function setSheetColumnWidths(sheet: XLSX.WorkSheet) {
  sheet['!cols'] = [
    { wch: 5 },
    { wch: 24 },
    { wch: 14 },
    { wch: 30 },
    { wch: 20 },
    { wch: 24 },
    { wch: 14 },
    { wch: 12 },
    { wch: 14 },
    { wch: 10 },
    { wch: 18 },
    { wch: 12 },
    { wch: 20 },
    { wch: 20 },
    { wch: 22 },
    { wch: 16 },
    { wch: 16 },
    { wch: 30 },
  ];
}

export function parseExcelFile(file: File): Promise<InventoryItem[]> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const data = new Uint8Array(e.target?.result as ArrayBuffer);
        const workbook = XLSX.read(data, { type: 'array' });
        const firstSheetName = workbook.SheetNames[0];
        const worksheet = workbook.Sheets[firstSheetName];
        const json: any[] = XLSX.utils.sheet_to_json(worksheet);

        const importedItems: InventoryItem[] = json.map((row, idx) => {
          const barcode = String(
            row['Штрих-код / Трек-номер'] || row['Штрих-код'] || row['Barcode'] || `IMP-${Date.now()}-${idx}`
          );
          const name = String(
            row['Наименование товара'] || row['Наименование'] || row['Товар'] || 'Импортированный товар'
          );
          const countryStr = String(row['Страна происхождения'] || row['Страна'] || 'Китай');
          const qty = Number(row['Количество (шт)'] || row['Количество'] || 1);
          const recipient = String(row['Кому отдал (Получатель)'] || row['Получатель'] || '');
          const phone = String(row['Телефон (WhatsApp)'] || row['Телефон'] || '');
          const clientCode = String(row['Карго-код'] || '');
          const statusText = String(row['Текущий статус'] || row['Статус'] || '').toLowerCase();
          const paymentText = String(row['Оплата'] || '').toLowerCase();

          let status: ItemStatus = 'in_stock';
          if (statusText.includes('приход') || statusText.includes('поступил')) status = 'inbound';
          if (statusText.includes('отдал') || statusText.includes('вручен')) status = 'delivered';
          if (statusText.includes('выход') || statusText.includes('отгруж')) status = 'dispatched';

          let paymentStatus: PaymentStatus = 'unpaid';
          if (paymentText.includes('оплачено') && !paymentText.includes('не')) paymentStatus = 'paid';
          else if (paymentText.includes('частич')) paymentStatus = 'partial';

          const rawCur = String(row['Валюта'] || 'KZT').toUpperCase();
          const currency: CurrencyCode =
            rawCur === 'RUB' || rawCur === 'USD' || rawCur === 'CNY' || rawCur === 'EUR'
              ? rawCur
              : 'KZT';

          return {
            id: `item_imp_${Date.now()}_${idx}`,
            barcode,
            name,
            country: countryStr.replace(/[\uD83C-\uDBFF\uDC00-\uDFFF]/g, '').trim(),
            countryCode: 'CN',
            flag: '🇨🇳',
            status,
            quantity: isNaN(qty) ? 1 : qty,
            weightKg: row['Вес (кг)'] ? Number(row['Вес (кг)']) : undefined,
            price: row['Стоимость'] || row['Цена'] ? Number(row['Стоимость'] || row['Цена']) : undefined,
            currency,
            inboundDate: row['Дата прихода'] ? new Date(row['Дата прихода']).toISOString() : new Date().toISOString(),
            outboundDate: row['Дата выдачи (отдал)'] ? new Date(row['Дата выдачи (отдал)']).toISOString() : undefined,
            recipient,
            phone: normalizeWhatsAppPhone(phone),
            clientCode,
            paymentStatus,
            paidAmount: row['Оплачено'] ? Number(row['Оплачено']) : 0,
            warehouseLocation: row['Место на складе'] || '',
            notes: row['Примечание / Заметки'] || '',
            history: [
              {
                id: `log_imp_${idx}`,
                timestamp: new Date().toISOString(),
                action: 'arrival',
                statusLabel: 'Импортировано из Excel / CSV',
                quantity: qty,
              },
            ],
          };
        });

        resolve(importedItems);
      } catch (err) {
        reject(err);
      }
    };
    reader.onerror = (err) => reject(err);
    reader.readAsArrayBuffer(file);
  });
}
