import { useMemo, useRef } from 'react';
import type { EChartsOption, SeriesOption } from 'echarts';
import { Download, RotateCcw, Eye } from 'lucide-react';
import type {
  AggregationLevel,
  ChartStyle,
  DataPoint,
  Language,
  SeriesDefinition,
  ThemeMode,
} from '../../types/energy';
import { UI_TEXT } from '../../i18n/translations';
import { getScaledValue } from '../../utils/analytics';
import { formatNumber } from '../../utils/numberDate';
import { EChartBox, type EChartBoxHandle } from './EChartBox';

interface TimeSeriesChartProps {
  points: DataPoint[];
  series: SeriesDefinition[];
  chartStyle: ChartStyle;
  onChartStyleChange: (style: ChartStyle) => void;
  aggregation: AggregationLevel;
  onAggregationChange: (level: AggregationLevel) => void;
  onToggleSeries: (id: string) => void;
  onSoloSeries: (id: string) => void;
  onShowAllSeries: () => void;
  onZoomChange: (startPct: number, endPct: number) => void;
  isZoomed: boolean;
  theme: ThemeMode;
  lang: Language;
  reportTitle: string;
}

const AGGREGATION_OPTIONS: AggregationLevel[] = [
  'raw',
  'hourly',
  'daily',
  'weekly',
  'monthly',
];

const CHART_STYLES: ChartStyle[] = ['area', 'line', 'bar', 'stacked_bar', 'flow'];

export function TimeSeriesChart({
  points,
  series,
  chartStyle,
  onChartStyleChange,
  aggregation,
  onAggregationChange,
  onToggleSeries,
  onSoloSeries,
  onShowAllSeries,
  onZoomChange,
  isZoomed,
  theme,
  lang,
  reportTitle,
}: TimeSeriesChartProps) {
  const chartRef = useRef<EChartBoxHandle | null>(null);
  const t = UI_TEXT[lang];
  const isDark = theme === 'dark';

  const visibleSeries = useMemo(() => series.filter((s) => s.visible), [series]);
  const hasRightAxis = useMemo(
    () => visibleSeries.some((s) => s.axis === 'right'),
    [visibleSeries]
  );

  const primaryLeftUnit = useMemo(() => {
    const leftSeries = visibleSeries.find((s) => s.axis === 'left' && s.unit);
    return leftSeries?.unit ?? '';
  }, [visibleSeries]);

  const primaryRightUnit = useMemo(() => {
    const rightSeries = visibleSeries.find((s) => s.axis === 'right' && s.unit);
    return rightSeries?.unit ?? '%';
  }, [visibleSeries]);

  const option = useMemo<EChartsOption>(() => {
    const labels = points.map((p) => p.label);
    const axisLabelColor = isDark ? '#94a3b8' : '#64748b';
    const splitLineColor = isDark ? 'rgba(148, 163, 184, 0.12)' : 'rgba(15, 23, 42, 0.07)';
    const tooltipBg = isDark ? 'rgba(15, 23, 42, 0.94)' : 'rgba(255, 255, 255, 0.96)';
    const tooltipBorder = isDark ? '#334155' : '#e2e8f0';
    const tooltipText = isDark ? '#f8fafc' : '#0f172a';

    const echartsSeries: SeriesOption[] = visibleSeries.map((s): SeriesOption => {
      const isRight = s.axis === 'right';
      const invertInFlow =
        chartStyle === 'flow' &&
        (s.role === 'grid_sell' || s.role === 'battery_charge');

      const data = points.map((pt) => {
        const val = getScaledValue(pt, s);
        if (val === null) return null;
        return invertInFlow ? -Math.abs(val) : val;
      });

      const isBar =
        !isRight && (chartStyle === 'bar' || chartStyle === 'stacked_bar');

      const isArea =
        !isRight && (chartStyle === 'area' || chartStyle === 'flow');

      if (isBar) {
        return {
          name: s.label,
          type: 'bar',
          yAxisIndex: 0,
          data,
          color: s.color,
          stack: chartStyle === 'stacked_bar' ? 'energy_stack' : undefined,
          barMaxWidth: 36,
          emphasis: { focus: 'series' },
          itemStyle: {
            borderRadius: chartStyle === 'stacked_bar' ? [2, 2, 0, 0] : [4, 4, 0, 0],
          },
        };
      }

      return {
        name: s.label,
        type: 'line',
        yAxisIndex: isRight ? 1 : 0,
        data,
        color: s.color,
        smooth: points.length < 400 ? 0.22 : false,
        showSymbol: points.length <= 24,
        symbolSize: 6,
        sampling: points.length > 800 ? 'lttb' : undefined,
        emphasis: { focus: 'series' },
        lineStyle: {
          width: isRight ? 2.2 : 2,
          type: isRight ? 'dashed' : 'solid',
        },
        areaStyle: isArea
          ? {
              opacity: chartStyle === 'flow' ? 0.24 : 0.16,
            }
          : undefined,
      };
    });

    return {
      animationDuration: 380,
      grid: {
        top: 24,
        left: 56,
        right: hasRightAxis ? 56 : 24,
        bottom: 84,
      },
      tooltip: {
        trigger: 'axis',
        backgroundColor: tooltipBg,
        borderColor: tooltipBorder,
        borderWidth: 1,
        textStyle: { color: tooltipText, fontSize: 12 },
        axisPointer: {
          type: chartStyle === 'bar' || chartStyle === 'stacked_bar' ? 'shadow' : 'cross',
          lineStyle: { color: isDark ? '#475569' : '#94a3b8', type: 'dashed' },
        },
        formatter: (params: unknown) => {
          const items = Array.isArray(params) ? params : [params];
          if (items.length === 0) return '';
          const header = (items[0] as { axisValueLabel?: string })?.axisValueLabel ?? '';
          const rows = items
            .map((raw) => {
              const item = raw as {
                seriesName?: string;
                color?: string;
                value?: number | null;
              };
              const def = visibleSeries.find((s) => s.label === item.seriesName);
              const unit = def?.unit ? ` ${def.unit}` : '';
              const formatted =
                typeof item.value === 'number'
                  ? formatNumber(item.value, Math.abs(item.value) >= 100 ? 1 : 2, lang)
                  : '–';
              return `<div style="display:flex;align-items:center;justify-content:space-between;gap:16px;margin-top:4px;">
                <span style="display:flex;align-items:center;gap:6px;">
                  <span style="width:8px;height:8px;border-radius:99px;background:${item.color};display:inline-block;"></span>
                  <span>${item.seriesName}</span>
                </span>
                <strong style="font-variant-numeric:tabular-nums;">${formatted}${unit}</strong>
              </div>`;
            })
            .join('');
          return `<div style="min-width:190px;"><div style="font-weight:600;margin-bottom:6px;padding-bottom:4px;border-bottom:1px solid ${tooltipBorder};">${header}</div>${rows}</div>`;
        },
      },
      xAxis: {
        type: 'category',
        data: labels,
        boundaryGap: chartStyle === 'bar' || chartStyle === 'stacked_bar',
        axisLine: { lineStyle: { color: splitLineColor } },
        axisLabel: { color: axisLabelColor, fontSize: 11, hideOverlap: true },
      },
      yAxis: [
        {
          type: 'value',
          name: primaryLeftUnit,
          nameTextStyle: { color: axisLabelColor, fontSize: 11, padding: [0, 0, 4, 0] },
          axisLabel: { color: axisLabelColor, fontSize: 11 },
          splitLine: { lineStyle: { color: splitLineColor } },
        },
        ...(hasRightAxis
          ? [
              {
                type: 'value' as const,
                name: primaryRightUnit,
                min: primaryRightUnit === '%' ? 0 : undefined,
                max: primaryRightUnit === '%' ? 100 : undefined,
                nameTextStyle: { color: axisLabelColor, fontSize: 11, padding: [0, 0, 4, 0] },
                axisLabel: {
                  color: axisLabelColor,
                  fontSize: 11,
                  formatter: primaryRightUnit === '%' ? '{value}%' : '{value}',
                },
                splitLine: { show: false },
              },
            ]
          : []),
      ],
      dataZoom: [
        {
          type: 'inside',
          throttle: 50,
        },
        {
          type: 'slider',
          height: 30,
          bottom: 14,
          borderColor: splitLineColor,
          backgroundColor: isDark ? 'rgba(30, 41, 59, 0.5)' : 'rgba(241, 245, 249, 0.85)',
          fillerColor: isDark ? 'rgba(245, 158, 11, 0.18)' : 'rgba(245, 158, 11, 0.14)',
          handleStyle: { color: '#f59e0b', borderColor: '#f59e0b' },
          textStyle: { color: axisLabelColor, fontSize: 10 },
        },
      ],
      series: echartsSeries,
    };
  }, [
    points,
    visibleSeries,
    chartStyle,
    hasRightAxis,
    primaryLeftUnit,
    primaryRightUnit,
    isDark,
    lang,
  ]);

  const hiddenCount = series.length - visibleSeries.length;

  return (
    <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] shadow-sm">
      {/* Chart Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-hairline)] px-4 py-3 sm:px-5">
        {/* Chart Style Segmented Control */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl bg-[var(--bg-subtle)] p-1">
            {CHART_STYLES.map((style) => {
              const active = chartStyle === style;
              return (
                <button
                  key={style}
                  type="button"
                  onClick={() => onChartStyleChange(style)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-all ${
                    active
                      ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {t.chartTypes[style]}
                </button>
              );
            })}
          </div>

          {/* Aggregation Selector */}
          <div className="inline-flex rounded-xl bg-[var(--bg-subtle)] p-1">
            {AGGREGATION_OPTIONS.map((lvl) => {
              const active = aggregation === lvl;
              return (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => onAggregationChange(lvl)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-all ${
                    active
                      ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {t.aggregation[lvl]}
                </button>
              );
            })}
          </div>
        </div>

        {/* Actions */}
        <div className="flex items-center gap-1.5">
          {isZoomed && (
            <button
              type="button"
              onClick={() => {
                chartRef.current?.resetZoom();
                onZoomChange(0, 100);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1.5 text-xs font-medium text-amber-600 transition hover:bg-amber-500/20 dark:text-amber-400"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              {t.actions.resetZoom}
            </button>
          )}
          <button
            type="button"
            onClick={() =>
              chartRef.current?.exportImage(
                'png',
                reportTitle.replace(/[^a-zA-Z0-9_-]+/g, '_')
              )
            }
            className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-secondary)] transition hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
          >
            <Download className="h-3.5 w-3.5" />
            {t.actions.exportPng}
          </button>
          <button
            type="button"
            onClick={() =>
              chartRef.current?.exportImage(
                'svg',
                reportTitle.replace(/[^a-zA-Z0-9_-]+/g, '_')
              )
            }
            className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-secondary)] transition hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
          >
            <Download className="h-3.5 w-3.5" />
            {t.actions.exportSvg}
          </button>
        </div>
      </div>

      {/* Interactive Series Pills */}
      <div className="flex flex-wrap items-center gap-2 border-b border-[var(--border-hairline)] px-4 py-2.5 sm:px-5">
        {series.map((s) => (
          <button
            key={s.id}
            type="button"
            onClick={() => onToggleSeries(s.id)}
            onDoubleClick={() => onSoloSeries(s.id)}
            title={t.actions.soloHint}
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-all ${
              s.visible
                ? 'border-transparent bg-[var(--bg-subtle)] text-[var(--text-primary)] shadow-2xs'
                : 'border-[var(--border-hairline)] bg-transparent text-[var(--text-muted)] opacity-55 hover:opacity-85'
            }`}
          >
            <span
              className="h-2.5 w-2.5 rounded-full transition-transform"
              style={{
                backgroundColor: s.visible ? s.color : 'transparent',
                border: `2px solid ${s.color}`,
              }}
            />
            <span>{s.label}</span>
            {s.unit && (
              <span className="text-[10px] text-[var(--text-muted)]">{s.unit}</span>
            )}
          </button>
        ))}

        {hiddenCount > 0 && (
          <button
            type="button"
            onClick={onShowAllSeries}
            className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium text-amber-600 hover:bg-amber-500/10 dark:text-amber-400"
          >
            <Eye className="h-3.5 w-3.5" />
            {t.actions.showAll}
          </button>
        )}

        <span className="ml-auto hidden text-[11px] text-[var(--text-muted)] lg:inline">
          {t.actions.soloHint}
        </span>
      </div>

      {/* Main Interactive Chart */}
      <div className="p-2 sm:p-4">
        {points.length === 0 || visibleSeries.length === 0 ? (
          <div className="flex h-[420px] items-center justify-center text-sm text-[var(--text-muted)]">
            {t.noData}
          </div>
        ) : (
          <EChartBox
            ref={chartRef}
            option={option}
            height={440}
            theme={theme}
            onDataZoom={onZoomChange}
          />
        )}
      </div>
    </div>
  );
}
