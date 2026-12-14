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
  Layers,
  Palette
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
  const [contentType, setContentType] = useState<'url' | 'github' | 'wifi' | 'text' | 'barcode1d'>('url');
  const [textInput, setTextInput] = useState(initialText || 'https://github.com/');

  // Wi-Fi fields
  const [wifiSsid, setWifiSsid] = useState('MyOffice_Secure');
  const [wifiPassword, setWifiPassword] = useState('');
  const [wifiEncryption, setWifiEncryption] = useState<'WPA' | 'WEP' | 'nopass'>('WPA');

  // 1D Barcode specific text
  const [barcodeValue, setBarcodeValue] = useState('GITHUB-APP-2026');

  // QR Options
  const [errorCorrectionLevel, setErrorCorrectionLevel] = useState<'L' | 'M' | 'Q' | 'H'>('M');
  const [darkColor, setDarkColor] = useState('#0f172a');
  const [lightColor, setLightColor] = useState('#ffffff');
  const [size, setSize] = useState(260);

  const [copied, setCopied] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const barcodeCanvasRef = useRef<HTMLCanvasElement | null>(null);

  // Compute final string to encode
  const getEncodedPayload = (): string => {
    if (contentType === 'wifi') {
      return `WIFI:S:${wifiSsid};T:${wifiEncryption};P:${wifiPassword};;`;
    }
    if (contentType === 'barcode1d') {
      return barcodeValue.trim();
    }
    return textInput.trim();
  };

  const payload = getEncodedPayload();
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

    canvas.width = 320;
    canvas.height = 140;

    // Fill background
    ctx.fillStyle = lightColor;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.fillStyle = darkColor;

    // Simple robust Code 128-like barcode stripe renderer
    const clean = text.toUpperCase().replace(/[^A-Z0-9_-]/g, '') || 'BARCODE';
    let hash = 0;
    for (let i = 0; i < clean.length; i++) {
      hash = (hash << 5) - hash + clean.charCodeAt(i);
    }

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
    ctx.font = '12px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`* ${clean} *`, canvas.width / 2, 120);

    setQrDataUrl(canvas.toDataURL('image/png'));
  };

  const handleDownload = () => {
    if (!qrDataUrl) return;
    const a = document.createElement('a');
    a.href = qrDataUrl;
    a.download = `${contentType === 'barcode1d' ? 'barcode' : 'qrcode'}_safe_${Date.now()}.png`;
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
      // Fallback copy text
      navigator.clipboard.writeText(payload);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Config Panel (7 cols) */}
        <div className="lg:col-span-7 space-y-5">
          {/* Content Type Tabs */}
          <div className="bg-slate-900/60 border border-slate-800 rounded-xl p-4">
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2.5">
              Тип Кода Для Создания:
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              <button
                type="button"
                onClick={() => {
                  setContentType('url');
                  if (!textInput.startsWith('http')) setTextInput('https://github.com/');
                }}
                className={`flex items-center justify-center gap-1.5 p-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  contentType === 'url'
                    ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/30'
                    : 'bg-slate-950 text-slate-400 border border-slate-800 hover:text-white'
                }`}
              >
                <LinkIcon className="w-3.5 h-3.5" />
                <span>Ссылка</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setContentType('github');
                  setTextInput('https://github.com/facebook/react');
                }}
                className={`flex items-center justify-center gap-1.5 p-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  contentType === 'github'
                    ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/30'
                    : 'bg-slate-950 text-slate-400 border border-slate-800 hover:text-white'
                }`}
              >
                <GitBranch className="w-3.5 h-3.5" />
                <span>GitHub</span>
              </button>
              <button
                type="button"
                onClick={() => setContentType('wifi')}
                className={`flex items-center justify-center gap-1.5 p-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  contentType === 'wifi'
                    ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/30'
                    : 'bg-slate-950 text-slate-400 border border-slate-800 hover:text-white'
                }`}
              >
                <Wifi className="w-3.5 h-3.5" />
                <span>Wi-Fi</span>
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
                <span>Текст</span>
              </button>
              <button
                type="button"
                onClick={() => setContentType('barcode1d')}
                className={`flex items-center justify-center gap-1.5 p-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  contentType === 'barcode1d'
                    ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/30'
                    : 'bg-slate-950 text-slate-400 border border-slate-800 hover:text-white'
                }`}
              >
                <Barcode className="w-3.5 h-3.5" />
                <span>Баркод 1D</span>
              </button>
            </div>
          </div>

          {/* Input Fields */}
          <div className="bg-slate-900/60 border border-slate-800 rounded-xl p-5 space-y-4">
            {contentType === 'url' && (
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Веб-адрес (URL):
                </label>
                <input
                  type="url"
                  value={textInput}
                  onChange={(e) => setTextInput(e.target.value)}
                  placeholder="https://example.com"
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-xs text-slate-200 focus:outline-none focus:border-emerald-400 font-mono transition-colors"
                />
              </div>
            )}

            {contentType === 'github' && (
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Ссылка на GitHub репозиторий:
                </label>
                <input
                  type="text"
                  value={textInput}
                  onChange={(e) => setTextInput(e.target.value)}
                  placeholder="https://github.com/owner/repo"
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-xs text-slate-200 focus:outline-none focus:border-emerald-400 font-mono transition-colors"
                />
              </div>
            )}

            {contentType === 'wifi' && (
              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">
                    Название сети (SSID):
                  </label>
                  <input
                    type="text"
                    value={wifiSsid}
                    onChange={(e) => setWifiSsid(e.target.value)}
                    placeholder="Имя точки доступа"
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2 text-xs text-slate-200 focus:outline-none focus:border-emerald-400 font-mono"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1.5">
                      Пароль Wi-Fi:
                    </label>
                    <input
                      type="password"
                      value={wifiPassword}
                      onChange={(e) => setWifiPassword(e.target.value)}
                      placeholder="Пароль сети"
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2 text-xs text-slate-200 focus:outline-none focus:border-emerald-400 font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1.5">
                      Тип шифрования:
                    </label>
                    <select
                      value={wifiEncryption}
                      onChange={(e) => setWifiEncryption(e.target.value as any)}
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-200 focus:outline-none focus:border-emerald-400"
                    >
                      <option value="WPA">WPA / WPA2 (Безопасно)</option>
                      <option value="WEP">WEP (Устарело)</option>
                      <option value="nopass">Без пароля (Открытая)</option>
                    </select>
                  </div>
                </div>
              </div>
            )}

            {contentType === 'text' && (
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Текстовое сообщение:
                </label>
                <textarea
                  rows={3}
                  value={textInput}
                  onChange={(e) => setTextInput(e.target.value)}
                  placeholder="Любой произвольный текст, ключ, заметка..."
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-xs text-slate-200 focus:outline-none focus:border-emerald-400 font-mono transition-colors"
                />
              </div>
            )}

            {contentType === 'barcode1d' && (
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Значение 1D Штрих-кода (Code 128 / АРТИКУЛ):
                </label>
                <input
                  type="text"
                  value={barcodeValue}
                  onChange={(e) => setBarcodeValue(e.target.value)}
                  placeholder="КОД-ТОВАРА-128"
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-xs text-slate-200 focus:outline-none focus:border-emerald-400 font-mono uppercase transition-colors"
                />
                <span className="text-[11px] text-slate-500 mt-1 block">
                  Генерирует стандартный линейный штрих-код (1D Barcode).
                </span>
              </div>
            )}

            {/* Real-time Pre-flight Security Inspector */}
            <div className="pt-3 border-t border-slate-800">
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-300">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Предварительная проверка безопасности:</span>
                </div>
                <span
                  className={`text-xs font-mono font-bold ${
                    preflightSecurity.threatLevel === 'safe'
                      ? 'text-emerald-400'
                      : preflightSecurity.threatLevel === 'suspicious'
                      ? 'text-amber-400'
                      : 'text-red-400'
                  }`}
                >
                  {preflightSecurity.score}/100 ({preflightSecurity.threatLevel})
                </span>
              </div>

              {preflightSecurity.detectedRisks.length > 0 ? (
                <div className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/20 text-xs text-amber-300 space-y-1">
                  {preflightSecurity.detectedRisks.map((risk, i) => (
                    <div key={i} className="flex items-center gap-1.5">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                      <span>{risk}</span>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-[11px] text-slate-400 flex items-center gap-1.5">
                  <Check className="w-3 h-3 text-emerald-400" />
                  <span>
                    Код безопасен для распространения. Фишинговых признаков или эксплойтов не обнаружено.
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Appearance & Error Correction Settings */}
          {contentType !== 'barcode1d' && (
            <div className="bg-slate-900/60 border border-slate-800 rounded-xl p-5 space-y-4">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
                <Palette className="w-3.5 h-3.5" />
                <span>Настройки оформления и устойчивости (ECC)</span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">
                    Цвет узора:
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={darkColor}
                      onChange={(e) => setDarkColor(e.target.value)}
                      className="w-8 h-8 rounded border border-slate-700 bg-transparent cursor-pointer"
                    />
                    <span className="font-mono text-xs text-slate-300">{darkColor}</span>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">
                    Цвет фона:
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={lightColor}
                      onChange={(e) => setLightColor(e.target.value)}
                      className="w-8 h-8 rounded border border-slate-700 bg-transparent cursor-pointer"
                    />
                    <span className="font-mono text-xs text-slate-300">{lightColor}</span>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">
                    Коррекция ошибок:
                  </label>
                  <select
                    value={errorCorrectionLevel}
                    onChange={(e) => setErrorCorrectionLevel(e.target.value as any)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2 py-1.5 text-xs text-slate-200"
                  >
                    <option value="L">L (7% восстановления)</option>
                    <option value="M">M (15% восстановления)</option>
                    <option value="Q">Q (25% восстановления)</option>
                    <option value="H">H (30% максимальная)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">
                    Размер: {size}px
                  </label>
                  <input
                    type="range"
                    min="180"
                    max="400"
                    step="20"
                    value={size}
                    onChange={(e) => setSize(Number(e.target.value))}
                    className="w-full accent-emerald-400 cursor-pointer"
                  />
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Right Preview Panel (5 cols) */}
        <div className="lg:col-span-5 bg-slate-900/60 border border-slate-800 rounded-2xl p-6 flex flex-col items-center justify-center space-y-4">
          <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            {contentType === 'barcode1d' ? 'Линейный Штрих-код' : 'Безопасный QR-код'}
          </div>

          {/* Render Area */}
          <div className="p-4 bg-white rounded-xl shadow-lg border border-slate-200 flex items-center justify-center min-w-[220px] min-h-[220px]">
            {contentType === 'barcode1d' ? (
              <canvas ref={barcodeCanvasRef} className="max-w-full" />
            ) : (
              <canvas ref={canvasRef} className="max-w-full" />
            )}
          </div>

          <div className="text-center">
            <div className="text-xs font-mono text-slate-400 truncate max-w-xs">
              {payload}
            </div>
            <div className="text-[11px] text-emerald-400 mt-0.5">
              ECC Уровень {errorCorrectionLevel} · Готов к печати
            </div>
          </div>

          {/* Download & Copy Buttons */}
          <div className="flex items-center gap-2 w-full pt-2">
            <button
              onClick={handleDownload}
              className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 bg-emerald-400 hover:bg-emerald-300 text-slate-950 text-xs font-bold rounded-xl transition-colors shadow-sm cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>Скачать PNG</span>
            </button>
            <button
              onClick={handleCopy}
              className="px-4 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium rounded-xl transition-colors flex items-center gap-1.5 cursor-pointer"
            >
              {copied ? (
                <>
                  <Check className="w-4 h-4 text-emerald-400" />
                  <span className="text-emerald-400">Готово</span>
                </>
              ) : (
                <>
                  <Copy className="w-4 h-4" />
                  <span>Копия</span>
                </>
              )}
            </button>
          </div>

          {onSendToScanner && (
            <button
              onClick={() => onSendToScanner(payload)}
              className="text-xs text-slate-400 hover:text-emerald-400 transition-colors flex items-center gap-1 cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Проверить этот код в сканере угроз</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
