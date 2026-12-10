import type {
  AggregationLevel,
  DataPoint,
  EnergySummary,
  Language,
  MetricRole,
  SeriesDefinition,
  TariffConfig,
} from '../types/energy';
import { formatTimestamp } from './numberDate';

export function getScaledValue(
  pt: DataPoint,
  series: SeriesDefinition
): number | null {
  const raw = pt.values[series.id];
  if (raw === null || raw === undefined || !Number.isFinite(raw)) return null;
  return raw * series.scaleFactor;
}

/**
 * Converts a single raw (scaled) measurement in a series to kWh given the interval duration.
 */
function toKwhIncrement(
  value: number,
  series: SeriesDefinition,
  intervalMinutes: number
): number {
  const hours = intervalMinutes / 60;
  switch (series.unit) {
    case 'kWh':
      return value;
    case 'Wh':
      return value / 1000;
    case 'kW':
      return value * hours;
    case 'W':
      return (value * hours) / 1000;
    default:
      return series.isEnergy ? value : (value * hours) / 1000;
  }
}

function toKwInstant(value: number, series: SeriesDefinition, intervalMinutes: number): number {
  const hours = Math.max(intervalMinutes / 60, 0.01);
  switch (series.unit) {
    case 'kW':
      return value;
    case 'W':
      return value / 1000;
    case 'kWh':
      return value / hours;
    case 'Wh':
      return value / 1000 / hours;
    default:
      return value / 1000;
  }
}

function bucketKeyForDate(ts: number, level: AggregationLevel): { key: string; bucketTs: number } {
  const d = new Date(ts);
  if (level === 'hourly') {
    const b = new Date(d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), 0, 0, 0);
    return { key: `${b.getTime()}`, bucketTs: b.getTime() };
  }
  if (level === 'daily') {
    const b = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0, 0, 0);
    return { key: `${b.getTime()}`, bucketTs: b.getTime() };
  }
  if (level === 'weekly') {
    const day = d.getDay();
    const diffToMon = (day === 0 ? -6 : 1) - day;
    const b = new Date(d.getFullYear(), d.getMonth(), d.getDate() + diffToMon, 0, 0, 0, 0);
    return { key: `${b.getTime()}`, bucketTs: b.getTime() };
  }
  // monthly
  const b = new Date(d.getFullYear(), d.getMonth(), 1, 0, 0, 0, 0);
  return { key: `${b.getTime()}`, bucketTs: b.getTime() };
}

export function aggregatePoints(
  points: DataPoint[],
  series: SeriesDefinition[],
  level: AggregationLevel,
  locale: Language
): DataPoint[] {
  if (level === 'raw' || points.length === 0) {
    return points;
  }

  const buckets = new Map<
    string,
    {
      ts: number;
      sums: Record<string, number>;
      counts: Record<string, number>;
    }
  >();

  for (const pt of points) {
    const { key, bucketTs } = bucketKeyForDate(pt.timestamp, level);
    let bucket = buckets.get(key);
    if (!bucket) {
      bucket = { ts: bucketTs, sums: {}, counts: {} };
      buckets.set(key, bucket);
    }

    for (const s of series) {
      const val = pt.values[s.id];
      if (val !== null && val !== undefined && Number.isFinite(val)) {
        bucket.sums[s.id] = (bucket.sums[s.id] ?? 0) + val;
        bucket.counts[s.id] = (bucket.counts[s.id] ?? 0) + 1;
      }
    }
  }

  const resolution =
    level === 'hourly'
      ? 'hourly'
      : level === 'daily'
        ? 'daily'
        : level === 'weekly'
          ? 'weekly'
          : 'monthly';

  return Array.from(buckets.values())
    .sort((a, b) => a.ts - b.ts)
    .map((b) => {
      const values: Record<string, number | null> = {};
      for (const s of series) {
        const count = b.counts[s.id] ?? 0;
        if (count === 0) {
          values[s.id] = null;
        } else {
          values[s.id] = s.isEnergy ? b.sums[s.id] : b.sums[s.id] / count;
        }
      }
      return {
        timestamp: b.ts,
        label: formatTimestamp(b.ts, resolution, locale),
        values,
      };
    });
}

function findPrimaryByRole(
  series: SeriesDefinition[],
  role: MetricRole
): SeriesDefinition | undefined {
  return series.find((s) => s.role === role);
}

export function computeEnergySummary(
  points: DataPoint[],
  series: SeriesDefinition[],
  intervalMinutes: number
): EnergySummary {
  if (points.length === 0) {
    return {
      productionKwh: 0,
      consumptionKwh: 0,
      gridBuyKwh: 0,
      gridSellKwh: 0,
      batteryChargeKwh: 0,
      batteryDischargeKwh: 0,
      directUseKwh: 0,
      autarkyPct: 0,
      selfConsumptionPct: 0,
      avgSocPct: null,
      peakProductionKw: null,
      peakConsumptionKw: null,
      pointCount: 0,
      startTimestamp: 0,
      endTimestamp: 0,
      hasEnergyMetrics: false,
    };
  }

  const prodS = findPrimaryByRole(series, 'production');
  const consS = findPrimaryByRole(series, 'consumption');
  const buyS = findPrimaryByRole(series, 'grid_buy');
  const sellS = findPrimaryByRole(series, 'grid_sell');
  const gridNetS = findPrimaryByRole(series, 'grid_net');
  const batChargeS = findPrimaryByRole(series, 'battery_charge');
  const batDischargeS = findPrimaryByRole(series, 'battery_discharge');
  const batNetS = findPrimaryByRole(series, 'battery_net');
  const socS = findPrimaryByRole(series, 'soc');

  let productionKwh = 0;
  let consumptionKwh = 0;
  let gridBuyKwh = 0;
  let gridSellKwh = 0;
  let batteryChargeKwh = 0;
  let batteryDischargeKwh = 0;
  let socSum = 0;
  let socCount = 0;
  let peakProductionKw: number | null = null;
  let peakConsumptionKw: number | null = null;

  for (const pt of points) {
    if (prodS) {
      const v = getScaledValue(pt, prodS);
      if (v !== null && v >= 0) {
        productionKwh += toKwhIncrement(v, prodS, intervalMinutes);
        const kw = toKwInstant(v, prodS, intervalMinutes);
        peakProductionKw = peakProductionKw === null ? kw : Math.max(peakProductionKw, kw);
      }
    }

    if (consS) {
      const v = getScaledValue(pt, consS);
      if (v !== null && v >= 0) {
        consumptionKwh += toKwhIncrement(v, consS, intervalMinutes);
        const kw = toKwInstant(v, consS, intervalMinutes);
        peakConsumptionKw =
          peakConsumptionKw === null ? kw : Math.max(peakConsumptionKw, kw);
      }
    }

    if (buyS) {
      const v = getScaledValue(pt, buyS);
      if (v !== null && v >= 0) gridBuyKwh += toKwhIncrement(v, buyS, intervalMinutes);
    }
    if (sellS) {
      const v = getScaledValue(pt, sellS);
      if (v !== null && v >= 0) gridSellKwh += toKwhIncrement(v, sellS, intervalMinutes);
    }
    if (!buyS && !sellS && gridNetS) {
      const v = getScaledValue(pt, gridNetS);
      if (v !== null) {
        const kwh = toKwhIncrement(Math.abs(v), gridNetS, intervalMinutes);
        if (v >= 0) gridBuyKwh += kwh;
        else gridSellKwh += kwh;
      }
    }

    if (batChargeS) {
      const v = getScaledValue(pt, batChargeS);
      if (v !== null && v >= 0)
        batteryChargeKwh += toKwhIncrement(v, batChargeS, intervalMinutes);
    }
    if (batDischargeS) {
      const v = getScaledValue(pt, batDischargeS);
      if (v !== null && v >= 0)
        batteryDischargeKwh += toKwhIncrement(v, batDischargeS, intervalMinutes);
    }
    if (!batChargeS && !batDischargeS && batNetS) {
      const v = getScaledValue(pt, batNetS);
      if (v !== null) {
        const kwh = toKwhIncrement(Math.abs(v), batNetS, intervalMinutes);
        if (v >= 0) batteryDischargeKwh += kwh;
        else batteryChargeKwh += kwh;
      }
    }

    if (socS) {
      const v = getScaledValue(pt, socS);
      if (v !== null) {
        socSum += v;
        socCount++;
      }
    }
  }

  // Derive consumption if report only has Production + Grid + Battery
  if (!consS && (productionKwh > 0 || gridBuyKwh > 0)) {
    consumptionKwh = Math.max(
      0,
      productionKwh - gridSellKwh + gridBuyKwh - batteryChargeKwh + batteryDischargeKwh
    );
  }

  const directUseKwh = Math.max(
    0,
    Math.min(
      productionKwh - gridSellKwh - batteryChargeKwh,
      consumptionKwh - gridBuyKwh
    )
  );

  const autarkyPct =
    consumptionKwh > 0
      ? Math.max(0, Math.min(100, ((consumptionKwh - gridBuyKwh) / consumptionKwh) * 100))
      : 0;

  const selfConsumptionPct =
    productionKwh > 0
      ? Math.max(0, Math.min(100, ((productionKwh - gridSellKwh) / productionKwh) * 100))
      : 0;

  return {
    productionKwh,
    consumptionKwh,
    gridBuyKwh,
    gridSellKwh,
    batteryChargeKwh,
    batteryDischargeKwh,
    directUseKwh,
    autarkyPct,
    selfConsumptionPct,
    avgSocPct: socCount > 0 ? socSum / socCount : null,
    peakProductionKw,
    peakConsumptionKw,
    pointCount: points.length,
    startTimestamp: points[0].timestamp,
    endTimestamp: points[points.length - 1].timestamp,
    hasEnergyMetrics: Boolean(
      prodS || consS || buyS || sellS || gridNetS || batChargeS || batDischargeS
    ),
  };
}

export interface SankeyModel {
  nodes: { name: string; itemStyle: { color: string } }[];
  links: { source: string; target: string; value: number }[];
}

export function computeSankeyData(summary: EnergySummary, lang: Language): SankeyModel {
  const L =
    lang === 'de'
      ? {
          pv: 'PV-Erzeugung',
          direct: 'Direktverbrauch',
          battery: 'FENECON Speicher',
          gridSell: 'Netzeinspeisung',
          gridBuy: 'Netzbezug',
          consumption: 'Hausverbrauch',
          batLoss: 'Speicher-Reserve / Verlust',
        }
      : {
          pv: 'PV Production',
          direct: 'Direct Self-Use',
          battery: 'FENECON Storage',
          gridSell: 'Grid Feed-in',
          gridBuy: 'Grid Import',
          consumption: 'Consumption',
          batLoss: 'Storage Delta / Loss',
        };

  const links: { source: string; target: string; value: number }[] = [];
  const usedNames = new Set<string>();

  const addLink = (source: string, target: string, value: number) => {
    const rounded = Math.round(value * 100) / 100;
    if (rounded > 0.01) {
      links.push({ source, target, value: rounded });
      usedNames.add(source);
      usedNames.add(target);
    }
  };

  // PV outputs
  const pvToDirect = Math.max(
    0,
    summary.productionKwh - summary.gridSellKwh - summary.batteryChargeKwh
  );
  addLink(L.pv, L.direct, pvToDirect);
  addLink(L.pv, L.battery, Math.min(summary.batteryChargeKwh, summary.productionKwh));
  addLink(L.pv, L.gridSell, summary.gridSellKwh);

  // If battery charged more than PV (e.g. dynamic grid tariff charging)
  const gridToBattery = Math.max(0, summary.batteryChargeKwh - summary.productionKwh);
  addLink(L.gridBuy, L.battery, gridToBattery);

  // Flows into Consumption
  addLink(L.direct, L.consumption, pvToDirect);
  addLink(L.battery, L.consumption, summary.batteryDischargeKwh);
  addLink(L.gridBuy, L.consumption, Math.max(0, summary.gridBuyKwh - gridToBattery));

  // Optional battery net delta
  const batDelta = summary.batteryChargeKwh - summary.batteryDischargeKwh;
  if (batDelta > 0.5 && summary.batteryChargeKwh > 0) {
    addLink(L.battery, L.batLoss, batDelta);
  }

  const colorMap: Record<string, string> = {
    [L.pv]: '#F59E0B',
    [L.direct]: '#84CC16',
    [L.battery]: '#10B981',
    [L.gridSell]: '#06B6D4',
    [L.gridBuy]: '#EF4444',
    [L.consumption]: '#3B82F6',
    [L.batLoss]: '#94A3B8',
  };

  const nodes = Array.from(usedNames).map((name) => ({
    name,
    itemStyle: { color: colorMap[name] ?? '#64748B' },
  }));

  return { nodes, links };
}

export interface HeatmapMatrix {
  days: string[];
  hours: string[];
  data: [number, number, number][]; // [dayIdx, hourIdx, avgValue]
  min: number;
  max: number;
  isValid: boolean;
}

export function computeHeatmapData(
  points: DataPoint[],
  series: SeriesDefinition,
  locale: Language
): HeatmapMatrix {
  const hours = Array.from({ length: 24 }, (_, h) => `${String(h).padStart(2, '0')}:00`);
  const dayKeys: string[] = [];
  const dayKeySet = new Set<string>();
  const cellSums = new Map<string, { sum: number; count: number }>();
  const distinctHours = new Set<number>();

  for (const pt of points) {
    const val = getScaledValue(pt, series);
    if (val === null) continue;
    const d = new Date(pt.timestamp);
    const dayKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
      d.getDate()
    ).padStart(2, '0')}`;
    const hour = d.getHours();
    distinctHours.add(hour);

    if (!dayKeySet.has(dayKey)) {
      dayKeySet.add(dayKey);
      dayKeys.push(dayKey);
    }

    const k = `${dayKey}|${hour}`;
    const entry = cellSums.get(k) ?? { sum: 0, count: 0 };
    entry.sum += val;
    entry.count += 1;
    cellSums.set(k, entry);
  }

  dayKeys.sort();
  const data: [number, number, number][] = [];
  let min = Infinity;
  let max = -Infinity;

  dayKeys.forEach((dayKey, dayIdx) => {
    for (let h = 0; h < 24; h++) {
      const entry = cellSums.get(`${dayKey}|${h}`);
      if (entry && entry.count > 0) {
        const val = series.isEnergy ? entry.sum : entry.sum / entry.count;
        const rounded = Math.round(val * 100) / 100;
        data.push([dayIdx, h, rounded]);
        if (rounded < min) min = rounded;
        if (rounded > max) max = rounded;
      }
    }
  });

  const loc = locale === 'de' ? 'de-DE' : 'en-US';
  const days = dayKeys.map((dk) => {
    const [y, m, d] = dk.split('-').map(Number);
    return new Date(y, m - 1, d).toLocaleDateString(loc, {
      day: '2-digit',
      month: '2-digit',
    });
  });

  return {
    days,
    hours,
    data,
    min: Number.isFinite(min) ? min : 0,
    max: Number.isFinite(max) ? max : 1,
    isValid: distinctHours.size >= 4 && data.length > 0,
  };
}

export interface DiurnalProfile {
  hours: string[];
  seriesData: {
    series: SeriesDefinition;
    averages: (number | null)[];
  }[];
}

export function computeDiurnalProfile(
  points: DataPoint[],
  seriesList: SeriesDefinition[]
): DiurnalProfile {
  const hours = Array.from({ length: 24 }, (_, h) => `${String(h).padStart(2, '0')}:00`);

  const seriesData = seriesList
    .filter((s) => s.visible)
    .map((s) => {
      const sums = new Array<number>(24).fill(0);
      const counts = new Array<number>(24).fill(0);
      for (const pt of points) {
        const v = getScaledValue(pt, s);
        if (v === null) continue;
        const h = new Date(pt.timestamp).getHours();
        sums[h] += v;
        counts[h] += 1;
      }
      const averages = sums.map((sum, idx) =>
        counts[idx] > 0 ? Math.round((sum / counts[idx]) * 100) / 100 : null
      );
      return { series: s, averages };
    });

  return { hours, seriesData };
}

export interface EconomicsReport {
  gridCostEur: number;
  feedInRevenueEur: number;
  selfUseSavingsEur: number;
  baseFeeEur: number;
  withoutPvCostEur: number;
  withPvCostEur: number;
  netBenefitEur: number;
  timeline: {
    label: string;
    gridCost: number;
    feedInRevenue: number;
    savings: number;
    cumulativeBenefit: number;
  }[];
}

export function computeEconomics(
  points: DataPoint[],
  series: SeriesDefinition[],
  intervalMinutes: number,
  tariff: TariffConfig,
  locale: Language
): EconomicsReport {
  const summary = computeEnergySummary(points, series, intervalMinutes);
  const gridEurPerKwh = tariff.gridBuyCents / 100;
  const feedInEurPerKwh = tariff.feedInCents / 100;

  const spanDays =
    points.length > 1
      ? Math.max(1, (points[points.length - 1].timestamp - points[0].timestamp) / 86400000)
      : 1;
  const monthsCovered = spanDays / 30.4375;

  const gridCostEur = summary.gridBuyKwh * gridEurPerKwh;
  const feedInRevenueEur = summary.gridSellKwh * feedInEurPerKwh;
  const selfUsedKwh = Math.max(0, summary.consumptionKwh - summary.gridBuyKwh);
  const selfUseSavingsEur = selfUsedKwh * gridEurPerKwh;
  const baseFeeEur = monthsCovered * tariff.baseFeeMonthlyEur;

  const withoutPvCostEur = summary.consumptionKwh * gridEurPerKwh + baseFeeEur;
  const withPvCostEur = gridCostEur - feedInRevenueEur + baseFeeEur;
  const netBenefitEur = selfUseSavingsEur + feedInRevenueEur;

  // Build timeline grouped by day (if <= 90 days) or month (if > 90 days)
  const bucketLevel: AggregationLevel = spanDays > 90 ? 'monthly' : spanDays > 2 ? 'daily' : 'hourly';
  const bucketedPoints = aggregatePoints(points, series, bucketLevel, locale);
  const bucketMinutes =
    bucketLevel === 'monthly' ? 43200 : bucketLevel === 'daily' ? 1440 : 60;

  let cumulative = 0;
  const timeline = bucketedPoints.map((pt) => {
    const subSummary = computeEnergySummary(
      [pt],
      series,
      // When aggregated from raw power, points are averaged over bucket -> use bucketMinutes;
      // when energy, unit is kWh/Wh so intervalMinutes doesn't multiply.
      bucketMinutes
    );
    const gCost = subSummary.gridBuyKwh * gridEurPerKwh;
    const fRev = subSummary.gridSellKwh * feedInEurPerKwh;
    const sUse = Math.max(0, subSummary.consumptionKwh - subSummary.gridBuyKwh) * gridEurPerKwh;
    cumulative += sUse + fRev;
    return {
      label: pt.label,
      gridCost: Math.round(gCost * 100) / 100,
      feedInRevenue: Math.round(fRev * 100) / 100,
      savings: Math.round(sUse * 100) / 100,
      cumulativeBenefit: Math.round(cumulative * 100) / 100,
    };
  });

  return {
    gridCostEur,
    feedInRevenueEur,
    selfUseSavingsEur,
    baseFeeEur,
    withoutPvCostEur,
    withPvCostEur,
    netBenefitEur,
    timeline,
  };
}

export function exportPointsToCsv(
  points: DataPoint[],
  series: SeriesDefinition[]
): string {
  const visible = series.filter((s) => s.visible);
  const header = [
    'Zeitstempel',
    ...visible.map((s) => (s.unit ? `${s.label} [${s.unit}]` : s.label)),
  ].join(';');

  const lines = points.map((pt) => {
    const d = new Date(pt.timestamp);
    const isoLocal = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
      d.getDate()
    ).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}:${String(
      d.getMinutes()
    ).padStart(2, '0')}`;
    const cols = visible.map((s) => {
      const v = getScaledValue(pt, s);
      if (v === null) return '';
      return v.toFixed(3).replace('.', ',');
    });
    return [isoLocal, ...cols].join(';');
  });

  return '\uFEFF' + [header, ...lines].join('\n');
}
