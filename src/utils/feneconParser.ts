import * as XLSX from 'xlsx';
import type {
  DataPoint,
  DataResolution,
  MetricRole,
  MetricUnit,
  ParsedReport,
  SeriesDefinition,
} from '../types/energy';
import { CUSTOM_PALETTE, ROLE_COLORS } from '../i18n/translations';
import {
  formatTimestamp,
  parseFlexibleTimestamp,
  parseLocaleNumber,
} from './numberDate';

const TIMESTAMP_HEADER_RE =
  /^(zeitstempel|zeitpunkt|datum|uhrzeit|zeit|timestamp|datetime|date|time|monat|month|tag|day|periode|period|intervall|interval|datum\s*[/&]\s*uhrzeit)/i;

const SUMMARY_ROW_RE =
  /^(gesamt|summe|total|durchschnitt|mittelwert|average|avg|min|max|ergebnis|bilanz)\b/i;

function slugify(str: string, idx: number): string {
  const clean = str
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '');
  return clean ? `${clean}_${idx}` : `col_${idx}`;
}

export function extractUnitFromText(text: string): MetricUnit {
  const bracketMatch = text.match(/[\[(]\s*(kWh|MWh|Wh|kW|MW|W|%|€|EUR|ct\/kWh|°C)\s*[\])]/i);
  const rawUnit = bracketMatch
    ? bracketMatch[1]
    : text.trim().match(/^(kWh|Wh|kW|W|%|€|ct\/kWh|°C)$/i)?.[1];

  if (!rawUnit) return '';
  const u = rawUnit.toLowerCase();
  if (u === 'kwh') return 'kWh';
  if (u === 'wh') return 'Wh';
  if (u === 'kw') return 'kW';
  if (u === 'w') return 'W';
  if (u === '%') return '%';
  if (u === '€' || u === 'eur') return '€';
  if (u === 'ct/kwh') return 'ct/kWh';
  if (u === '°c') return '°C';
  return '';
}

export function stripUnitFromHeader(header: string): string {
  return header
    .replace(/\s*[\[(]\s*(kWh|MWh|Wh|kW|MW|W|%|€|EUR|ct\/kWh|°C)\s*[\])]/gi, '')
    .replace(/^_sum\//i, '')
    .trim();
}

export function classifyColumn(
  rawHeader: string,
  unitHint: MetricUnit,
  customIdx: number
): {
  role: MetricRole;
  unit: MetricUnit;
  isEnergy: boolean;
  axis: 'left' | 'right';
  color: string;
  label: string;
} {
  const h = rawHeader.toLowerCase();
  let unit: MetricUnit = unitHint || extractUnitFromText(rawHeader);

  let role: MetricRole = 'custom';

  if (
    /soc|ladezustand|batteriestand|state\s*of\s*charge|esssoc|füllstand/i.test(h)
  ) {
    role = 'soc';
    if (!unit) unit = '%';
  } else if (
    /production|erzeugung|pv[\s_-]?erzeugung|pv[\s_-]?leistung|pv[\s_-]?energie|solar|photovoltaik|ertrag|wechselrichter|inverter/i.test(
      h
    )
  ) {
    role = 'production';
  } else if (
    /grid\s*buy|netzbezug|strombezug|bezug|import|einkauf|gridbuyactiveenergy/i.test(
      h
    )
  ) {
    role = 'grid_buy';
  } else if (
    /grid\s*sell|netzeinspeisung|einspeisung|export|feed[\s-]?in|gridsellactiveenergy|verkauf/i.test(
      h
    )
  ) {
    role = 'grid_sell';
  } else if (/gridactivepower|netzleistung|^netz(\s|$|\[|\()|^grid(\s|$|\[|\()/i.test(h)) {
    role = 'grid_net';
  } else if (
    /wallbox|evcs|ladestation|e-auto|elektroauto|charger/i.test(h)
  ) {
    role = 'wallbox';
  } else if (
    /wärmepumpe|waermepumpe|heat\s*pump|heizstab|heating/i.test(h)
  ) {
    role = 'heatpump';
  } else if (
    /ess.*discharge|entladung|speicher[\s_-]?entlad|batterie[\s_-]?entlad|ausladung|essdcdischarge/i.test(
      h
    )
  ) {
    role = 'battery_discharge';
  } else if (
    /ess.*charge|beladung|speicher[\s_-]?belad|batterie[\s_-]?lad|speicher[\s_-]?lad|essdccharge/i.test(
      h
    )
  ) {
    role = 'battery_charge';
  } else if (
    /essdischargepower|speicherleistung|batterieleistung|^speicher(\s|$|\[|\()|^batterie(\s|$|\[|\()|^ess(\s|$|\[|\()/i.test(
      h
    )
  ) {
    role = 'battery_net';
  } else if (
    /consumption|verbrauch|hausverbrauch|gesamtverbrauch|last|load/i.test(h)
  ) {
    role = 'consumption';
  }

  // Infer unit if missing from OpenEMS channel naming conventions
  if (!unit) {
    if (/energy|energie|kwh/i.test(h)) {
      unit = /activeenergy/i.test(h) && !/kwh/i.test(h) ? 'Wh' : 'kWh';
    } else if (/power|leistung/i.test(h)) {
      unit = 'W';
    } else if (role === 'soc') {
      unit = '%';
    }
  }

  const isEnergy =
    unit === 'kWh' ||
    unit === 'Wh' ||
    (/energy|energie|bezug|einspeisung|beladung|entladung|ertrag/i.test(h) &&
      unit !== 'W' &&
      unit !== 'kW');

  const axis: 'left' | 'right' =
    role === 'soc' || unit === '%' || unit === '°C' ? 'right' : 'left';

  const color =
    role === 'custom'
      ? CUSTOM_PALETTE[customIdx % CUSTOM_PALETTE.length]
      : ROLE_COLORS[role];

  const cleanLabel = stripUnitFromHeader(rawHeader) || rawHeader;

  return {
    role,
    unit,
    isEnergy,
    axis,
    color,
    label: cleanLabel,
  };
}

export function detectResolution(timestamps: number[]): {
  resolution: DataResolution;
  intervalMinutes: number;
} {
  if (timestamps.length < 2) {
    return { resolution: 'irregular', intervalMinutes: 60 };
  }

  const diffs: number[] = [];
  for (let i = 1; i < Math.min(timestamps.length, 300); i++) {
    const diffMin = (timestamps[i] - timestamps[i - 1]) / 60000;
    if (diffMin > 0) diffs.push(diffMin);
  }
  if (diffs.length === 0) {
    return { resolution: 'irregular', intervalMinutes: 60 };
  }

  diffs.sort((a, b) => a - b);
  const median = diffs[Math.floor(diffs.length / 2)];

  if (median <= 45) {
    return { resolution: 'subhourly', intervalMinutes: Math.round(median) || 15 };
  }
  if (median <= 90) {
    return { resolution: 'hourly', intervalMinutes: 60 };
  }
  if (median <= 60 * 36) {
    return { resolution: 'daily', intervalMinutes: 1440 };
  }
  if (median <= 60 * 24 * 10) {
    return { resolution: 'weekly', intervalMinutes: 10080 };
  }
  return { resolution: 'monthly', intervalMinutes: 43200 };
}

/**
 * Splits signed GridActivePower or EssDischargePower channels into helpful
 * positive Buy/Sell or Charge/Discharge derived series when separate ones aren't present.
 */
function enrichSignedChannels(
  series: SeriesDefinition[],
  points: DataPoint[]
): { series: SeriesDefinition[]; points: DataPoint[] } {
  const newSeries = [...series];
  const hasGridBuy = series.some((s) => s.role === 'grid_buy');
  const hasGridSell = series.some((s) => s.role === 'grid_sell');
  const gridNet = series.find((s) => s.role === 'grid_net');

  if (gridNet && !hasGridBuy && !hasGridSell) {
    const buyId = `${gridNet.id}_buy`;
    const sellId = `${gridNet.id}_sell`;
    newSeries.push(
      {
        id: buyId,
        rawHeader: `${gridNet.rawHeader} (+)`,
        label: 'Netzbezug',
        role: 'grid_buy',
        unit: gridNet.unit,
        color: ROLE_COLORS.grid_buy,
        visible: true,
        isEnergy: gridNet.isEnergy,
        axis: 'left',
        scaleFactor: gridNet.scaleFactor,
        derived: true,
      },
      {
        id: sellId,
        rawHeader: `${gridNet.rawHeader} (-)`,
        label: 'Netzeinspeisung',
        role: 'grid_sell',
        unit: gridNet.unit,
        color: ROLE_COLORS.grid_sell,
        visible: true,
        isEnergy: gridNet.isEnergy,
        axis: 'left',
        scaleFactor: gridNet.scaleFactor,
        derived: true,
      }
    );
    gridNet.visible = false;

    for (const pt of points) {
      const val = pt.values[gridNet.id];
      if (val === null || val === undefined) {
        pt.values[buyId] = null;
        pt.values[sellId] = null;
      } else {
        pt.values[buyId] = val > 0 ? val : 0;
        pt.values[sellId] = val < 0 ? Math.abs(val) : 0;
      }
    }
  }

  const hasBatCharge = series.some((s) => s.role === 'battery_charge');
  const hasBatDischarge = series.some((s) => s.role === 'battery_discharge');
  const batNet = series.find((s) => s.role === 'battery_net');

  if (batNet && !hasBatCharge && !hasBatDischarge) {
    const chargeId = `${batNet.id}_charge`;
    const dischargeId = `${batNet.id}_discharge`;
    newSeries.push(
      {
        id: chargeId,
        rawHeader: `${batNet.rawHeader} (Charge)`,
        label: 'Speicher-Beladung',
        role: 'battery_charge',
        unit: batNet.unit,
        color: ROLE_COLORS.battery_charge,
        visible: true,
        isEnergy: batNet.isEnergy,
        axis: 'left',
        scaleFactor: batNet.scaleFactor,
        derived: true,
      },
      {
        id: dischargeId,
        rawHeader: `${batNet.rawHeader} (Discharge)`,
        label: 'Speicher-Entladung',
        role: 'battery_discharge',
        unit: batNet.unit,
        color: ROLE_COLORS.battery_discharge,
        visible: true,
        isEnergy: batNet.isEnergy,
        axis: 'left',
        scaleFactor: batNet.scaleFactor,
        derived: true,
      }
    );
    batNet.visible = false;

    // OpenEMS EssDischargePower convention: positive = discharge, negative = charge
    for (const pt of points) {
      const val = pt.values[batNet.id];
      if (val === null || val === undefined) {
        pt.values[chargeId] = null;
        pt.values[dischargeId] = null;
      } else {
        pt.values[dischargeId] = val > 0 ? val : 0;
        pt.values[chargeId] = val < 0 ? Math.abs(val) : 0;
      }
    }
  }

  return { series: newSeries, points };
}

/**
 * Core 2D matrix parser used by both Excel (XLSX/XLS) and CSV/TSV parsers.
 * Handles top metadata blocks, separate date/time columns, unit rows, and summary footers.
 */
export function parseMatrixToReport(
  rows: unknown[][],
  options: {
    fileName: string;
    format: ParsedReport['format'];
    sheetName?: string;
    availableSheets?: string[];
  }
): ParsedReport {
  const warnings: string[] = [];
  const metadata: Record<string, string> = {};

  const nonEmptyRows = rows
    .map((r, originalIndex) => ({
      originalIndex,
      cells: r.map((c) => (c === undefined || c === null ? '' : c)),
    }))
    .filter((r) => r.cells.some((c) => String(c).trim() !== ''));

  if (nonEmptyRows.length < 2) {
    throw new Error(
      `Die Datei "${options.fileName}" enthält nicht genügend Datenzeilen für eine Auswertung.`
    );
  }

  // Locate the table header row by scoring rows in the first 40 lines
  let headerRowIdx = 0;
  let bestScore = -1;

  const scanLimit = Math.min(nonEmptyRows.length - 1, 40);
  for (let i = 0; i < scanLimit; i++) {
    const cells = nonEmptyRows[i].cells;
    const nonBlankCount = cells.filter((c) => String(c).trim() !== '').length;
    if (nonBlankCount < 2) continue;

    let score = 0;
    const textCells = cells.filter(
      (c) => typeof c === 'string' && c.trim() !== '' && parseLocaleNumber(c) === null
    );
    if (textCells.length >= 2) score += textCells.length * 2;

    if (cells.some((c) => TIMESTAMP_HEADER_RE.test(String(c).trim()))) {
      score += 12;
    }

    // Check if the next 1-2 rows actually contain parseable dates + numbers
    const nextRow = nonEmptyRows[i + 1]?.cells ?? [];
    const nextNextRow = nonEmptyRows[i + 2]?.cells ?? [];
    const checkRow =
      nextRow.some((c) => parseFlexibleTimestamp(c) !== null) ? nextRow : nextNextRow;

    const hasDateBelow = checkRow.some((c) => parseFlexibleTimestamp(c) !== null);
    const numCountBelow = checkRow.filter((c) => parseLocaleNumber(c) !== null).length;

    if (hasDateBelow) score += 15;
    if (numCountBelow >= 1) score += Math.min(numCountBelow * 2, 12);

    if (score > bestScore) {
      bestScore = score;
      headerRowIdx = i;
    }
  }

  // Extract metadata key-value pairs from rows above the header
  for (let i = 0; i < headerRowIdx; i++) {
    const filled = nonEmptyRows[i].cells
      .map((c) => String(c).trim())
      .filter(Boolean);
    if (filled.length === 2) {
      metadata[filled[0].replace(/:$/, '')] = filled[1];
    } else if (filled.length === 1 && filled[0].includes(':')) {
      const [k, ...rest] = filled[0].split(':');
      if (k && rest.length) metadata[k.trim()] = rest.join(':').trim();
    }
  }

  const headerCells = nonEmptyRows[headerRowIdx].cells.map((c) => String(c).trim());

  // Check if the row immediately after header is a units row (e.g. "", "kWh", "kWh", "%")
  let dataStartIdx = headerRowIdx + 1;
  const unitHints: MetricUnit[] = headerCells.map((h) => extractUnitFromText(h));
  if (dataStartIdx < nonEmptyRows.length) {
    const candidate = nonEmptyRows[dataStartIdx].cells;
    const unitHits = candidate.filter(
      (c) => extractUnitFromText(String(c).trim()) !== ''
    ).length;
    const hasAnyTimestamp = candidate.some((c) => parseFlexibleTimestamp(c) !== null);
    if (unitHits >= 1 && !hasAnyTimestamp) {
      candidate.forEach((c, idx) => {
        const u = extractUnitFromText(String(c).trim());
        if (u) unitHints[idx] = u;
      });
      dataStartIdx += 1;
    }
  }

  // Detect timestamp column (and optional separate Time column)
  let dateColIdx = headerCells.findIndex((h) => TIMESTAMP_HEADER_RE.test(h));
  let timeColIdx = -1;

  if (dateColIdx !== -1) {
    const otherTimeIdx = headerCells.findIndex(
      (h, idx) => idx !== dateColIdx && /^(uhrzeit|zeit|time)$/i.test(h)
    );
    if (otherTimeIdx !== -1) timeColIdx = otherTimeIdx;
  }

  // Fallback: detect column with most parseable timestamps
  if (dateColIdx === -1) {
    let bestCol = 0;
    let bestHits = -1;
    const sampleRows = nonEmptyRows.slice(dataStartIdx, dataStartIdx + 25);
    for (let col = 0; col < headerCells.length; col++) {
      const hits = sampleRows.filter(
        (r) => parseFlexibleTimestamp(r.cells[col]) !== null
      ).length;
      if (hits > bestHits) {
        bestHits = hits;
        bestCol = col;
      }
    }
    dateColIdx = bestCol;
  }

  // Build series definitions for numeric columns
  const series: SeriesDefinition[] = [];
  const colIndexToSeriesId = new Map<number, string>();
  let customCounter = 0;

  const sampleDataRows = nonEmptyRows.slice(dataStartIdx, dataStartIdx + 50);

  for (let col = 0; col < headerCells.length; col++) {
    if (col === dateColIdx || col === timeColIdx) continue;
    const rawHeader = headerCells[col] || `Spalte ${col + 1}`;

    // Verify column has at least one numeric value
    const hasNumeric = sampleDataRows.some(
      (r) => parseLocaleNumber(r.cells[col]) !== null
    );
    if (!hasNumeric) continue;

    const classified = classifyColumn(rawHeader, unitHints[col] ?? '', customCounter);
    if (classified.role === 'custom') customCounter++;

    const id = slugify(classified.label, col);
    colIndexToSeriesId.set(col, id);

    // Auto-scale large Wh values (> 5000 avg) to kWh? Keep raw scaleFactor=1 by default
    // unless clearly Wh or W and user can switch scaleFactor anytime.
    series.push({
      id,
      rawHeader,
      label: classified.label,
      role: classified.role,
      unit: classified.unit,
      color: classified.color,
      visible: true,
      isEnergy: classified.isEnergy,
      axis: classified.axis,
      scaleFactor: 1,
    });
  }

  if (series.length === 0) {
    throw new Error(
      `Keine numerischen Messspalten in "${options.fileName}" gefunden.`
    );
  }

  // Parse data rows
  const points: DataPoint[] = [];
  let syntheticCounter = 0;

  for (let r = dataStartIdx; r < nonEmptyRows.length; r++) {
    const cells = nonEmptyRows[r].cells;
    const rawDateCell = cells[dateColIdx];
    const rawDateStr = String(rawDateCell ?? '').trim();

    if (SUMMARY_ROW_RE.test(rawDateStr)) {
      continue;
    }

    let ts: number | null = null;
    if (timeColIdx !== -1 && cells[timeColIdx] !== '') {
      const combined = `${rawDateStr} ${String(cells[timeColIdx]).trim()}`;
      ts = parseFlexibleTimestamp(combined);
    }
    if (ts === null) {
      ts = parseFlexibleTimestamp(rawDateCell);
    }

    // Extract values
    const values: Record<string, number | null> = {};
    let hasAnyValue = false;
    for (const [col, seriesId] of colIndexToSeriesId.entries()) {
      const num = parseLocaleNumber(cells[col]);
      values[seriesId] = num;
      if (num !== null) hasAnyValue = true;
    }

    if (!hasAnyValue) continue;

    if (ts === null) {
      // Skip non-date notes/footer rows if we already have valid dated rows
      if (points.length > 0 && rawDateStr !== '') continue;
      // Fallback synthetic hourly timestamp if report had index labels only
      ts = Date.now() - (nonEmptyRows.length - syntheticCounter) * 3600000;
      syntheticCounter++;
    }

    points.push({
      timestamp: ts,
      label: rawDateStr,
      values,
    });
  }

  if (points.length === 0) {
    throw new Error(
      `Es konnten keine gültigen Zeitreihen-Einträge aus "${options.fileName}" gelesen werden.`
    );
  }

  // Sort chronologically and deduplicate identical timestamps (keeping latest)
  points.sort((a, b) => a.timestamp - b.timestamp);
  const deduped: DataPoint[] = [];
  for (const pt of points) {
    const prev = deduped[deduped.length - 1];
    if (prev && prev.timestamp === pt.timestamp) {
      prev.values = { ...prev.values, ...pt.values };
    } else {
      deduped.push(pt);
    }
  }

  const { resolution, intervalMinutes } = detectResolution(
    deduped.map((p) => p.timestamp)
  );

  // Normalize display labels
  for (const pt of deduped) {
    pt.label = formatTimestamp(pt.timestamp, resolution, 'de');
  }

  // Enrich signed net channels into Buy/Sell or Charge/Discharge
  const enriched = enrichSignedChannels(series, deduped);

  // If units were still completely missing, guess from magnitudes & resolution
  const anyUnit = enriched.series.some((s) => s.unit !== '');
  if (!anyUnit) {
    const defaultUnit: MetricUnit =
      resolution === 'monthly' || resolution === 'daily' ? 'kWh' : 'W';
    warnings.push(
      `Keine Einheiten in den Spaltenköpfen erkannt — Standard-Einheit "${defaultUnit}" angenommen (in "Spalten & Einheiten" anpassbar).`
    );
    for (const s of enriched.series) {
      if (s.role === 'soc') {
        s.unit = '%';
      } else {
        s.unit = defaultUnit;
        s.isEnergy = defaultUnit === 'kWh';
      }
    }
  }

  return {
    id: `${options.fileName}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    fileName: options.fileName,
    format: options.format,
    sheetName: options.sheetName,
    availableSheets: options.availableSheets,
    metadata,
    series: enriched.series,
    points: enriched.points,
    resolution,
    intervalMinutes,
    warnings,
  };
}

/**
 * Detects the best delimiter for CSV/TSV text (handles German ; vs English , vs Tab).
 */
function detectCsvDelimiter(text: string): string {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(0, 25);
  const candidates = [';', ',', '\t', '|'];

  let bestDelim = ';';
  let bestScore = -1;

  for (const delim of candidates) {
    const counts = lines.map((line) => line.split(delim).length - 1);
    const positive = counts.filter((c) => c > 0);
    if (positive.length === 0) continue;
    // Consistency + frequency score
    const maxCount = Math.max(...positive);
    const consistentLines = positive.filter((c) => c === maxCount).length;
    const score = consistentLines * 3 + maxCount;
    if (score > bestScore) {
      bestScore = score;
      bestDelim = delim;
    }
  }
  return bestDelim;
}

function parseCsvLines(text: string, delimiter: string): string[][] {
  const clean = text.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    const next = clean[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === delimiter) {
        row.push(cell);
        cell = '';
      } else if (ch === '\r' && next === '\n') {
        row.push(cell);
        rows.push(row);
        row = [];
        cell = '';
        i++;
      } else if (ch === '\n' || ch === '\r') {
        row.push(cell);
        rows.push(row);
        row = [];
        cell = '';
      } else {
        cell += ch;
      }
    }
  }

  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

export async function parseExcelFile(
  file: File,
  requestedSheet?: string
): Promise<ParsedReport> {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array', cellDates: false });
  const sheetNames = workbook.SheetNames;

  if (sheetNames.length === 0) {
    throw new Error(`Die Excel-Datei "${file.name}" enthält keine Tabellenblätter.`);
  }

  // Pick requested sheet or find the sheet with the most data rows
  let targetSheet = requestedSheet && sheetNames.includes(requestedSheet)
    ? requestedSheet
    : sheetNames[0];

  if (!requestedSheet && sheetNames.length > 1) {
    let bestRows = -1;
    for (const name of sheetNames) {
      const sheet = workbook.Sheets[name];
      const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, defval: '' });
      if (matrix.length > bestRows) {
        bestRows = matrix.length;
        targetSheet = name;
      }
    }
  }

  const sheet = workbook.Sheets[targetSheet];
  const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    defval: '',
    raw: true,
  });

  return parseMatrixToReport(matrix, {
    fileName: file.name,
    format: 'xlsx',
    sheetName: targetSheet,
    availableSheets: sheetNames,
  });
}

export function parseCsvText(text: string, fileName: string): ParsedReport {
  const delimiter = detectCsvDelimiter(text);
  const matrix = parseCsvLines(text, delimiter);
  return parseMatrixToReport(matrix, {
    fileName,
    format: 'csv',
  });
}

export function parseJsonText(text: string, fileName: string): ParsedReport {
  const parsed = JSON.parse(text);

  // Format A: OpenEMS historic query JSON: { timestamps: [...], data: { "_sum/...": [...] } }
  if (
    parsed &&
    !Array.isArray(parsed) &&
    Array.isArray(parsed.timestamps) &&
    parsed.data &&
    typeof parsed.data === 'object'
  ) {
    const channelKeys = Object.keys(parsed.data);
    const header = ['Zeitstempel', ...channelKeys];
    const rows: unknown[][] = [header];
    for (let i = 0; i < parsed.timestamps.length; i++) {
      const row: unknown[] = [parsed.timestamps[i]];
      for (const key of channelKeys) {
        row.push(parsed.data[key]?.[i] ?? null);
      }
      rows.push(row);
    }
    return parseMatrixToReport(rows, { fileName, format: 'json' });
  }

  // Format B: Array of objects
  const arr = Array.isArray(parsed)
    ? parsed
    : Array.isArray(parsed?.records)
      ? parsed.records
      : Array.isArray(parsed?.data)
        ? parsed.data
        : null;

  if (!arr || arr.length === 0) {
    throw new Error(`Unbekannte JSON-Struktur in "${fileName}".`);
  }

  const keySet = new Set<string>();
  for (const item of arr.slice(0, 50)) {
    if (item && typeof item === 'object') {
      Object.keys(item).forEach((k) => keySet.add(k));
    }
  }
  const headers = Array.from(keySet);
  const rows: unknown[][] = [
    headers,
    ...arr.map((item: Record<string, unknown>) => headers.map((h) => item?.[h] ?? '')),
  ];

  return parseMatrixToReport(rows, { fileName, format: 'json' });
}

/**
 * Extracts tabular energy lines from FENECON PDF Berichte using pdfjs-dist in browser.
 */
export async function parsePdfFile(file: File): Promise<ParsedReport> {
  const pdfjsLib = await import('pdfjs-dist');
  pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
    'pdfjs-dist/build/pdf.worker.min.mjs',
    import.meta.url
  ).toString();

  const buffer = await file.arrayBuffer();
  const pdf = await pdfjsLib.getDocument({ data: buffer }).promise;

  const extractedLines: string[][] = [];

  for (let p = 1; p <= pdf.numPages; p++) {
    const page = await pdf.getPage(p);
    const content = await page.getTextContent();

    // Group text items by Y coordinate (within 3pt tolerance)
    const rowMap = new Map<number, { x: number; str: string }[]>();
    for (const item of content.items) {
      if (!('str' in item) || !item.str.trim()) continue;
      const y = Math.round((item.transform?.[5] ?? 0) / 3) * 3;
      const x = item.transform?.[4] ?? 0;
      const bucket = rowMap.get(y) ?? [];
      bucket.push({ x, str: item.str.trim() });
      rowMap.set(y, bucket);
    }

    const sortedYs = Array.from(rowMap.keys()).sort((a, b) => b - a);
    for (const y of sortedYs) {
      const cells = (rowMap.get(y) ?? [])
        .sort((a, b) => a.x - b.x)
        .map((c) => c.str);
      if (cells.length >= 2) {
        extractedLines.push(cells);
      }
    }
  }

  // Filter rows that look like header or timestamped numeric rows
  const candidateRows = extractedLines.filter((cells) => {
    const hasDate = parseFlexibleTimestamp(cells[0]) !== null;
    const nums = cells.slice(1).filter((c) => parseLocaleNumber(c) !== null).length;
    const isHeader = cells.some((c) =>
      /datum|zeit|monat|erzeugung|verbrauch|netzbezug|einspeisung|speicher/i.test(c)
    );
    return isHeader || (hasDate && nums >= 1);
  });

  if (candidateRows.length < 2) {
    throw new Error(
      `Aus der PDF "${file.name}" konnten keine tabellarischen FENECON-Messdaten extrahiert werden. Tipp: Exportieren Sie den Bericht im FENECON-Portal als .xlsx oder .csv für volle Detailtiefe.`
    );
  }

  return parseMatrixToReport(candidateRows, {
    fileName: file.name,
    format: 'pdf',
  });
}

async function readTextWithEncodingFallback(file: File): Promise<string> {
  const buffer = await file.arrayBuffer();
  const utf8 = new TextDecoder('utf-8', { fatal: false }).decode(buffer);
  // Windows German Excel often exports CSV as Windows-1252 / Latin-1
  if (utf8.includes('\uFFFD')) {
    try {
      return new TextDecoder('windows-1252').decode(buffer);
    } catch {
      return utf8;
    }
  }
  return utf8;
}

export async function parseReportFile(
  file: File,
  requestedSheet?: string
): Promise<ParsedReport> {
  const lower = file.name.toLowerCase();
  if (lower.endsWith('.xlsx') || lower.endsWith('.xls') || lower.endsWith('.ods')) {
    return parseExcelFile(file, requestedSheet);
  }
  if (lower.endsWith('.json')) {
    const text = await readTextWithEncodingFallback(file);
    return parseJsonText(text, file.name);
  }
  if (lower.endsWith('.pdf')) {
    return parsePdfFile(file);
  }
  // Default: CSV / TSV / TXT
  const text = await readTextWithEncodingFallback(file);
  return parseCsvText(text, file.name);
}

/**
 * Merges two or more FENECON reports (e.g., 12 monthly files) into a unified timeline.
 */
export function mergeReports(reports: ParsedReport[]): ParsedReport {
  if (reports.length === 1) return reports[0];

  const base = reports[0];
  const mergedSeriesMap = new Map<string, SeriesDefinition>();
  const labelToId = new Map<string, string>();

  for (const s of base.series) {
    mergedSeriesMap.set(s.id, { ...s });
    labelToId.set(`${s.role}:${s.label.toLowerCase()}`, s.id);
  }

  const pointMap = new Map<number, DataPoint>();
  for (const pt of base.points) {
    pointMap.set(pt.timestamp, {
      timestamp: pt.timestamp,
      label: pt.label,
      values: { ...pt.values },
    });
  }

  for (let i = 1; i < reports.length; i++) {
    const rep = reports[i];
    const idRemap = new Map<string, string>();

    for (const s of rep.series) {
      const key = `${s.role}:${s.label.toLowerCase()}`;
      const existingByKey = labelToId.get(key);
      if (existingByKey) {
        idRemap.set(s.id, existingByKey);
      } else {
        const newId = mergedSeriesMap.has(s.id) ? `${s.id}_${i}` : s.id;
        mergedSeriesMap.set(newId, { ...s, id: newId });
        labelToId.set(key, newId);
        idRemap.set(s.id, newId);
      }
    }

    for (const pt of rep.points) {
      const existing = pointMap.get(pt.timestamp) ?? {
        timestamp: pt.timestamp,
        label: pt.label,
        values: {},
      };
      for (const [oldId, val] of Object.entries(pt.values)) {
        const targetId = idRemap.get(oldId) ?? oldId;
        if (val !== null && val !== undefined) {
          existing.values[targetId] = val;
        }
      }
      pointMap.set(pt.timestamp, existing);
    }
  }

  const sortedPoints = Array.from(pointMap.values()).sort(
    (a, b) => a.timestamp - b.timestamp
  );
  const { resolution, intervalMinutes } = detectResolution(
    sortedPoints.map((p) => p.timestamp)
  );
  for (const pt of sortedPoints) {
    pt.label = formatTimestamp(pt.timestamp, resolution, 'de');
  }

  const mergedMeta: Record<string, string> = { ...base.metadata };
  mergedMeta['Zusammengeführte Berichte'] = `${reports.length} Dateien`;

  return {
    id: `merged-${Date.now()}`,
    fileName: `${reports.length} Berichte (${reports.map((r) => r.fileName).join(', ')})`,
    format: base.format,
    metadata: mergedMeta,
    series: Array.from(mergedSeriesMap.values()),
    points: sortedPoints,
    resolution,
    intervalMinutes,
    warnings: Array.from(new Set(reports.flatMap((r) => r.warnings))),
  };
}
