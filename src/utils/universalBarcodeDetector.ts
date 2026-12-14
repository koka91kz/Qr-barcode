import jsQR from 'jsqr';
import {
  BarcodeFormat,
  BinaryBitmap,
  DecodeHintType,
  HybridBinarizer,
  MultiFormatReader,
  RGBLuminanceSource,
} from '@zxing/library';

// Declare BarcodeDetector if not in standard TS lib
declare global {
  interface Window {
    BarcodeDetector?: any;
  }
}

export interface DetectedBarcodeResult {
  rawValue: string;
  format: string;
}

// Check native BarcodeDetector support (Android Chrome / Edge)
let nativeDetectorInstance: any = null;
let nativeDetectorChecked = false;
let isNativeSupported = false;

// Reusable ZXing MultiFormatReader for iPhone Safari (iOS lacks native BarcodeDetector)
let zxingReader: MultiFormatReader | null = null;

function getZxingReader(): MultiFormatReader {
  if (!zxingReader) {
    const hints = new Map();
    hints.set(DecodeHintType.POSSIBLE_FORMATS, [
      BarcodeFormat.CODE_128,
      BarcodeFormat.EAN_13,
      BarcodeFormat.EAN_8,
      BarcodeFormat.UPC_A,
      BarcodeFormat.UPC_E,
      BarcodeFormat.CODE_39,
      BarcodeFormat.ITF,
      BarcodeFormat.CODABAR,
      BarcodeFormat.QR_CODE,
      BarcodeFormat.DATA_MATRIX,
    ]);
    hints.set(DecodeHintType.TRY_HARDER, true);
    zxingReader = new MultiFormatReader();
    zxingReader.setHints(hints);
  }
  return zxingReader;
}

export async function initBarcodeDetector(): Promise<boolean> {
  if (nativeDetectorChecked) return isNativeSupported;
  nativeDetectorChecked = true;

  if (typeof window !== 'undefined' && 'BarcodeDetector' in window) {
    try {
      const supportedFormats = await window.BarcodeDetector.getSupportedFormats();
      const targetFormats = [
        'ean_13',
        'ean_8',
        'code_128',
        'code_39',
        'upc_a',
        'upc_e',
        'qr_code',
        'data_matrix',
        'itf',
        'codabar',
      ];
      const formatsToUse = targetFormats.filter((f) => supportedFormats.includes(f));

      if (formatsToUse.length > 0) {
        nativeDetectorInstance = new window.BarcodeDetector({ formats: formatsToUse });
        isNativeSupported = true;
        return true;
      }
    } catch (err) {
      console.warn('Native BarcodeDetector init failed, using cross-platform ZXing fallback:', err);
    }
  }

  isNativeSupported = false;
  return false;
}

/**
 * Universal cross-platform frame decoder (Android Chrome + iPhone Safari 16/17/18):
 * 1. Native BarcodeDetector (Android Chrome hardware-accelerated)
 * 2. jsQR for fast 2D QR codes
 * 3. @zxing/library MultiFormatReader for 1D Code 128 / EAN-13 / UPC / DataMatrix on iPhone Safari
 */
export async function decodeBarcodeFromVideoOrCanvas(
  source: HTMLVideoElement | HTMLCanvasElement,
  canvas: HTMLCanvasElement
): Promise<DetectedBarcodeResult | null> {
  // 1. Try Native BarcodeDetector first (Android Chrome)
  if (!nativeDetectorChecked) {
    await initBarcodeDetector();
  }

  if (nativeDetectorInstance) {
    try {
      const barcodes = await nativeDetectorInstance.detect(source);
      if (barcodes && barcodes.length > 0) {
        const first = barcodes[0];
        if (first.rawValue && first.rawValue.trim().length > 0) {
          return {
            rawValue: first.rawValue.trim(),
            format: (first.format || 'BARCODE').toUpperCase(),
          };
        }
      }
    } catch {
      // fallback to canvas method
    }
  }

  // 2. Canvas pixel extraction (iPhone Safari & fallback)
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;

  const width = canvas.width;
  const height = canvas.height;
  if (width === 0 || height === 0) return null;

  try {
    const imageData = ctx.getImageData(0, 0, width, height);

    // 2a. Fast QR detection via jsQR
    const qrResult = jsQR(imageData.data, width, height, {
      inversionAttempts: 'attemptBoth',
    });
    if (qrResult && qrResult.data && qrResult.data.trim().length > 0) {
      return {
        rawValue: qrResult.data.trim(),
        format: 'QR_CODE',
      };
    }

    // 2b. Full 1D & 2D barcode detection via ZXing (essential for Code 128 / EAN-13 on iPhone!)
    const reader = getZxingReader();
    const luminances = new Uint8ClampedArray(width * height);
    const rgba = imageData.data;
    for (let i = 0, j = 0; i < rgba.length; i += 4, j++) {
      luminances[j] = ((rgba[i] * 299 + rgba[i + 1] * 587 + rgba[i + 2] * 114) / 1000) | 0;
    }

    const luminanceSource = new RGBLuminanceSource(rgba, width, height);
    const binaryBitmap = new BinaryBitmap(new HybridBinarizer(luminanceSource));
    const result = reader.decode(binaryBitmap);

    if (result && result.getText()) {
      return {
        rawValue: result.getText().trim(),
        format: BarcodeFormat[result.getBarcodeFormat()] || 'BARCODE',
      };
    }
  } catch {
    // ZXing throws NotFoundException when frame has no readable barcode — normal during live scanning
  }

  return null;
}
