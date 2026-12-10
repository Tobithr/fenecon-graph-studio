import { describe, expect, it } from 'vitest';
import {
  mergeReports,
  parseCsvText,
  parseJsonText,
  parseMatrixToReport,
} from './feneconParser';
import { computeEnergySummary, computeSankeyData } from './analytics';
import { parseFlexibleTimestamp, parseLocaleNumber } from './numberDate';

describe('numberDate helpers', () => {
  it('parses German and English formatted numbers', () => {
    expect(parseLocaleNumber('1.234,56')).toBeCloseTo(1234.56);
    expect(parseLocaleNumber('-12,4 kWh')).toBeCloseTo(-12.4);
    expect(parseLocaleNumber('1,234.56')).toBeCloseTo(1234.56);
    expect(parseLocaleNumber('42.5%')).toBeCloseTo(42.5);
    expect(parseLocaleNumber('—')).toBeNull();
  });

  it('parses German timestamps, ISO dates, and month labels', () => {
    const deTs = parseFlexibleTimestamp('15.06.2026 14:30');
    expect(deTs).not.toBeNull();
    expect(new Date(deTs!).getHours()).toBe(14);
    expect(new Date(deTs!).getMinutes()).toBe(30);

    const monthTs = parseFlexibleTimestamp('März 2025');
    expect(monthTs).not.toBeNull();
    expect(new Date(monthTs!).getMonth()).toBe(2);
    expect(new Date(monthTs!).getFullYear()).toBe(2025);
  });
});

describe('FENECON parser & analytics', () => {
  it('parses a German semicolon CSV with FEMS metadata headers and trailing Summe row', () => {
    const csv = [
      'FEMS-ID;fems12345',
      'Zeitraum;01.06.2026 - 01.06.2026',
      '',
      'Zeitstempel;PV-Erzeugung [kWh];Verbrauch [kWh];Netzbezug [kWh];Netzeinspeisung [kWh];Ladezustand [%]',
      '01.06.2026 12:00;4,50;1,20;0,00;2,30;85,0',
      '01.06.2026 13:00;5,00;1,50;0,00;3,00;95,0',
      'Gesamt;9,50;2,70;0,00;5,30;90,0',
    ].join('\n');

    const report = parseCsvText(csv, 'fems_test.csv');
    expect(report.metadata['FEMS-ID']).toBe('fems12345');
    expect(report.points).toHaveLength(2); // "Gesamt" row excluded
    expect(report.series.find((s) => s.role === 'production')?.unit).toBe('kWh');
    expect(report.series.find((s) => s.role === 'soc')?.axis).toBe('right');

    const summary = computeEnergySummary(report.points, report.series, report.intervalMinutes);
    expect(summary.productionKwh).toBeCloseTo(9.5);
    expect(summary.consumptionKwh).toBeCloseTo(2.7);
    expect(summary.gridSellKwh).toBeCloseTo(5.3);
    expect(summary.autarkyPct).toBeCloseTo(100);
  });

  it('parses OpenEMS JSON historic format and splits signed GridActivePower', () => {
    const openEmsJson = JSON.stringify({
      timestamps: ['2026-06-15T10:00:00Z', '2026-06-15T10:15:00Z'],
      data: {
        '_sum/ProductionActivePower': [4000, 6000],
        '_sum/GridActivePower': [1000, -2000],
        '_sum/EssSoc': [50, 60],
      },
    });

    const report = parseJsonText(openEmsJson, 'openems.json');
    expect(report.points).toHaveLength(2);
    expect(report.series.some((s) => s.role === 'grid_buy')).toBe(true);
    expect(report.series.some((s) => s.role === 'grid_sell')).toBe(true);

    // 15-min intervals: 4000W * 0.25h = 1 kWh, 6000W * 0.25h = 1.5 kWh -> total 2.5 kWh
    const summary = computeEnergySummary(report.points, report.series, report.intervalMinutes);
    expect(summary.productionKwh).toBeCloseTo(2.5);
    expect(summary.gridBuyKwh).toBeCloseTo(0.25);
    expect(summary.gridSellKwh).toBeCloseTo(0.5);

    const sankey = computeSankeyData(summary, 'de');
    expect(sankey.links.length).toBeGreaterThan(0);
  });

  it('merges two monthly reports into one sorted timeline', () => {
    const r1 = parseMatrixToReport(
      [
        ['Datum', 'Erzeugung [kWh]', 'Verbrauch [kWh]'],
        ['01.01.2025', '200', '500'],
      ],
      { fileName: 'jan.xlsx', format: 'xlsx' }
    );
    const r2 = parseMatrixToReport(
      [
        ['Datum', 'Erzeugung [kWh]', 'Verbrauch [kWh]'],
        ['01.02.2025', '400', '450'],
      ],
      { fileName: 'feb.xlsx', format: 'xlsx' }
    );

    const merged = mergeReports([r2, r1]);
    expect(merged.points).toHaveLength(2);
    expect(merged.points[0].timestamp).toBeLessThan(merged.points[1].timestamp);
  });
});
