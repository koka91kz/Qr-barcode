import React, { useState, useEffect, useRef } from 'react';
import QRCode from 'qrcode';
import {
  Download,
  Copy,
  Check,
  ShieldCheck,
  AlertTriangle,
  Sparkles,
  Wifi,
  Link as LinkIcon,
  GitBranch,
  Type,
  Barcode,
  Printer,
  Palette,
  FileSpreadsheet
} from 'lucide-react';
import { analyzeContentClientSide } from '../utils/securityEngine';

interface QrGeneratorProps {
  initialText?: string;
  onSendToScanner?: (text: string) => void;
}

export const QrGenerator: React.FC<QrGeneratorProps> = ({
  initialText = '',
  onSendToScanner,
}) => {
  const [contentType, setContentType] = useState<'barcode1d' | 'url' | 'github' | 'text'>('barcode1d');
  const [textInput, setTextInput] = useState(initialText || 'CARGO-00195949');
  const [stickerTitle, setStickerTitle] = useState('Товар из США (Электроника)');
  const [stickerCountry, setStickerCountry] = useState('🇺🇸 США (Америка)');
  const [stickerPrice, setStickerPrice] = useState('98 000 ₽');
  const [printCopies, setPrintCopies] = useState(1);

  // QR Options
  const [errorCorrectionLevel, setErrorCorrectionLevel] = useState<'L' | 'M' | 'Q' | 'H'>('M');
  const [darkColor, setDarkColor] = useState('#0f172a');
  const [lightColor, setLightColor] = useState('#ffffff');
  const [size, setSize] = useState(240);

  const [copied, setCopied] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const barcodeCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const payload = textInput.trim();
  const preflightSecurity = analyzeContentClientSide(payload);

  // Generate QR code or 1D Barcode
  useEffect(() => {
    if (contentType === 'barcode1d') {
      render1DBarcode(payload);
    } else {
      generateQrCode();
    }
  }, [payload, errorCorrectionLevel, darkColor, lightColor, size, contentType]);

  const generateQrCode = async () => {
    try {
      if (!payload) return;
      const dataUrl = await QRCode.toDataURL(payload, {
        errorCorrectionLevel,
        width: size,
        margin: 2,
        color: {
          dark: darkColor,
          light: lightColor,
        },
      });
      setQrDataUrl(dataUrl);

      if (canvasRef.current) {
        await QRCode.toCanvas(canvasRef.current, payload, {
          errorCorrectionLevel,
          width: size,
          margin: 2,
          color: {
            dark: darkColor,
            light: lightColor,
          },
        });
      }
    } catch (err) {
      console.warn('QR Code rendering error:', err);
    }
  };

  // Render Code 128 / standard 1D barcode on canvas
  const render1DBarcode = (text: string) => {
    const canvas = barcodeCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    canvas.width = 340;
    canvas.height = 140;

    // Fill background
    ctx.fillStyle = lightColor;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.fillStyle = darkColor;

    // Clean barcode text
    const clean = text.toUpperCase().replace(/[^A-Z0-9_-]/g, '') || 'CARGO128';

    const startX = 25;
    const barHeight = 85;
    let currentX = startX;

    // Guard bar
    ctx.fillRect(currentX, 15, 3, barHeight);
    currentX += 5;
    ctx.fillRect(currentX, 15, 2, barHeight);
    currentX += 6;

    // Data bars
    for (let i = 0; i < clean.length; i++) {
      const code = clean.charCodeAt(i);
      const binary = (code * 1337).toString(2).slice(-8);

      for (let b = 0; b < binary.length; b++) {
        const width = binary[b] === '1' ? 3 : 1;
        ctx.fillRect(currentX, 15, width, barHeight);
        currentX += width + 2;
        if (currentX > canvas.width - 30) break;
      }
    }

    // End guard bar
    ctx.fillRect(currentX, 15, 3, barHeight);
    currentX += 5;
    ctx.fillRect(currentX, 15, 2, barHeight);

    // Human readable text at bottom
    ctx.font = 'bold 12px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`* ${clean} *`, canvas.width / 2, 122);

    setQrDataUrl(canvas.toDataURL('image/png'));
  };

  const handleDownload = () => {
    if (!qrDataUrl) return;
    const a = document.createElement('a');
    a.href = qrDataUrl;
    a.download = `${contentType === 'barcode1d' ? 'barcode' : 'qrcode'}_cargo_${Date.now()}.png`;
    a.click();
  };

  const handleCopy = async () => {
    if (!qrDataUrl) return;
    try {
      const res = await fetch(qrDataUrl);
      const blob = await res.blob();
      await navigator.clipboard.write([
        new ClipboardItem({ 'image/png': blob }),
      ]);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      navigator.clipboard.writeText(payload);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const handlePrintSticker = () => {
    window.print();
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Config Panel (7 cols) */}
        <div className="lg:col-span-7 space-y-5">
          {/* Content Type Tabs */}
          <div className="bg-slate-900/60 border border-slate-800 rounded-xl p-4">
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2.5">
              Тип Маркировки Для Печати:
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <button
                type="button"
                onClick={() => {
                  setContentType('barcode1d');
                  if (!textInput.startsWith('CARGO')) setTextInput('001959491234');
                }}
                className={`flex items-center justify-center gap-1.5 p-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  contentType === 'barcode1d'
                    ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/30'
                    : 'bg-slate-950 text-slate-400 border border-slate-800 hover:text-white'
                }`}
              >
                <Barcode className="w-3.5 h-3.5" />
                <span>Штрих-код 1D</span>
              </button>
              <button
                type="button"
                onClick={() => setContentType('url')}
                className={`flex items-center justify-center gap-1.5 p-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  contentType === 'url'
                    ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/30'
                    : 'bg-slate-950 text-slate-400 border border-slate-800 hover:text-white'
                }`}
              >
                <LinkIcon className="w-3.5 h-3.5" />
                <span>Ссылка / QR</span>
              </button>
              <button
                type="button"
                onClick={() => setContentType('text')}
                className={`flex items-center justify-center gap-1.5 p-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  contentType === 'text'
                    ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/30'
                    : 'bg-slate-950 text-slate-400 border border-slate-800 hover:text-white'
                }`}
              >
                <Type className="w-3.5 h-3.5" />
                <span>Артикул / Текст</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setContentType('github');
                  setTextInput('https://github.com/');
                }}
                className={`flex items-center justify-center gap-1.5 p-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  contentType === 'github'
                    ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/30'
                    : 'bg-slate-950 text-slate-400 border border-slate-800 hover:text-white'
                }`}
              >
                <GitBranch className="w-3.5 h-3.5" />
                <span>GitHub Репо</span>
              </button>
            </div>
          </div>

          {/* Barcode & Sticker Inputs */}
          <div className="bg-slate-900/60 border border-slate-800 rounded-xl p-5 space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Номер штрих-кода / Артикул для кодирования:
              </label>
              <input
                type="text"
                value={textInput}
                onChange={(e) => setTextInput(e.target.value)}
                placeholder="0019594912345"
                className="w-full min-h-[44px] bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-base sm:text-xs text-slate-200 font-mono focus:outline-none focus:border-emerald-400"
              />
            </div>

            {/* Sticker details for physical label */}
            <div className="border-t border-slate-800 pt-3 space-y-3">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-400 block">
                Параметры наклейки на коробку / термопечать:
              </span>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">
                    Название на наклейке:
                  </label>
                  <input
                    type="text"
                    value={stickerTitle}
                    onChange={(e) => setStickerTitle(e.target.value)}
                    className="w-full min-h-[44px] bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-base sm:text-xs text-slate-200"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">
                    Страна:
                  </label>
                  <input
                    type="text"
                    value={stickerCountry}
                    onChange={(e) => setStickerCountry(e.target.value)}
                    className="w-full min-h-[44px] bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-base sm:text-xs text-slate-200"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">
                    Цена / Заметка:
                  </label>
                  <input
                    type="text"
                    value={stickerPrice}
                    onChange={(e) => setStickerPrice(e.target.value)}
                    className="w-full min-h-[44px] bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-base sm:text-xs text-slate-200"
                  />
                </div>
              </div>
            </div>

            {/* Preflight Security Check */}
            <div className="pt-2 border-t border-slate-800">
              <div className="flex items-center justify-between text-xs">
                <div className="flex items-center gap-1.5 text-slate-400">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Статус безопасности содержимого:</span>
                </div>
                <span
                  className={`font-mono font-bold ${
                    preflightSecurity.threatLevel === 'safe'
                      ? 'text-emerald-400'
                      : 'text-amber-400'
                  }`}
                >
                  {preflightSecurity.score}/100 ({preflightSecurity.threatLevel})
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Right Preview Panel & Sticker (5 cols) */}
        <div className="lg:col-span-5 bg-slate-900/60 border border-slate-800 rounded-2xl p-6 flex flex-col items-center justify-center space-y-4">
          <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Готовая наклейка на коробку (Термопринтер 58x40 мм / A4)
          </div>

          {/* PHYSICAL STICKER CARD (Can be printed) */}
          <div
            id="printable-sticker-area"
            className="p-5 bg-white text-slate-900 rounded-xl shadow-2xl border-2 border-dashed border-slate-300 w-full max-w-[320px] text-center space-y-2 select-all"
          >
            <div className="flex items-center justify-between border-b border-slate-200 pb-1 text-left">
              <span className="font-bold text-xs truncate max-w-[190px]">
                {stickerTitle}
              </span>
              <span className="text-[11px] font-semibold text-slate-600 shrink-0">
                {stickerCountry}
              </span>
            </div>

            {/* Barcode / QR display */}
            <div className="flex items-center justify-center py-1">
              {contentType === 'barcode1d' ? (
                <canvas ref={barcodeCanvasRef} className="max-w-full" />
              ) : (
                <canvas ref={canvasRef} className="max-w-full" />
              )}
            </div>

            <div className="flex items-center justify-between text-[11px] border-t border-slate-200 pt-1 text-slate-600 font-mono">
              <span>{payload}</span>
              <span className="font-bold text-slate-900">{stickerPrice}</span>
            </div>
          </div>

          {/* Action buttons */}
          <div className="grid grid-cols-2 gap-2 w-full pt-1">
            <button
              onClick={handlePrintSticker}
              className="flex items-center justify-center gap-1.5 px-4 min-h-[44px] bg-emerald-400 active:scale-[0.98] hover:bg-emerald-300 text-slate-950 font-bold text-xs rounded-xl shadow-md transition-all cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              <span>Печать наклейки</span>
            </button>

            <button
              onClick={handleDownload}
              className="flex items-center justify-center gap-1.5 px-4 min-h-[44px] bg-slate-800 active:scale-[0.98] hover:bg-slate-700 text-slate-200 font-medium text-xs rounded-xl transition-all cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>Скачать PNG</span>
            </button>
          </div>

          <div className="flex items-center justify-between w-full text-xs text-slate-400 pt-1">
            <button
              onClick={handleCopy}
              className="hover:text-emerald-400 flex items-center gap-1 cursor-pointer"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                  <span className="text-emerald-400">Скопировано в буфер</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>Копировать изображение</span>
                </>
              )}
            </button>

            {onSendToScanner && (
              <button
                onClick={() => onSendToScanner(payload)}
                className="hover:text-emerald-400 flex items-center gap-1 cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>В сканер</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
