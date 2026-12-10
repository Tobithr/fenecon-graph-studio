import {
  Sun,
  Home,
  ArrowDownLeft,
  ArrowUpRight,
  ShieldCheck,
  BatteryCharging,
} from 'lucide-react';
import type { EnergySummary, Language } from '../types/energy';
import { UI_TEXT } from '../i18n/translations';
import { formatNumber } from '../utils/numberDate';

interface KpiStripProps {
  summary: EnergySummary;
  lang: Language;
}

export function KpiStrip({ summary, lang }: KpiStripProps) {
  const t = UI_TEXT[lang];

  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
      {/* PV Production */}
      <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3.5 shadow-2xs">
        <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
          <span className="truncate font-medium">{t.kpi.production}</span>
          <Sun className="h-4 w-4 shrink-0 text-amber-500" />
        </div>
        <div className="mt-2 tabular-nums text-xl font-bold text-[var(--text-primary)]">
          {formatNumber(summary.productionKwh, summary.productionKwh >= 100 ? 0 : 1, lang)}
          <span className="ml-1 text-xs font-medium text-[var(--text-muted)]">kWh</span>
        </div>
        {summary.peakProductionKw !== null && summary.peakProductionKw < 1000 && (
          <div className="mt-1 tabular-nums text-[11px] text-[var(--text-muted)]">
            Peak {formatNumber(summary.peakProductionKw, 2, lang)} kW
          </div>
        )}
      </div>

      {/* Total Consumption */}
      <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3.5 shadow-2xs">
        <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
          <span className="truncate font-medium">{t.kpi.consumption}</span>
          <Home className="h-4 w-4 shrink-0 text-blue-500" />
        </div>
        <div className="mt-2 tabular-nums text-xl font-bold text-[var(--text-primary)]">
          {formatNumber(summary.consumptionKwh, summary.consumptionKwh >= 100 ? 0 : 1, lang)}
          <span className="ml-1 text-xs font-medium text-[var(--text-muted)]">kWh</span>
        </div>
        {summary.peakConsumptionKw !== null && summary.peakConsumptionKw < 1000 && (
          <div className="mt-1 tabular-nums text-[11px] text-[var(--text-muted)]">
            Peak {formatNumber(summary.peakConsumptionKw, 2, lang)} kW
          </div>
        )}
      </div>

      {/* Grid Buy */}
      <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3.5 shadow-2xs">
        <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
          <span className="truncate font-medium">{t.kpi.gridBuy}</span>
          <ArrowDownLeft className="h-4 w-4 shrink-0 text-rose-500" />
        </div>
        <div className="mt-2 tabular-nums text-xl font-bold text-[var(--text-primary)]">
          {formatNumber(summary.gridBuyKwh, summary.gridBuyKwh >= 100 ? 0 : 1, lang)}
          <span className="ml-1 text-xs font-medium text-[var(--text-muted)]">kWh</span>
        </div>
        <div className="mt-1 tabular-nums text-[11px] text-[var(--text-muted)]">
          {summary.consumptionKwh > 0
            ? `${formatNumber((summary.gridBuyKwh / summary.consumptionKwh) * 100, 1, lang)}% ${
                lang === 'de' ? 'Anteil' : 'share'
              }`
            : '–'}
        </div>
      </div>

      {/* Grid Sell */}
      <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3.5 shadow-2xs">
        <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
          <span className="truncate font-medium">{t.kpi.gridSell}</span>
          <ArrowUpRight className="h-4 w-4 shrink-0 text-cyan-500" />
        </div>
        <div className="mt-2 tabular-nums text-xl font-bold text-[var(--text-primary)]">
          {formatNumber(summary.gridSellKwh, summary.gridSellKwh >= 100 ? 0 : 1, lang)}
          <span className="ml-1 text-xs font-medium text-[var(--text-muted)]">kWh</span>
        </div>
        <div className="mt-1 tabular-nums text-[11px] text-[var(--text-muted)]">
          {summary.productionKwh > 0
            ? `${formatNumber((summary.gridSellKwh / summary.productionKwh) * 100, 1, lang)}% PV`
            : '–'}
        </div>
      </div>

      {/* Autarky */}
      <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3.5 shadow-2xs">
        <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
          <span className="truncate font-medium">{t.kpi.autarky}</span>
          <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-500" />
        </div>
        <div className="mt-2 tabular-nums text-xl font-bold text-emerald-500">
          {formatNumber(summary.autarkyPct, 1, lang)}
          <span className="ml-0.5 text-xs font-semibold">%</span>
        </div>
        <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
          <div
            className="h-full rounded-full bg-emerald-500 transition-all duration-300"
            style={{ width: `${Math.min(100, Math.max(0, summary.autarkyPct))}%` }}
          />
        </div>
      </div>

      {/* Self-Consumption / Battery */}
      <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3.5 shadow-2xs">
        <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
          <span className="truncate font-medium">{t.kpi.selfConsumption}</span>
          <BatteryCharging className="h-4 w-4 shrink-0 text-amber-500" />
        </div>
        <div className="mt-2 tabular-nums text-xl font-bold text-amber-500">
          {formatNumber(summary.selfConsumptionPct, 1, lang)}
          <span className="ml-0.5 text-xs font-semibold">%</span>
        </div>
        <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
          <div
            className="h-full rounded-full bg-amber-500 transition-all duration-300"
            style={{
              width: `${Math.min(100, Math.max(0, summary.selfConsumptionPct))}%`,
            }}
          />
        </div>
      </div>
    </div>
  );
}
