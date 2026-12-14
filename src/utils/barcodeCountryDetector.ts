import { CountryOrigin } from '../types/inventory';

export const KNOWN_COUNTRIES: Record<string, { name: string; flag: string }> = {
  US: { name: 'США (Америка)', flag: '🇺🇸' },
  CN: { name: 'Китай', flag: '🇨🇳' },
  RU: { name: 'Россия', flag: '🇷🇺' },
  DE: { name: 'Германия', flag: '🇩🇪' },
  TR: { name: 'Турция', flag: '🇹🇷' },
  JP: { name: 'Япония', flag: '🇯🇵' },
  KR: { name: 'Южная Корея', flag: '🇰🇷' },
  FR: { name: 'Франция', flag: '🇫🇷' },
  GB: { name: 'Великобритания', flag: '🇬🇧' },
  IT: { name: 'Италия', flag: '🇮🇹' },
  ES: { name: 'Испания', flag: '🇪🇸' },
  KZ: { name: 'Казахстан', flag: '🇰🇿' },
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
  const trimmed = code.trim().toUpperCase();

  // 1. Check International Postal Tracking Numbers
  // China (Cainiao / YunExpress / SF / EMS / China Post)
  if (
    trimmed.startsWith('LP') ||
    trimmed.startsWith('YT') ||
    trimmed.startsWith('SF') ||
    trimmed.startsWith('VR') ||
    trimmed.startsWith('SY') ||
    trimmed.endsWith('CN') ||
    trimmed.startsWith('AS')
  ) {
    return {
      name: 'Китай',
      code: 'CN',
      flag: '🇨🇳',
      source: 'Трек-номер логистики Китая (Cainiao/YunExpress/SF)',
    };
  }

  // USA (UPS 1Z, USPS 9400/9205, FedEx, endsWith US)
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

  // Russia (CDEK, Russian Post 14 digits, endsWith RU)
  if (
    trimmed.endsWith('RU') ||
    /^(10|11|12|14|19|60|62|63|69)\d{12}$/.test(trimmed) ||
    /^\d{10}$/.test(trimmed) // CDEK 10-digit format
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

  // 2. Check GS1 EAN-13 / UPC Barcode Prefix
  const numericOnly = trimmed.replace(/\D/g, '');
  if (numericOnly.length >= 8) {
    const prefix3 = parseInt(numericOnly.slice(0, 3), 10);
    const prefix2 = parseInt(numericOnly.slice(0, 2), 10);

    // USA & Canada: 000 - 139 (also standard 12-digit UPCs starting with 0-1)
    if ((prefix3 >= 0 && prefix3 <= 139) || numericOnly.length === 12) {
      return {
        name: 'США (Америка)',
        code: 'US',
        flag: '🇺🇸',
        source: 'Штрих-код GS1 США / Канада (UPC/EAN)',
      };
    }

    // Russia: 460 - 469
    if (prefix3 >= 460 && prefix3 <= 469) {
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

  // Default fallback
  return {
    name: 'Импорт (Зарубеж)',
    code: 'UNKNOWN',
    flag: '🌐',
    source: 'Ручной ввод / Внутренний код',
  };
}
