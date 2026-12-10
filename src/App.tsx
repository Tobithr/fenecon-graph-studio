import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  Euro,
  FilePlus2,
  Flame,
  GitBranch,
  Moon,
  SlidersHorizontal,
  Sun,
  Table2,
  Trash2,
  AlertTriangle,
  Upload,
} from 'lucide-react';
import type {
  ActiveTab,
  AggregationLevel,
  ChartStyle,
  Language,
  ParsedReport,
  SeriesDefinition,
  TariffConfig,
  ThemeMode,
} from './types/energy';
import { UI_TEXT } from './i18n/translations';
import { mergeReports, parseReportFile } from './utils/feneconParser';
import { aggregatePoints, computeEnergySummary } from './utils/analytics';
import { createDemoAnnualReport, createDemoWeekReport } from './utils/demoData';
import { formatDateShort } from './utils/numberDate';
import { DropzoneWelcome } from './components/DropzoneWelcome';
import { KpiStrip } from './components/KpiStrip';
import { TimeSeriesChart } from './components/charts/TimeSeriesChart';
import { EnergyBalanceView } from './components/charts/EnergyBalanceView';
import { HeatmapProfileView } from './components/charts/HeatmapProfileView';
import { EconomicsView } from './components/charts/EconomicsView';
import { DataTableView } from './components/DataTableView';
import { ColumnConfigDrawer } from './components/ColumnConfigDrawer';

export default function App() {
  const [lang, setLang] = useState<Language>('de');
  const [theme, setTheme] = useState<ThemeMode>(() => {
    if (typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches) {
      return 'dark';
    }
    return 'light';
  });

  const [report, setReport] = useState<ParsedReport | null>(null);
  const [rawExcelFile, setRawExcelFile] = useState<File | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [globalDragOver, setGlobalDragOver] = useState(false);

  const [activeTab, setActiveTab] = useState<ActiveTab>('explorer');
  const [chartStyle, setChartStyle] = useState<ChartStyle>('area');
  const [aggregation, setAggregation] = useState<AggregationLevel>('raw');
  const [zoomRange, setZoomRange] = useState<[number, number]>([0, 100]);
  const [drawerOpen, setDrawerOpen] = useState(false);

  const [tariff, setTariff] = useState<TariffConfig>({
    gridBuyCents: 32.0,
    feedInCents: 8.03,
    baseFeeMonthlyEur: 14,
  });

  const addFileInputRef = useRef<HTMLInputElement | null>(null);
  const t = UI_TEXT[lang];

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
  }, [theme]);

  const loadFiles = useCallback(
    async (fileList: FileList | File[], appendToCurrent = false) => {
      const files = Array.from(fileList);
      if (files.length === 0) return;
      setIsLoading(true);
      setError(null);

      try {
        const parsedList = await Promise.all(files.map((f) => parseReportFile(f)));
        const nextReport =
          appendToCurrent && report
            ? mergeReports([report, ...parsedList])
            : mergeReports(parsedList);

        setReport(nextReport);
        setRawExcelFile(
          files.length === 1 && /\.(xlsx|xls|ods)$/i.test(files[0].name) ? files[0] : null
        );
        setAggregation('raw');
        setZoomRange([0, 100]);
        setChartStyle(nextReport.resolution === 'monthly' ? 'bar' : 'area');
      } catch (err) {
        const msg =
          err instanceof Error
            ? err.message
            : 'Die Datei konnte nicht gelesen werden.';
        setError(msg);
      } finally {
        setIsLoading(false);
      }
    },
    [report]
  );

  const handleSheetSwitch = async (sheetName: string) => {
    if (!rawExcelFile) return;
    setIsLoading(true);
    setError(null);
    try {
      const nextReport = await parseReportFile(rawExcelFile, sheetName);
      setReport(nextReport);
      setAggregation('raw');
      setZoomRange([0, 100]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Fehler beim Wechseln des Blatts.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleLoadDemoWeek = () => {
    const demo = createDemoWeekReport();
    setReport(demo);
    setRawExcelFile(null);
    setError(null);
    setAggregation('raw');
    setZoomRange([0, 100]);
    setChartStyle('area');
    setActiveTab('explorer');
  };

  const handleLoadDemoAnnual = () => {
    const demo = createDemoAnnualReport();
    setReport(demo);
    setRawExcelFile(null);
    setError(null);
    setAggregation('raw');
    setZoomRange([0, 100]);
    setChartStyle('bar');
    setActiveTab('explorer');
  };

  const handleToggleSeries = (id: string) => {
    setReport((prev) =>
      prev
        ? {
            ...prev,
            series: prev.series.map((s) =>
              s.id === id ? { ...s, visible: !s.visible } : s
            ),
          }
        : prev
    );
  };

  const handleSoloSeries = (id: string) => {
    setReport((prev) => {
      if (!prev) return prev;
      const alreadySolo =
        prev.series.filter((s) => s.visible).length === 1 &&
        prev.series.find((s) => s.id === id)?.visible;
      return {
        ...prev,
        series: prev.series.map((s) => ({
          ...s,
          visible: alreadySolo ? true : s.id === id,
        })),
      };
    });
  };

  const handleShowAllSeries = () => {
    setReport((prev) =>
      prev
        ? { ...prev, series: prev.series.map((s) => ({ ...s, visible: true })) }
        : prev
    );
  };

  const handleUpdateSeries = (id: string, patch: Partial<SeriesDefinition>) => {
    setReport((prev) =>
      prev
        ? {
            ...prev,
            series: prev.series.map((s) => (s.id === id ? { ...s, ...patch } : s)),
          }
        : prev
    );
  };

  // Aggregated points for charting
  const chartPoints = useMemo(() => {
    if (!report) return [];
    return aggregatePoints(report.points, report.series, aggregation, lang);
  }, [report, aggregation, lang]);

  // Slice raw points according to active zoom window so KPIs, Sankey & Economics update live!
  const zoomedRawPoints = useMemo(() => {
    if (!report || report.points.length === 0) return [];
    const [startPct, endPct] = zoomRange;
    if (startPct <= 0.1 && endPct >= 99.9) return report.points;
    const len = report.points.length;
    const startIdx = Math.max(0, Math.floor((startPct / 100) * len));
    const endIdx = Math.min(len, Math.max(startIdx + 1, Math.ceil((endPct / 100) * len)));
    return report.points.slice(startIdx, endIdx);
  }, [report, zoomRange]);

  const summary = useMemo(() => {
    if (!report) return null;
    return computeEnergySummary(zoomedRawPoints, report.series, report.intervalMinutes);
  }, [report, zoomedRawPoints]);

  const isZoomed = zoomRange[0] > 0.2 || zoomRange[1] < 99.8;

  const tabs: { id: ActiveTab; label: string; icon: typeof Activity }[] = [
    { id: 'explorer', label: t.tabs.explorer, icon: Activity },
    { id: 'balance', label: t.tabs.balance, icon: GitBranch },
    { id: 'heatmap', label: t.tabs.heatmap, icon: Flame },
    { id: 'economics', label: t.tabs.economics, icon: Euro },
    { id: 'table', label: t.tabs.table, icon: Table2 },
  ];

  return (
    <div
      className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] transition-colors"
      onDragOver={(e) => {
        if (report) {
          e.preventDefault();
          setGlobalDragOver(true);
        }
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setGlobalDragOver(false);
      }}
      onDrop={(e) => {
        if (report && e.dataTransfer.files?.length) {
          e.preventDefault();
          setGlobalDragOver(false);
          loadFiles(e.dataTransfer.files, true);
        }
      }}
    >
      {/* Global Drag Overlay when a report is open */}
      {globalDragOver && report && (
        <div
          onDragLeave={() => setGlobalDragOver(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-xs"
        >
          <div className="rounded-3xl border-2 border-dashed border-amber-400 bg-[var(--bg-surface)] px-12 py-10 text-center shadow-2xl">
            <Upload className="mx-auto mb-3 h-10 w-10 text-amber-500" />
            <p className="text-lg font-semibold">
              {lang === 'de'
                ? 'Weiteren FENECON-Bericht ablegen zum Zusammenführen'
                : 'Drop another FENECON report to merge'}
            </p>
          </div>
        </div>
      )}

      {/* Top Navigation Bar */}
      <header className="sticky top-0 z-30 border-b border-[var(--border-hairline)] bg-[var(--bg-surface)]/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          {/* Brand */}
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-900 shadow-xs ring-1 ring-amber-500/30">
              <svg viewBox="0 0 32 32" className="h-6 w-6">
                <defs>
                  <linearGradient id="logoGrad" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stopColor="#f59e0b" />
                    <stop offset="100%" stopColor="#10b981" />
                  </linearGradient>
                </defs>
                <path
                  d="M5 23l6-9 5 4 11-12"
                  fill="none"
                  stroke="url(#logoGrad)"
                  strokeWidth="3.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-sm font-bold tracking-tight text-[var(--text-primary)] sm:text-base">
                  FENECON Graph Studio
                </span>
                {report && (
                  <span className="hidden rounded-md bg-[var(--bg-subtle)] px-2 py-0.5 text-[11px] font-medium text-[var(--text-secondary)] md:inline-block">
                    {report.fileName}
                  </span>
                )}
              </div>
              {report && summary && summary.pointCount > 0 && (
                <div className="text-[11px] text-[var(--text-muted)]">
                  {formatDateShort(summary.startTimestamp, lang)} –{' '}
                  {formatDateShort(summary.endTimestamp, lang)} · {summary.pointCount}{' '}
                  {lang === 'de' ? 'Messpunkte' : 'points'}
                  {isZoomed && (
                    <span className="ml-1.5 rounded bg-amber-500/15 px-1.5 py-0.5 font-semibold text-amber-600 dark:text-amber-400">
                      {t.zoomNotice}
                    </span>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Right Controls */}
          <div className="flex items-center gap-2">
            {report && (
              <>
                {/* Multi-sheet switcher for Excel reports */}
                {rawExcelFile &&
                  report.availableSheets &&
                  report.availableSheets.length > 1 && (
                    <select
                      value={report.sheetName ?? ''}
                      onChange={(e) => handleSheetSwitch(e.target.value)}
                      aria-label={t.sheetLabel}
                      className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-primary)]"
                    >
                      {report.availableSheets.map((sh) => (
                        <option key={sh} value={sh}>
                          {t.sheetLabel}: {sh}
                        </option>
                      ))}
                    </select>
                  )}

                <input
                  ref={addFileInputRef}
                  type="file"
                  multiple
                  accept=".xlsx,.xls,.ods,.csv,.tsv,.txt,.json,.pdf"
                  className="hidden"
                  onChange={(e) => {
                    if (e.target.files?.length) {
                      loadFiles(e.target.files, true);
                      e.target.value = '';
                    }
                  }}
                />
                <button
                  type="button"
                  onClick={() => addFileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] transition hover:bg-[var(--bg-subtle)]"
                >
                  <FilePlus2 className="h-3.5 w-3.5 text-amber-500" />
                  <span className="hidden sm:inline">{t.addMoreFiles}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setDrawerOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] transition hover:bg-[var(--bg-subtle)]"
                >
                  <SlidersHorizontal className="h-3.5 w-3.5 text-emerald-500" />
                  <span className="hidden sm:inline">{t.actions.configureColumns}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setReport(null);
                    setRawExcelFile(null);
                    setError(null);
                  }}
                  title={t.actions.clearAll}
                  className="rounded-xl border border-[var(--border-hairline)] p-1.5 text-[var(--text-muted)] transition hover:border-rose-500/40 hover:bg-rose-500/10 hover:text-rose-500"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </>
            )}

            {/* Language Switch */}
            <button
              type="button"
              onClick={() => setLang((l) => (l === 'de' ? 'en' : 'de'))}
              className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2.5 py-1.5 text-xs font-semibold text-[var(--text-secondary)] transition hover:text-[var(--text-primary)]"
            >
              {lang.toUpperCase()}
            </button>

            {/* Theme Switch */}
            <button
              type="button"
              onClick={() => setTheme((th) => (th === 'dark' ? 'light' : 'dark'))}
              aria-label="Toggle Theme"
              className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-1.5 text-[var(--text-secondary)] transition hover:text-[var(--text-primary)]"
            >
              {theme === 'dark' ? (
                <Sun className="h-4 w-4 text-amber-400" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      {!report ? (
        <DropzoneWelcome
          lang={lang}
          isLoading={isLoading}
          error={error}
          onFilesSelected={(files) => loadFiles(files, false)}
          onLoadDemoWeek={handleLoadDemoWeek}
          onLoadDemoAnnual={handleLoadDemoAnnual}
        />
      ) : (
        <main className="mx-auto max-w-7xl space-y-5 px-4 py-5 sm:px-6">
          {/* Metadata Chips & Warnings */}
          {(Object.keys(report.metadata).length > 0 || report.warnings.length > 0 || error) && (
            <div className="space-y-2">
              {Object.keys(report.metadata).length > 0 && (
                <div className="flex flex-wrap items-center gap-2">
                  {Object.entries(report.metadata).map(([k, v]) => (
                    <span
                      key={k}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-1 text-[11px]"
                    >
                      <span className="text-[var(--text-muted)]">{k}:</span>
                      <span className="font-semibold text-[var(--text-primary)]">{v}</span>
                    </span>
                  ))}
                </div>
              )}

              {report.warnings.map((w, idx) => (
                <div
                  key={idx}
                  className="flex items-center gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2 text-xs text-amber-700 dark:text-amber-300"
                >
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  <span>{w}</span>
                </div>
              ))}

              {error && (
                <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2 text-xs text-rose-600 dark:text-rose-400">
                  {error}
                </div>
              )}
            </div>
          )}

          {/* Live KPI Cards */}
          {summary && <KpiStrip summary={summary} lang={lang} />}

          {/* Tab Navigation */}
          <div className="flex items-center gap-1 overflow-x-auto border-b border-[var(--border-hairline)] pb-px">
            {tabs.map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`inline-flex shrink-0 items-center gap-2 border-b-2 px-4 py-2.5 text-xs font-semibold transition-all sm:text-sm ${
                    active
                      ? 'border-amber-500 text-[var(--text-primary)]'
                      : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <Icon
                    className={`h-4 w-4 ${active ? 'text-amber-500' : 'text-[var(--text-muted)]'}`}
                  />
                  {tab.label}
                </button>
              );
            })}
          </div>

          {/* Active Workspace View */}
          {activeTab === 'explorer' && (
            <TimeSeriesChart
              points={chartPoints}
              series={report.series}
              chartStyle={chartStyle}
              onChartStyleChange={setChartStyle}
              aggregation={aggregation}
              onAggregationChange={(lvl) => {
                setAggregation(lvl);
                setZoomRange([0, 100]);
              }}
              onToggleSeries={handleToggleSeries}
              onSoloSeries={handleSoloSeries}
              onShowAllSeries={handleShowAllSeries}
              onZoomChange={(s, e) => setZoomRange([s, e])}
              isZoomed={isZoomed}
              theme={theme}
              lang={lang}
              reportTitle={report.fileName}
            />
          )}

          {activeTab === 'balance' && summary && (
            <EnergyBalanceView
              points={zoomedRawPoints}
              series={report.series}
              summary={summary}
              intervalMinutes={report.intervalMinutes}
              theme={theme}
              lang={lang}
            />
          )}

          {activeTab === 'heatmap' && (
            <HeatmapProfileView
              points={zoomedRawPoints}
              series={report.series}
              theme={theme}
              lang={lang}
            />
          )}

          {activeTab === 'economics' && (
            <EconomicsView
              points={zoomedRawPoints}
              series={report.series}
              intervalMinutes={report.intervalMinutes}
              tariff={tariff}
              onTariffChange={setTariff}
              theme={theme}
              lang={lang}
            />
          )}

          {activeTab === 'table' && (
            <DataTableView
              points={zoomedRawPoints}
              series={report.series}
              lang={lang}
              reportTitle={report.fileName}
            />
          )}
        </main>
      )}

      {/* Column Mapping Slide-over Drawer */}
      {report && (
        <ColumnConfigDrawer
          open={drawerOpen}
          onClose={() => setDrawerOpen(false)}
          series={report.series}
          onUpdateSeries={handleUpdateSeries}
          lang={lang}
        />
      )}
    </div>
  );
}
