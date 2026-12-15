import * as XLSX from 'xlsx';
import { InventoryItem, ItemStatus } from '../types/inventory';

export const STATUS_LABELS: Record<ItemStatus, string> = {
  inbound: 'Приход (Поступил)',
  in_stock: 'На складе',
  dispatched: 'Выход (Отгружен)',
  delivered: 'Отдал (Вручен клиенту)',
};

export interface SaveLocationResult {
  success: boolean;
  method: 'folder_picker' | 'browser_download';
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

export function buildExcelWorkbook(items: InventoryItem[]): XLSX.WorkBook {
  const workbook = XLSX.utils.book_new();

  const formatItemForExcel = (item: InventoryItem, index: number) => ({
    '№': index + 1,
    'Штрих-код / Трек-номер': item.barcode,
    'Наименование товара': item.name,
    'Страна происхождения': `${item.flag} ${item.country}`,
    'Текущий статус': STATUS_LABELS[item.status] || item.status,
    'Количество (шт)': item.quantity,
    'Вес (кг)': item.weightKg ? Number(item.weightKg) : '',
    'Цена': item.price ? Number(item.price) : '',
    'Валюта': item.currency,
    'Дата прихода': item.inboundDate ? new Date(item.inboundDate).toLocaleString('ru-RU') : '',
    'Дата выдачи (отдал)': item.outboundDate ? new Date(item.outboundDate).toLocaleString('ru-RU') : '',
    'Кому отдал (Получатель)': item.recipient || '',
    'Место на складе': item.warehouseLocation || '',
    'Примечание / Заметки': item.notes || '',
  });

  // 1. Sheet 1: Все товары
  const allRows = items.map((item, idx) => formatItemForExcel(item, idx));
  const allSheet = XLSX.utils.json_to_sheet(allRows);
  setSheetColumnWidths(allSheet);
  XLSX.utils.book_append_sheet(workbook, allSheet, 'Все Товары');

  // 2. Sheet 2: Приход
  const inboundItems = items.filter((i) => i.status === 'inbound');
  if (inboundItems.length > 0) {
    const inboundRows = inboundItems.map((item, idx) => formatItemForExcel(item, idx));
    const inboundSheet = XLSX.utils.json_to_sheet(inboundRows);
    setSheetColumnWidths(inboundSheet);
    XLSX.utils.book_append_sheet(workbook, inboundSheet, 'Приход (Новые)');
  }

  // 3. Sheet 3: На Складе
  const stockItems = items.filter((i) => i.status === 'in_stock');
  if (stockItems.length > 0) {
    const stockRows = stockItems.map((item, idx) => formatItemForExcel(item, idx));
    const stockSheet = XLSX.utils.json_to_sheet(stockRows);
    setSheetColumnWidths(stockSheet);
    XLSX.utils.book_append_sheet(workbook, stockSheet, 'На Складе (Остатки)');
  }

  // 4. Sheet 4: Выход и Отдал
  const deliveredItems = items.filter((i) => i.status === 'delivered' || i.status === 'dispatched');
  if (deliveredItems.length > 0) {
    const deliveredRows = deliveredItems.map((item, idx) => formatItemForExcel(item, idx));
    const deliveredSheet = XLSX.utils.json_to_sheet(deliveredRows);
    setSheetColumnWidths(deliveredSheet);
    XLSX.utils.book_append_sheet(workbook, deliveredSheet, 'Выход и Отдал');
  }

  return workbook;
}

export function createExcelBlob(items: InventoryItem[]): Blob {
  const workbook = buildExcelWorkbook(items);
  // Write with bookType: 'xlsx' (binary buffer)
  const wbout = XLSX.write(workbook, { bookType: 'xlsx', type: 'array', cellStyles: true });
  return new Blob([wbout], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet;charset=utf-8',
  });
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

  // Try native Share Sheet first on mobile/supported browsers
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

/**
 * Lets user pick exact folder/location via File System Access API (when supported),
 * or falls back cleanly to browser's Downloads folder.
 */
export async function saveExcelChoosingLocation(
  items: InventoryItem[],
  customFileName: string
): Promise<SaveLocationResult> {
  const cleanName = customFileName.trim().endsWith('.xlsx')
    ? customFileName.trim()
    : `${customFileName.trim() || 'Sklad_Tovary'}.xlsx`;

  const blob = createExcelBlob(items);
  const deviceInfo = detectDeviceDownloadFolder();

  // Try native Save File Picker (Desktop Chrome / Edge / Opera outside restricted frames)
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
      // If user explicitly cancelled the Save As dialog
      if (err?.name === 'AbortError') {
        return {
          success: false,
          method: 'folder_picker',
          fileName: cleanName,
          locationDescription: 'Выбор папки отменён пользователем.',
        };
      }
      // SecurityError inside iframe -> fall back to browser download
    }
  }

  // Standard download into Downloads folder
  triggerBlobDownload(blob, cleanName);
  return {
    success: true,
    method: 'browser_download',
    fileName: cleanName,
    locationDescription: `${deviceInfo.folderPath} (${cleanName})`,
  };
}

// Mobile Web Share API helper (attaches actual .xlsx file directly to WhatsApp / Telegram)
export function canShareFilesInBrowser(): boolean {
  try {
    if (typeof navigator === 'undefined' || typeof navigator.share !== 'function') {
      return false;
    }
    if (typeof window !== 'undefined' && window.self !== window.top) {
      // Browsers often block Web Share API inside cross-origin iframes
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
  // Convert CIS/KZ/RU 11-digit numbers starting with 8 (e.g. 8707...) to 7707...
  if (digits.length === 11 && digits.startsWith('8')) {
    digits = `7${digits.slice(1)}`;
  }
  return digits;
}

export function buildWhatsAppUrls(
  items: InventoryItem[],
  phoneNumber?: string
): { webUrl: string; appUrl: string; cleanPhone: string } {
  const text = buildWhatsAppReportText(items);
  const cleanPhone = normalizeWhatsAppPhone(phoneNumber);
  const params = new URLSearchParams();
  if (cleanPhone) params.set('phone', cleanPhone);
  params.set('text', text);

  return {
    webUrl: `https://api.whatsapp.com/send?${params.toString()}`,
    appUrl: `whatsapp://send?${params.toString()}`,
    cleanPhone,
  };
}

export function buildWhatsAppUrl(items: InventoryItem[], phoneNumber?: string): string {
  return buildWhatsAppUrls(items, phoneNumber).webUrl;
}

function setSheetColumnWidths(sheet: XLSX.WorkSheet) {
  sheet['!cols'] = [
    { wch: 5 },  // №
    { wch: 24 }, // Штрих-код
    { wch: 30 }, // Наименование
    { wch: 22 }, // Страна
    { wch: 24 }, // Статус
    { wch: 14 }, // Количество
    { wch: 12 }, // Вес
    { wch: 12 }, // Цена
    { wch: 10 }, // Валюта
    { wch: 20 }, // Дата прихода
    { wch: 20 }, // Дата выдачи
    { wch: 22 }, // Кому отдал
    { wch: 16 }, // Место
    { wch: 30 }, // Примечание
  ];
}

// Function to import and parse Excel file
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
          const barcode = String(row['Штрих-код / Трек-номер'] || row['Штрих-код'] || row['Barcode'] || `IMP-${Date.now()}-${idx}`);
          const name = String(row['Наименование товара'] || row['Наименование'] || row['Товар'] || 'Импортированный товар');
          const countryStr = String(row['Страна происхождения'] || row['Страна'] || 'Импорт');
          const qty = Number(row['Количество (шт)'] || row['Количество'] || 1);
          const recipient = row['Кому отдал (Получатель)'] || row['Получатель'] || '';
          const statusText = String(row['Текущий статус'] || row['Статус'] || '').toLowerCase();

          let status: ItemStatus = 'in_stock';
          if (statusText.includes('приход') || statusText.includes('поступил')) status = 'inbound';
          if (statusText.includes('отдал') || statusText.includes('вручен')) status = 'delivered';
          if (statusText.includes('выход') || statusText.includes('отгруж')) status = 'dispatched';

          return {
            id: `item_imp_${Date.now()}_${idx}`,
            barcode,
            name,
            country: countryStr.replace(/[\uD83C-\uDBFF\uDC00-\uDFFF]/g, '').trim(),
            countryCode: 'UNKNOWN',
            flag: '📦',
            status,
            quantity: isNaN(qty) ? 1 : qty,
            weightKg: row['Вес (кг)'] ? Number(row['Вес (кг)']) : undefined,
            price: row['Цена'] ? Number(row['Цена']) : undefined,
            currency: 'RUB',
            inboundDate: row['Дата прихода'] ? new Date(row['Дата прихода']).toISOString() : new Date().toISOString(),
            outboundDate: row['Дата выдачи (отдал)'] ? new Date(row['Дата выдачи (отдал)']).toISOString() : undefined,
            recipient,
            warehouseLocation: row['Место на складе'] || '',
            notes: row['Примечание / Заметки'] || '',
            history: [
              {
                id: `log_imp_${idx}`,
                timestamp: new Date().toISOString(),
                action: 'arrival',
                statusLabel: 'Импортировано из Excel файла',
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
