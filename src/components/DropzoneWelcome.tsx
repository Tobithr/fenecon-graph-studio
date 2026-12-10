import { useRef, useState } from 'react';
import {
  FileSpreadsheet,
  Upload,
  Sparkles,
  ShieldCheck,
  Calendar,
  Download,
  BarChart3,
  GitBranch,
  Flame,
} from 'lucide-react';
import type { Language } from '../types/energy';
import { UI_TEXT } from '../i18n/translations';
import { generateSampleFeneconCsv } from '../utils/demoData';

interface DropzoneWelcomeProps {
  lang: Language;
  isLoading: boolean;
  error: string | null;
  onFilesSelected: (files: FileList | File[]) => void;
  onLoadDemoWeek: () => void;
  onLoadDemoAnnual: () => void;
}

export function DropzoneWelcome({
  lang,
  isLoading,
  error,
  onFilesSelected,
  onLoadDemoWeek,
  onLoadDemoAnnual,
}: DropzoneWelcomeProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [isDragOver, setIsDragOver] = useState(false);
  const t = UI_TEXT[lang];

  const handleDownloadSample = () => {
    const csv = generateSampleFeneconCsv();
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'FENECON_FEMS_Beispielbericht.csv';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:py-16">
      {/* Hero Header */}
      <div className="mb-8 text-center">
        <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-amber-500/25 bg-amber-500/10 px-3.5 py-1 text-xs font-semibold text-amber-600 dark:text-amber-400">
          <Sparkles className="h-3.5 w-3.5" />
          FEMS · OpenEMS · Energy Journey
        </div>
        <h1 className="text-3xl font-bold tracking-tight text-[var(--text-primary)] sm:text-4xl">
          {t.appTitle}
        </h1>
        <p className="mx-auto mt-2.5 max-w-xl text-sm text-[var(--text-secondary)] sm:text-base">
          {t.appSubtitle}
        </p>
      </div>

      {/* Main Dropzone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragOver(true);
        }}
        onDragLeave={() => setIsDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragOver(false);
          if (e.dataTransfer.files?.length) {
            onFilesSelected(e.dataTransfer.files);
          }
        }}
        onClick={() => inputRef.current?.click()}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') inputRef.current?.click();
        }}
        className={`group relative cursor-pointer overflow-hidden rounded-3xl border-2 border-dashed p-10 text-center transition-all sm:p-14 ${
          isDragOver
            ? 'scale-[1.01] border-amber-500 bg-amber-500/10 shadow-lg'
            : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] shadow-sm hover:border-amber-500/60 hover:shadow-md'
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          multiple
          accept=".xlsx,.xls,.ods,.csv,.tsv,.txt,.json,.pdf"
          className="hidden"
          onChange={(e) => {
            if (e.target.files?.length) {
              onFilesSelected(e.target.files);
              e.target.value = '';
            }
          }}
        />

        <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-500/20 to-emerald-500/20 text-amber-500 ring-1 ring-amber-500/30 transition-transform group-hover:scale-105">
          {isLoading ? (
            <div className="h-7 w-7 animate-spin rounded-full border-2 border-amber-500 border-t-transparent" />
          ) : (
            <Upload className="h-7 w-7" />
          )}
        </div>

        <h2 className="text-lg font-semibold text-[var(--text-primary)] sm:text-xl">
          {t.dropTitle}
        </h2>
        <p className="mx-auto mt-2 max-w-lg text-sm text-[var(--text-secondary)]">
          {t.dropSubtitle}
        </p>

        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <span className="inline-flex items-center gap-2 rounded-xl bg-amber-500 px-5 py-2.5 text-sm font-semibold text-slate-950 shadow-sm transition group-hover:bg-amber-400">
            <FileSpreadsheet className="h-4 w-4" />
            {t.selectFiles}
          </span>
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-center gap-2 text-[11px] font-medium text-[var(--text-muted)]">
          {['.XLSX', '.XLS', '.CSV', '.TSV', '.JSON (OpenEMS)', '.PDF'].map((ext) => (
            <span
              key={ext}
              className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2 py-0.5"
            >
              {ext}
            </span>
          ))}
        </div>
      </div>

      {/* Error Message */}
      {error && (
        <div className="mt-4 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-600 dark:text-rose-400">
          {error}
        </div>
      )}

      {/* Quick Demo Buttons */}
      <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
        <button
          type="button"
          onClick={onLoadDemoWeek}
          className="inline-flex items-center gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-2.5 text-xs font-semibold text-[var(--text-primary)] shadow-2xs transition hover:border-amber-500/50 hover:bg-[var(--bg-subtle)]"
        >
          <Sparkles className="h-4 w-4 text-amber-500" />
          {t.demoDay}
        </button>
        <button
          type="button"
          onClick={onLoadDemoAnnual}
          className="inline-flex items-center gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-2.5 text-xs font-semibold text-[var(--text-primary)] shadow-2xs transition hover:border-emerald-500/50 hover:bg-[var(--bg-subtle)]"
        >
          <Calendar className="h-4 w-4 text-emerald-500" />
          {t.demoYear}
        </button>
        <button
          type="button"
          onClick={handleDownloadSample}
          className="inline-flex items-center gap-2 rounded-xl border border-[var(--border-hairline)] bg-transparent px-4 py-2.5 text-xs font-medium text-[var(--text-secondary)] transition hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
        >
          <Download className="h-4 w-4" />
          {t.downloadSample}
        </button>
      </div>

      {/* Feature Highlights */}
      <div className="mt-10 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
          <BarChart3 className="mb-2.5 h-5 w-5 text-amber-500" />
          <h3 className="text-sm font-semibold text-[var(--text-primary)]">
            {lang === 'de' ? 'Zoombare Zeitreihen' : 'Zoomable Time Series'}
          </h3>
          <p className="mt-1 text-xs text-[var(--text-muted)]">
            {lang === 'de'
              ? 'Fläche, Linie, Balken oder Leistungsfluss — mit Live-Neuberechnung aller Kennzahlen beim Zoomen.'
              : 'Area, line, bar, or bidirectional power flow — with live KPI recalculation as you zoom.'}
          </p>
        </div>

        <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
          <GitBranch className="mb-2.5 h-5 w-5 text-emerald-500" />
          <h3 className="text-sm font-semibold text-[var(--text-primary)]">
            {lang === 'de' ? 'Sankey & Autarkie' : 'Sankey & Autarky'}
          </h3>
          <p className="mt-1 text-xs text-[var(--text-muted)]">
            {lang === 'de'
              ? 'Visualisiert sofort PV-Direktverbrauch, FENECON-Speicherfluss, Einspeisung und Wirtschaftlichkeit.'
              : 'Instantly visualizes direct solar use, FENECON storage flow, grid feed-in, and tariff savings.'}
          </p>
        </div>

        <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
          <Flame className="mb-2.5 h-5 w-5 text-cyan-500" />
          <h3 className="text-sm font-semibold text-[var(--text-primary)]">
            {lang === 'de' ? 'Heatmap & Multi-Merge' : 'Heatmaps & Multi-Merge'}
          </h3>
          <p className="mt-1 text-xs text-[var(--text-muted)]">
            {lang === 'de'
              ? 'Ziehen Sie mehrere Monatsberichte gleichzeitig herein, um ein gesamtes Jahr interaktiv zu erkunden.'
              : 'Drop multiple monthly exports at once to merge them into a seamless full-year interactive timeline.'}
          </p>
        </div>
      </div>

      {/* Privacy Footer */}
      <div className="mt-8 flex items-center justify-center gap-2 text-xs text-[var(--text-muted)]">
        <ShieldCheck className="h-4 w-4 text-emerald-500" />
        <span>{t.privacyNote}</span>
      </div>
    </div>
  );
}
