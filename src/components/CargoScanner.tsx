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
import {
  KNOWN_COUNTRIES,
  detectCountryFromBarcode,
  detectCountryFromBarcodeAndText,
} from '../utils/barcodeCountryDetector';
import {
  calculateTariffCost,
  getCurrencySymbol,
  playScanBeep,
} from '../utils/inventoryStorage';
import { decodeBarcodeFromVideoOrCanvas, initBarcodeDetector } from '../utils/universalBarcodeDetector';
import {
  parseShippingLabelFromImage,
  parseShippingLabelFromText,
  extractPhoneAndCodeFromRecipient,
  ParsedShippingLabel,
} from '../utils/labelOcrService';
import {
  buildParcelWhatsAppLink,
  exportInventoryToCsvBom,
  normalizeWhatsAppPhone,
} from '../utils/excelService';
import {
  lookupClientByBarcodeOrOcr,
  rememberParcelClientMemory,
} from '../utils/clientMemoryService';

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
  const [activeMode, setActiveMode] = useState<'camera' | 'upload' | 'manual'>('camera');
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
  const [capturedSnapshotUrl, setCapturedSnapshotUrl] = useState<string | null>(null);
  const [rawOcrPreview, setRawOcrPreview] = useState<string>('');
  const [memoryMatchHint, setMemoryMatchHint] = useState<string | null>(null);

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
        (preserveScannedCode || parsed.trackingNumber || '').trim() ||
        `TRK-${Date.now().toString().slice(-8)}`;
      const combinedText = [
        parsed.originCountry || '',
        parsed.logisticsProvider || '',
        parsed.recipientName || '',
        parsed.rawOcrText || '',
      ]
        .join(' ')
        .trim();

      let country = detectCountryFromBarcodeAndText(targetCode, combinedText);
      if (country.code === 'UNKNOWN' && parsed.originCountry) {
        const lowerOrigin = parsed.originCountry.toLowerCase();
        if (lowerOrigin.includes('китай') || lowerOrigin.includes('china')) {
          country = { name: 'Китай', code: 'CN', flag: '🇨🇳', source: parsed.logisticsProvider || 'Распознано по этикетке' };
        } else if (lowerOrigin.includes('росс') || lowerOrigin.includes('russia')) {
          country = { name: 'Россия', code: 'RU', flag: '🇷🇺', source: parsed.logisticsProvider || 'Распознано по этикетке' };
        } else if (lowerOrigin.includes('казах') || lowerOrigin.includes('kazakh')) {
          country = { name: 'Казахстан', code: 'KZ', flag: '🇰🇿', source: parsed.logisticsProvider || 'Распознано по этикетке' };
        } else if (lowerOrigin.includes('сша') || lowerOrigin.includes('usa')) {
          country = { name: 'США (Америка)', code: 'US', flag: '🇺🇸', source: parsed.logisticsProvider || 'Распознано по этикетке' };
        } else if (lowerOrigin.includes('турц') || lowerOrigin.includes('turkey')) {
          country = { name: 'Турция', code: 'TR', flag: '🇹🇷', source: parsed.logisticsProvider || 'Распознано по этикетке' };
        }
      }

      setDetectedCode(targetCode);
      setDetectedFormat(preserveScannedCode ? 'ШТРИХКОД + OCR' : 'OCR ЭТИКЕТКИ');
      setDetectedCountry(country);
      setRawOcrPreview((parsed.rawOcrText || '').trim());

      const cleanExtracted = extractPhoneAndCodeFromRecipient(parsed.recipientName || '');
      let finalPhone = normalizeWhatsAppPhone(parsed.recipientPhone || cleanExtracted.phone);
      let finalCode = (parsed.clientCode || cleanExtracted.clientCode || '').toUpperCase();
      let finalName = cleanExtracted.cleanName || parsed.recipientName || '';

      const memoryMatch = lookupClientByBarcodeOrOcr(
        {
          barcode: targetCode,
          clientCode: finalCode,
          phone: finalPhone,
          recipient: finalName,
        },
        items
      );

      if (memoryMatch) {
        if (!finalName && memoryMatch.recipient) finalName = memoryMatch.recipient;
        if (!finalPhone && memoryMatch.phone) finalPhone = memoryMatch.phone;
        if (!finalCode && memoryMatch.clientCode) finalCode = memoryMatch.clientCode;
        setMemoryMatchHint(memoryMatch.matchReason || 'Найдено в базе клиентов');
      } else {
        setMemoryMatchHint(null);
      }

      setRecipient(finalName);
      setPhone(finalPhone);
      setClientCode(finalCode);

      if (parsed.goodsDescription) {
        setProductName(parsed.goodsDescription);
      } else {
        setProductName(
          country.code === 'CN'
            ? 'Карго из Китая'
            : country.code === 'UNKNOWN'
            ? 'Посылка'
            : `Посылка (${country.name})`
        );
      }

      setQuantity(parsed.quantity && parsed.quantity > 0 ? parsed.quantity : 1);

      const resolvedWeight =
        parsed.weightKg && parsed.weightKg > 0
          ? parsed.weightKg
          : memoryMatch?.weightKg && memoryMatch.weightKg > 0
          ? memoryMatch.weightKg
          : undefined;

      if (resolvedWeight) {
        applyWeightWithTariff(String(resolvedWeight));
      } else {
        setWeightKg('');
        setPrice('');
      }

      const noteParts: string[] = [];
      if (parsed.logisticsProvider) noteParts.push(parsed.logisticsProvider);
      if (parsed.destinationCity) noteParts.push(`Город: ${parsed.destinationCity}`);
      setNotes(noteParts.join(' · '));
      setStatus('inbound');
      setPaymentStatus('unpaid');
      setCurrency(tariffSettings.defaultCurrency);
    },
    [applyWeightWithTariff, items, tariffSettings.defaultCurrency]
  );

  // Trigger when a barcode or QR code is detected
  const handleBarcodeDetected = useCallback(
    async (code: string, format: string = 'BARCODE', snapshotBase64?: string) => {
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
      const barcodeMemory = lookupClientByBarcodeOrOcr({ barcode: trimmed }, items);

      // Stream batch mode
      if (isBatchMode) {
        const autoWeight = barcodeMemory?.weightKg;
        const autoPrice =
          autoWeight && tariffSettings.autoCalculateCost
            ? calculateTariffCost(autoWeight, tariffSettings)
            : undefined;
        const autoItem: InventoryItem = {
          id: `cargo_batch_${now}`,
          barcode: trimmed,
          name:
            barcodeMemory?.name ||
            (country.code === 'CN'
              ? 'Карго из Китая'
              : country.code === 'UNKNOWN'
              ? 'Посылка (Импорт)'
              : `Посылка (${country.name})`),
          country: country.name,
          countryCode: country.code,
          flag: country.flag,
          status: 'inbound',
          quantity: 1,
          weightKg: autoWeight,
          price: autoPrice,
          recipient: barcodeMemory?.recipient || '',
          phone: barcodeMemory?.phone || undefined,
          clientCode: barcodeMemory?.clientCode || undefined,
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
              statusLabel: `Потоковый приход (${country.flag} ${country.name})`,
              quantity: 1,
            },
          ],
        };

        onItemRegistered(autoItem);
        setBatchCount((prev) => prev + 1);
        setLastSavedMessage(
          `+1 ${country.flag} ${trimmed}${barcodeMemory?.recipient ? ` (${barcodeMemory.recipient})` : ''} добавлен в реестр!`
        );
        setTimeout(() => setLastSavedMessage(null), 2500);
        return;
      }

      // Full-frame OCR capture (Gemini Vision online -> Tesseract local OCR offline) BEFORE opening review card
      if (snapshotBase64) {
        setCapturedSnapshotUrl(snapshotBase64);
      }
      if (snapshotBase64 && autoLabelOcrOnScan) {
        setIsOcrProcessing(true);
        try {
          const parsed = await parseShippingLabelFromImage(snapshotBase64, trimmed);
          if (parsed) {
            applyParsedLabel(parsed, trimmed);
            setIsOcrProcessing(false);
            return;
          }
        } catch {
          // fall through to barcode-only review form
        } finally {
          setIsOcrProcessing(false);
        }
      }

      // Open editable review card with detected barcode, country & any barcode-matched client/weight
      setDetectedCode(trimmed);
      setDetectedFormat(format);
      setDetectedCountry(country);
      setRawOcrPreview('');
      setRecipient(barcodeMemory?.recipient || '');
      setPhone(barcodeMemory?.phone || '');
      setClientCode(barcodeMemory?.clientCode || '');
      setMemoryMatchHint(barcodeMemory?.matchReason || null);
      setQuantity(1);
      if (barcodeMemory?.weightKg && barcodeMemory.weightKg > 0) {
        applyWeightWithTariff(String(barcodeMemory.weightKg));
      } else {
        setWeightKg('');
        setPrice('');
      }
      setNotes('');
      setProductName(
        barcodeMemory?.name ||
          (country.code === 'CN'
            ? 'Карго из Китая'
            : country.code === 'US'
            ? 'Товар из США'
            : country.code === 'RU'
            ? 'Посылка из России'
            : 'Посылка')
      );
      setStatus('inbound');
      setPaymentStatus('unpaid');
      setCurrency(tariffSettings.defaultCurrency);
    },
    [
      applyParsedLabel,
      applyWeightWithTariff,
      autoLabelOcrOnScan,
      isBatchMode,
      items,
      onItemRegistered,
      tariffSettings,
    ]
  );

  // Frame scanner using Universal Barcode Decoder
  const scanVideoFrame = useCallback(async () => {
    if (!videoRef.current || !canvasRef.current || !cameraActive || isOcrProcessing) return;

    const video = videoRef.current;
    const canvas = canvasRef.current;

    if (video.readyState === video.HAVE_ENOUGH_DATA) {
      if (canvas.width !== video.videoWidth || canvas.height !== video.videoHeight) {
        canvas.width = video.videoWidth || 1280;
        canvas.height = video.videoHeight || 720;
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
            snapshot = canvas.toDataURL('image/jpeg', 0.9);
          } catch {
            // ignore snapshot failure
          }
        }
        void handleBarcodeDetected(result.rawValue, result.format, snapshot);
        if (!isBatchMode) {
          return;
        }
      }
    }

    animationFrameId.current = requestAnimationFrame(scanVideoFrame);
  }, [autoLabelOcrOnScan, cameraActive, handleBarcodeDetected, isBatchMode, isOcrProcessing]);

  // Manual 1-tap snapshot OCR (captures full label + barcode from frame)
  const handleCaptureAndRecognizeRecipient = async () => {
    if (!videoRef.current || !canvasRef.current) return;

    setIsOcrProcessing(true);
    setOcrError(null);
    playScanBeep();

    const video = videoRef.current;
    const canvas = canvasRef.current;
    canvas.width = video.videoWidth || 1280;
    canvas.height = video.videoHeight || 720;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (ctx) {
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const base64 = canvas.toDataURL('image/jpeg', 0.9);
      setCapturedSnapshotUrl(base64);
      const [barcodeRes, parsed] = await Promise.all([
        decodeBarcodeFromVideoOrCanvas(video, canvas),
        parseShippingLabelFromImage(base64),
      ]);
      const scannedTrack = barcodeRes?.rawValue?.trim() || undefined;

      if (parsed) {
        applyParsedLabel(parsed, scannedTrack);
      } else if (scannedTrack) {
        await handleBarcodeDetected(scannedTrack, barcodeRes?.format || 'BARCODE');
      } else {
        setOcrError('Не удалось разобрать этикетку. Поднесите камеру ближе или введите трек вручную.');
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

  // Decode from file/image (runs both barcode decode and full-frame OCR)
  const processImageFile = (file: File) => {
    setOcrError(null);
    const reader = new FileReader();
    reader.onload = async (e) => {
      const dataUrl = e.target?.result as string;
      setIsOcrProcessing(true);

      const img = new Image();
      img.onload = async () => {
        const canvas = document.createElement('canvas');
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        let scannedTrack: string | undefined;
        let scannedFormat = 'BARCODE';
        if (ctx) {
          ctx.drawImage(img, 0, 0);
          const result = await decodeBarcodeFromVideoOrCanvas(canvas, canvas);
          if (result && result.rawValue) {
            scannedTrack = result.rawValue.trim();
            scannedFormat = result.format;
          }
        }

        setCapturedSnapshotUrl(dataUrl);
        const parsed = await parseShippingLabelFromImage(dataUrl, scannedTrack);
        if (parsed && (parsed.recipientName || parsed.trackingNumber || parsed.recipientPhone || parsed.rawOcrText)) {
          applyParsedLabel(parsed, scannedTrack);
        } else if (scannedTrack) {
          await handleBarcodeDetected(scannedTrack, scannedFormat);
        } else {
          setOcrError('Штрих-код или этикетка не распознаны. Сделайте более чёткое фото при хорошем свете.');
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
    const cleanBarcode = (detectedCode || '').trim();
    if (!cleanBarcode) return;

    const isDelivered = status === 'delivered';
    const parsedFromInput = extractPhoneAndCodeFromRecipient(recipient);
    const finalRecipient = parsedFromInput.cleanName || recipient.trim() || (isDelivered ? 'Клиент' : '');
    const finalPhone = normalizeWhatsAppPhone(phone || parsedFromInput.phone);
    const finalClientCode = (clientCode || parsedFromInput.clientCode).trim().toUpperCase();
    const numericPrice = price ? Number(price) : undefined;

    const newItem: InventoryItem = {
      id: `cargo_${Date.now()}`,
      barcode: cleanBarcode,
      name: productName.trim() || (detectedCountry.code === 'CN' ? 'Карго из Китая' : 'Посылка'),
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

    rememberParcelClientMemory(newItem);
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
    setCapturedSnapshotUrl(null);
    setRawOcrPreview('');
    setMemoryMatchHint(null);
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
                onClick={() => setActiveMode('manual')}
                className={`flex items-center gap-1.5 px-3 min-h-[42px] text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                  activeMode === 'manual'
                    ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Keyboard className="w-3.5 h-3.5" />
                <span>Вручную / Текст</span>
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
                Выберите снимок из галереи или сфотографируйте накладную — приложение распознает страну, трек, получателя, телефон и кол-во мест.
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
            <div className="bg-slate-900/60 border border-slate-800 rounded-2xl p-4 sm:p-6 space-y-3">
              <label className="block text-xs font-medium text-slate-300">
                Введите трек-номер ИЛИ вставьте весь текст с накладной:
              </label>
              <textarea
                rows={3}
                value={manualCode}
                onChange={(e) => setManualCode(e.target.value)}
                placeholder="Трек-номер или полный текст этикетки (получатель, телефон, кол-во)..."
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-base sm:text-xs text-slate-200 font-mono focus:outline-none focus:border-emerald-400"
              />
              <button
                onClick={async () => {
                  const trimmed = manualCode.trim();
                  if (!trimmed) return;
                  if (trimmed.includes('\n') || trimmed.includes(' ') || trimmed.length > 24) {
                    setIsOcrProcessing(true);
                    const parsed = await parseShippingLabelFromText(trimmed);
                    applyParsedLabel(parsed);
                    setIsOcrProcessing(false);
                  } else {
                    await handleBarcodeDetected(trimmed, 'MANUAL');
                  }
                  setManualCode('');
                }}
                disabled={isOcrProcessing || !manualCode.trim()}
                className="w-full sm:w-auto px-6 min-h-[44px] bg-emerald-400 active:scale-[0.98] hover:bg-emerald-300 disabled:opacity-50 text-slate-950 font-bold text-xs rounded-xl cursor-pointer"
              >
                {isOcrProcessing ? 'Распознавание...' : 'Распознать и проверить'}
              </button>
            </div>
          )}
        </div>
      ) : (
        /* INTAKE / MANUAL VERIFICATION CARD */
        <div className="bg-slate-900 border border-emerald-500/40 rounded-2xl p-4 sm:p-6 shadow-2xl space-y-4 sm:space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-4">
            <div className="flex items-center gap-3 min-w-0">
              <div className="text-4xl shrink-0">{detectedCountry.flag}</div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap text-xs font-mono">
                  <span className="font-bold text-emerald-400 uppercase tracking-wider">
                    Проверка перед сохранением
                  </span>
                  <span className="text-slate-500">·</span>
                  <span className="text-slate-400">{detectedCountry.source || detectedFormat}</span>
                </div>
                <div className="text-sm text-slate-300 mt-0.5">
                  Проверьте распознанные поля и при необходимости поправьте перед сохранением.
                </div>
              </div>
            </div>

            <button
              onClick={() => {
                setDetectedCode(null);
                setCapturedSnapshotUrl(null);
                setRawOcrPreview('');
              }}
              className="px-4 min-h-[40px] bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white text-xs rounded-xl cursor-pointer self-start sm:self-center"
            >
              Отменить
            </button>
          </div>

          {capturedSnapshotUrl && (
            <div className="p-3 rounded-xl bg-slate-950/80 border border-slate-800 flex flex-col sm:flex-row items-start sm:items-center gap-3">
              <img
                src={capturedSnapshotUrl}
                alt="Снимок этикетки"
                className="w-24 h-20 object-cover rounded-lg border border-slate-700 shrink-0"
              />
              <div className="flex-1 min-w-0 space-y-1.5 text-[11px]">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="text-slate-300 font-semibold">
                    Снимок этикетки сохранён для OCR
                  </span>
                  <button
                    type="button"
                    disabled={isBackgroundOcr}
                    onClick={async () => {
                      if (!capturedSnapshotUrl) return;
                      setIsBackgroundOcr(true);
                      const parsed = await parseShippingLabelFromImage(capturedSnapshotUrl, detectedCode || undefined);
                      if (parsed) {
                        applyParsedLabel(parsed, detectedCode || undefined);
                      }
                      setIsBackgroundOcr(false);
                    }}
                    className="px-3 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/30 font-semibold cursor-pointer"
                  >
                    {isBackgroundOcr ? 'Распознавание...' : 'Повторить OCR'}
                  </button>
                </div>
                {rawOcrPreview && (
                  <p className="text-slate-400 font-mono text-[10px] line-clamp-2 break-all">
                    Текст: {rawOcrPreview}
                  </p>
                )}
              </div>
            </div>
          )}

          {isBackgroundOcr && (
            <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs flex items-center gap-2">
              <RefreshCw className="w-4 h-4 animate-spin shrink-0" />
              <span>Читаем имя получателя, карго-код и телефон с фото этикетки...</span>
            </div>
          )}

          <form onSubmit={handleSaveToInventory} className="space-y-4 text-xs">
            {/* Editable Country & Tracking Number */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-slate-300 font-semibold mb-1.5">
                  Страна отправления:
                </label>
                <select
                  value={detectedCountry.code}
                  onChange={(e) => {
                    const code = e.target.value;
                    const entry = KNOWN_COUNTRIES[code] || KNOWN_COUNTRIES.UNKNOWN;
                    setDetectedCountry({
                      code,
                      name: entry.name,
                      flag: entry.flag,
                      source: 'Выбрано вручную',
                    });
                  }}
                  className="w-full min-h-[44px] bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-base sm:text-xs text-white font-medium focus:outline-none focus:border-emerald-400"
                >
                  {Object.entries(KNOWN_COUNTRIES).map(([code, meta]) => (
                    <option key={code} value={code}>
                      {meta.flag} {meta.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-slate-300 font-semibold mb-1.5">
                  Трек-номер / Штрих-код:
                </label>
                <input
                  type="text"
                  required
                  value={detectedCode || ''}
                  onChange={(e) => setDetectedCode(e.target.value)}
                  placeholder="Введите трек-номер"
                  className="w-full min-h-[44px] bg-slate-950 border border-emerald-500/40 rounded-xl px-3.5 py-2 text-base sm:text-xs text-emerald-300 font-mono font-bold focus:outline-none focus:border-emerald-400"
                />
              </div>
            </div>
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

            {memoryMatchHint && (
              <div className="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-[11px] flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
                <span>Автозаполнение из памяти клиентов: <strong>{memoryMatchHint}</strong></span>
              </div>
            )}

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
                  onChange={(e) => {
                    const val = e.target.value;
                    setRecipient(val);
                    if (!phone || !clientCode) {
                      const m = lookupClientByBarcodeOrOcr({ recipient: val }, items);
                      if (m) {
                        if (!phone && m.phone) setPhone(m.phone);
                        if (!clientCode && m.clientCode) setClientCode(m.clientCode);
                      }
                    }
                  }}
                  placeholder="Имя клиента"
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
                  onChange={(e) => {
                    const val = e.target.value;
                    setPhone(val);
                    const m = lookupClientByBarcodeOrOcr({ phone: val }, items);
                    if (m) {
                      if (!recipient && m.recipient) setRecipient(m.recipient);
                      if (!clientCode && m.clientCode) setClientCode(m.clientCode);
                    }
                  }}
                  placeholder="+7 / 87..."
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
                  onChange={(e) => {
                    const val = e.target.value.toUpperCase();
                    setClientCode(val);
                    const m = lookupClientByBarcodeOrOcr({ clientCode: val }, items);
                    if (m) {
                      if (!recipient && m.recipient) setRecipient(m.recipient);
                      if (!phone && m.phone) setPhone(m.phone);
                      setMemoryMatchHint(m.matchReason || null);
                    }
                  }}
                  placeholder="Код (напр. BKS1)"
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
                <div className="flex flex-wrap gap-1 mt-1.5">
                  {['0.5', '1', '1.5', '2', '3', '5'].map((wVal) => (
                    <button
                      key={wVal}
                      type="button"
                      onClick={() => applyWeightWithTariff(wVal)}
                      className={`px-2 py-1 rounded-lg text-[10px] font-mono border cursor-pointer ${
                        weightKg === wVal
                          ? 'bg-emerald-500/20 border-emerald-500 text-emerald-300 font-bold'
                          : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
                      }`}
                    >
                      {wVal}кг
                    </button>
                  ))}
                </div>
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
