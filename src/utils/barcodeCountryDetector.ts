import { CountryOrigin } from '../types/inventory';

export const KNOWN_COUNTRIES: Record<string, { name: string; flag: string }> = {
  CN: { name: 'Китай', flag: '🇨🇳' },
  US: { name: 'США (Америка)', flag: '🇺🇸' },
  RU: { name: 'Россия', flag: '🇷🇺' },
  KZ: { name: 'Казахстан', flag: '🇰🇿' },
  DE: { name: 'Германия', flag: '🇩🇪' },
  TR: { name: 'Турция', flag: '🇹🇷' },
  JP: { name: 'Япония', flag: '🇯🇵' },
  KR: { name: 'Южная Корея', flag: '🇰🇷' },
  FR: { name: 'Франция', flag: '🇫🇷' },
  GB: { name: 'Великобритания', flag: '🇬🇧' },
  IT: { name: 'Италия', flag: '🇮🇹' },
  ES: { name: 'Испания', flag: '🇪🇸' },
  BY: { name: 'Беларусь', flag: '🇧🇾' },
  PL: { name: 'Польша', flag: '🇵🇱' },
  IN: { name: 'Индия', flag: '🇮🇳' },
  AE: { name: 'ОАЭ (Дубай)', flag: '🇦🇪' },
  VN: { name: 'Вьетнам', flag: '🇻🇳' },
  TH: { name: 'Таиланд', flag: '🇹🇭' },
  TW: { name: 'Тайвань', flag: '🇹🇼' },
  UNKNOWN: { name: 'Импорт (Не определено)', flag: '🌐' },
};

export function detectCountryFromBarcode(code: string): CountryOrigin {
  const trimmed = code.trim().toUpperCase().replace(/\s+/g, '');
  const numericOnly = trimmed.replace(/\D/g, '');

  // 1. Check Chinese Courier Waybills FIRST (before GS1 EAN-13 prefixes!)
  // Yunda (韵达 13-15 digits: 46..., 31..., 43...), ZTO (73..., 75..., 78...), STO (77...),
  // YTO (YT...), J&T China (JT...), Cainiao (LP...), SF Express (SF...), Best/EMS (55..., 66..., 98...)
  if (
    trimmed.startsWith('LP') ||
    trimmed.startsWith('YT') ||
    trimmed.startsWith('JT') ||
    trimmed.startsWith('SF') ||
    trimmed.startsWith('VR') ||
    trimmed.startsWith('SY') ||
    trimmed.startsWith('AS') ||
    trimmed.endsWith('CN') ||
    /^46\d{12,14}$/.test(trimmed) ||
    /^(31|43|55|66|73|75|77|78|88|98)\d{11,14}$/.test(trimmed) ||
    /^\d{15,16}$/.test(trimmed)
  ) {
    let provider = 'Трек-номер логистики Китая (Cainiao/YunExpress/SF)';
    if (/^46\d{12,14}$/.test(trimmed) || /^31\d{11,13}$/.test(trimmed)) {
      provider = 'Китай — Yunda Express (韵达快递)';
    } else if (/^(73|75|78)\d{11,13}$/.test(trimmed)) {
      provider = 'Китай — ZTO Express (中通快递)';
    } else if (/^77\d{11,13}$/.test(trimmed)) {
      provider = 'Китай — STO Express (申通快递)';
    } else if (trimmed.startsWith('YT')) {
      provider = 'Китай — YTO / YunExpress';
    } else if (trimmed.startsWith('JT')) {
      provider = 'Китай — J&T Express (极兔速递)';
    }
    return {
      name: 'Китай',
      code: 'CN',
      flag: '🇨🇳',
      source: provider,
    };
  }

  // 2. USA (UPS 1Z, USPS 9400/9205/9300, endsWith US)
  if (
    trimmed.startsWith('1Z') ||
    trimmed.startsWith('9400') ||
    trimmed.startsWith('9205') ||
    trimmed.startsWith('9300') ||
    trimmed.endsWith('US')
  ) {
    return {
      name: 'США (Америка)',
      code: 'US',
      flag: '🇺🇸',
      source: 'Трек-номер логистики США (UPS/USPS)',
    };
  }

  // 3. Russia ONLY when explicitly Russian (endsWith RU, CDEK prefix, or 14-digit Russian Post)
  if (
    trimmed.endsWith('RU') ||
    trimmed.startsWith('CDEK') ||
    /^(10|11|12|14|19|60|62|63|69|80)\d{12}$/.test(trimmed)
  ) {
    return {
      name: 'Россия',
      code: 'RU',
      flag: '🇷🇺',
      source: 'Почтовый трек / СДЭК России',
    };
  }

  // Turkey (Turkish Post endsWith TR)
  if (trimmed.endsWith('TR')) {
    return {
      name: 'Турция',
      code: 'TR',
      flag: '🇹🇷',
      source: 'Логистика Турции (PTT)',
    };
  }

  // Germany (DHL endsWith DE)
  if (trimmed.endsWith('DE')) {
    return {
      name: 'Германия',
      code: 'DE',
      flag: '🇩🇪',
      source: 'Логистика Германии (DHL/Deutsche Post)',
    };
  }

  // Kazakhstan Post
  if (trimmed.endsWith('KZ')) {
    return {
      name: 'Казахстан',
      code: 'KZ',
      flag: '🇰🇿',
      source: 'Казпочта (KZ)',
    };
  }

  // 4. Check GS1 EAN-13 / EAN-8 / UPC-A ONLY for standard retail barcode lengths (8, 12, 13 digits)
  const isRetailBarcodeLength =
    numericOnly === trimmed &&
    (numericOnly.length === 8 || numericOnly.length === 12 || numericOnly.length === 13);

  if (isRetailBarcodeLength) {
    const prefix3 = parseInt(numericOnly.slice(0, 3), 10);

    // USA & Canada: 000 - 139 or 12-digit UPC-A
    if ((prefix3 >= 0 && prefix3 <= 139) || numericOnly.length === 12) {
      return {
        name: 'США (Америка)',
        code: 'US',
        flag: '🇺🇸',
        source: 'Штрих-код GS1 США / Канада (UPC/EAN)',
      };
    }

    // Russia: 460 - 469 (strictly 13-digit EAN-13!)
    if (numericOnly.length === 13 && prefix3 >= 460 && prefix3 <= 469) {
      return {
        name: 'Россия',
        code: 'RU',
        flag: '🇷🇺',
        source: 'Штрих-код GS1 Россия (EAN-13)',
      };
    }

    // China: 690 - 699
    if (prefix3 >= 690 && prefix3 <= 699) {
      return {
        name: 'Китай',
        code: 'CN',
        flag: '🇨🇳',
        source: 'Штрих-код GS1 Китай (EAN-13)',
      };
    }

    // Turkey: 868 - 869
    if (prefix3 === 868 || prefix3 === 869) {
      return {
        name: 'Турция',
        code: 'TR',
        flag: '🇹🇷',
        source: 'Штрих-код GS1 Турция (EAN-13)',
      };
    }

    // Germany: 400 - 440
    if (prefix3 >= 400 && prefix3 <= 440) {
      return {
        name: 'Германия',
        code: 'DE',
        flag: '🇩🇪',
        source: 'Штрих-код GS1 Германия (EAN-13)',
      };
    }

    // Japan: 450 - 459, 490 - 499
    if ((prefix3 >= 450 && prefix3 <= 459) || (prefix3 >= 490 && prefix3 <= 499)) {
      return {
        name: 'Япония',
        code: 'JP',
        flag: '🇯🇵',
        source: 'Штрих-код GS1 Япония (JAN/EAN)',
      };
    }

    // South Korea: 880
    if (prefix3 === 880) {
      return {
        name: 'Южная Корея',
        code: 'KR',
        flag: '🇰🇷',
        source: 'Штрих-код GS1 Южная Корея',
      };
    }

    // France: 300 - 379
    if (prefix3 >= 300 && prefix3 <= 379) {
      return {
        name: 'Франция',
        code: 'FR',
        flag: '🇫🇷',
        source: 'Штрих-код GS1 Франция',
      };
    }

    // UK: 500 - 509
    if (prefix3 >= 500 && prefix3 <= 509) {
      return {
        name: 'Великобритания',
        code: 'GB',
        flag: '🇬🇧',
        source: 'Штрих-код GS1 Великобритания',
      };
    }

    // Italy: 800 - 839
    if (prefix3 >= 800 && prefix3 <= 839) {
      return {
        name: 'Италия',
        code: 'IT',
        flag: '🇮🇹',
        source: 'Штрих-код GS1 Италия',
      };
    }

    // Spain: 840 - 849
    if (prefix3 >= 840 && prefix3 <= 849) {
      return {
        name: 'Испания',
        code: 'ES',
        flag: '🇪🇸',
        source: 'Штрих-код GS1 Испания',
      };
    }

    // Kazakhstan: 487
    if (prefix3 === 487) {
      return {
        name: 'Казахстан',
        code: 'KZ',
        flag: '🇰🇿',
        source: 'Штрих-код GS1 Казахстан',
      };
    }

    // Belarus: 481
    if (prefix3 === 481) {
      return {
        name: 'Беларусь',
        code: 'BY',
        flag: '🇧🇾',
        source: 'Штрих-код GS1 Беларусь',
      };
    }

    // Poland: 590
    if (prefix3 === 590) {
      return {
        name: 'Польша',
        code: 'PL',
        flag: '🇵🇱',
        source: 'Штрих-код GS1 Польша',
      };
    }

    // India: 890
    if (prefix3 === 890) {
      return {
        name: 'Индия',
        code: 'IN',
        flag: '🇮🇳',
        source: 'Штрих-код GS1 Индия',
      };
    }

    // UAE: 629
    if (prefix3 === 629) {
      return {
        name: 'ОАЭ (Дубай)',
        code: 'AE',
        flag: '🇦🇪',
        source: 'Штрих-код GS1 ОАЭ',
      };
    }
  }

  // Default fallback (NEVER force Russia!)
  return {
    name: 'Страна не определена',
    code: 'UNKNOWN',
    flag: '🌐',
    source: 'Проверьте страну вручную',
  };
}

/**
 * Combines barcode prefix analysis with OCR label text signals (Chinese characters,
 * Yunda/ZTO/STO/Cainiao keywords, Russian postal indexes/cities, etc.).
 */
export function detectCountryFromBarcodeAndText(
  code: string,
  labelText?: string
): CountryOrigin {
  const byBarcode = detectCountryFromBarcode(code);
  const text = (labelText || '').trim();
  if (!text) return byBarcode;

  const hasChineseText =
    /[\u4e00-\u9fff]/.test(text) ||
    /\b(yunda|yundaex|zto|sto|yto|cainiao|yunexpress|sf\s*express|j&t|china|yiwu|jinhua|guangzhou|shenzhen|zhejiang|guangdong)\b/i.test(
      text
    );

  if (hasChineseText) {
    return {
      name: 'Китай',
      code: 'CN',
      flag: '🇨🇳',
      source:
        byBarcode.code === 'CN'
          ? byBarcode.source
          : 'Распознано по китайской накладной (OCR)',
    };
  }

  const hasExplicitRussia =
    /(?:почта\s*россии|сдэк|cdek|москва|санкт-петербург|россия|russian\s*federation|\b\d{6}\b\s*(?:г\.|москва|казань|екатеринбург|новосибирск))/i.test(
      text
    );

  if (hasExplicitRussia && byBarcode.code === 'UNKNOWN') {
    return {
      name: 'Россия',
      code: 'RU',
      flag: '🇷🇺',
      source: 'Распознано по тексту накладной (РФ)',
    };
  }

  if (/(?:казахстан|алматы|астана|шымкент|караганда|каспи|казпочта)/i.test(text) && byBarcode.code === 'UNKNOWN') {
    return {
      name: 'Казахстан',
      code: 'KZ',
      flag: '🇰🇿',
      source: 'Распознано по тексту накладной (KZ)',
    };
  }

  return byBarcode;
}

