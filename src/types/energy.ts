export type Language = 'de' | 'en';
export type ThemeMode = 'light' | 'dark';

export type MetricRole =
  | 'production'
  | 'consumption'
  | 'grid_buy'
  | 'grid_sell'
  | 'grid_net'
  | 'battery_charge'
  | 'battery_discharge'
  | 'battery_net'
  | 'soc'
  | 'wallbox'
  | 'heatpump'
  | 'custom';

export type MetricUnit = 'kWh' | 'Wh' | 'kW' | 'W' | '%' | '€' | 'ct/kWh' | '°C' | '';

export type DataResolution =
  | 'subhourly'
  | 'hourly'
  | 'daily'
  | 'weekly'
  | 'monthly'
  | 'irregular';

export type AggregationLevel = 'raw' | 'hourly' | 'daily' | 'weekly' | 'monthly';

export type ChartStyle = 'area' | 'line' | 'bar' | 'stacked_bar' | 'flow';

export type ActiveTab = 'explorer' | 'balance' | 'heatmap' | 'economics' | 'table';

export interface SeriesDefinition {
  id: string;
  rawHeader: string;
  label: string;
  role: MetricRole;
  unit: MetricUnit;
  color: string;
  visible: boolean;
  isEnergy: boolean;
  axis: 'left' | 'right';
  scaleFactor: number;
  derived?: boolean;
}

export interface DataPoint {
  timestamp: number;
  label: string;
  values: Record<string, number | null>;
}

export interface ParsedReport {
  id: string;
  fileName: string;
  format: 'xlsx' | 'csv' | 'json' | 'pdf' | 'demo';
  sheetName?: string;
  availableSheets?: string[];
  metadata: Record<string, string>;
  series: SeriesDefinition[];
  points: DataPoint[];
  resolution: DataResolution;
  intervalMinutes: number;
  warnings: string[];
}

export interface EnergySummary {
  productionKwh: number;
  consumptionKwh: number;
  gridBuyKwh: number;
  gridSellKwh: number;
  batteryChargeKwh: number;
  batteryDischargeKwh: number;
  directUseKwh: number;
  autarkyPct: number;
  selfConsumptionPct: number;
  avgSocPct: number | null;
  peakProductionKw: number | null;
  peakConsumptionKw: number | null;
  pointCount: number;
  startTimestamp: number;
  endTimestamp: number;
  hasEnergyMetrics: boolean;
}

export interface TariffConfig {
  gridBuyCents: number; // ct/kWh
  feedInCents: number; // ct/kWh
  baseFeeMonthlyEur: number; // €/month
}
