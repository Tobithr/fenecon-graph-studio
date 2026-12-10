import { X } from 'lucide-react';
import type {
  Language,
  MetricRole,
  MetricUnit,
  SeriesDefinition,
} from '../types/energy';
import { ROLE_LABELS, UI_TEXT } from '../i18n/translations';

interface ColumnConfigDrawerProps {
  open: boolean;
  onClose: () => void;
  series: SeriesDefinition[];
  onUpdateSeries: (id: string, patch: Partial<SeriesDefinition>) => void;
  lang: Language;
}

const ROLES: MetricRole[] = [
  'production',
  'consumption',
  'grid_buy',
  'grid_sell',
  'grid_net',
  'battery_charge',
  'battery_discharge',
  'battery_net',
  'soc',
  'wallbox',
  'heatpump',
  'custom',
];

const UNITS: MetricUnit[] = ['kWh', 'Wh', 'kW', 'W', '%', '€', 'ct/kWh', '°C', ''];

export function ColumnConfigDrawer({
  open,
  onClose,
  series,
  onUpdateSeries,
  lang,
}: ColumnConfigDrawerProps) {
  if (!open) return null;
  const t = UI_TEXT[lang];

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/50 backdrop-blur-xs">
      <div className="flex h-full w-full max-w-lg flex-col border-l border-[var(--border-hairline)] bg-[var(--bg-surface)] shadow-2xl">
        <div className="flex items-start justify-between border-b border-[var(--border-hairline)] px-5 py-4">
          <div>
            <h2 className="text-base font-semibold text-[var(--text-primary)]">
              {t.columnDrawerTitle}
            </h2>
            <p className="mt-0.5 text-xs text-[var(--text-muted)]">
              {t.columnDrawerSubtitle}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 space-y-3 overflow-y-auto p-5">
          {series.map((s) => (
            <div
              key={s.id}
              className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)]/45 p-3.5"
            >
              <div className="mb-2.5 flex items-center gap-2.5">
                <input
                  type="color"
                  value={s.color}
                  onChange={(e) => onUpdateSeries(s.id, { color: e.target.value })}
                  className="h-7 w-7 shrink-0 cursor-pointer rounded-md border border-[var(--border-hairline)] bg-transparent p-0.5"
                />
                <input
                  type="text"
                  value={s.label}
                  onChange={(e) => onUpdateSeries(s.id, { label: e.target.value })}
                  className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-1 text-sm font-medium text-[var(--text-primary)] outline-none focus:border-amber-500"
                />
              </div>

              <div className="mb-2 truncate text-[11px] text-[var(--text-muted)]">
                {lang === 'de' ? 'Originalspalte' : 'Source column'}: {s.rawHeader}
              </div>

              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {/* Role */}
                <label className="text-[11px] text-[var(--text-muted)]">
                  <span>{lang === 'de' ? 'Rolle' : 'Role'}</span>
                  <select
                    value={s.role}
                    onChange={(e) =>
                      onUpdateSeries(s.id, { role: e.target.value as MetricRole })
                    }
                    className="mt-1 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 py-1 text-xs text-[var(--text-primary)]"
                  >
                    {ROLES.map((r) => (
                      <option key={r} value={r}>
                        {ROLE_LABELS[lang][r]}
                      </option>
                    ))}
                  </select>
                </label>

                {/* Unit */}
                <label className="text-[11px] text-[var(--text-muted)]">
                  <span>{lang === 'de' ? 'Einheit' : 'Unit'}</span>
                  <select
                    value={s.unit}
                    onChange={(e) => {
                      const nextUnit = e.target.value as MetricUnit;
                      onUpdateSeries(s.id, {
                        unit: nextUnit,
                        isEnergy: nextUnit === 'kWh' || nextUnit === 'Wh',
                        axis: nextUnit === '%' || nextUnit === '°C' ? 'right' : 'left',
                      });
                    }}
                    className="mt-1 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 py-1 text-xs text-[var(--text-primary)]"
                  >
                    {UNITS.map((u) => (
                      <option key={u || 'none'} value={u}>
                        {u || '–'}
                      </option>
                    ))}
                  </select>
                </label>

                {/* Scale */}
                <label className="text-[11px] text-[var(--text-muted)]">
                  <span>{lang === 'de' ? 'Skalierung' : 'Scale'}</span>
                  <select
                    value={String(s.scaleFactor)}
                    onChange={(e) =>
                      onUpdateSeries(s.id, { scaleFactor: Number(e.target.value) })
                    }
                    className="mt-1 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 py-1 text-xs text-[var(--text-primary)]"
                  >
                    <option value="1">×1</option>
                    <option value="0.001">÷1000 (W→kW)</option>
                    <option value="1000">×1000 (kW→W)</option>
                    <option value="-1">×-1 (Invert)</option>
                  </select>
                </label>

                {/* Axis */}
                <label className="text-[11px] text-[var(--text-muted)]">
                  <span>{lang === 'de' ? 'Y-Achse' : 'Y-Axis'}</span>
                  <select
                    value={s.axis}
                    onChange={(e) =>
                      onUpdateSeries(s.id, { axis: e.target.value as 'left' | 'right' })
                    }
                    className="mt-1 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 py-1 text-xs text-[var(--text-primary)]"
                  >
                    <option value="left">{lang === 'de' ? 'Links' : 'Left'}</option>
                    <option value="right">{lang === 'de' ? 'Rechts' : 'Right'}</option>
                  </select>
                </label>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
