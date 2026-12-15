import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  Camera,
  Upload,
  Keyboard,
  RefreshCw,
  CameraOff,
  CheckCircle2,
  PackagePlus,
  Globe2,
  FileSpreadsheet,
  Flashlight,
  FlashlightOff,
  Layers,
  ZoomIn,
  ScanText,
  User,
  MessageCircle,
  Phone,
  Tag,
  Calculator,
  FileText,
  Sparkles
} from 'lucide-react';
import {
  CurrencyCode,
  InventoryItem,
  ItemStatus,
  PaymentStatus,
  WarehouseTariffSettings,
} from '../types/inventory';
import { detectCountryFromBarcode } from '../utils/barcodeCountryDetector';
import {
  calculateTariffCost,
  getCurrencySymbol,
  playScanBeep,
} from '../utils/inventoryStorage';
import { decodeBarcodeFromVideoOrCanvas, initBarcodeDetector } from '../utils/universalBarcodeDetector';
import {
  parseShippingLabelFromImage,
  extractPhoneAndCodeFromRecipient,
  CHINA_SHIPPING_PRESETS,
  ParsedShippingLabel
} from '../utils/labelOcrService';
import {
  buildParcelWhatsAppLink,
  exportInventoryToCsvBom,
  normalizeWhatsAppPhone,
} from '../utils/excelService';

interface CargoScannerProps {
  items: InventoryItem[];
  tariffSettings: WarehouseTariffSettings;
  onItemRegistered: (item: InventoryItem) => void;
  onOpenExcelExport: () => void;
  onOpenTariffModal: () => void;
}

interface LastSavedPayload {
  text: string;
  waLink: string;
  recipient: string;
  savedItem: InventoryItem;
}

export const CargoScanner: React.FC<CargoScannerProps> = ({
  items,
  tariffSettings,
  onItemRegistered,
  onOpenExcelExport,
  onOpenTariffModal,
}) => {
  const [activeMode, setActiveMode] = useState<'camera' | 'upload' | 'manual' | 'china_presets'>('camera');
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');

  // Flashlight / Torch & Zoom
  const [hasTorch, setHasTorch] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [hasZoom, setHasZoom] = useState(false);
  const [zoomLevel, setZoomLevel] = useState(1);
  const [maxZoom, setMaxZoom] = useState(1);

  // Batch / Stream intake & Auto-OCR on Barcode Scan
  const [isBatchMode, setIsBatchMode] = useState(false);
  const [batchCount, setBatchCount] = useState(0);
  const [autoLabelOcrOnScan, setAutoLabelOcrOnScan] = useState(true);

  // OCR Processing state
  const [isOcrProcessing, setIsOcrProcessing] = useState(false);
  const [isBackgroundOcr, setIsBackgroundOcr] = useState(false);

  // Manual input
  const [manualCode, setManualCode] = useState('');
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
  const [currency, setCurrency] = useState<CurrencyCode>(tariffSettings.defaultCurrency);
  const [paymentStatus, setPaymentStatus] = useState<PaymentStatus>('unpaid');
  const [status, setStatus] = useState<ItemStatus>('inbound');
  const [recipient, setRecipient] = useState('');
  const [phone, setPhone] = useState('');
  const [clientCode, setClientCode] = useState('');
  const [warehouseLocation, setWarehouseLocation] = useState('Стеллаж A-01');
  const [notes, setNotes] = useState('');

  const [lastSavedMessage, setLastSavedMessage] = useState<string | LastSavedPayload | null>(null);
  const [csvExportNotice, setCsvExportNotice] = useState<string | null>(null);
  const [ocrError, setOcrError] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const animationFrameId = useRef<number | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const lastScannedTimeRef = useRef<number>(0);
  const lastScannedCodeRef = useRef<string>('');

  useEffect(() => {
    setCurrency(tariffSettings.defaultCurrency);
  }, [tariffSettings.defaultCurrency]);

  useEffect(() => {
    initBarcodeDetector();
  }, []);

  const applyWeightWithTariff = useCallback(
    (rawWeight: string) => {
      setWeightKg(rawWeight);
      const w = parseFloat(rawWeight);
      if (tariffSettings.autoCalculateCost && !Number.isNaN(w) && w > 0) {
        const calc = calculateTariffCost(w, tariffSettings);
        setPrice(String(calc));
        setCurrency(tariffSettings.defaultCurrency);
      }
    },
    [tariffSettings]
  );

  const applyParsedLabel = useCallback(
    (parsed: ParsedShippingLabel, preserveScannedCode?: string) => {
      const targetCode =
        preserveScannedCode ||
        parsed.trackingNumber ||
        `CN-${Date.now().toString().slice(-8)}`;
      const country = detectCountryFromBarcode(targetCode);

      setDetectedCode(targetCode);
      setDetectedFormat(preserveScannedCode ? 'ШТРИХКОД + AI-ЭТИКЕТКА' : 'КИТАЙ_НАКЛАДНАЯ');
      setDetectedCountry(
        country.code !== 'UNKNOWN'
          ? country
          : {
              name: parsed.originCountry || 'Китай',
              code: 'CN',
              flag: '🇨🇳',
              source: parsed.logisticsProvider || 'Логистика Китая (Yunda/Cainiao)',
            }
      );

      const cleanExtracted = extractPhoneAndCodeFromRecipient(parsed.recipientName || '');
      const finalPhone = normalizeWhatsAppPhone(parsed.recipientPhone || cleanExtracted.phone);
      const finalCode = (parsed.clientCode || cleanExtracted.clientCode || '').toUpperCase();
      const finalName = cleanExtracted.cleanName || parsed.recipientName || '';

      if (finalName) setRecipient(finalName);
      if (finalPhone) setPhone(finalPhone);
      if (finalCode) setClientCode(finalCode);

      if (parsed.goodsDescription) setProductName(parsed.goodsDescription);
      if (parsed.quantity && parsed.quantity > 0) setQuantity(parsed.quantity);

      if (parsed.weightKg && parsed.weightKg > 0) {
        applyWeightWithTariff(String(parsed.weightKg));
      }

      const noteParts: string[] = [];
      if (parsed.logisticsProvider) noteParts.push(parsed.logisticsProvider);
      if (parsed.destinationCity) noteParts.push(`Город: ${parsed.destinationCity}`);
      if (noteParts.length > 0) setNotes(noteParts.join(' · '));
      setStatus('inbound');
    },
    [applyWeightWithTariff]
  );

  // Trigger when a barcode or QR code is detected
  const handleBarcodeDetected = useCallback(
    (code: string, format: string = 'BARCODE', snapshotBase64?: string) => {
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

      // Stream batch mode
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
          currency: tariffSettings.defaultCurrency,
          paymentStatus: 'unpaid',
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

      // Detailed intake form opens immediately
      setDetectedCode(trimmed);
      setDetectedFormat(format);
      setDetectedCountry(country);
      setProductName(
        country.code === 'CN'
          ? 'Карго из Китая'
          : country.code === 'US'
          ? 'Товар из США'
          : country.code === 'RU'
          ? 'Поставка из России'
          : 'Зарубежный товар'
      );
      setStatus('inbound');
      setPaymentStatus('unpaid');
      setCurrency(tariffSettings.defaultCurrency);

      // Auto-capture and recognize recipient/phone/cargo code/qty from the same frame!
      if (snapshotBase64 && autoLabelOcrOnScan) {
        setIsBackgroundOcr(true);
        parseShippingLabelFromImage(snapshotBase64)
          .then((parsed) => {
            if (parsed) {
              applyParsedLabel(parsed, trimmed);
            }
          })
          .finally(() => {
            setIsBackgroundOcr(false);
          });
      }
    },
    [
      applyParsedLabel,
      autoLabelOcrOnScan,
      isBatchMode,
      onItemRegistered,
      tariffSettings.defaultCurrency,
    ]
  );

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
        let snapshot: string | undefined;
        if (autoLabelOcrOnScan && !isBatchMode) {
          try {
            snapshot = canvas.toDataURL('image/jpeg', 0.85);
          } catch {
            // ignore snapshot failure
          }
        }
        handleBarcodeDetected(result.rawValue, result.format, snapshot);
        if (!isBatchMode) {
          return;
        }
      }
    }

    animationFrameId.current = requestAnimationFrame(scanVideoFrame);
  }, [autoLabelOcrOnScan, cameraActive, handleBarcodeDetected, isBatchMode, isOcrProcessing]);

  // Manual 1-tap snapshot OCR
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
      const base64 = canvas.toDataURL('image/jpeg', 0.88);
      const parsed = await parseShippingLabelFromImage(base64);
      if (parsed) {
        applyParsedLabel(parsed);
      } else {
        setOcrError('Не удалось разобрать текст на снимке. Введите трек или сфотографируйте ближе.');
      }
    }
    setIsOcrProcessing(false);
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
        await track.applyConstraints({ advanced: [{ torch: nextState } as any] });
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
        await track.applyConstraints({ advanced: [{ zoom: newZoom } as any] });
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

      const parsed = await parseShippingLabelFromImage(dataUrl);
      if (parsed && (parsed.recipientName || parsed.trackingNumber)) {
        applyParsedLabel(parsed);
        setIsOcrProcessing(false);
        return;
      }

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
            handleBarcodeDetected(result.rawValue, result.format, dataUrl);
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
    const parsedFromInput = extractPhoneAndCodeFromRecipient(recipient);
    const finalRecipient = parsedFromInput.cleanName || recipient.trim() || (isDelivered ? 'Клиент' : '');
    const finalPhone = normalizeWhatsAppPhone(phone || parsedFromInput.phone);
    const finalClientCode = (clientCode || parsedFromInput.clientCode).trim().toUpperCase();
    const numericPrice = price ? Number(price) : undefined;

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
      price: numericPrice,
      currency,
      paymentStatus,
      paidAmount: paymentStatus === 'paid' && numericPrice ? numericPrice : 0,
      inboundDate: new Date().toISOString(),
      outboundDate: isDelivered ? new Date().toISOString() : undefined,
      recipient: finalRecipient,
      phone: finalPhone || undefined,
      clientCode: finalClientCode || undefined,
      warehouseLocation: warehouseLocation.trim(),
      notes: notes.trim(),
      history: [
        {
          id: `h_${Date.now()}`,
          timestamp: new Date().toISOString(),
          action: isDelivered ? 'handed_over' : 'arrival',
          statusLabel: isDelivered
            ? `Сразу отдал клиенту: ${finalRecipient}`
            : `Приход (${detectedCountry.name}${finalRecipient ? `, ${finalRecipient}` : ''})`,
          quantity: Number(quantity) || 1,
          recipient: finalRecipient || undefined,
        },
      ],
    };

    onItemRegistered(newItem);

    const waLink = buildParcelWhatsAppLink(newItem);

    setCsvExportNotice(null);
    setLastSavedMessage({
      text: `Посылка "${newItem.name}" (${newItem.barcode}) сохранена!`,
      waLink,
      recipient: finalRecipient,
      savedItem: newItem,
    });

    // Reset detected form
    setDetectedCode(null);
    setProductName('');
    setRecipient('');
    setPhone('');
    setClientCode('');
    setQuantity(1);
    setWeightKg('');
    setPrice('');
    setNotes('');
  };

  const handleQuickCsvSave = async (shareSheet: boolean) => {
    const res = await exportInventoryToCsvBom(items, undefined, shareSheet);
    if (res.success) {
      setCsvExportNotice(`${res.fileName}: ${res.locationDescription}`);
    }
  };

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Top Banner and Quick Actions */}
      <div className="bg-gradient-to-r from-emerald-950/40 via-slate-900 to-slate-900 border border-emerald-500/30 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3.5">
        <div>
          <div className="flex items-center gap-2">
            <Globe2 className="w-5 h-5 text-emerald-400 shrink-0" />
            <h3 className="text-sm sm:text-base font-bold text-white leading-snug">
              Приемка карго из Китая (Yunda, Cainiao, ZTO)
            </h3>
          </div>
          <p className="text-xs text-slate-300 mt-1 max-w-xl">
            При наведении на штрих-код камера сама считывает код, страну, карго-номер, имя, телефон и количество мест.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={onOpenTariffModal}
            className="flex items-center justify-center gap-1.5 px-3 min-h-[44px] bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 font-semibold text-xs rounded-xl cursor-pointer whitespace-nowrap"
          >
            <Calculator className="w-4 h-4 text-emerald-400" />
            <span>
              Тариф: ${tariffSettings.ratePerKgUsd}/кг
            </span>
          </button>

          <button
            onClick={onOpenExcelExport}
            className="flex items-center justify-center gap-2 px-4 min-h-[44px] bg-emerald-400 active:scale-[0.98] hover:bg-emerald-300 text-slate-950 font-bold text-xs rounded-xl shadow-lg transition-transform cursor-pointer whitespace-nowrap"
          >
            <FileSpreadsheet className="w-4 h-4" />
            <span>Excel и WhatsApp</span>
          </button>
        </div>
      </div>

      {/* Success notification with WhatsApp, CSV UTF-8 BOM & Share */}
      {lastSavedMessage && (
        <div className="p-4 rounded-2xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-200 text-xs space-y-3 shadow-lg">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
            <div className="flex items-start sm:items-center gap-3 min-w-0">
              <div className="p-2 rounded-xl bg-emerald-500/20 text-emerald-400 shrink-0">
                <CheckCircle2 className="w-5 h-5" />
              </div>
              <div>
                <div className="font-bold text-white">
                  {typeof lastSavedMessage === 'string' ? lastSavedMessage : lastSavedMessage.text}
                </div>
                <div className="text-[11px] text-emerald-300/90 mt-0.5">
                  Реестр обновлён. Отправьте уведомление клиенту в WhatsApp или выгрузите файл кодов.
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 flex-wrap w-full sm:w-auto shrink-0">
              {typeof lastSavedMessage === 'object' && lastSavedMessage.waLink && (
                <a
                  href={lastSavedMessage.waLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex-1 sm:flex-initial flex items-center justify-center gap-1.5 px-3.5 min-h-[42px] bg-[#25D366] hover:bg-[#20bd5a] text-slate-950 font-bold rounded-xl transition-all shadow cursor-pointer text-xs whitespace-nowrap"
                >
                  <MessageCircle className="w-4 h-4" />
                  <span>Отправить в WhatsApp</span>
                </a>
              )}
              <button
                onClick={() => void handleQuickCsvSave(false)}
                className="flex items-center justify-center gap-1.5 px-3 min-h-[42px] bg-slate-900 hover:bg-slate-800 text-emerald-300 border border-emerald-500/30 font-semibold rounded-xl cursor-pointer text-xs whitespace-nowrap"
              >
                <FileText className="w-3.5 h-3.5" />
                <span>CSV (UTF-8)</span>
              </button>
              <button
                onClick={onOpenExcelExport}
                className="flex items-center justify-center gap-1 px-3 min-h-[42px] bg-slate-900 hover:bg-slate-800 text-slate-200 border border-slate-700 font-semibold rounded-xl cursor-pointer text-xs whitespace-nowrap"
              >
                <span>Excel / Поделиться</span>
              </button>
              <button
                onClick={() => setLastSavedMessage(null)}
                className="min-h-[42px] px-2.5 text-slate-400 hover:text-white cursor-pointer"
                aria-label="Закрыть уведомление"
              >
                ✕
              </button>
            </div>
          </div>

          {csvExportNotice && (
            <div className="p-2.5 rounded-xl bg-slate-950/80 border border-emerald-500/30 text-[11px] text-emerald-300 flex items-center justify-between gap-2">
              <span className="font-mono break-all">{csvExportNotice}</span>
              <button
                onClick={() => void handleQuickCsvSave(true)}
                className="px-2.5 py-1 rounded-lg bg-emerald-500/20 text-emerald-300 font-semibold shrink-0 cursor-pointer"
              >
                Поделиться
              </button>
            </div>
          )}
        </div>
      )}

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

            <div className="flex items-center gap-2 flex-wrap">
              <button
                onClick={() => setAutoLabelOcrOnScan(!autoLabelOcrOnScan)}
                className={`flex items-center justify-center gap-1.5 px-3 min-h-[44px] text-xs font-semibold rounded-xl border transition-all cursor-pointer whitespace-nowrap ${
                  autoLabelOcrOnScan
                    ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
                    : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>{autoLabelOcrOnScan ? 'Авто-фото этикетки: ВКЛ' : 'Авто-фото: ВЫКЛ'}</span>
              </button>

              <button
                onClick={() => setIsBatchMode(!isBatchMode)}
                className={`flex items-center justify-center gap-1.5 px-3 min-h-[44px] text-xs font-semibold rounded-xl border transition-all cursor-pointer whitespace-nowrap ${
                  isBatchMode
                    ? 'bg-amber-500/20 text-amber-300 border-amber-500/50 shadow-sm'
                    : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200'
                }`}
              >
                <Layers className="w-3.5 h-3.5" />
                <span>
                  {isBatchMode ? `Поток: ВКЛ (${batchCount})` : 'Поток: ВЫКЛ'}
                </span>
              </button>
            </div>
          </div>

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
                      <span className="bg-slate-950/85 text-emerald-400 px-3 py-1 rounded-lg text-[11px] font-mono border border-emerald-500/30">
                        {autoLabelOcrOnScan
                          ? 'Наведите на штрих-код и текст накладной'
                          : 'Наведите камеру на штрих-код'}
                      </span>
                    </div>
                  </div>
                )}

                {isOcrProcessing && (
                  <div className="absolute inset-0 bg-slate-950/85 backdrop-blur-sm flex flex-col items-center justify-center space-y-2 z-20 p-4 text-center">
                    <RefreshCw className="w-8 h-8 text-emerald-400 animate-spin" />
                    <span className="text-xs text-white font-semibold">
                      Распознаём трек, имя получателя и телефон...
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

              {cameraActive && (
                <div className="flex flex-col items-center gap-3 w-full max-w-md">
                  <button
                    onClick={handleCaptureAndRecognizeRecipient}
                    disabled={isOcrProcessing}
                    className="w-full min-h-[48px] flex items-center justify-center gap-2 px-4 py-3 bg-gradient-to-r from-emerald-400 to-teal-400 active:scale-[0.98] hover:from-emerald-300 hover:to-teal-300 text-slate-950 font-bold text-xs rounded-xl shadow-lg transition-transform cursor-pointer"
                  >
                    <ScanText className="w-4 h-4 shrink-0" />
                    <span>Сфотографировать этикетку целиком</span>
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

          {activeMode === 'china_presets' && (
            <div className="bg-slate-900/60 border border-slate-800 rounded-2xl p-6 space-y-4">
              <div>
                <h4 className="text-sm font-bold text-white flex items-center gap-2">
                  <ScanText className="w-4 h-4 text-emerald-400" />
                  <span>Примеры китайских накладных с именами и телефонами</span>
                </h4>
                <p className="text-xs text-slate-400 mt-0.5">
                  Нажмите «Принять груз» — подставятся страна, карго-код, имя, телефон и количество мест:
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {CHINA_SHIPPING_PRESETS.map((preset, idx) => (
                  <div
                    key={idx}
                    className="p-4 rounded-xl bg-slate-950 border border-slate-800 hover:border-emerald-500/50 transition-all flex flex-col justify-between space-y-3"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <span className="font-bold text-xs text-white">{preset.title}</span>
                        <span className="text-[10px] font-mono text-emerald-400">
                          {preset.provider}
                        </span>
                      </div>

                      <div className="p-2.5 rounded-lg bg-slate-900 border border-slate-800 text-[11px] font-mono text-slate-300 whitespace-pre-line leading-relaxed">
                        {preset.sampleLabelText}
                      </div>
                    </div>

                    <div className="pt-2 border-t border-slate-800/80 flex items-center justify-between gap-2">
                      <div className="text-[11px] text-purple-300 font-medium flex items-center gap-1 min-w-0 truncate">
                        <User className="w-3.5 h-3.5 text-purple-400 shrink-0" />
                        <span className="truncate">
                          {preset.data.clientCode ? `${preset.data.clientCode} · ` : ''}
                          {preset.data.recipientName}
                        </span>
                      </div>

                      <button
                        onClick={() => applyParsedLabel(preset.data)}
                        className="px-4 min-h-[44px] bg-emerald-400 active:scale-[0.98] hover:bg-emerald-300 text-slate-950 text-xs font-bold rounded-xl transition-colors cursor-pointer shrink-0"
                      >
                        Принять груз
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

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
                Выберите снимок из галереи или сфотографируйте накладную — приложение определит получателя, телефон, код и трек-номер.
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

          {activeMode === 'manual' && (
            <div className="bg-slate-900/60 border border-slate-800 rounded-2xl p-4 sm:p-6">
              <label className="block text-xs font-medium text-slate-300 mb-2">
                Введите трек-номер посылки из Китая (4658..., LP..., YT..., SF...):
              </label>
              <div className="flex flex-col sm:flex-row gap-2.5">
                <input
                  type="text"
                  value={manualCode}
                  onChange={(e) => setManualCode(e.target.value)}
                  placeholder="Например: 465837303070476"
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
        /* INTAKE / REGISTRATION CARD */
        <div className="bg-slate-900 border border-emerald-500/40 rounded-2xl p-4 sm:p-6 shadow-2xl space-y-4 sm:space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-4">
            <div className="flex items-center gap-3 min-w-0">
              <div className="text-4xl shrink-0">{detectedCountry.flag}</div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap text-xs font-mono">
                  <span className="font-bold text-emerald-400 uppercase tracking-wider">
                    {detectedCountry.name}
                  </span>
                  <span className="text-slate-500">·</span>
                  <span className="text-slate-400">{detectedCountry.source || detectedFormat}</span>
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

          {isBackgroundOcr && (
            <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs flex items-center gap-2">
              <RefreshCw className="w-4 h-4 animate-spin shrink-0" />
              <span>Читаем имя получателя, карго-код и телефон с фото этикетки...</span>
            </div>
          )}

          <form onSubmit={handleSaveToInventory} className="space-y-4 text-xs">
            {/* Status Selector */}
            <div>
              <label className="block text-slate-300 font-semibold mb-2">
                Статус приёмки:
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {[
                  { id: 'inbound' as ItemStatus, title: '📥 Приход', sub: 'Принять из Китая', active: 'bg-blue-500/20 border-blue-500 text-blue-300' },
                  { id: 'in_stock' as ItemStatus, title: '📦 На склад', sub: 'На полку выдачи', active: 'bg-emerald-500/20 border-emerald-500 text-emerald-300' },
                  { id: 'dispatched' as ItemStatus, title: '📤 Выход', sub: 'Отгрузка в путь', active: 'bg-amber-500/20 border-amber-500 text-amber-300' },
                  { id: 'delivered' as ItemStatus, title: '🤝 Сразу отдал', sub: 'Вручить клиенту', active: 'bg-purple-500/20 border-purple-500 text-purple-300' },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setStatus(opt.id)}
                    className={`p-3 min-h-[54px] rounded-xl border text-left cursor-pointer transition-all active:scale-[0.98] ${
                      status === opt.id
                        ? `${opt.active} font-bold shadow-sm`
                        : 'bg-slate-950 border-slate-800 text-slate-400'
                    }`}
                  >
                    <div className="text-sm">{opt.title}</div>
                    <div className="text-[10px] text-slate-500">{opt.sub}</div>
                  </button>
                ))}
              </div>
            </div>

            {/* Recipient, Phone & Cargo Code */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="p-3 bg-purple-950/25 border border-purple-500/40 rounded-xl space-y-1.5">
                <label className="block text-purple-300 font-bold text-xs flex items-center gap-1.5">
                  <User className="w-3.5 h-3.5 text-purple-400 shrink-0" />
                  <span>Получатель:</span>
                </label>
                <input
                  type="text"
                  value={recipient}
                  onChange={(e) => setRecipient(e.target.value)}
                  placeholder="Marina / Иванов"
                  className="w-full min-h-[44px] bg-slate-950 border border-purple-500/50 rounded-xl px-3 py-2 text-base sm:text-xs text-white font-medium focus:outline-none focus:border-purple-400"
                />
              </div>

              <div className="p-3 bg-[#25D366]/10 border border-[#25D366]/35 rounded-xl space-y-1.5">
                <label className="block text-[#25D366] font-bold text-xs flex items-center gap-1.5">
                  <Phone className="w-3.5 h-3.5 shrink-0" />
                  <span>Телефон WhatsApp:</span>
                </label>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="87073512073"
                  className="w-full min-h-[44px] bg-slate-950 border border-[#25D366]/40 rounded-xl px-3 py-2 text-base sm:text-xs text-white font-mono focus:outline-none focus:border-[#25D366]"
                />
              </div>

              <div className="p-3 bg-slate-950 border border-slate-800 rounded-xl space-y-1.5">
                <label className="block text-slate-300 font-bold text-xs flex items-center gap-1.5">
                  <Tag className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  <span>Карго-код клиента:</span>
                </label>
                <input
                  type="text"
                  value={clientCode}
                  onChange={(e) => setClientCode(e.target.value.toUpperCase())}
                  placeholder="BKS1"
                  className="w-full min-h-[44px] bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-base sm:text-xs text-emerald-300 font-mono uppercase focus:outline-none focus:border-emerald-400"
                />
              </div>
            </div>

            {/* Product name */}
            <div>
              <label className="block text-slate-300 font-medium mb-1">
                Наименование товара:
              </label>
              <input
                type="text"
                required
                value={productName}
                onChange={(e) => setProductName(e.target.value)}
                placeholder="Сборное карго, одежда, электроника..."
                className="w-full min-h-[44px] bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-base sm:text-xs text-slate-200 focus:outline-none focus:border-emerald-400"
              />
            </div>

            {/* Quantity, Weight, Calculated Price & Currency */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div>
                <label className="block text-slate-400 mb-1">Мест / шт:</label>
                <input
                  type="number"
                  min="1"
                  value={quantity}
                  onChange={(e) => setQuantity(Number(e.target.value))}
                  className="w-full min-h-[44px] bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-base sm:text-xs text-slate-200 font-mono focus:outline-none focus:border-emerald-400"
                />
              </div>
              <div>
                <label className="block text-slate-400 mb-1">
                  Вес (кг · ${tariffSettings.ratePerKgUsd}):
                </label>
                <input
                  type="number"
                  step="0.05"
                  min="0"
                  value={weightKg}
                  onChange={(e) => applyWeightWithTariff(e.target.value)}
                  placeholder="0.5"
                  className="w-full min-h-[44px] bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-base sm:text-xs text-slate-200 font-mono focus:outline-none focus:border-emerald-400"
                />
              </div>
              <div>
                <label className="block text-slate-400 mb-1">
                  Стоимость ({getCurrencySymbol(currency)}):
                </label>
                <input
                  type="number"
                  min="0"
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                  placeholder="Авто по весу"
                  className="w-full min-h-[44px] bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-base sm:text-xs text-emerald-300 font-mono focus:outline-none focus:border-emerald-400"
                />
              </div>
              <div>
                <label className="block text-slate-400 mb-1">Валюта / Оплата:</label>
                <div className="flex gap-1.5">
                  <select
                    value={currency}
                    onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
                    className="w-20 min-h-[44px] bg-slate-950 border border-slate-800 rounded-xl px-2 py-2 text-base sm:text-xs text-slate-200 font-mono focus:outline-none focus:border-emerald-400"
                  >
                    <option value="KZT">₸</option>
                    <option value="RUB">₽</option>
                    <option value="USD">$</option>
                    <option value="CNY">¥</option>
                  </select>
                  <select
                    value={paymentStatus}
                    onChange={(e) => setPaymentStatus(e.target.value as PaymentStatus)}
                    className="flex-1 min-h-[44px] bg-slate-950 border border-slate-800 rounded-xl px-2 py-2 text-base sm:text-xs text-slate-200 focus:outline-none focus:border-emerald-400"
                  >
                    <option value="unpaid">Долг</option>
                    <option value="paid">Оплачено</option>
                    <option value="partial">Частично</option>
                  </select>
                </div>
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
                <label className="block text-slate-400 mb-1">Примечание:</label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Карго Иу / Авиа"
                  className="w-full min-h-[44px] bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-base sm:text-xs text-slate-200 focus:outline-none focus:border-emerald-400"
                />
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-4 border-t border-slate-800">
              <div className="text-slate-400 flex items-center gap-1.5">
                <FileSpreadsheet className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>Сохранится для Excel, CSV и облачной базы</span>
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
                  <span>Сохранить в реестр</span>
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
