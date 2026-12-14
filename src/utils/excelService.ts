import * as XLSX from 'xlsx';
import { InventoryItem, ItemStatus } from '../types/inventory';

export const STATUS_LABELS: Record<ItemStatus, string> = {
  inbound: 'Приход (Поступил)',
  in_stock: 'На складе',
  dispatched: 'Выход (Отгружен)',
  delivered: 'Отдал (Вручен клиенту)',
};

export function exportInventoryToExcel(
  items: InventoryItem[],
  fileNamePrefix: string = 'Sklad_Import_Tovar'
) {
  // Create workbook
  const workbook = XLSX.utils.book_new();

  // Helper to format item row for Excel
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

  // 1. Sheet 1: Все товары (Сводный реестр)
  const allRows = items.map((item, idx) => formatItemForExcel(item, idx));
  const allSheet = XLSX.utils.json_to_sheet(allRows);
  setSheetColumnWidths(allSheet);
  XLSX.utils.book_append_sheet(workbook, allSheet, 'Все Товары');

  // 2. Sheet 2: Приход (Поступление из-за рубежа)
  const inboundItems = items.filter((i) => i.status === 'inbound');
  if (inboundItems.length > 0) {
    const inboundRows = inboundItems.map((item, idx) => formatItemForExcel(item, idx));
    const inboundSheet = XLSX.utils.json_to_sheet(inboundRows);
    setSheetColumnWidths(inboundSheet);
    XLSX.utils.book_append_sheet(workbook, inboundSheet, 'Приход (Новые)');
  }

  // 3. Sheet 3: На Складе (Остатки)
  const stockItems = items.filter((i) => i.status === 'in_stock');
  if (stockItems.length > 0) {
    const stockRows = stockItems.map((item, idx) => formatItemForExcel(item, idx));
    const stockSheet = XLSX.utils.json_to_sheet(stockRows);
    setSheetColumnWidths(stockSheet);
    XLSX.utils.book_append_sheet(workbook, stockSheet, 'На Складе (Остатки)');
  }

  // 4. Sheet 4: Выход и Отдал (Журнал выдачи)
  const deliveredItems = items.filter((i) => i.status === 'delivered' || i.status === 'dispatched');
  if (deliveredItems.length > 0) {
    const deliveredRows = deliveredItems.map((item, idx) => formatItemForExcel(item, idx));
    const deliveredSheet = XLSX.utils.json_to_sheet(deliveredRows);
    setSheetColumnWidths(deliveredSheet);
    XLSX.utils.book_append_sheet(workbook, deliveredSheet, 'Выход и Отдал');
  }

  // Generate file name with current date
  const now = new Date();
  const dateStr = now.toISOString().slice(0, 10);
  const fullFileName = `${fileNamePrefix}_${dateStr}.xlsx`;

  // Write and trigger download on both mobile & desktop
  XLSX.writeFile(workbook, fullFileName, { compression: true });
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
