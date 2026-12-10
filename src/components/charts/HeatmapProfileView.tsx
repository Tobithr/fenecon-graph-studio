import { useMemo, useState } from 'react';
import type { EChartsOption } from 'echarts';
import type { DataPoint, Language, SeriesDefinition, ThemeMode } from '../../types/energy';
import { UI_TEXT } from '../../i18n/translations';
import { computeDiurnalProfile, computeHeatmapData } from '../../utils/analytics';
import { formatNumber } from '../../utils/numberDate';
import { EChartBox } from './EChartBox';

interface HeatmapProfileViewProps {
  points: DataPoint[];
  series: SeriesDefinition[];
  theme: ThemeMode;
  lang: Language;
}

export function HeatmapProfileView({
  points,
  series,
  theme,
  lang,
}: HeatmapProfileViewProps) {
  const t = UI_TEXT[lang];
  const isDark = theme === 'dark';

  const defaultMetricId = useMemo(() => {
    return (
      series.find((s) => s.role === 'production')?.id ??
      series.find((s) => s.role === 'consumption')?.id ??
      series[0]?.id ??
      ''
    );
  }, [series]);

  const [selectedMetricId, setSelectedMetricId] = useState<string>(defaultMetricId);

  const activeSeries =
    series.find((s) => s.id === selectedMetricId) ?? series[0];

  const heatmap = useMemo(() => {
    if (!activeSeries) {
      return { days: [], hours: [], data: [], min: 0, max: 1, isValid: false };
    }
    return computeHeatmapData(points, activeSeries, lang);
  }, [points, activeSeries, lang]);

  const diurnal = useMemo(() => computeDiurnalProfile(points, series), [points, series]);

  const heatmapOption = useMemo<EChartsOption>(() => {
    const axisColor = isDark ? '#94a3b8' : '#64748b';
    const unit = activeSeries?.unit ? ` ${activeSeries.unit}` : '';

    return {
      tooltip: {
        position: 'top',
        backgroundColor: isDark ? 'rgba(15,23,42,0.94)' : 'rgba(255,255,255,0.96)',
        borderColor: isDark ? '#334155' : '#e2e8f0',
        textStyle: { color: isDark ? '#f8fafc' : '#0f172a', fontSize: 12 },
        formatter: (params: unknown) => {
          const p = params as { value?: [number, number, number] };
          if (!p.value) return '';
          const day = heatmap.days[p.value[0]] ?? '';
          const hour = heatmap.hours[p.value[1]] ?? '';
          return `<strong>${day} · ${hour}</strong><br/>${activeSeries?.label}: <strong>${formatNumber(
            p.value[2],
            2,
            lang
          )}${unit}</strong>`;
        },
      },
      grid: { top: 16, left: 56, right: 20, bottom: 64 },
      xAxis: {
        type: 'category',
        data: heatmap.days,
        axisLabel: { color: axisColor, fontSize: 11 },
        splitArea: { show: false },
      },
      yAxis: {
        type: 'category',
        data: heatmap.hours,
        axisLabel: { color: axisColor, fontSize: 10 },
      },
      visualMap: {
        min: heatmap.min,
        max: heatmap.max === heatmap.min ? heatmap.min + 1 : heatmap.max,
        calculable: true,
        orient: 'horizontal',
        left: 'center',
        bottom: 6,
        textStyle: { color: axisColor, fontSize: 11 },
        inRange: {
          color: isDark
            ? ['#0f172a', '#1e3a5f', '#0284c7', '#10b981', '#f59e0b', '#ef4444']
            : ['#f1f5f9', '#bae6fd', '#38bdf8', '#34d399', '#fbbf24', '#ef4444'],
        },
      },
      series: [
        {
          name: activeSeries?.label ?? '',
          type: 'heatmap',
          data: heatmap.data,
          itemStyle: {
            borderRadius: 3,
            borderColor: isDark ? '#090d16' : '#ffffff',
            borderWidth: 1.5,
          },
          emphasis: {
            itemStyle: {
              shadowBlur: 10,
              shadowColor: 'rgba(0, 0, 0, 0.35)',
            },
          },
        },
      ],
    };
  }, [heatmap, activeSeries, isDark, lang]);

  const diurnalOption = useMemo<EChartsOption>(() => {
    const axisColor = isDark ? '#94a3b8' : '#64748b';
    const gridColor = isDark ? 'rgba(148,163,184,0.12)' : 'rgba(15,23,42,0.07)';
    const hasRight = diurnal.seriesData.some((d) => d.series.axis === 'right');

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
      grid: { top: 20, left: 52, right: hasRight ? 52 : 20, bottom: 44 },
      xAxis: {
        type: 'category',
        data: diurnal.hours,
        axisLabel: { color: axisColor, fontSize: 11 },
        axisLine: { lineStyle: { color: gridColor } },
      },
      yAxis: [
        {
          type: 'value',
          axisLabel: { color: axisColor, fontSize: 11 },
          splitLine: { lineStyle: { color: gridColor } },
        },
        ...(hasRight
          ? [
              {
                type: 'value' as const,
                min: 0,
                max: 100,
                axisLabel: { color: axisColor, fontSize: 11, formatter: '{value}%' },
                splitLine: { show: false },
              },
            ]
          : []),
      ],
      series: diurnal.seriesData.map(({ series: s, averages }) => ({
        name: s.label,
        type: 'line',
        yAxisIndex: s.axis === 'right' ? 1 : 0,
        smooth: 0.35,
        showSymbol: false,
        color: s.color,
        lineStyle: {
          width: 2.2,
          type: s.axis === 'right' ? 'dashed' : 'solid',
        },
        areaStyle: s.axis === 'left' ? { opacity: 0.1 } : undefined,
        data: averages,
      })),
    };
  }, [diurnal, isDark]);

  return (
    <div className="space-y-5">
      {/* Heatmap Card */}
      <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 shadow-sm">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-[var(--text-primary)]">
              {t.heatmap.title}
            </h3>
            <p className="text-xs text-[var(--text-muted)]">{t.heatmap.subtitle}</p>
          </div>
          <label className="flex items-center gap-2 text-xs font-medium text-[var(--text-secondary)]">
            <span>{t.heatmap.metric}:</span>
            <select
              value={activeSeries?.id ?? ''}
              onChange={(e) => setSelectedMetricId(e.target.value)}
              className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-primary)] outline-none focus:border-amber-500"
            >
              {series.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label} {s.unit ? `(${s.unit})` : ''}
                </option>
              ))}
            </select>
          </label>
        </div>

        {heatmap.isValid ? (
          <EChartBox option={heatmapOption} height={380} theme={theme} />
        ) : (
          <div className="rounded-xl border border-dashed border-[var(--border-hairline)] bg-[var(--bg-subtle)]/50 px-6 py-10 text-center text-sm text-[var(--text-muted)]">
            {t.heatmap.monthlyRequired}
          </div>
        )}
      </div>

      {/* Diurnal Profile Card */}
      {heatmap.isValid && (
        <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 shadow-sm">
          <div className="mb-3">
            <h3 className="text-base font-semibold text-[var(--text-primary)]">
              {t.heatmap.diurnalTitle}
            </h3>
            <p className="text-xs text-[var(--text-muted)]">{t.heatmap.diurnalSubtitle}</p>
          </div>
          <EChartBox option={diurnalOption} height={320} theme={theme} />
        </div>
      )}
    </div>
  );
}
