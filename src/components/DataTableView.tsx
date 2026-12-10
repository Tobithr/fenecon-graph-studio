import { useMemo, useState } from 'react';
import { Download, Search, ChevronLeft, ChevronRight } from 'lucide-react';
import type { DataPoint, Language, SeriesDefinition } from '../types/energy';
import { UI_TEXT } from '../i18n/translations';
import { exportPointsToCsv, getScaledValue } from '../utils/analytics';
import { formatNumber } from '../utils/numberDate';

interface DataTableViewProps {
  points: DataPoint[];
  series: SeriesDefinition[];
  lang: Language;
  reportTitle: string;
}

const PAGE_SIZE = 50;

export function DataTableView({
  points,
  series,
  lang,
  reportTitle,
}: DataTableViewProps) {
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(0);
  const t = UI_TEXT[lang];

  const visibleSeries = useMemo(() => series.filter((s) => s.visible), [series]);

  const filteredPoints = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return points;
    return points.filter((p) => p.label.toLowerCase().includes(q));
  }, [points, query]);

  const totalPages = Math.max(1, Math.ceil(filteredPoints.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages - 1);
  const pagePoints = filteredPoints.slice(
    safePage * PAGE_SIZE,
    (safePage + 1) * PAGE_SIZE
  );

  const handleExportCsv = () => {
    const csv = exportPointsToCsv(filteredPoints, series);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${reportTitle.replace(/[^a-zA-Z0-9_-]+/g, '_')}_export.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-hairline)] px-4 py-3 sm:px-5">
        <div className="relative flex-1 sm:max-w-xs">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
          <input
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(0);
            }}
            placeholder={t.table.search}
            className="w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] py-1.5 pr-3 pl-9 text-xs text-[var(--text-primary)] outline-none focus:border-amber-500"
          />
        </div>

        <div className="flex items-center gap-3">
          <span className="text-xs text-[var(--text-muted)]">
            {filteredPoints.length} {t.table.rows}
          </span>
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
          >
            <Download className="h-3.5 w-3.5" />
            {t.actions.exportCsv}
          </button>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-[var(--border-hairline)] bg-[var(--bg-subtle)]/55 text-[var(--text-secondary)]">
              <th className="sticky left-0 bg-[var(--bg-subtle)] px-4 py-2.5 font-semibold">
                {lang === 'de' ? 'Zeitstempel' : 'Timestamp'}
              </th>
              {visibleSeries.map((s) => (
                <th key={s.id} className="whitespace-nowrap px-4 py-2.5 text-right font-semibold">
                  <span className="inline-flex items-center gap-1.5">
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ backgroundColor: s.color }}
                    />
                    {s.label}
                    {s.unit && (
                      <span className="font-normal text-[var(--text-muted)]">[{s.unit}]</span>
                    )}
                  </span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border-hairline)]">
            {pagePoints.map((pt) => (
              <tr
                key={pt.timestamp}
                className="transition-colors hover:bg-[var(--bg-subtle)]/40"
              >
                <td className="sticky left-0 whitespace-nowrap bg-[var(--bg-surface)] px-4 py-2 font-medium text-[var(--text-primary)]">
                  {pt.label}
                </td>
                {visibleSeries.map((s) => {
                  const val = getScaledValue(pt, s);
                  return (
                    <td
                      key={s.id}
                      className="tabular-nums whitespace-nowrap px-4 py-2 text-right text-[var(--text-secondary)]"
                    >
                      {formatNumber(val, 2, lang)}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {totalPages > 1 && (
        <div className="flex items-center justify-between border-t border-[var(--border-hairline)] px-4 py-3 text-xs text-[var(--text-muted)] sm:px-5">
          <span>
            {t.table.showing} {safePage * PAGE_SIZE + 1}–
            {Math.min((safePage + 1) * PAGE_SIZE, filteredPoints.length)} /{' '}
            {filteredPoints.length}
          </span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={safePage === 0}
              onClick={() => setPage((p) => Math.max(0, p - 1))}
              className="rounded-lg border border-[var(--border-hairline)] p-1.5 disabled:opacity-40 hover:bg-[var(--bg-subtle)]"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="px-2 tabular-nums">
              {safePage + 1} / {totalPages}
            </span>
            <button
              type="button"
              disabled={safePage >= totalPages - 1}
              onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
              className="rounded-lg border border-[var(--border-hairline)] p-1.5 disabled:opacity-40 hover:bg-[var(--bg-subtle)]"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
