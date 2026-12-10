import { useMemo, useRef } from 'react';
import type { EChartsOption } from 'echarts';
import { Download } from 'lucide-react';
import type {
  DataPoint,
  EnergySummary,
  Language,
  SeriesDefinition,
  ThemeMode,
} from '../../types/energy';
import { UI_TEXT } from '../../i18n/translations';
import { aggregatePoints, computeEnergySummary, computeSankeyData } from '../../utils/analytics';
import { formatNumber } from '../../utils/numberDate';
import { EChartBox, type EChartBoxHandle } from './EChartBox';

interface EnergyBalanceViewProps {
  points: DataPoint[];
  series: SeriesDefinition[];
  summary: EnergySummary;
  intervalMinutes: number;
  theme: ThemeMode;
  lang: Language;
}

export function EnergyBalanceView({
  points,
  series,
  summary,
  intervalMinutes,
  theme,
  lang,
}: EnergyBalanceViewProps) {
  const sankeyRef = useRef<EChartBoxHandle | null>(null);
  const t = UI_TEXT[lang];
  const isDark = theme === 'dark';

  const sankeyModel = useMemo(() => computeSankeyData(summary, lang), [summary, lang]);

  const sankeyOption = useMemo<EChartsOption>(() => {
    const textColor = isDark ? '#e2e8f0' : '#1e293b';
    const tooltipBg = isDark ? 'rgba(15, 23, 42, 0.94)' : 'rgba(255, 255, 255, 0.96)';
    const tooltipBorder = isDark ? '#334155' : '#e2e8f0';

    return {
      tooltip: {
        trigger: 'item',
        backgroundColor: tooltipBg,
        borderColor: tooltipBorder,
        textStyle: { color: textColor, fontSize: 12 },
        formatter: (params: unknown) => {
          const p = params as {
            dataType?: string;
            name?: string;
            value?: number;
            data?: { source?: string; target?: string; value?: number };
          };
          if (p.dataType === 'edge' && p.data) {
            return `<strong>${p.data.source} → ${p.data.target}</strong><br/>${formatNumber(
              p.data.value ?? 0,
              1,
              lang
            )} kWh`;
          }
          return `<strong>${p.name}</strong><br/>${formatNumber(p.value ?? 0, 1, lang)} kWh`;
        },
      },
      series: [
        {
          type: 'sankey',
          left: 20,
          right: 120,
          top: 20,
          bottom: 20,
          emphasis: { focus: 'adjacency' },
          nodeGap: 18,
          nodeWidth: 16,
          lineStyle: {
            color: 'gradient',
            curveness: 0.5,
            opacity: isDark ? 0.5 : 0.42,
          },
          label: {
            color: textColor,
            fontSize: 12,
            fontWeight: 500,
          },
          data: sankeyModel.nodes,
          links: sankeyModel.links,
        },
      ],
    };
  }, [sankeyModel, isDark, lang]);

  const gaugesOption = useMemo<EChartsOption>(() => {
    const textColor = isDark ? '#f8fafc' : '#0f172a';
    const subColor = isDark ? '#94a3b8' : '#64748b';
    const trackColor = isDark ? '#1e293b' : '#e2e8f0';

    return {
      series: [
        {
          type: 'gauge',
          center: ['26%', '55%'],
          radius: '78%',
          startAngle: 215,
          endAngle: -35,
          min: 0,
          max: 100,
          progress: { show: true, width: 14, roundCap: true, itemStyle: { color: '#10b981' } },
          axisLine: { roundCap: true, lineStyle: { width: 14, color: [[1, trackColor]] } },
          pointer: { show: false },
          axisTick: { show: false },
          splitLine: { show: false },
          axisLabel: { show: false },
          title: {
            show: true,
            offsetCenter: [0, '38%'],
            fontSize: 12,
            color: subColor,
          },
          detail: {
            valueAnimation: true,
            offsetCenter: [0, '-4%'],
            fontSize: 24,
            fontWeight: 700,
            color: textColor,
            formatter: (v: number) => `${formatNumber(v, 1, lang)}%`,
          },
          data: [{ value: Math.round(summary.autarkyPct * 10) / 10, name: t.kpi.autarky }],
        },
        {
          type: 'gauge',
          center: ['74%', '55%'],
          radius: '78%',
          startAngle: 215,
          endAngle: -35,
          min: 0,
          max: 100,
          progress: { show: true, width: 14, roundCap: true, itemStyle: { color: '#f59e0b' } },
          axisLine: { roundCap: true, lineStyle: { width: 14, color: [[1, trackColor]] } },
          pointer: { show: false },
          axisTick: { show: false },
          splitLine: { show: false },
          axisLabel: { show: false },
          title: {
            show: true,
            offsetCenter: [0, '38%'],
            fontSize: 12,
            color: subColor,
          },
          detail: {
            valueAnimation: true,
            offsetCenter: [0, '-4%'],
            fontSize: 24,
            fontWeight: 700,
            color: textColor,
            formatter: (v: number) => `${formatNumber(v, 1, lang)}%`,
          },
          data: [
            {
              value: Math.round(summary.selfConsumptionPct * 10) / 10,
              name: t.kpi.selfConsumption,
            },
          ],
        },
      ],
    };
  }, [summary.autarkyPct, summary.selfConsumptionPct, isDark, lang, t.kpi.autarky, t.kpi.selfConsumption]);

  const periodBarOption = useMemo<EChartsOption>(() => {
    const spanDays =
      points.length > 1
        ? (points[points.length - 1].timestamp - points[0].timestamp) / 86400000
        : 1;
    const aggLevel = spanDays > 90 ? 'monthly' : spanDays > 2 ? 'daily' : 'hourly';
    const aggPts = aggregatePoints(points, series, aggLevel, lang);
    const bucketMin =
      aggLevel === 'monthly' ? 43200 : aggLevel === 'daily' ? 1440 : 60;

    const labels: string[] = [];
    const pvArr: number[] = [];
    const consArr: number[] = [];
    const buyArr: number[] = [];
    const sellArr: number[] = [];

    for (const pt of aggPts) {
      const sub = computeEnergySummary([pt], series, bucketMin);
      labels.push(pt.label);
      pvArr.push(Math.round(sub.productionKwh * 100) / 100);
      consArr.push(Math.round(sub.consumptionKwh * 100) / 100);
      buyArr.push(Math.round(sub.gridBuyKwh * 100) / 100);
      sellArr.push(Math.round(sub.gridSellKwh * 100) / 100);
    }

    const axisColor = isDark ? '#94a3b8' : '#64748b';
    const gridColor = isDark ? 'rgba(148,163,184,0.12)' : 'rgba(15,23,42,0.07)';

    return {
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'shadow' },
        backgroundColor: isDark ? 'rgba(15,23,42,0.94)' : 'rgba(255,255,255,0.96)',
        borderColor: isDark ? '#334155' : '#e2e8f0',
        textStyle: { color: isDark ? '#f8fafc' : '#0f172a', fontSize: 12 },
      },
      legend: {
        bottom: 0,
        textStyle: { color: axisColor, fontSize: 11 },
      },
      grid: { top: 20, left: 52, right: 20, bottom: 42 },
      xAxis: {
        type: 'category',
        data: labels,
        axisLabel: { color: axisColor, fontSize: 11 },
        axisLine: { lineStyle: { color: gridColor } },
      },
      yAxis: {
        type: 'value',
        name: 'kWh',
        nameTextStyle: { color: axisColor, fontSize: 11 },
        axisLabel: { color: axisColor, fontSize: 11 },
        splitLine: { lineStyle: { color: gridColor } },
      },
      series: [
        {
          name: t.kpi.production,
          type: 'bar',
          data: pvArr,
          color: '#f59e0b',
          itemStyle: { borderRadius: [4, 4, 0, 0] },
        },
        {
          name: t.kpi.consumption,
          type: 'bar',
          data: consArr,
          color: '#3b82f6',
          itemStyle: { borderRadius: [4, 4, 0, 0] },
        },
        {
          name: t.kpi.gridBuy,
          type: 'bar',
          data: buyArr,
          color: '#ef4444',
          itemStyle: { borderRadius: [4, 4, 0, 0] },
        },
        {
          name: t.kpi.gridSell,
          type: 'bar',
          data: sellArr,
          color: '#06b6d4',
          itemStyle: { borderRadius: [4, 4, 0, 0] },
        },
      ],
    };
  }, [points, series, isDark, lang, t.kpi, intervalMinutes]);

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
      {/* Sankey Flow Card */}
      <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 shadow-sm lg:col-span-7">
        <div className="mb-3 flex items-start justify-between gap-2">
          <div>
            <h3 className="text-base font-semibold text-[var(--text-primary)]">
              {t.balance.sankeyTitle}
            </h3>
            <p className="text-xs text-[var(--text-muted)]">{t.balance.sankeySubtitle}</p>
          </div>
          <button
            type="button"
            onClick={() => sankeyRef.current?.exportImage('png', 'fenecon_energy_sankey')}
            className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-hairline)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"
          >
            <Download className="h-3.5 w-3.5" />
            PNG
          </button>
        </div>

        {sankeyModel.links.length === 0 ? (
          <div className="flex h-[320px] items-center justify-center text-sm text-[var(--text-muted)]">
            {t.noData}
          </div>
        ) : (
          <EChartBox ref={sankeyRef} option={sankeyOption} height={320} theme={theme} />
        )}
      </div>

      {/* Autarky & Self-Consumption Gauges */}
      <div className="flex flex-col justify-between rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 shadow-sm lg:col-span-5">
        <div>
          <h3 className="text-base font-semibold text-[var(--text-primary)]">
            {t.balance.breakdownTitle}
          </h3>
          <p className="text-xs text-[var(--text-muted)]">
            {formatNumber(summary.directUseKwh, 1, lang)} kWh{' '}
            {lang === 'de' ? 'Direktverbrauch' : 'direct self-use'} ·{' '}
            {formatNumber(summary.batteryDischargeKwh, 1, lang)} kWh{' '}
            {lang === 'de' ? 'aus Speicher' : 'from storage'}
          </p>
        </div>

        <EChartBox option={gaugesOption} height={240} theme={theme} />

        <div className="grid grid-cols-3 gap-2 border-t border-[var(--border-hairline)] pt-3 text-center">
          <div>
            <div className="text-[11px] text-[var(--text-muted)]">
              {lang === 'de' ? 'Beladung' : 'Bat. In'}
            </div>
            <div className="tabular-nums text-sm font-semibold text-emerald-500">
              {formatNumber(summary.batteryChargeKwh, 1, lang)} kWh
            </div>
          </div>
          <div>
            <div className="text-[11px] text-[var(--text-muted)]">
              {lang === 'de' ? 'Entladung' : 'Bat. Out'}
            </div>
            <div className="tabular-nums text-sm font-semibold text-teal-500">
              {formatNumber(summary.batteryDischargeKwh, 1, lang)} kWh
            </div>
          </div>
          <div>
            <div className="text-[11px] text-[var(--text-muted)]">
              {lang === 'de' ? 'Ø SoC' : 'Avg SoC'}
            </div>
            <div className="tabular-nums text-sm font-semibold text-violet-500">
              {summary.avgSocPct !== null ? `${formatNumber(summary.avgSocPct, 0, lang)}%` : '–'}
            </div>
          </div>
        </div>
      </div>

      {/* Period Comparison Bar Chart */}
      <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 shadow-sm lg:col-span-12">
        <h3 className="mb-3 text-base font-semibold text-[var(--text-primary)]">
          {t.balance.periodTitle}
        </h3>
        <EChartBox option={periodBarOption} height={310} theme={theme} />
      </div>
    </div>
  );
}
