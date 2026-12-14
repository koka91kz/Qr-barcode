import React, { useState, useRef, useEffect, useCallback } from 'react';
import jsQR from 'jsqr';
import {
  Camera,
  Upload,
  Keyboard,
  ShieldCheck,
  AlertTriangle,
  RefreshCw,
  Zap,
  CameraOff,
  Sparkles,
  Link as LinkIcon,
  HelpCircle
} from 'lucide-react';

interface QrScannerProps {
  onScanResult: (content: string) => void;
  isAnalyzing: boolean;
}

export const QrScanner: React.FC<QrScannerProps> = ({
  onScanResult,
  isAnalyzing,
}) => {
  const [activeMode, setActiveMode] = useState<'camera' | 'upload' | 'manual'>('camera');
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [manualInput, setManualInput] = useState('');
  const [dragOver, setDragOver] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const animationFrameId = useRef<number | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  // Scan frame from video feed using jsQR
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
        // Detected a code!
        stopCamera();
        onScanResult(code.data);
        return;
      }
    }

    animationFrameId.current = requestAnimationFrame(scanVideoFrame);
  }, [cameraActive, onScanResult]);

  // Start webcam
  const startCamera = async () => {
    setCameraError(null);
    try {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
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
      console.warn('Camera access denied or unavailable:', err);
      setCameraError(
        'Не удалось получить доступ к камере. Предоставьте разрешение в браузере или используйте загрузку изображения / ручной ввод.'
      );
      setCameraActive(false);
    }
  };

  const stopCamera = () => {
    if (animationFrameId.current) {
      cancelAnimationFrame(animationFrameId.current);
      animationFrameId.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
  };

  useEffect(() => {
    if (activeMode === 'camera') {
      startCamera();
    } else {
      stopCamera();
    }
    return () => {
      stopCamera();
    };
  }, [activeMode, facingMode]);

  useEffect(() => {
    if (cameraActive) {
      animationFrameId.current = requestAnimationFrame(scanVideoFrame);
    }
    return () => {
      if (animationFrameId.current) {
        cancelAnimationFrame(animationFrameId.current);
      }
    };
  }, [cameraActive, scanVideoFrame]);

  // Decode from file/image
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
            onScanResult(code.data);
          } else {
            alert('QR-код не распознан на данном изображении. Попробуйте более чёткий снимок.');
          }
        }
      };
      img.src = e.target?.result as string;
    };
    reader.readAsDataURL(file);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      processImageFile(e.target.files[0]);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      processImageFile(e.dataTransfer.files[0]);
    }
  };

  // Clipboard paste listener
  useEffect(() => {
    const handlePaste = (e: ClipboardEvent) => {
      if (e.clipboardData?.items) {
        for (let i = 0; i < e.clipboardData.items.length; i++) {
          const item = e.clipboardData.items[i];
          if (item.type.startsWith('image/')) {
            const file = item.getAsFile();
            if (file) {
              processImageFile(file);
              return;
            }
          }
        }
      }
    };
    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  }, []);

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (manualInput.trim()) {
      onScanResult(manualInput.trim());
    }
  };

  const testPresets = [
    {
      label: 'Фишинг GitHub клон',
      value: 'https://g1thub-secure-login.xyz/oauth/authorize?token=steal',
      badge: 'Опасно',
    },
    {
      label: 'XSS Эксплойт в QR',
      value: 'javascript:/*--></title></style>*/<script>alert(document.domain)</script>',
      badge: 'Критично',
    },
    {
      label: 'Чистый GitHub репозиторий',
      value: 'https://github.com/facebook/react',
      badge: 'Безопасно',
    },
    {
      label: 'Скрытый npm/GitHub бэкдор',
      value: 'https://github.com/malicious-actor/fake-token-stealer',
      badge: 'Подозрительно',
    },
    {
      label: 'Открытая Wi-Fi сеть',
      value: 'WIFI:S:Free_Airport_WiFi;T:nopass;;',
      badge: 'Предупреждение',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Mode Switcher */}
      <div className="flex items-center justify-between flex-wrap gap-4">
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
            <span>Камера</span>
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
            <span>Файл / Скриншот</span>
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
            <span>Ручной ввод / Ссылка</span>
          </button>
        </div>

        <div className="text-xs text-slate-400 flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-emerald-400" />
          <span>Эвристический анализатор угроз активен</span>
        </div>
      </div>

      {/* Main Scanner Container */}
      <div className="bg-slate-900/60 border border-slate-800 rounded-2xl p-6 relative overflow-hidden">
        {/* CAMERA MODE */}
        {activeMode === 'camera' && (
          <div className="flex flex-col items-center">
            <div className="relative w-full max-w-md aspect-square bg-slate-950 rounded-xl overflow-hidden border border-slate-800 flex items-center justify-center">
              {/* Video Element */}
              <video
                ref={videoRef}
                className="w-full h-full object-cover"
                muted
              />

              {/* Hidden Canvas for Decoding */}
              <canvas ref={canvasRef} className="hidden" />

              {/* Scanner Reticle Overlay */}
              {cameraActive && (
                <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
                  <div className="w-64 h-64 border-2 border-emerald-400/80 rounded-2xl relative shadow-[0_0_20px_rgba(16,185,129,0.3)]">
                    {/* Corners */}
                    <div className="absolute top-0 left-0 w-6 h-6 border-t-4 border-l-4 border-emerald-400 rounded-tl-xl" />
                    <div className="absolute top-0 right-0 w-6 h-6 border-t-4 border-r-4 border-emerald-400 rounded-tr-xl" />
                    <div className="absolute bottom-0 left-0 w-6 h-6 border-b-4 border-l-4 border-emerald-400 rounded-bl-xl" />
                    <div className="absolute bottom-0 right-0 w-6 h-6 border-b-4 border-r-4 border-emerald-400 rounded-br-xl" />

                    {/* Animated Scanning Line */}
                    <div className="w-full h-0.5 bg-gradient-to-r from-transparent via-emerald-400 to-transparent absolute top-1/2 -translate-y-1/2 animate-pulse" />
                  </div>
                </div>
              )}

              {/* Error or Inactive State */}
              {!cameraActive && (
                <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center space-y-3 bg-slate-950">
                  <CameraOff className="w-10 h-10 text-slate-500" />
                  <p className="text-xs text-slate-400 max-w-xs">
                    {cameraError || 'Камера выключена или запрашивает разрешение'}
                  </p>
                  <button
                    onClick={startCamera}
                    className="px-4 py-2 bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-400 border border-emerald-500/30 text-xs font-semibold rounded-lg transition-colors cursor-pointer"
                  >
                    Включить камеру
                  </button>
                </div>
              )}

              {/* Analyzing Spinner Overlay */}
              {isAnalyzing && (
                <div className="absolute inset-0 bg-slate-950/80 backdrop-blur-sm flex flex-col items-center justify-center space-y-2 z-10">
                  <RefreshCw className="w-8 h-8 text-emerald-400 animate-spin" />
                  <span className="text-xs text-slate-200 font-medium">
                    Анализ вредоносного кода и угроз...
                  </span>
                </div>
              )}
            </div>

            {/* Camera Controls */}
            {cameraActive && (
              <div className="mt-4 flex items-center gap-3">
                <button
                  onClick={() =>
                    setFacingMode((prev) => (prev === 'environment' ? 'user' : 'environment'))
                  }
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs rounded-lg transition-colors cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Переключить камеру</span>
                </button>
                <button
                  onClick={stopCamera}
                  className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-rose-300 text-xs rounded-lg transition-colors cursor-pointer"
                >
                  Остановить
                </button>
              </div>
            )}
          </div>
        )}

        {/* UPLOAD / DROP MODE */}
        {activeMode === 'upload' && (
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={handleDrop}
            className={`border-2 border-dashed rounded-xl p-10 flex flex-col items-center justify-center text-center transition-all ${
              dragOver
                ? 'border-emerald-400 bg-emerald-500/5'
                : 'border-slate-700/60 hover:border-slate-600 bg-slate-950/50'
            }`}
          >
            <div className="w-14 h-14 rounded-2xl bg-slate-800 border border-slate-700 flex items-center justify-center mb-4 text-emerald-400">
              <Upload className="w-6 h-6" />
            </div>

            <h4 className="text-base font-semibold text-white mb-1">
              Перетащите изображение QR-кода сюда
            </h4>
            <p className="text-xs text-slate-400 max-w-sm mb-4">
              Поддерживаются PNG, JPG, WEBP, SVG или вставка скриншота из буфера обмена (Ctrl + V).
            </p>

            <label className="px-4 py-2 bg-emerald-400 hover:bg-emerald-300 text-slate-950 text-xs font-semibold rounded-lg cursor-pointer transition-colors shadow-sm">
              <span>Выбрать файл с диска</span>
              <input
                type="file"
                accept="image/*"
                onChange={handleFileUpload}
                className="hidden"
              />
            </label>
          </div>
        )}

        {/* MANUAL INPUT MODE */}
        {activeMode === 'manual' && (
          <form onSubmit={handleManualSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Введите ссылку, репозиторий GitHub или закодированную строку:
              </label>
              <div className="relative">
                <input
                  type="text"
                  value={manualInput}
                  onChange={(e) => setManualInput(e.target.value)}
                  placeholder="https://github.com/owner/repo или https://suspicious-site.xyz"
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-sm text-slate-200 placeholder-slate-500 focus:outline-none focus:border-emerald-400 font-mono transition-colors"
                />
                <button
                  type="submit"
                  disabled={!manualInput.trim() || isAnalyzing}
                  className="absolute right-2 top-2 px-3 py-1.5 bg-emerald-400 hover:bg-emerald-300 disabled:opacity-50 text-slate-950 text-xs font-semibold rounded-lg transition-colors cursor-pointer"
                >
                  {isAnalyzing ? 'Анализ...' : 'Проверить на вред'}
                </button>
              </div>
            </div>
          </form>
        )}
      </div>

      {/* Quick Test Presets (Instant Security Scenarios) */}
      <div className="bg-slate-900/40 border border-slate-800/80 rounded-xl p-5">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
            <Zap className="w-3.5 h-3.5 text-amber-400" />
            <span>Экспресс-тесты угроз (без камеры)</span>
          </div>
          <span className="text-xs text-slate-500">
            Нажмите для моментальной проверки
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {testPresets.map((preset, i) => (
            <button
              key={i}
              onClick={() => onScanResult(preset.value)}
              className="text-left p-3 rounded-lg bg-slate-950 border border-slate-800 hover:border-slate-700 hover:bg-slate-900 transition-all flex flex-col justify-between cursor-pointer group"
            >
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <span className="text-xs font-medium text-slate-200 group-hover:text-emerald-400 transition-colors">
                  {preset.label}
                </span>
                <span
                  className={`text-[10px] px-1.5 py-0.5 rounded font-mono ${
                    preset.badge === 'Критично'
                      ? 'bg-red-500/10 text-red-400 border border-red-500/30'
                      : preset.badge === 'Опасно'
                      ? 'bg-rose-500/10 text-rose-400 border border-rose-500/30'
                      : preset.badge === 'Подозрительно' || preset.badge === 'Предупреждение'
                      ? 'bg-amber-500/10 text-amber-400 border border-amber-500/30'
                      : 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/30'
                  }`}
                >
                  {preset.badge}
                </span>
              </div>
              <div className="text-[11px] font-mono text-slate-500 truncate w-full">
                {preset.value}
              </div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
