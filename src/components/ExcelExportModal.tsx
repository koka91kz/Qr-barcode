import React, { useEffect, useState } from 'react';
import {
  X,
  FileSpreadsheet,
  Smartphone,
  Download,
  MessageCircle,
  Copy,
  Check,
  CheckCircle2,
  Info,
  Share2,
  FileText
} from 'lucide-react';
import { InventoryItem } from '../types/inventory';
import {
  detectDeviceDownloadFolder,
  saveExcelChoosingLocation,
  exportInventoryToCsvBom,
  shareExcelFileMobile,
  canShareFilesInBrowser,
  buildWhatsAppUrls,
  buildWhatsAppReportText,
  buildParcelWhatsAppText,
  extractParcelPhone,
  SaveLocationResult
} from '../utils/excelService';

interface ExcelExportModalProps {
  isOpen: boolean;
  onClose: () => void;
  items: InventoryItem[];
  title?: string;
}

export const ExcelExportModal: React.FC<ExcelExportModalProps> = ({
  isOpen,
  onClose,
  items,
  title = 'Сохранить на телефон и в WhatsApp',
}) => {
  const defaultFileName = `Sklad_Kitai_${new Date().toISOString().slice(0, 10)}.xlsx`;
  const [fileName, setFileName] = useState(defaultFileName);
  const [whatsappPhone, setWhatsappPhone] = useState('');
  const [saveResult, setSaveResult] = useState<SaveLocationResult | null>(null);
  const [shareMessage, setShareMessage] = useState<string | null>(null);
  const [copiedText, setCopiedText] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const uniquePhones = Array.from(
      new Set(items.map((i) => extractParcelPhone(i)).filter(Boolean))
    );
    if (uniquePhones.length === 1) {
      setWhatsappPhone(uniquePhones[0]);
    } else if (items.length === 1) {
      setWhatsappPhone(extractParcelPhone(items[0]));
    } else {
      setWhatsappPhone('');
    }
  }, [isOpen, items]);

  if (!isOpen) return null;

  const deviceFolder = detectDeviceDownloadFolder();
  const { webUrl, appUrl, cleanPhone } = buildWhatsAppUrls(items, whatsappPhone);
  const isMobile =
    typeof navigator !== 'undefined' && /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);

  const openWhatsAppLink = () => {
    const a = document.createElement('a');
    a.href = isMobile ? appUrl : webUrl;
    if (!isMobile) {
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
    }
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const handleSaveToPhone = async () => {
    setIsSaving(true);
    setShareMessage(null);
    const result = await saveExcelChoosingLocation(items, fileName);
    setSaveResult(result);
    setIsSaving(false);
  };

  const handleSaveCsvBom = async () => {
    setIsSaving(true);
    setShareMessage(null);
    const result = await exportInventoryToCsvBom(items, fileName, canShareFilesInBrowser());
    setSaveResult(result);
    setIsSaving(false);
  };

  const handleShareExcelToWhatsApp = async () => {
    setShareMessage(null);

    if (!canShareFilesInBrowser()) {
      const result = await saveExcelChoosingLocation(items, fileName);
      setSaveResult(result);
      openWhatsAppLink();
      setShareMessage(
        `Файл "${result.fileName}" сохранён в Загрузки и открывается WhatsApp${cleanPhone ? ` (+${cleanPhone})` : ''}. Прикрепите скачанный файл в чате или отправьте список кнопками ниже.`
      );
      return;
    }

    const res = await shareExcelFileMobile(items, fileName.replace(/\.xlsx$/i, ''));
    if (res.shared) {
      setShareMessage('Файл Excel (.xlsx) передан в WhatsApp!');
    } else if (res.reason !== 'cancelled') {
      const result = await saveExcelChoosingLocation(items, fileName);
      setSaveResult(result);
      openWhatsAppLink();
      setShareMessage(
        `Файл "${result.fileName}" сохранён в Загрузки. Нажмите кнопку ниже, чтобы открыть WhatsApp и прикрепить файл.`
      );
    }
  };

  const handleCopyReport = () => {
    const text =
      items.length === 1 ? buildParcelWhatsAppText(items[0]) : buildWhatsAppReportText(items);
    navigator.clipboard.writeText(text);
    setCopiedText(true);
    setTimeout(() => setCopiedText(false), 2000);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-black/80 backdrop-blur-sm">
      <div className="bg-slate-900 border-t sm:border border-slate-800 rounded-t-3xl sm:rounded-2xl max-w-lg w-full p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:p-6 space-y-4 shadow-2xl overflow-y-auto max-h-[92dvh]">
        <div className="w-10 h-1.5 bg-slate-700 rounded-full mx-auto mb-1 sm:hidden" />

        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-white leading-tight">{title}</h3>
              <p className="text-xs text-slate-400 mt-0.5">
                В файле: <span className="text-emerald-400 font-mono font-semibold tabular-nums">{items.length}</span> товаров
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl hover:bg-slate-800 text-slate-400 hover:text-white cursor-pointer"
            aria-label="Закрыть"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* SECTION 1: SEND TO WHATSAPP */}
        <div className="bg-slate-950 border border-[#25D366]/35 rounded-2xl p-4 space-y-3">
          <div className="flex items-center gap-2 text-sm font-bold text-white">
            <MessageCircle className="w-4 h-4 text-[#25D366]" />
            <span>Отправить на WhatsApp</span>
          </div>

          <div>
            <label className="block text-xs text-slate-400 mb-1.5">
              Номер WhatsApp (автозамена 8 → 7, если пусто — выбор контакта):
            </label>
            <input
              type="tel"
              value={whatsappPhone}
              onChange={(e) => setWhatsappPhone(e.target.value)}
              placeholder="+7 7XX XXX XX XX или 87..."
              className="w-full min-h-[44px] bg-slate-900 border border-slate-800 rounded-xl px-3.5 py-2.5 text-base sm:text-sm text-slate-200 font-mono focus:outline-none focus:border-[#25D366]"
            />
          </div>

          <div className="space-y-2.5 pt-1">
            <button
              onClick={handleShareExcelToWhatsApp}
              disabled={items.length === 0}
              className="w-full min-h-[48px] flex items-center justify-center gap-2 px-4 py-3 bg-[#25D366] active:scale-[0.98] hover:bg-[#20bd5a] disabled:opacity-50 text-slate-950 font-bold text-sm rounded-xl shadow-md transition-all cursor-pointer"
            >
              <Share2 className="w-4 h-4" />
              <span>Отправить файл Excel (.xlsx) в WhatsApp</span>
            </button>

            {isMobile && (
              <a
                href={appUrl}
                className="w-full min-h-[46px] flex items-center justify-center gap-2 px-4 py-2.5 bg-[#25D366]/15 hover:bg-[#25D366]/25 text-[#25D366] border border-[#25D366]/45 font-bold text-xs rounded-xl transition-colors text-center"
              >
                <MessageCircle className="w-4 h-4" />
                <span>Открыть приложение WhatsApp напрямую</span>
              </a>
            )}

            <a
              href={webUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full min-h-[46px] flex items-center justify-center gap-2 px-4 py-2.5 bg-slate-900 hover:bg-slate-800 text-[#25D366] border border-[#25D366]/40 font-bold text-xs rounded-xl transition-colors text-center"
            >
              <MessageCircle className="w-4 h-4" />
              <span>Отправить список штрих-кодов через WhatsApp Web</span>
            </a>
          </div>

          {shareMessage && (
            <div className="p-3 rounded-xl bg-slate-900 border border-slate-800 text-xs text-slate-300 flex items-start gap-2">
              <Info className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              <span>{shareMessage}</span>
            </div>
          )}

          <button
            onClick={handleCopyReport}
            className="w-full min-h-[40px] text-xs text-slate-400 hover:text-white flex items-center justify-center gap-1.5 cursor-pointer pt-1"
          >
            {copiedText ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-400" />
                <span className="text-emerald-400 font-semibold">Текст скопирован!</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                <span>Скопировать список текстом</span>
              </>
            )}
          </button>
        </div>

        {/* SECTION 2: EXCEL & CSV UTF-8 BOM SAVE */}
        <div className="bg-slate-950 border border-slate-800 rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold text-white">
              <Smartphone className="w-4 h-4 text-emerald-400" />
              <span>Куда сохраняется на телефоне</span>
            </div>
            <span className="text-[11px] font-mono text-slate-400">
              {deviceFolder.device}
            </span>
          </div>

          <div className="p-3 rounded-xl bg-slate-900 border border-slate-800 space-y-1">
            <div className="text-xs font-mono font-semibold text-emerald-400 break-all">
              {deviceFolder.folderPath}
            </div>
            <div className="text-[11px] text-slate-400 leading-relaxed">
              {deviceFolder.hint}
            </div>
          </div>

          <div>
            <label className="block text-[11px] text-slate-400 mb-1">
              Название файла:
            </label>
            <input
              type="text"
              value={fileName}
              onChange={(e) => setFileName(e.target.value)}
              className="w-full min-h-[44px] bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-base sm:text-xs text-slate-200 font-mono focus:outline-none focus:border-emerald-400"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              onClick={handleSaveToPhone}
              disabled={isSaving || items.length === 0}
              className="min-h-[48px] flex items-center justify-center gap-2 px-4 py-3 bg-emerald-400 active:scale-[0.98] hover:bg-emerald-300 disabled:opacity-50 text-slate-950 font-bold text-xs rounded-xl shadow-md transition-all cursor-pointer"
            >
              <Download className="w-4 h-4 shrink-0" />
              <span>{isSaving ? 'Сохранение...' : 'Скачать Excel (.xlsx)'}</span>
            </button>

            <button
              onClick={handleSaveCsvBom}
              disabled={isSaving || items.length === 0}
              className="min-h-[48px] flex items-center justify-center gap-2 px-4 py-3 bg-slate-800 active:scale-[0.98] hover:bg-slate-700 disabled:opacity-50 text-emerald-300 border border-emerald-500/30 font-bold text-xs rounded-xl transition-all cursor-pointer"
            >
              <FileText className="w-4 h-4 shrink-0" />
              <span>CSV (UTF-8 BOM)</span>
            </button>
          </div>

          {saveResult && (
            <div
              className={`p-3 rounded-xl border text-xs flex items-start gap-2 ${
                saveResult.success
                  ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                  : 'bg-amber-500/10 border-amber-500/30 text-amber-300'
              }`}
            >
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <div>
                <div className="font-semibold">
                  {saveResult.success ? `Файл готов: ${saveResult.fileName}` : 'Отменено'}
                </div>
                <div className="text-[11px] mt-0.5">{saveResult.locationDescription}</div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
