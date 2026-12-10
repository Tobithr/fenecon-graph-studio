const GERMAN_MONTHS: Record<string, number> = {
  jan: 0,
  januar: 0,
  january: 0,
  feb: 1,
  februar: 1,
  february: 1,
  mär: 2,
  mar: 2,
  märz: 2,
  maerz: 2,
  march: 2,
  apr: 3,
  april: 3,
  mai: 4,
  may: 4,
  jun: 5,
  juni: 5,
  june: 5,
  jul: 6,
  juli: 6,
  july: 6,
  aug: 7,
  august: 7,
  sep: 8,
  sept: 8,
  september: 8,
  okt: 9,
  oct: 9,
  oktober: 9,
  october: 9,
  nov: 10,
  november: 10,
  dez: 11,
  dec: 11,
  dezember: 11,
  december: 11,
};

/**
 * Parses numbers in German ("1.234,56", "-12,4 kWh") or English ("1,234.56", "12.4") formats.
 */
export function parseLocaleNumber(raw: unknown): number | null {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === 'number') {
    return Number.isFinite(raw) ? raw : null;
  }
  if (typeof raw !== 'string') return null;

  let s = raw.trim();
  if (!s || s === '-' || s === '—' || s === 'N/A' || s === 'null' || s === 'NaN') {
    return null;
  }

  // Strip trailing unit strings like "kWh", "Wh", "W", "kW", "%", "€"
  s = s.replace(/\s*(kWh|MWh|Wh|kW|MW|W|%|€|EUR|ct\/kWh|°C)$/i, '').trim();
  // Remove spaces and narrow non-breaking spaces used as thousands separators
  s = s.replace(/[\s\u00A0\u202F']/g, '');
  // Normalize Unicode minus signs
  s = s.replace(/[−–—]/g, '-');

  const hasComma = s.includes(',');
  const hasDot = s.includes('.');

  if (hasComma && hasDot) {
    const lastComma = s.lastIndexOf(',');
    const lastDot = s.lastIndexOf('.');
    if (lastComma > lastDot) {
      // German format: 1.234,56
      s = s.replace(/\./g, '').replace(',', '.');
    } else {
      // English format: 1,234.56
      s = s.replace(/,/g, '');
    }
  } else if (hasComma && !hasDot) {
    // Check if comma is thousands separator (e.g. 1,234,567) or decimal (e.g. 12,34 or 1,500)
    const parts = s.split(',');
    if (parts.length > 2) {
      s = s.replace(/,/g, '');
    } else {
      // In FENECON German CSV/Excel reports, single comma is almost always decimal
      s = s.replace(',', '.');
    }
  } else if (hasDot && !hasComma) {
    const parts = s.split('.');
    if (parts.length > 2) {
      // Thousands separators like 1.234.567
      s = s.replace(/\./g, '');
    }
  }

  if (!/^[+-]?\d+(\.\d+)?([eE][+-]?\d+)?$/.test(s)) {
    return null;
  }
  const num = Number(s);
  return Number.isFinite(num) ? num : null;
}

/**
 * Converts Excel serial date (days since 1899-12-30) into Unix ms.
 */
export function excelSerialToTimestamp(serial: number): number | null {
  // Reasonable date range: 1990 (32874) to 2100 (73050)
  if (!Number.isFinite(serial) || serial < 30000 || serial > 80000) {
    return null;
  }
  const utcDays = serial - 25569;
  const ms = Math.round(utcDays * 86400 * 1000);
  // Adjust Excel local time serials into local wall-clock timestamp so hours match spreadsheet
  const d = new Date(ms);
  return new Date(
    d.getUTCFullYear(),
    d.getUTCMonth(),
    d.getUTCDate(),
    d.getUTCHours(),
    d.getUTCMinutes(),
    d.getUTCSeconds()
  ).getTime();
}

/**
 * Parses German, ISO, OpenEMS, Excel Date, or Month-Year strings into Unix ms.
 */
export function parseFlexibleTimestamp(raw: unknown): number | null {
  if (raw === null || raw === undefined) return null;

  if (raw instanceof Date) {
    const t = raw.getTime();
    return Number.isFinite(t) ? t : null;
  }

  if (typeof raw === 'number') {
    // Could be Unix ms (> 1e11), Unix seconds (> 1e9), or Excel serial (30000..80000)
    if (raw > 1e11 && raw < 5e12) return Math.round(raw);
    if (raw > 9e8 && raw < 4e9) return Math.round(raw * 1000);
    return excelSerialToTimestamp(raw);
  }

  if (typeof raw !== 'string') return null;
  const s = raw.trim();
  if (!s) return null;

  // 1. German DD.MM.YYYY [HH:mm[:ss]]
  const deMatch = s.match(
    /^(\d{1,2})\.(\d{1,2})\.(\d{2,4})(?:[\sT,]+(\d{1,2}):(\d{2})(?::(\d{2}))?)?/
  );
  if (deMatch) {
    const day = Number(deMatch[1]);
    const month = Number(deMatch[2]) - 1;
    let year = Number(deMatch[3]);
    if (year < 100) year += 2000;
    const hour = deMatch[4] ? Number(deMatch[4]) : 0;
    const min = deMatch[5] ? Number(deMatch[5]) : 0;
    const sec = deMatch[6] ? Number(deMatch[6]) : 0;
    if (month >= 0 && month <= 11 && day >= 1 && day <= 31) {
      return new Date(year, month, day, hour, min, sec).getTime();
    }
  }

  // 2. ISO YYYY-MM-DD[T| ]HH:mm[:ss][Z|+02:00]
  const isoMatch = s.match(
    /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T\s](\d{1,2}):(\d{2})(?::(\d{2}))?(?:\.\d+)?(Z|[+-]\d{2}:?\d{2})?)?$/
  );
  if (isoMatch) {
    if (isoMatch[7]) {
      const parsed = Date.parse(s);
      if (Number.isFinite(parsed)) return parsed;
    }
    const year = Number(isoMatch[1]);
    const month = Number(isoMatch[2]) - 1;
    const day = Number(isoMatch[3]);
    const hour = isoMatch[4] ? Number(isoMatch[4]) : 0;
    const min = isoMatch[5] ? Number(isoMatch[5]) : 0;
    const sec = isoMatch[6] ? Number(isoMatch[6]) : 0;
    return new Date(year, month, day, hour, min, sec).getTime();
  }

  // 3. YYYY/MM/DD [HH:mm[:ss]]
  const slashYmd = s.match(
    /^(\d{4})\/(\d{1,2})\/(\d{1,2})(?:[\sT]+(\d{1,2}):(\d{2})(?::(\d{2}))?)?$/
  );
  if (slashYmd) {
    return new Date(
      Number(slashYmd[1]),
      Number(slashYmd[2]) - 1,
      Number(slashYmd[3]),
      slashYmd[4] ? Number(slashYmd[4]) : 0,
      slashYmd[5] ? Number(slashYmd[5]) : 0,
      slashYmd[6] ? Number(slashYmd[6]) : 0
    ).getTime();
  }

  // 4. YYYY-MM or MM.YYYY or MM/YYYY (Monthly reports)
  const ymMatch = s.match(/^(\d{4})[-./](\d{1,2})$/);
  if (ymMatch) {
    const year = Number(ymMatch[1]);
    const month = Number(ymMatch[2]) - 1;
    if (month >= 0 && month <= 11) {
      return new Date(year, month, 1).getTime();
    }
  }
  const myMatch = s.match(/^(\d{1,2})[./-](\d{4})$/);
  if (myMatch) {
    const month = Number(myMatch[1]) - 1;
    const year = Number(myMatch[2]);
    if (month >= 0 && month <= 11) {
      return new Date(year, month, 1).getTime();
    }
  }

  // 5. German/English Month name + Year ("Januar 2025", "Mär 25", "Oct 2024")
  const monthNameMatch = s.match(/^([A-Za-zÄÖÜäöüß]+)\.?\s*[-/]?\s*(\d{2,4})$/);
  if (monthNameMatch) {
    const mKey = monthNameMatch[1].toLowerCase();
    if (mKey in GERMAN_MONTHS) {
      let year = Number(monthNameMatch[2]);
      if (year < 100) year += 2000;
      return new Date(year, GERMAN_MONTHS[mKey], 1).getTime();
    }
  }

  // 6. Native Date.parse fallback (only if it looks date-like, not plain numbers)
  if (/[a-zA-Z]{3,}|[-/:]/.test(s) && !/^\d+(\.\d+)?$/.test(s)) {
    const nativeParsed = Date.parse(s);
    if (Number.isFinite(nativeParsed)) {
      const yr = new Date(nativeParsed).getFullYear();
      if (yr >= 1995 && yr <= 2100) return nativeParsed;
    }
  }

  return null;
}

export function formatNumber(
  value: number | null | undefined,
  decimals = 1,
  locale: 'de' | 'en' = 'de'
): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '–';
  return new Intl.NumberFormat(locale === 'de' ? 'de-DE' : 'en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(value);
}

export function formatTimestamp(
  ts: number,
  resolution: 'subhourly' | 'hourly' | 'daily' | 'weekly' | 'monthly' | 'irregular',
  locale: 'de' | 'en' = 'de'
): string {
  const d = new Date(ts);
  const loc = locale === 'de' ? 'de-DE' : 'en-US';
  if (resolution === 'monthly') {
    return d.toLocaleDateString(loc, { month: 'short', year: 'numeric' });
  }
  if (resolution === 'daily' || resolution === 'weekly') {
    return d.toLocaleDateString(loc, { day: '2-digit', month: '2-digit', year: 'numeric' });
  }
  return d.toLocaleString(loc, {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatDateShort(ts: number, locale: 'de' | 'en' = 'de'): string {
  return new Date(ts).toLocaleDateString(locale === 'de' ? 'de-DE' : 'en-US', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}
