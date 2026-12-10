import { useMemo } from 'react';
import type { EChartsOption } from 'echarts';
import { Euro, TrendingUp, Zap } from 'lucide-react';
import type {
  DataPoint,
  Language,
  SeriesDefinition,
  TariffConfig,
  ThemeMode,
} from '../../types/energy';
import { UI_TEXT } from '../../i18n/translations';
import { computeEconomics } from '../../utils/analytics';
import { formatNumber } from '../../utils/numberDate';
import { EChartBox } from './EChartBox';

interface EconomicsViewProps {
  points: DataPoint[];
  series: SeriesDefinition[];
  intervalMinutes: number;
  tariff: TariffConfig;
  onTariffChange: (next: TariffConfig) => void;
  theme: ThemeMode;
  lang: Language;
}

export function EconomicsView({
  points,
  series,
  intervalMinutes,
  tariff,
  onTariffChange,
  theme,
  lang,
}: EconomicsViewProps) {
  const t = UI_TEXT[lang];
  const isDark = theme === 'dark';

  const econ = useMemo(
    () => computeEconomics(points, series, intervalMinutes, tariff, lang),
    [points, series, intervalMinutes, tariff, lang]
  );

  const option = useMemo<EChartsOption>(() => {
    const axisColor = isDark ? '#94a3b8' : '#64748b';
    const gridColor = isDark ? 'rgba(148,163,184,0.12)' : 'rgba(15,23,42,0.07)';

    return {
      tooltip: {
        trigger: 'axis',
        backgroundColor: isDark ? 'rgba(15,23,42,0.94)' : 'rgba(255,255,255,0.96)',
        borderColor: isDark ? '#334155' : '#e2e8f0',
        textStyle: { color: isDark ? '#f8fafc' : '#0f172a', fontSize: 12 },
      },
      legend: {
        bottom: 0,
        textStyle: { color: axisColor, fontSize: 11 },
      },
      grid: { top: 24, left: 56, right: 56, bottom: 44 },
      xAxis: {
        type: 'category',
        data: econ.timeline.map((r) => r.label),
        axisLabel: { color: axisColor, fontSize: 11 },
        axisLine: { lineStyle: { color: gridColor } },
      },
      yAxis: [
        {
          type: 'value',
          name: '€',
          nameTextStyle: { color: axisColor, fontSize: 11 },
          axisLabel: { color: axisColor, fontSize: 11, formatter: '{value} €' },
          splitLine: { lineStyle: { color: gridColor } },
        },
        {
          type: 'value',
          name: lang === 'de' ? 'Kumuliert €' : 'Cumulative €',
          nameTextStyle: { color: axisColor, fontSize: 11 },
          axisLabel: { color: axisColor, fontSize: 11, formatter: '{value} €' },
          splitLine: { show: false },
        },
      ],
      series: [
        {
          name: t.economics.savedByPv,
          type: 'bar',
          stack: 'benefit',
          data: econ.timeline.map((r) => r.savings),
          color: '#10b981',
          itemStyle: { borderRadius: [3, 3, 0, 0] },
        },
        {
          name: t.economics.feedInRevenue,
          type: 'bar',
          stack: 'benefit',
          data: econ.timeline.map((r) => r.feedInRevenue),
          color: '#06b6d4',
          itemStyle: { borderRadius: [3, 3, 0, 0] },
        },
        {
          name: t.economics.gridCost,
          type: 'bar',
          data: econ.timeline.map((r) => -r.gridCost),
          color: '#ef4444',
          itemStyle: { borderRadius: [0, 0, 3, 3] },
        },
        {
          name: lang === 'de' ? 'Kumulierter Vorteil' : 'Cumulative Benefit',
          type: 'line',
          yAxisIndex: 1,
          smooth: 0.25,
          data: econ.timeline.map((r) => r.cumulativeBenefit),
          color: '#f59e0b',
          lineStyle: { width: 2.5 },
        },
      ],
    };
  }, [econ.timeline, isDark, lang, t.economics]);

  return (
    <div className="space-y-5">
      {/* Tariff Sliders */}
      <div className="grid grid-cols-1 gap-4 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 shadow-sm md:grid-cols-3">
        <div>
          <div className="mb-1.5 flex items-center justify-between text-xs">
            <span className="font-medium text-[var(--text-secondary)]">
              {t.economics.gridPrice}
            </span>
            <span className="tabular-nums font-semibold text-[var(--text-primary)]">
              {formatNumber(tariff.gridBuyCents, 1, lang)} ct/kWh
            </span>
          </div>
          <input
            type="range"
            min={15}
            max={60}
            step={0.5}
            value={tariff.gridBuyCents}
            onChange={(e) =>
              onTariffChange({ ...tariff, gridBuyCents: Number(e.target.value) })
            }
            className="w-full accent-amber-500"
          />
        </div>

        <div>
          <div className="mb-1.5 flex items-center justify-between text-xs">
            <span className="font-medium text-[var(--text-secondary)]">
              {t.economics.feedInTariff}
            </span>
            <span className="tabular-nums font-semibold text-[var(--text-primary)]">
              {formatNumber(tariff.feedInCents, 2, lang)} ct/kWh
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={25}
            step={0.1}
            value={tariff.feedInCents}
            onChange={(e) =>
              onTariffChange({ ...tariff, feedInCents: Number(e.target.value) })
            }
            className="w-full accent-cyan-500"
          />
        </div>

        <div>
          <div className="mb-1.5 flex items-center justify-between text-xs">
            <span className="font-medium text-[var(--text-secondary)]">
              {t.economics.baseFee}
            </span>
            <span className="tabular-nums font-semibold text-[var(--text-primary)]">
              {formatNumber(tariff.baseFeeMonthlyEur, 0, lang)} €/Mon.
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={35}
            step={1}
            value={tariff.baseFeeMonthlyEur}
            onChange={(e) =>
              onTariffChange({ ...tariff, baseFeeMonthlyEur: Number(e.target.value) })
            }
            className="w-full accent-slate-500"
          />
        </div>
      </div>

      {/* Financial Summary Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
            <span>{t.economics.netBenefit}</span>
            <TrendingUp className="h-4 w-4 text-emerald-500" />
          </div>
          <div className="mt-2 tabular-nums text-2xl font-bold text-emerald-500">
            +{formatNumber(econ.netBenefitEur, 2, lang)} €
          </div>
          <div className="mt-1 text-[11px] text-[var(--text-muted)]">
            {t.economics.savedByPv}: {formatNumber(econ.selfUseSavingsEur, 2, lang)} €
          </div>
        </div>

        <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
            <span>{t.economics.feedInRevenue}</span>
            <Zap className="h-4 w-4 text-cyan-500" />
          </div>
          <div className="mt-2 tabular-nums text-2xl font-bold text-cyan-500">
            +{formatNumber(econ.feedInRevenueEur, 2, lang)} €
          </div>
          <div className="mt-1 text-[11px] text-[var(--text-muted)]">
            @{formatNumber(tariff.feedInCents, 2, lang)} ct/kWh
          </div>
        </div>

        <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
            <span>{t.economics.gridCost}</span>
            <Euro className="h-4 w-4 text-rose-500" />
          </div>
          <div className="mt-2 tabular-nums text-2xl font-bold text-rose-500">
            -{formatNumber(econ.gridCostEur, 2, lang)} €
          </div>
          <div className="mt-1 text-[11px] text-[var(--text-muted)]">
            @{formatNumber(tariff.gridBuyCents, 1, lang)} ct/kWh
          </div>
        </div>

        <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
            <span>{t.economics.withPv}</span>
            <Euro className="h-4 w-4 text-amber-500" />
          </div>
          <div className="mt-2 tabular-nums text-2xl font-bold text-[var(--text-primary)]">
            {formatNumber(econ.withPvCostEur, 2, lang)} €
          </div>
          <div className="mt-1 text-[11px] text-[var(--text-muted)]">
            {t.economics.withoutPv}: {formatNumber(econ.withoutPvCostEur, 2, lang)} €
          </div>
        </div>
      </div>

      {/* Financial Chart */}
      <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 shadow-sm">
        <EChartBox option={option} height={360} theme={theme} />
      </div>
    </div>
  );
}
