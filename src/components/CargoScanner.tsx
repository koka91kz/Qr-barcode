import React, { useState, useRef, useEffect, useCallback } from 'react';
import jsQR from 'jsqr';
import {
  Camera,
  Upload,
  Keyboard,
  Barcode,
  Sparkles,
  RefreshCw,
  CameraOff,
  CheckCircle2,
  PackagePlus,
  Globe2,
  FileSpreadsheet,
  ArrowRight,
  UserCheck,
  Zap,
  Info
} from 'lucide-react';
import { InventoryItem, ItemStatus } from '../types/inventory';
import { detectCountryFromBarcode } from '../utils/barcodeCountryDetector';
import { playScanBeep } from '../utils/inventoryStorage';

interface CargoScannerProps {
  onItemRegistered: (item: InventoryItem) => void;
  onOpenExcelExport: () => void;
}

export const CargoScanner: React.FC<CargoScannerProps> = ({
  onItemRegistered,
  onOpenExcelExport,
}) => {
  const [activeMode, setActiveMode] = useState<'camera' | 'upload' | 'manual'>('camera');
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');

  // Manual input
  const [manualCode, setManualCode] = useState('');

  // Drag & drop
  const [dragOver, setDragOver] = useState(false);

  // Scanned item modal / quick form
  const [detectedCode, setDetectedCode] = useState<string | null>(null);
  const [detectedCountry, setDetectedCountry] = useState({
    name: 'США (Америка)',
    code: 'US',
    flag: '🇺🇸',
    source: '',
  });

  // Quick register form fields
  const [productName, setProductName] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [weightKg, setWeightKg] = useState('');
  const [price, setPrice] = useState('');
  const [status, setStatus] = useState<ItemStatus>('inbound');
  const [recipient, setRecipient] = useState('');
  const [warehouseLocation, setWarehouseLocation] = useState('Стеллаж A-01');
  const [notes, setNotes] = useState('');

  const [lastSavedMessage, setLastSavedMessage] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const animationFrameId = useRef<number | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  // Trigger when a barcode or QR code is detected
  const handleBarcodeDetected = useCallback((code: string) => {
    const trimmed = code.trim();
    if (!trimmed) return;

    playScanBeep();
    const country = detectCountryFromBarcode(trimmed);

    setDetectedCode(trimmed);
    setDetectedCountry(country);
    setProductName(
      country.code === 'US'
        ? 'Товар из США (Электроника / Одежда)'
        : country.code === 'CN'
        ? 'Карго из Китая (Оборудование / Гаджеты)'
        : country.code === 'RU'
        ? 'Поставка из России'
        : country.code === 'TR'
        ? 'Карго из Турции (Текстиль)'
        : country.code === 'DE'
        ? 'Товар из Германии'
        : 'Зарубежный товар'
    );
    setStatus('inbound');
  }, []);

  // Frame scanner using jsQR + BarcodeDetector if available
  const scanVideoFrame = useCallback(() => {
    if (!videoRef.current || !canvasRef.current || !cameraActive) return;

    const video = videoRef.current;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });

    if (video.readyState === video.HAVE_ENOUGH_DATA && ctx) {
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

      const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const code = jsQR(imageData.data, imageData.width, imageData.height, {
        inversionAttempts: 'dontInvert',
      });

      if (code && code.data && code.data.trim().length > 0) {
        handleBarcodeDetected(code.data);
        return;
      }
    }

    animationFrameId.current = requestAnimationFrame(scanVideoFrame);
  }, [cameraActive, handleBarcodeDetected]);

  const startCamera = async () => {
    setCameraError(null);
    try {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }

      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: facingMode },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
      });

      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.setAttribute('playsinline', 'true');
        await videoRef.current.play();
        setCameraActive(true);
      }
    } catch (err) {
      console.warn('Camera error:', err);
      setCameraError('Камера недоступна. Используйте ввод штрих-кода вручную или загрузите фото упаковки.');
      setCameraActive(false);
    }
  };

  const stopCamera = () => {
    if (animationFrameId.current) {
      cancelAnimationFrame(animationFrameId.current);
      animationFrameId.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
  };

  useEffect(() => {
    if (activeMode === 'camera' && !detectedCode) {
      startCamera();
    } else {
      stopCamera();
    }
    return () => stopCamera();
  }, [activeMode, facingMode, detectedCode]);

  useEffect(() => {
    if (cameraActive) {
      animationFrameId.current = requestAnimationFrame(scanVideoFrame);
    }
    return () => {
      if (animationFrameId.current) cancelAnimationFrame(animationFrameId.current);
    };
  }, [cameraActive, scanVideoFrame]);

  // Decode file
  const processImageFile = (file: File) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (ctx) {
          ctx.drawImage(img, 0, 0);
          const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
          const code = jsQR(imageData.data, imageData.width, imageData.height);
          if (code && code.data) {
            handleBarcodeDetected(code.data);
          } else {
            alert('Штрих-код или QR не найден на фото. Попробуйте сфотографировать ближе.');
          }
        }
      };
      img.src = e.target?.result as string;
    };
    reader.readAsDataURL(file);
  };

  // Submit quick registered cargo
  const handleSaveToInventory = (e: React.FormEvent) => {
    e.preventDefault();
    if (!detectedCode) return;

    const isDelivered = status === 'delivered';
    const finalRecipient = isDelivered ? recipient.trim() || 'Клиент' : recipient.trim();

    const newItem: InventoryItem = {
      id: `cargo_${Date.now()}`,
      barcode: detectedCode,
      name: productName.trim() || 'Импортный товар',
      country: detectedCountry.name,
      countryCode: detectedCountry.code,
      flag: detectedCountry.flag,
      status,
      quantity: Number(quantity) || 1,
      weightKg: weightKg ? Number(weightKg) : undefined,
      price: price ? Number(price) : undefined,
      currency: 'RUB',
      inboundDate: new Date().toISOString(),
      outboundDate: isDelivered ? new Date().toISOString() : undefined,
      recipient: finalRecipient,
      warehouseLocation: warehouseLocation.trim(),
      notes: notes.trim(),
      history: [
        {
          id: `h_${Date.now()}`,
          timestamp: new Date().toISOString(),
          action: isDelivered ? 'handed_over' : 'arrival',
          statusLabel: isDelivered
            ? `Сразу отдал клиенту: ${finalRecipient}`
            : `Приход из: ${detectedCountry.flag} ${detectedCountry.name}`,
          quantity: Number(quantity) || 1,
          recipient: finalRecipient || undefined,
        },
      ],
    };

    onItemRegistered(newItem);

    setLastSavedMessage(
      `Товар "${newItem.name}" (${newItem.flag} ${newItem.country}) успешно зафиксирован!`
    );

    // Reset detected code to resume scanning
    setDetectedCode(null);
    setProductName('');
    setRecipient('');
    setNotes('');

    setTimeout(() => {
      setLastSavedMessage(null);
    }, 4000);
  };

  const samplePresets = [
    {
      label: '🇺🇸 Посылка из США (Apple / Amazon)',
      barcode: '0019594912345',
      country: 'США',
    },
    {
      label: '🇨🇳 Карго из Китая (DJI / Оборудование)',
      barcode: '6909876543210',
      country: 'Китай',
    },
    {
      label: '🇷🇺 Посылка Почта / СДЭК (Россия)',
      barcode: '4607182930491',
      country: 'Россия',
    },
    {
      label: '🇹🇷 Карго из Турции (Текстиль)',
      barcode: '8681928374650',
      country: 'Турция',
    },
    {
      label: '🇨🇳 Трек Cainiao / Алиэкспресс',
      barcode: 'LP005829183719CN',
      country: 'Китай',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Top Banner and Quick Excel Download */}
      <div className="bg-gradient-to-r from-emerald-950/40 via-slate-900 to-slate-900 border border-emerald-500/30 rounded-2xl p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <Globe2 className="w-5 h-5 text-emerald-400" />
            <h3 className="text-base font-bold text-white">
              Приемка зарубежных грузов: США, Китай, Россия, Турция и др.
            </h3>
          </div>
          <p className="text-xs text-slate-300 mt-1 max-w-xl">
            Наведите камеру на коробку или штрих-код товара. Система автоматически распознает страну происхождения и сразу сохранит приход в общий Excel-файл.
          </p>
        </div>

        <button
          onClick={onOpenExcelExport}
          className="flex items-center gap-2 px-4 py-2.5 bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold text-xs rounded-xl shadow-lg transition-transform hover:scale-[1.02] cursor-pointer shrink-0"
        >
          <FileSpreadsheet className="w-4 h-4" />
          <span>Скачать Реестр в Excel (.xlsx)</span>
        </button>
      </div>

      {/* Success notification */}
      {lastSavedMessage && (
        <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs flex items-center justify-between animate-fade-in">
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
            <span className="font-semibold">{lastSavedMessage}</span>
          </div>
          <button
            onClick={onOpenExcelExport}
            className="text-emerald-400 underline font-semibold cursor-pointer"
          >
            Открыть Excel
          </button>
        </div>
      )}

      {/* SCANNER CONTAINER */}
      {!detectedCode ? (
        <div className="space-y-5">
          {/* Mode Switcher */}
          <div className="flex items-center justify-between flex-wrap gap-3">
            <div className="flex items-center gap-1 p-1 bg-slate-900 border border-slate-800 rounded-lg">
              <button
                onClick={() => setActiveMode('camera')}
                className={`flex items-center gap-2 px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                  activeMode === 'camera'
                    ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/30'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Camera className="w-3.5 h-3.5" />
                <span>Камера сканера</span>
              </button>
              <button
                onClick={() => setActiveMode('upload')}
                className={`flex items-center gap-2 px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                  activeMode === 'upload'
                    ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/30'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Фото коробки</span>
              </button>
              <button
                onClick={() => setActiveMode('manual')}
                className={`flex items-center gap-2 px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                  activeMode === 'manual'
                    ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/30'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Keyboard className="w-3.5 h-3.5" />
                <span>Ввести штрих-код вручную</span>
              </button>
            </div>

            <span className="text-xs text-slate-400 font-mono flex items-center gap-1.5">
              <Barcode className="w-4 h-4 text-emerald-400" />
              <span>Звуковой сигнал при считывании активен</span>
            </span>
          </div>

          {/* CAMERA FEED */}
          {activeMode === 'camera' && (
            <div className="bg-slate-900/60 border border-slate-800 rounded-2xl p-6 flex flex-col items-center">
              <div className="relative w-full max-w-md aspect-square bg-slate-950 rounded-2xl overflow-hidden border border-slate-800 flex items-center justify-center shadow-xl">
                <video ref={videoRef} className="w-full h-full object-cover" muted />
                <canvas ref={canvasRef} className="hidden" />

                {cameraActive && (
                  <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
                    <div className="w-64 h-64 border-2 border-emerald-400 rounded-2xl relative shadow-[0_0_25px_rgba(16,185,129,0.35)]">
                      <div className="absolute top-0 left-0 w-6 h-6 border-t-4 border-l-4 border-emerald-400 rounded-tl-xl" />
                      <div className="absolute top-0 right-0 w-6 h-6 border-t-4 border-r-4 border-emerald-400 rounded-tr-xl" />
                      <div className="absolute bottom-0 left-0 w-6 h-6 border-b-4 border-l-4 border-emerald-400 rounded-bl-xl" />
                      <div className="absolute bottom-0 right-0 w-6 h-6 border-b-4 border-r-4 border-emerald-400 rounded-br-xl" />
                      <div className="w-full h-0.5 bg-gradient-to-r from-transparent via-emerald-400 to-transparent absolute top-1/2 -translate-y-1/2 animate-pulse" />
                    </div>
                  </div>
                )}

                {!cameraActive && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center space-y-3 bg-slate-950">
                    <CameraOff className="w-10 h-10 text-slate-500" />
                    <p className="text-xs text-slate-400 max-w-xs">
                      {cameraError || 'Камера готова к считыванию штрих-кода'}
                    </p>
                    <button
                      onClick={startCamera}
                      className="px-4 py-2 bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-400 border border-emerald-500/30 text-xs font-semibold rounded-lg cursor-pointer"
                    >
                      Включить камеру
                    </button>
                  </div>
                )}
              </div>

              {cameraActive && (
                <div className="mt-4 flex items-center gap-3">
                  <button
                    onClick={() =>
                      setFacingMode((p) => (p === 'environment' ? 'user' : 'environment'))
                    }
                    className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs rounded-lg cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Сменить камеру</span>
                  </button>
                  <button
                    onClick={stopCamera}
                    className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-rose-300 text-xs rounded-lg cursor-pointer"
                  >
                    Остановить
                  </button>
                </div>
              )}
            </div>
          )}

          {/* UPLOAD MODE */}
          {activeMode === 'upload' && (
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragOver(true);
              }}
              onDragLeave={() => setDragOver(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragOver(false);
                if (e.dataTransfer.files[0]) processImageFile(e.dataTransfer.files[0]);
              }}
              className={`border-2 border-dashed rounded-2xl p-10 flex flex-col items-center justify-center text-center transition-all ${
                dragOver
                  ? 'border-emerald-400 bg-emerald-500/5'
                  : 'border-slate-700/60 hover:border-slate-600 bg-slate-900/60'
              }`}
            >
              <div className="w-14 h-14 rounded-2xl bg-slate-800 border border-slate-700 flex items-center justify-center mb-4 text-emerald-400">
                <Upload className="w-6 h-6" />
              </div>
              <h4 className="text-base font-semibold text-white mb-1">
                Перетащите фото штрих-кода или коробки
              </h4>
              <p className="text-xs text-slate-400 max-w-sm mb-4">
                Сфотографируйте штрих-код на телефоне или вставьте из буфера обмена (Ctrl+V).
              </p>
              <label className="px-4 py-2 bg-emerald-400 hover:bg-emerald-300 text-slate-950 text-xs font-bold rounded-lg cursor-pointer transition-colors shadow-sm">
                <span>Выбрать фото с телефона или ПК</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => {
                    if (e.target.files && e.target.files[0]) {
                      processImageFile(e.target.files[0]);
                    }
                  }}
                  className="hidden"
                />
              </label>
            </div>
          )}

          {/* MANUAL INPUT MODE */}
          {activeMode === 'manual' && (
            <div className="bg-slate-900/60 border border-slate-800 rounded-2xl p-6">
              <label className="block text-xs font-medium text-slate-300 mb-2">
                Введите номер штрих-кода EAN-13 или международный трек-номер посылки:
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={manualCode}
                  onChange={(e) => setManualCode(e.target.value)}
                  placeholder="Например: 001234567890 (США) или 690123456789 (Китай)"
                  className="flex-1 bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-xs text-slate-200 font-mono focus:outline-none focus:border-emerald-400"
                />
                <button
                  onClick={() => {
                    if (manualCode.trim()) handleBarcodeDetected(manualCode.trim());
                  }}
                  className="px-5 py-2.5 bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold text-xs rounded-xl cursor-pointer"
                >
                  Распознать
                </button>
              </div>
            </div>
          )}

          {/* SAMPLE CARGO PRESETS */}
          <div className="bg-slate-900/40 border border-slate-800/80 rounded-xl p-5">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
                <Zap className="w-3.5 h-3.5 text-amber-400" />
                <span>Быстрый тест реальных зарубежных грузов</span>
              </div>
              <span className="text-xs text-slate-500">Нажмите для симуляции сканирования</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {samplePresets.map((p, idx) => (
                <button
                  key={idx}
                  onClick={() => handleBarcodeDetected(p.barcode)}
                  className="text-left p-3 rounded-lg bg-slate-950 border border-slate-800 hover:border-emerald-500/50 hover:bg-slate-900 transition-all flex flex-col justify-between cursor-pointer group"
                >
                  <span className="text-xs font-medium text-slate-200 group-hover:text-emerald-400 transition-colors">
                    {p.label}
                  </span>
                  <span className="text-[11px] font-mono text-slate-500 mt-1">
                    Штрих-код: {p.barcode}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      ) : (
        /* INTAKE / REGISTRATION CARD (APPEARS INSTANTLY ON SCAN) */
        <div className="bg-slate-900 border border-emerald-500/40 rounded-2xl p-6 shadow-2xl animate-fade-in space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-4">
            <div className="flex items-center gap-3">
              <div className="text-4xl">{detectedCountry.flag}</div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-mono font-bold text-emerald-400 uppercase tracking-wider">
                    Страна: {detectedCountry.name}
                  </span>
                  <span className="text-xs text-slate-500">· {detectedCountry.source}</span>
                </div>
                <h3 className="text-xl font-bold text-white font-mono mt-0.5">
                  Штрих-код: {detectedCode}
                </h3>
              </div>
            </div>

            <button
              onClick={() => setDetectedCode(null)}
              className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white text-xs rounded-lg cursor-pointer self-start sm:self-center"
            >
              Отменить
            </button>
          </div>

          <form onSubmit={handleSaveToInventory} className="space-y-4 text-xs">
            {/* Quick Status: Приход vs Отдал */}
            <div>
              <label className="block text-slate-300 font-semibold mb-2">
                Какое действие совершить:
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <button
                  type="button"
                  onClick={() => setStatus('inbound')}
                  className={`p-3 rounded-xl border text-left cursor-pointer transition-all ${
                    status === 'inbound'
                      ? 'bg-blue-500/20 border-blue-500 text-blue-300 font-bold shadow-sm'
                      : 'bg-slate-950 border-slate-800 text-slate-400'
                  }`}
                >
                  <div className="text-sm">📥 Приход</div>
                  <div className="text-[10px] text-slate-500">Принять груз из-за рубежа</div>
                </button>

                <button
                  type="button"
                  onClick={() => setStatus('in_stock')}
                  className={`p-3 rounded-xl border text-left cursor-pointer transition-all ${
                    status === 'in_stock'
                      ? 'bg-emerald-500/20 border-emerald-500 text-emerald-300 font-bold shadow-sm'
                      : 'bg-slate-950 border-slate-800 text-slate-400'
                  }`}
                >
                  <div className="text-sm">📦 На склад</div>
                  <div className="text-[10px] text-slate-500">Положить на остаток</div>
                </button>

                <button
                  type="button"
                  onClick={() => setStatus('dispatched')}
                  className={`p-3 rounded-xl border text-left cursor-pointer transition-all ${
                    status === 'dispatched'
                      ? 'bg-amber-500/20 border-amber-500 text-amber-300 font-bold shadow-sm'
                      : 'bg-slate-950 border-slate-800 text-slate-400'
                  }`}
                >
                  <div className="text-sm">📤 Выход</div>
                  <div className="text-[10px] text-slate-500">Отгрузка со склада</div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setStatus('delivered');
                    if (!recipient) setRecipient('Клиент (Самовывоз)');
                  }}
                  className={`p-3 rounded-xl border text-left cursor-pointer transition-all ${
                    status === 'delivered'
                      ? 'bg-purple-500/20 border-purple-500 text-purple-300 font-bold shadow-sm'
                      : 'bg-slate-950 border-slate-800 text-slate-400'
                  }`}
                >
                  <div className="text-sm">🤝 Сразу Отдал</div>
                  <div className="text-[10px] text-slate-500">Вручить клиенту</div>
                </button>
              </div>
            </div>

            {/* Product details */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-slate-300 font-medium mb-1">Наименование товара:</label>
                <input
                  type="text"
                  required
                  value={productName}
                  onChange={(e) => setProductName(e.target.value)}
                  placeholder="Например: Смартфон iPhone 15, Автозапчасть, Текстиль"
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-slate-200 focus:outline-none focus:border-emerald-400"
                />
              </div>

              <div>
                <label className="block text-slate-300 font-medium mb-1">
                  {status === 'delivered' ? 'Кому отдал (ФИО / Клиент):' : 'Получатель / Заказчик:'}
                </label>
                <input
                  type="text"
                  value={recipient}
                  onChange={(e) => setRecipient(e.target.value)}
                  placeholder="ФИО клиента или курьера"
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-slate-200 focus:outline-none focus:border-emerald-400"
                />
              </div>
            </div>

            {/* Numbers: Quantity, Weight, Price */}
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-slate-400 mb-1">Количество (шт):</label>
                <input
                  type="number"
                  min="1"
                  value={quantity}
                  onChange={(e) => setQuantity(Number(e.target.value))}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-slate-200 font-mono focus:outline-none focus:border-emerald-400"
                />
              </div>
              <div>
                <label className="block text-slate-400 mb-1">Вес груза (кг):</label>
                <input
                  type="number"
                  step="0.1"
                  value={weightKg}
                  onChange={(e) => setWeightKg(e.target.value)}
                  placeholder="Например: 2.5"
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-slate-200 font-mono focus:outline-none focus:border-emerald-400"
                />
              </div>
              <div>
                <label className="block text-slate-400 mb-1">Стоимость (руб):</label>
                <input
                  type="number"
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                  placeholder="0"
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-slate-200 font-mono focus:outline-none focus:border-emerald-400"
                />
              </div>
            </div>

            {/* Warehouse location & notes */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-slate-400 mb-1">Место на складе:</label>
                <input
                  type="text"
                  value={warehouseLocation}
                  onChange={(e) => setWarehouseLocation(e.target.value)}
                  placeholder="Стеллаж A-01, Полка 2"
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-slate-200 focus:outline-none focus:border-emerald-400"
                />
              </div>
              <div>
                <label className="block text-slate-400 mb-1">Примечание / Таможня:</label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Оригинал, без брака"
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-slate-200 focus:outline-none focus:border-emerald-400"
                />
              </div>
            </div>

            {/* Submit button */}
            <div className="flex items-center justify-between pt-4 border-t border-slate-800">
              <div className="text-slate-400 flex items-center gap-1.5">
                <FileSpreadsheet className="w-4 h-4 text-emerald-400" />
                <span>Будет автоматически включено в Excel файл</span>
              </div>

              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setDetectedCode(null)}
                  className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl cursor-pointer"
                >
                  Отмена
                </button>
                <button
                  type="submit"
                  className="px-6 py-2.5 bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold rounded-xl cursor-pointer flex items-center gap-2 shadow-lg"
                >
                  <PackagePlus className="w-4 h-4" />
                  <span>Сохранить в Складской Реестр</span>
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
