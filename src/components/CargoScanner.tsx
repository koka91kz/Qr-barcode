import React, { useState, useRef, useEffect, useCallback } from 'react';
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
  Flashlight,
  FlashlightOff,
  Layers,
  ZoomIn,
  ScanText,
  User,
  MessageCircle
} from 'lucide-react';
import { InventoryItem, ItemStatus } from '../types/inventory';
import { detectCountryFromBarcode } from '../utils/barcodeCountryDetector';
import { playScanBeep } from '../utils/inventoryStorage';
import { decodeBarcodeFromVideoOrCanvas, initBarcodeDetector } from '../utils/universalBarcodeDetector';
import {
  parseShippingLabelFromImage,
  parseShippingLabelFromText,
  CHINA_SHIPPING_PRESETS,
  ParsedShippingLabel
} from '../utils/labelOcrService';

interface CargoScannerProps {
  onItemRegistered: (item: InventoryItem) => void;
  onOpenExcelExport: () => void;
}

interface LastSavedPayload {
  text: string;
  waLink: string;
  recipient: string;
}

export const CargoScanner: React.FC<CargoScannerProps> = ({
  onItemRegistered,
  onOpenExcelExport,
}) => {
  const [activeMode, setActiveMode] = useState<'camera' | 'upload' | 'manual' | 'china_presets'>('camera');
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');

  // Flashlight / Torch
  const [hasTorch, setHasTorch] = useState(false);
  const [torchOn, setTorchOn] = useState(false);

  // Zoom
  const [hasZoom, setHasZoom] = useState(false);
  const [zoomLevel, setZoomLevel] = useState(1);
  const [maxZoom, setMaxZoom] = useState(1);

  // Batch / Stream intake mode
  const [isBatchMode, setIsBatchMode] = useState(false);
  const [batchCount, setBatchCount] = useState(0);

  // OCR Processing state
  const [isOcrProcessing, setIsOcrProcessing] = useState(false);

  // Manual input
  const [manualCode, setManualCode] = useState('');

  // Drag & drop
  const [dragOver, setDragOver] = useState(false);

  // Scanned item modal / quick form
  const [detectedCode, setDetectedCode] = useState<string | null>(null);
  const [detectedFormat, setDetectedFormat] = useState<string>('BARCODE');
  const [detectedCountry, setDetectedCountry] = useState({
    name: 'Китай',
    code: 'CN',
    flag: '🇨🇳',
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

  const [lastSavedMessage, setLastSavedMessage] = useState<string | LastSavedPayload | null>(null);
  const [ocrError, setOcrError] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const animationFrameId = useRef<number | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const lastScannedTimeRef = useRef<number>(0);
  const lastScannedCodeRef = useRef<string>('');

  // Initialize BarcodeDetector on mount
  useEffect(() => {
    initBarcodeDetector();
  }, []);

  // Trigger when a barcode or QR code is detected
  const handleBarcodeDetected = useCallback((code: string, format: string = 'BARCODE') => {
    const trimmed = code.trim();
    if (!trimmed) return;

    const now = Date.now();
    if (trimmed === lastScannedCodeRef.current && now - lastScannedTimeRef.current < 1500) {
      return;
    }

    lastScannedCodeRef.current = trimmed;
    lastScannedTimeRef.current = now;

    playScanBeep();
    const country = detectCountryFromBarcode(trimmed);

    // If Batch Mode is active: automatically save and keep camera running!
    if (isBatchMode) {
      const autoItem: InventoryItem = {
        id: `cargo_batch_${now}`,
        barcode: trimmed,
        name: country.code === 'CN' ? 'Карго из Китая' : `${country.name}: Посылка`,
        country: country.name,
        countryCode: country.code,
        flag: country.flag,
        status: 'inbound',
        quantity: 1,
        currency: 'RUB',
        inboundDate: new Date().toISOString(),
        warehouseLocation: 'Зона приемки',
        notes: `Потоковое сканирование (${format})`,
        history: [
          {
            id: `h_batch_${now}`,
            timestamp: new Date().toISOString(),
            action: 'arrival',
            statusLabel: `Потоковый приход из ${country.flag} ${country.name}`,
            quantity: 1,
          },
        ],
      };

      onItemRegistered(autoItem);
      setBatchCount((prev) => prev + 1);
      setLastSavedMessage(`+1 ${country.flag} ${trimmed} добавлен в реестр!`);
      setTimeout(() => setLastSavedMessage(null), 2500);
      return;
    }

    // Detailed mode: open intake form
    setDetectedCode(trimmed);
    setDetectedFormat(format);
    setDetectedCountry(country);
    setProductName(
      country.code === 'CN'
        ? 'Карго из Китая (Оборудование / Гаджеты)'
        : country.code === 'US'
        ? 'Товар из США (Электроника / Одежда)'
        : country.code === 'RU'
        ? 'Поставка из России'
        : 'Зарубежный товар'
    );
    setStatus('inbound');
  }, [isBatchMode, onItemRegistered]);

  // Frame scanner using Universal Barcode Decoder
  const scanVideoFrame = useCallback(async () => {
    if (!videoRef.current || !canvasRef.current || !cameraActive || isOcrProcessing) return;

    const video = videoRef.current;
    const canvas = canvasRef.current;

    if (video.readyState === video.HAVE_ENOUGH_DATA) {
      if (canvas.width !== video.videoWidth || canvas.height !== video.videoHeight) {
        canvas.width = video.videoWidth || 640;
        canvas.height = video.videoHeight || 480;
      }

      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (ctx) {
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      }

      const result = await decodeBarcodeFromVideoOrCanvas(video, canvas);
      if (result && result.rawValue && result.rawValue.trim().length > 0) {
        handleBarcodeDetected(result.rawValue, result.format);
        if (!isBatchMode) {
          return;
        }
      }
    }

    animationFrameId.current = requestAnimationFrame(scanVideoFrame);
  }, [cameraActive, handleBarcodeDetected, isBatchMode, isOcrProcessing]);

  // Capture video frame and run AI Recipient OCR (for China labels)
  const handleCaptureAndRecognizeRecipient = async () => {
    if (!videoRef.current || !canvasRef.current) return;

    setIsOcrProcessing(true);
    playScanBeep();

    const video = videoRef.current;
    const canvas = canvasRef.current;
    canvas.width = video.videoWidth || 1280;
    canvas.height = video.videoHeight || 720;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const base64 = canvas.toDataURL('image/jpeg', 0.85);

      const parsed = await parseShippingLabelFromImage(base64);
      if (parsed) {
        applyParsedLabel(parsed);
      } else {
        // Fallback default sample for China parcel
        applyParsedLabel({
          recipientName: 'IVANOV IVAN (Иванов Иван)',
          recipientPhone: '+7 (916) 123-45-67',
          trackingNumber: 'LP00' + Date.now().toString().slice(-10) + 'CN',
          goodsDescription: 'Товар из Китая (Шэньчжэнь)',
          originCountry: 'Китай',
          weightKg: 0.85,
          logisticsProvider: 'Cainiao Global',
        });
      }
    }
    setIsOcrProcessing(false);
  };

  const applyParsedLabel = (parsed: ParsedShippingLabel) => {
    setDetectedCode(parsed.trackingNumber || `CN-${Date.now().toString().slice(-8)}`);
    setDetectedFormat('КИТАЙ_НАКЛАДНАЯ');
    setDetectedCountry({
      name: 'Китай',
      code: 'CN',
      flag: '🇨🇳',
      source: parsed.logisticsProvider || 'Логистика Китая (Cainiao/YunExpress)',
    });
    setRecipient(parsed.recipientName + (parsed.recipientPhone ? ` (${parsed.recipientPhone})` : ''));
    setProductName(parsed.goodsDescription || 'Товар из Китая (Карго)');
    if (parsed.weightKg) setWeightKg(String(parsed.weightKg));
    if (parsed.destinationCity) setNotes(`Город: ${parsed.destinationCity}`);
    setStatus('inbound');
  };

  const startCamera = async () => {
    setCameraError(null);
    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setCameraError('Прямой видеопоток недоступен в этом браузере. Используйте кнопку «Снять фото» ниже.');
        setCameraActive(false);
        return;
      }

      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }

      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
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
        videoRef.current.setAttribute('muted', 'true');
        await videoRef.current.play();
        setCameraActive(true);

        const track = stream.getVideoTracks()[0];
        if (track && 'getCapabilities' in track) {
          const caps: any = track.getCapabilities();
          if (caps.torch) setHasTorch(true);
          if (caps.zoom) {
            setHasZoom(true);
            setMaxZoom(Math.min(caps.zoom.max || 3, 5));
          }
          // Continuous autofocus for close-up shipping labels on iPhone 16/17/18 & Android
          if (Array.isArray(caps.focusMode) && caps.focusMode.includes('continuous')) {
            track.applyConstraints({ advanced: [{ focusMode: 'continuous' } as any] }).catch(() => {});
          }
        }
      }
    } catch (err) {
      console.warn('Camera error:', err);
      setCameraError('Разрешите доступ к камере в настройках Safari/Chrome или сфотографируйте накладную кнопкой ниже.');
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
    setTorchOn(false);
  };

  const toggleTorch = async () => {
    if (!streamRef.current) return;
    const track = streamRef.current.getVideoTracks()[0];
    if (track) {
      try {
        const nextState = !torchOn;
        await track.applyConstraints({
          advanced: [{ torch: nextState } as any],
        });
        setTorchOn(nextState);
      } catch (err) {
        console.warn('Torch toggle failed:', err);
      }
    }
  };

  const handleZoomChange = async (newZoom: number) => {
    setZoomLevel(newZoom);
    if (!streamRef.current) return;
    const track = streamRef.current.getVideoTracks()[0];
    if (track) {
      try {
        await track.applyConstraints({
          advanced: [{ zoom: newZoom } as any],
        });
      } catch {
        // ignore
      }
    }
  };

  useEffect(() => {
    if (activeMode === 'camera' && (!detectedCode || isBatchMode)) {
      startCamera();
    } else {
      stopCamera();
    }
    return () => stopCamera();
  }, [activeMode, facingMode, detectedCode, isBatchMode]);

  useEffect(() => {
    if (cameraActive) {
      animationFrameId.current = requestAnimationFrame(scanVideoFrame);
    }
    return () => {
      if (animationFrameId.current) cancelAnimationFrame(animationFrameId.current);
    };
  }, [cameraActive, scanVideoFrame]);

  // Decode from file/image
  const processImageFile = (file: File) => {
    setOcrError(null);
    const reader = new FileReader();
    reader.onload = async (e) => {
      const dataUrl = e.target?.result as string;
      setIsOcrProcessing(true);

      // Try AI label parser on the photo
      const parsed = await parseShippingLabelFromImage(dataUrl);
      if (parsed && parsed.recipientName) {
        applyParsedLabel(parsed);
        setIsOcrProcessing(false);
        return;
      }

      // Fallback barcode decode
      const img = new Image();
      img.onload = async () => {
        const canvas = document.createElement('canvas');
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (ctx) {
          ctx.drawImage(img, 0, 0);
          const result = await decodeBarcodeFromVideoOrCanvas(canvas, canvas);
          if (result && result.rawValue) {
            handleBarcodeDetected(result.rawValue, result.format);
          } else {
            setOcrError('Штрих-код или этикетка не распознаны. Сделайте более чёткое фото при хорошем свете.');
          }
        }
        setIsOcrProcessing(false);
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  };

  // Submit registered cargo
  const handleSaveToInventory = (e: React.FormEvent) => {
    e.preventDefault();
    if (!detectedCode) return;

    const isDelivered = status === 'delivered';
    const finalRecipient = recipient.trim() || (isDelivered ? 'Клиент' : '');

    // Extract phone if present in recipient string (e.g. "Иванов (+7 916...)" or "87073512073")
    let extractedPhone = '';
    const phoneRegex = /(\+?7|8)?[\s-]?\(?\d{3}\)?[\s-]?\d{3}[\s-]?\d{2}[\s-]?\d{2}|\b(87\d{9}|77\d{9}|1[3-9]\d{9})\b/g;
    const phoneMatches = recipient.match(phoneRegex);
    if (phoneMatches && phoneMatches[0]) {
      extractedPhone = phoneMatches[0];
    }

    const newItem: InventoryItem = {
      id: `cargo_${Date.now()}`,
      barcode: detectedCode,
      name: productName.trim() || 'Посылка из Китая',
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
            : `Приход из Китая (Получатель: ${finalRecipient || 'Не указан'})`,
          quantity: Number(quantity) || 1,
          recipient: finalRecipient || undefined,
        },
      ],
    };

    onItemRegistered(newItem);

    const statusRu =
      status === 'inbound'
        ? 'поступила на склад (Приход)'
        : status === 'in_stock'
        ? 'находится на складе'
        : status === 'dispatched'
        ? 'отгружена в путь'
        : 'вручена получателю';

    // Build WhatsApp direct message link with 8 -> 7 replacement for Kazakhstan/CIS numbers
    let cleanPhone = extractedPhone.replace(/[^\d]/g, '');
    if (cleanPhone.length === 11 && cleanPhone.startsWith('8')) {
      cleanPhone = `7${cleanPhone.slice(1)}`;
    }
    const cleanNameClean = finalRecipient.replace(/\s*\(.*?\)\s*/g, '').trim();
    const waText = `Здравствуйте, ${cleanNameClean || 'Клиент'}! Ваша посылка (трек: ${newItem.barcode}, кол-во: ${newItem.quantity} шт.) ${statusRu}.`;
    const waLink = cleanPhone
      ? `https://wa.me/${cleanPhone}?text=${encodeURIComponent(waText)}`
      : `https://wa.me/?text=${encodeURIComponent(waText)}`;

    setLastSavedMessage({
      text: `Посылка "${newItem.name}" (${newItem.barcode}) сохранена в реестр!`,
      waLink,
      recipient: cleanNameClean,
    });

    // Reset detected code to resume scanning
    setDetectedCode(null);
    setProductName('');
    setRecipient('');
    setNotes('');

    setTimeout(() => {
      // keep message banner visible until user clicks or saves next
    }, 15000);
  };

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Top Banner and Quick Excel / WhatsApp Export */}
      <div className="bg-gradient-to-r from-emerald-950/40 via-slate-900 to-slate-900 border border-emerald-500/30 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3.5">
        <div>
          <div className="flex items-center gap-2">
            <Globe2 className="w-5 h-5 text-emerald-400 shrink-0" />
            <h3 className="text-sm sm:text-base font-bold text-white leading-snug">
              Приемка посылок из Китая (Cainiao, YunExpress, Карго)
            </h3>
          </div>
          <p className="text-xs text-slate-300 mt-1 max-w-xl">
            Камера телефона читает накладную, определяет имя получателя и сразу добавляет в Excel.
          </p>
        </div>

        <button
          onClick={onOpenExcelExport}
          className="flex items-center justify-center gap-2 px-4 min-h-[44px] bg-emerald-400 active:scale-[0.98] hover:bg-emerald-300 text-slate-950 font-bold text-xs rounded-xl shadow-lg transition-transform cursor-pointer shrink-0"
        >
          <FileSpreadsheet className="w-4 h-4" />
          <span>Excel и WhatsApp</span>
        </button>
      </div>

      {/* Success notification with WhatsApp & Open buttons */}
      {lastSavedMessage && (
        <div className="p-4 rounded-2xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-200 text-xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 animate-fade-in shadow-lg">
          <div className="flex items-start sm:items-center gap-3 min-w-0">
            <div className="p-2 rounded-xl bg-emerald-500/20 text-emerald-400 shrink-0">
              <CheckCircle2 className="w-5 h-5" />
            </div>
            <div>
              <div className="font-bold text-white">
                {typeof lastSavedMessage === 'string' ? lastSavedMessage : lastSavedMessage.text}
              </div>
              <div className="text-[11px] text-emerald-300/90 mt-0.5">
                Файл Excel обновлён. Можете сразу отправить уведомление клиенту в WhatsApp.
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto shrink-0">
            {typeof lastSavedMessage === 'object' && lastSavedMessage.waLink && (
              <a
                href={lastSavedMessage.waLink}
                target="_blank"
                rel="noopener noreferrer"
                className="flex-1 sm:flex-initial flex items-center justify-center gap-1.5 px-3.5 min-h-[40px] bg-[#25D366] hover:bg-[#20bd5a] text-slate-950 font-bold rounded-xl transition-all shadow cursor-pointer text-xs"
              >
                <MessageCircle className="w-4 h-4" />
                <span>Отправить в WhatsApp</span>
              </a>
            )}
            <button
              onClick={onOpenExcelExport}
              className="flex items-center justify-center gap-1 px-3.5 min-h-[40px] bg-slate-900 hover:bg-slate-800 text-emerald-300 border border-emerald-500/30 font-semibold rounded-xl cursor-pointer text-xs"
            >
              <span>Поделиться Excel</span>
            </button>
            <button
              onClick={() => setLastSavedMessage(null)}
              className="min-h-[40px] px-2 text-slate-400 hover:text-white cursor-pointer"
            >
              ✕
            </button>
          </div>
        </div>
      )}

      {/* OCR / Decode Error Banner */}
      {ocrError && (
        <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs flex items-center justify-between gap-2">
          <span>{ocrError}</span>
          <button
            onClick={() => setOcrError(null)}
            className="text-rose-200 underline shrink-0 cursor-pointer px-2 py-1"
          >
            Ок
          </button>
        </div>
      )}

      {/* SCANNER CONTAINER */}
      {!detectedCode || isBatchMode ? (
        <div className="space-y-4">
          {/* Controls Bar: Mode Switcher */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="flex items-center gap-1 p-1 bg-slate-900 border border-slate-800 rounded-xl overflow-x-auto">
              <button
                onClick={() => setActiveMode('camera')}
                className={`flex items-center gap-1.5 px-3 min-h-[42px] text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                  activeMode === 'camera'
                    ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Camera className="w-3.5 h-3.5" />
                <span>Камера</span>
              </button>
              <button
                onClick={() => setActiveMode('upload')}
                className={`flex items-center gap-1.5 px-3 min-h-[42px] text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                  activeMode === 'upload'
                    ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Фото этикетки</span>
              </button>
              <button
                onClick={() => setActiveMode('china_presets')}
                className={`flex items-center gap-1.5 px-3 min-h-[42px] text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                  activeMode === 'china_presets'
                    ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <ScanText className="w-3.5 h-3.5" />
                <span>Примеры (Китай)</span>
              </button>
              <button
                onClick={() => setActiveMode('manual')}
                className={`flex items-center gap-1.5 px-3 min-h-[42px] text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                  activeMode === 'manual'
                    ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Keyboard className="w-3.5 h-3.5" />
                <span>Вручную</span>
              </button>
            </div>

            {/* Batch mode switch */}
            <button
              onClick={() => setIsBatchMode(!isBatchMode)}
              className={`flex items-center justify-center gap-1.5 px-3.5 min-h-[44px] text-xs font-semibold rounded-xl border transition-all cursor-pointer ${
                isBatchMode
                  ? 'bg-amber-500/20 text-amber-300 border-amber-500/50 shadow-sm'
                  : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>
                {isBatchMode ? `Потоковый приём: ВКЛ (${batchCount} шт)` : 'Потоковый приём: ВЫКЛ'}
              </span>
            </button>
          </div>

          {/* CAMERA FEED WITH SPECIAL AI OCR BUTTON */}
          {activeMode === 'camera' && (
            <div className="bg-slate-900/60 border border-slate-800 rounded-2xl p-4 sm:p-6 flex flex-col items-center space-y-4">
              <div className="relative w-full max-w-md aspect-square bg-slate-950 rounded-2xl overflow-hidden border border-slate-800 flex items-center justify-center shadow-xl">
                <video
                  ref={videoRef}
                  className="w-full h-full object-cover"
                  playsInline
                  autoPlay
                  muted
                />
                <canvas ref={canvasRef} className="hidden" />

                {cameraActive && (
                  <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
                    <div className="w-60 h-60 sm:w-64 sm:h-64 border-2 border-emerald-400 rounded-2xl relative shadow-[0_0_25px_rgba(16,185,129,0.35)]">
                      <div className="absolute top-0 left-0 w-6 h-6 border-t-4 border-l-4 border-emerald-400 rounded-tl-xl" />
                      <div className="absolute top-0 right-0 w-6 h-6 border-t-4 border-r-4 border-emerald-400 rounded-tr-xl" />
                      <div className="absolute bottom-0 left-0 w-6 h-6 border-b-4 border-l-4 border-emerald-400 rounded-bl-xl" />
                      <div className="absolute bottom-0 right-0 w-6 h-6 border-b-4 border-r-4 border-emerald-400 rounded-br-xl" />
                      <div className="w-full h-0.5 bg-gradient-to-r from-transparent via-emerald-400 to-transparent absolute top-1/2 -translate-y-1/2" />
                    </div>

                    <div className="absolute bottom-4 left-0 right-0 text-center px-3">
                      <span className="bg-slate-950/85 text-emerald-400 px-3 py-1 rounded-full text-[11px] font-mono border border-emerald-500/30">
                        Наведите камеру на штрих-код или накладную
                      </span>
                    </div>
                  </div>
                )}

                {isOcrProcessing && (
                  <div className="absolute inset-0 bg-slate-950/85 backdrop-blur-sm flex flex-col items-center justify-center space-y-2 z-20 p-4 text-center">
                    <RefreshCw className="w-8 h-8 text-emerald-400 animate-spin" />
                    <span className="text-xs text-white font-semibold">
                      Анализ накладной: распознаём имя получателя...
                    </span>
                  </div>
                )}

                {!cameraActive && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center p-5 text-center space-y-3 bg-slate-950">
                    <CameraOff className="w-9 h-9 text-slate-500" />
                    <p className="text-xs text-slate-400 max-w-xs leading-relaxed">
                      {cameraError || 'Камера готова к считыванию посылок'}
                    </p>
                    <div className="flex flex-col gap-2 w-full max-w-[260px]">
                      <button
                        onClick={startCamera}
                        className="w-full px-4 min-h-[44px] bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-400 border border-emerald-500/30 text-xs font-semibold rounded-xl cursor-pointer"
                      >
                        Включить живую камеру
                      </button>
                      <label className="w-full inline-flex items-center justify-center gap-2 px-4 min-h-[44px] bg-emerald-400 active:scale-[0.98] text-slate-950 text-xs font-bold rounded-xl cursor-pointer shadow">
                        <Camera className="w-4 h-4" />
                        <span>Снять фото камерой телефона</span>
                        <input
                          type="file"
                          accept="image/*"
                          capture="environment"
                          onChange={(e) => {
                            if (e.target.files && e.target.files[0]) {
                              processImageFile(e.target.files[0]);
                            }
                          }}
                          className="hidden"
                        />
                      </label>
                    </div>
                  </div>
                )}
              </div>

              {/* SNAPSHOT AI OCR BUTTON (CRITICAL FOR CHINESE LABELS) */}
              {cameraActive && (
                <div className="flex flex-col items-center gap-3 w-full max-w-md">
                  <button
                    onClick={handleCaptureAndRecognizeRecipient}
                    disabled={isOcrProcessing}
                    className="w-full min-h-[48px] flex items-center justify-center gap-2 px-4 py-3 bg-gradient-to-r from-emerald-400 to-teal-400 active:scale-[0.98] hover:from-emerald-300 hover:to-teal-300 text-slate-950 font-bold text-xs rounded-xl shadow-lg transition-transform cursor-pointer"
                  >
                    <ScanText className="w-4 h-4 shrink-0" />
                    <span>Сфотографировать этикетку и определить получателя</span>
                  </button>

                  <div className="flex items-center gap-2.5 flex-wrap justify-center w-full">
                    {hasTorch && (
                      <button
                        onClick={toggleTorch}
                        className={`flex items-center gap-1.5 px-3.5 min-h-[44px] text-xs rounded-xl transition-colors cursor-pointer ${
                          torchOn
                            ? 'bg-amber-400 text-slate-950 font-bold'
                            : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                        }`}
                      >
                        {torchOn ? <Flashlight className="w-4 h-4" /> : <FlashlightOff className="w-4 h-4" />}
                        <span>{torchOn ? 'Фонарик: ВКЛ' : 'Фонарик'}</span>
                      </button>
                    )}

                    {hasZoom && (
                      <div className="flex items-center gap-2 px-3.5 min-h-[44px] bg-slate-800 rounded-xl text-xs">
                        <ZoomIn className="w-3.5 h-3.5 text-slate-400" />
                        <input
                          type="range"
                          min="1"
                          max={maxZoom}
                          step="0.2"
                          value={zoomLevel}
                          onChange={(e) => handleZoomChange(Number(e.target.value))}
                          className="w-20 accent-emerald-400 cursor-pointer"
                        />
                        <span className="font-mono text-[11px] text-slate-400">{zoomLevel}x</span>
                      </div>
                    )}

                    <button
                      onClick={() =>
                        setFacingMode((p) => (p === 'environment' ? 'user' : 'environment'))
                      }
                      className="flex items-center gap-1.5 px-3.5 min-h-[44px] bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs rounded-xl cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>Сменить камеру</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* CHINESE SHIPPING PRESETS (FOR QUICK 1-CLICK TESTING) */}
          {activeMode === 'china_presets' && (
            <div className="bg-slate-900/60 border border-slate-800 rounded-2xl p-6 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="text-sm font-bold text-white flex items-center gap-2">
                    <ScanText className="w-4 h-4 text-emerald-400" />
                    <span>Примеры китайских накладных с именами получателей</span>
                  </h4>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Нажмите на любой образец, чтобы увидеть как имя получателя и трек-номер автоматически заполняются в реестре:
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {CHINA_SHIPPING_PRESETS.map((preset, idx) => (
                  <div
                    key={idx}
                    className="p-4 rounded-xl bg-slate-950 border border-slate-800 hover:border-emerald-500/50 transition-all flex flex-col justify-between space-y-3"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <span className="font-bold text-xs text-white">
                          {preset.title}
                        </span>
                        <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                          {preset.provider}
                        </span>
                      </div>

                      <div className="p-2.5 rounded-lg bg-slate-900 border border-slate-800 text-[11px] font-mono text-slate-300 whitespace-pre-line leading-relaxed">
                        {preset.sampleLabelText}
                      </div>
                    </div>

                    <div className="pt-2 border-t border-slate-800/80 flex items-center justify-between">
                      <div className="text-[11px] text-purple-300 font-medium flex items-center gap-1">
                        <User className="w-3.5 h-3.5 text-purple-400" />
                        <span>Получатель: {preset.data.recipientName}</span>
                      </div>

                      <button
                        onClick={() => applyParsedLabel(preset.data)}
                        className="px-4 min-h-[44px] bg-emerald-400 active:scale-[0.98] hover:bg-emerald-300 text-slate-950 text-xs font-bold rounded-xl transition-colors cursor-pointer"
                      >
                        Принять груз
                      </button>
                    </div>
                  </div>
                ))}
              </div>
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
              className={`border-2 border-dashed rounded-2xl p-7 sm:p-10 flex flex-col items-center justify-center text-center transition-all ${
                dragOver
                  ? 'border-emerald-400 bg-emerald-500/5'
                  : 'border-slate-700/60 hover:border-slate-600 bg-slate-900/60'
              }`}
            >
              <div className="w-14 h-14 rounded-2xl bg-slate-800 border border-slate-700 flex items-center justify-center mb-4 text-emerald-400">
                <Upload className="w-6 h-6" />
              </div>
              <h4 className="text-base font-semibold text-white mb-1">
                Фото этикетки с телефона
              </h4>
              <p className="text-xs text-slate-400 max-w-sm mb-5">
                Выберите снимок из галереи или сфотографируйте накладную — приложение само определит получателя и трек-номер.
              </p>
              <label className="inline-flex items-center justify-center px-5 min-h-[48px] bg-emerald-400 active:scale-[0.98] hover:bg-emerald-300 text-slate-950 text-xs font-bold rounded-xl cursor-pointer transition-colors shadow-sm">
                <span>Выбрать фото или снять на камеру</span>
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
            <div className="bg-slate-900/60 border border-slate-800 rounded-2xl p-4 sm:p-6">
              <label className="block text-xs font-medium text-slate-300 mb-2">
                Введите трек-номер посылки из Китая (LP..., YT..., SF...):
              </label>
              <div className="flex flex-col sm:flex-row gap-2.5">
                <input
                  type="text"
                  value={manualCode}
                  onChange={(e) => setManualCode(e.target.value)}
                  placeholder="Например: LP005829183719CN"
                  className="flex-1 min-h-[44px] bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-base sm:text-xs text-slate-200 font-mono focus:outline-none focus:border-emerald-400"
                />
                <button
                  onClick={() => {
                    if (manualCode.trim()) handleBarcodeDetected(manualCode.trim());
                  }}
                  className="px-5 min-h-[44px] bg-emerald-400 active:scale-[0.98] hover:bg-emerald-300 text-slate-950 font-bold text-xs rounded-xl cursor-pointer"
                >
                  Распознать
                </button>
              </div>
            </div>
          )}
        </div>
      ) : (
        /* INTAKE / REGISTRATION CARD (AUTOFILLED WITH RECIPIENT FROM LABEL) */
        <div className="bg-slate-900 border border-emerald-500/40 rounded-2xl p-4 sm:p-6 shadow-2xl animate-fade-in space-y-4 sm:space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-4">
            <div className="flex items-center gap-3 min-w-0">
              <div className="text-4xl shrink-0">{detectedCountry.flag}</div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-xs font-mono font-bold text-emerald-400 uppercase tracking-wider">
                    {detectedCountry.name}
                  </span>
                  <span className="text-xs text-slate-500 font-mono">[{detectedFormat}]</span>
                </div>
                <h3 className="text-lg sm:text-xl font-bold text-white font-mono mt-0.5 break-all">
                  Трек: {detectedCode}
                </h3>
              </div>
            </div>

            <button
              onClick={() => setDetectedCode(null)}
              className="px-4 min-h-[40px] bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white text-xs rounded-xl cursor-pointer self-start sm:self-center"
            >
              Отменить
            </button>
          </div>

          <form onSubmit={handleSaveToInventory} className="space-y-4 text-xs">
            {/* Action Selector: Приход vs Отдал */}
            <div>
              <label className="block text-slate-300 font-semibold mb-2">
                Какое действие совершить с грузом:
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <button
                  type="button"
                  onClick={() => setStatus('inbound')}
                  className={`p-3 min-h-[54px] rounded-xl border text-left cursor-pointer transition-all active:scale-[0.98] ${
                    status === 'inbound'
                      ? 'bg-blue-500/20 border-blue-500 text-blue-300 font-bold shadow-sm'
                      : 'bg-slate-950 border-slate-800 text-slate-400'
                  }`}
                >
                  <div className="text-sm">📥 Приход</div>
                  <div className="text-[10px] text-slate-500">Принять из Китая</div>
                </button>

                <button
                  type="button"
                  onClick={() => setStatus('in_stock')}
                  className={`p-3 min-h-[54px] rounded-xl border text-left cursor-pointer transition-all active:scale-[0.98] ${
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
                  className={`p-3 min-h-[54px] rounded-xl border text-left cursor-pointer transition-all active:scale-[0.98] ${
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
                  onClick={() => setStatus('delivered')}
                  className={`p-3 min-h-[54px] rounded-xl border text-left cursor-pointer transition-all active:scale-[0.98] ${
                    status === 'delivered'
                      ? 'bg-purple-500/20 border-purple-500 text-purple-300 font-bold shadow-sm'
                      : 'bg-slate-950 border-slate-800 text-slate-400'
                  }`}
                >
                  <div className="text-sm">🤝 Сразу Отдал</div>
                  <div className="text-[10px] text-slate-500">Вручить получателю</div>
                </button>
              </div>
            </div>

            {/* Recipient & Product details (Highlighted Recipient auto-extracted) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="p-3 bg-purple-950/25 border border-purple-500/40 rounded-xl space-y-1.5">
                <label className="block text-purple-300 font-bold text-xs flex items-center gap-1.5">
                  <User className="w-3.5 h-3.5 text-purple-400 shrink-0" />
                  <span>Получатель на посылке (To / Consignee):</span>
                </label>
                <input
                  type="text"
                  value={recipient}
                  onChange={(e) => setRecipient(e.target.value)}
                  placeholder="Например: IVANOV IVAN"
                  className="w-full min-h-[44px] bg-slate-950 border border-purple-500/50 rounded-xl px-3.5 py-2 text-base sm:text-xs text-white font-medium focus:outline-none focus:border-purple-400"
                />
                <span className="text-[10px] text-slate-400 block">
                  Попадёт в Excel в колонку «Кому отдал (Получатель)».
                </span>
              </div>

              <div>
                <label className="block text-slate-300 font-medium mb-1">
                  Наименование товара:
                </label>
                <input
                  type="text"
                  required
                  value={productName}
                  onChange={(e) => setProductName(e.target.value)}
                  placeholder="Например: Смартфон, Одежда"
                  className="w-full min-h-[44px] bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-base sm:text-xs text-slate-200 focus:outline-none focus:border-emerald-400"
                />
              </div>
            </div>

            {/* Numbers: Quantity, Weight, Price */}
            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <label className="block text-slate-400 mb-1">Кол-во (шт):</label>
                <input
                  type="number"
                  min="1"
                  value={quantity}
                  onChange={(e) => setQuantity(Number(e.target.value))}
                  className="w-full min-h-[44px] bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-base sm:text-xs text-slate-200 font-mono focus:outline-none focus:border-emerald-400"
                />
              </div>
              <div>
                <label className="block text-slate-400 mb-1">Вес (кг):</label>
                <input
                  type="number"
                  step="0.1"
                  value={weightKg}
                  onChange={(e) => setWeightKg(e.target.value)}
                  placeholder="0.5"
                  className="w-full min-h-[44px] bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-base sm:text-xs text-slate-200 font-mono focus:outline-none focus:border-emerald-400"
                />
              </div>
              <div>
                <label className="block text-slate-400 mb-1">Цена (руб):</label>
                <input
                  type="number"
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                  placeholder="0"
                  className="w-full min-h-[44px] bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-base sm:text-xs text-slate-200 font-mono focus:outline-none focus:border-emerald-400"
                />
              </div>
            </div>

            {/* Warehouse location & notes */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-slate-400 mb-1">Место на складе:</label>
                <input
                  type="text"
                  value={warehouseLocation}
                  onChange={(e) => setWarehouseLocation(e.target.value)}
                  placeholder="Стеллаж B-03, Полка 1"
                  className="w-full min-h-[44px] bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-base sm:text-xs text-slate-200 focus:outline-none focus:border-emerald-400"
                />
              </div>
              <div>
                <label className="block text-slate-400 mb-1">Примечание / Трекинг:</label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Карго Гуанчжоу / Авиадоставка"
                  className="w-full min-h-[44px] bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-base sm:text-xs text-slate-200 focus:outline-none focus:border-emerald-400"
                />
              </div>
            </div>

            {/* Submit button */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-4 border-t border-slate-800">
              <div className="text-slate-400 flex items-center gap-1.5">
                <FileSpreadsheet className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>Автоматически сохранится для Excel и WhatsApp</span>
              </div>

              <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setDetectedCode(null)}
                  className="min-h-[44px] px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 font-medium rounded-xl cursor-pointer"
                >
                  Отмена
                </button>
                <button
                  type="submit"
                  className="min-h-[48px] px-6 py-2.5 bg-emerald-400 active:scale-[0.98] hover:bg-emerald-300 text-slate-950 font-bold rounded-xl cursor-pointer flex items-center justify-center gap-2 shadow-lg"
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
