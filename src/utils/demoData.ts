import type { DataPoint, ParsedReport, SeriesDefinition } from '../types/energy';
import { ROLE_COLORS } from '../i18n/translations';
import { formatTimestamp } from './numberDate';

/**
 * Generates a realistic 7-day 15-minute FENECON FEMS report (672 data points)
 * featuring solar curves, weather variation, battery charge/discharge cycles,
 * SoC curve, evening peaks, and an EV Wallbox charging session.
 */
export function createDemoWeekReport(): ParsedReport {
  const series: SeriesDefinition[] = [
    {
      id: 'pv_erzeugung',
      rawHeader: '_sum/ProductionActivePower [W]',
      label: 'PV-Erzeugung',
      role: 'production',
      unit: 'kW',
      color: ROLE_COLORS.production,
      visible: true,
      isEnergy: false,
      axis: 'left',
      scaleFactor: 1,
    },
    {
      id: 'verbrauch',
      rawHeader: '_sum/ConsumptionActivePower [W]',
      label: 'Hausverbrauch',
      role: 'consumption',
      unit: 'kW',
      color: ROLE_COLORS.consumption,
      visible: true,
      isEnergy: false,
      axis: 'left',
      scaleFactor: 1,
    },
    {
      id: 'speicher_beladung',
      rawHeader: 'Speicher-Beladung [kW]',
      label: 'Speicher-Beladung',
      role: 'battery_charge',
      unit: 'kW',
      color: ROLE_COLORS.battery_charge,
      visible: true,
      isEnergy: false,
      axis: 'left',
      scaleFactor: 1,
    },
    {
      id: 'speicher_entladung',
      rawHeader: 'Speicher-Entladung [kW]',
      label: 'Speicher-Entladung',
      role: 'battery_discharge',
      unit: 'kW',
      color: ROLE_COLORS.battery_discharge,
      visible: true,
      isEnergy: false,
      axis: 'left',
      scaleFactor: 1,
    },
    {
      id: 'netzbezug',
      rawHeader: 'Netzbezug [kW]',
      label: 'Netzbezug',
      role: 'grid_buy',
      unit: 'kW',
      color: ROLE_COLORS.grid_buy,
      visible: true,
      isEnergy: false,
      axis: 'left',
      scaleFactor: 1,
    },
    {
      id: 'netzeinspeisung',
      rawHeader: 'Netzeinspeisung [kW]',
      label: 'Netzeinspeisung',
      role: 'grid_sell',
      unit: 'kW',
      color: ROLE_COLORS.grid_sell,
      visible: true,
      isEnergy: false,
      axis: 'left',
      scaleFactor: 1,
    },
    {
      id: 'wallbox',
      rawHeader: 'evcs0/ChargePower [kW]',
      label: 'Wallbox (KEBA)',
      role: 'wallbox',
      unit: 'kW',
      color: ROLE_COLORS.wallbox,
      visible: false,
      isEnergy: false,
      axis: 'left',
      scaleFactor: 1,
    },
    {
      id: 'soc',
      rawHeader: '_sum/EssSoc [%]',
      label: 'Speicher SoC',
      role: 'soc',
      unit: '%',
      color: ROLE_COLORS.soc,
      visible: true,
      isEnergy: false,
      axis: 'right',
      scaleFactor: 1,
    },
  ];

  const points: DataPoint[] = [];
  const startDate = new Date(2026, 5, 15, 0, 0, 0, 0); // June 15, 2026
  const batteryCapacityKwh = 11.0; // FENECON Home 10
  let socKwh = 4.6; // ~42% initial SoC

  // Day weather profiles (0..6): sunny, partly cloudy, sunny, rainy, sunny, sunny, cloudy-afternoon
  const sunFactors = [1.0, 0.72, 0.96, 0.34, 1.05, 0.92, 0.65];

  for (let day = 0; day < 7; day++) {
    const sunMax = 9.4 * sunFactors[day];
    for (let step = 0; step < 96; step++) {
      const hour = step / 4;
      const ts = startDate.getTime() + (day * 96 + step) * 15 * 60000;

      // Solar bell curve between 05:30 and 20:30
      let pv = 0;
      if (hour >= 5.5 && hour <= 20.5) {
        const phase = ((hour - 5.5) / 15) * Math.PI;
        const cloudRipple =
          day === 1 || day === 3 || day === 6
            ? 0.75 + 0.25 * Math.sin(step * 0.7 + day * 2.1)
            : 0.97 + 0.03 * Math.sin(step * 0.4 + day);
        pv = Math.max(0, Math.pow(Math.sin(phase), 1.35) * sunMax * cloudRipple);
      }

      // Realistic household load profile
      const baseLoad = 0.32 + 0.08 * Math.sin(step * 0.35 + day);
      const morningPeak =
        hour >= 6.5 && hour <= 8.75 ? 1.15 * Math.sin(((hour - 6.5) / 2.25) * Math.PI) : 0;
      const lunchPeak =
        hour >= 11.75 && hour <= 13.5 ? 1.45 * Math.sin(((hour - 11.75) / 1.75) * Math.PI) : 0;
      const eveningPeak =
        hour >= 17.5 && hour <= 21.5 ? 1.85 * Math.sin(((hour - 17.5) / 4.0) * Math.PI) : 0;

      // EV Wallbox charging on Day 2 & Day 5 midday solar surplus
      let wallbox = 0;
      if ((day === 2 && hour >= 11.5 && hour < 15.0) || (day === 5 && hour >= 12.0 && hour < 15.5)) {
        wallbox = 4.2;
      }

      const consumption = baseLoad + morningPeak + lunchPeak + eveningPeak + wallbox;

      // Energy balance with FENECON Home battery (max 5.0 kW charge/discharge, 8%..100% SoC)
      const netSurplus = pv - consumption; // > 0 means excess PV
      let batCharge = 0;
      let batDischarge = 0;
      let gridBuy = 0;
      let gridSell = 0;

      if (netSurplus >= 0) {
        const headroomKwh = Math.max(0, batteryCapacityKwh - socKwh);
        const maxChargeKw = Math.min(5.0, headroomKwh / 0.25);
        batCharge = Math.min(netSurplus, maxChargeKw);
        socKwh += batCharge * 0.25 * 0.96; // 96% charge efficiency
        gridSell = Math.max(0, netSurplus - batCharge);
      } else {
        const deficit = Math.abs(netSurplus);
        const minReserveKwh = batteryCapacityKwh * 0.08;
        const availableKwh = Math.max(0, socKwh - minReserveKwh);
        const maxDischargeKw = Math.min(5.0, availableKwh / 0.25);
        batDischarge = Math.min(deficit, maxDischargeKw);
        socKwh -= (batDischarge * 0.25) / 0.96;
        gridBuy = Math.max(0, deficit - batDischarge);
      }

      const socPct = Math.max(8, Math.min(100, (socKwh / batteryCapacityKwh) * 100));

      points.push({
        timestamp: ts,
        label: formatTimestamp(ts, 'subhourly', 'de'),
        values: {
          pv_erzeugung: Math.round(pv * 100) / 100,
          verbrauch: Math.round(consumption * 100) / 100,
          speicher_beladung: Math.round(batCharge * 100) / 100,
          speicher_entladung: Math.round(batDischarge * 100) / 100,
          netzbezug: Math.round(gridBuy * 100) / 100,
          netzeinspeisung: Math.round(gridSell * 100) / 100,
          wallbox: Math.round(wallbox * 100) / 100,
          soc: Math.round(socPct * 10) / 10,
        },
      });
    }
  }

  return {
    id: 'demo-fems-week',
    fileName: 'FEMS-24819_Historie_15min_Juni_2026.xlsx (Demo)',
    format: 'demo',
    metadata: {
      'FEMS-Nummer': 'fems24819',
      System: 'FENECON Home 10 (11,0 kWh)',
      'PV-Anlage': '9,9 kWp Süd-West',
      Auflösung: '15-Minuten-Mittelwerte',
    },
    series,
    points,
    resolution: 'subhourly',
    intervalMinutes: 15,
    warnings: [],
  };
}

/**
 * Generates a realistic 12-month FENECON Energy Journey annual report in kWh.
 */
export function createDemoAnnualReport(): ParsedReport {
  const series: SeriesDefinition[] = [
    {
      id: 'pv_kwh',
      rawHeader: 'Erzeugung [kWh]',
      label: 'PV-Erzeugung',
      role: 'production',
      unit: 'kWh',
      color: ROLE_COLORS.production,
      visible: true,
      isEnergy: true,
      axis: 'left',
      scaleFactor: 1,
    },
    {
      id: 'cons_kwh',
      rawHeader: 'Verbrauch [kWh]',
      label: 'Gesamtverbrauch',
      role: 'consumption',
      unit: 'kWh',
      color: ROLE_COLORS.consumption,
      visible: true,
      isEnergy: true,
      axis: 'left',
      scaleFactor: 1,
    },
    {
      id: 'buy_kwh',
      rawHeader: 'Netzbezug [kWh]',
      label: 'Netzbezug',
      role: 'grid_buy',
      unit: 'kWh',
      color: ROLE_COLORS.grid_buy,
      visible: true,
      isEnergy: true,
      axis: 'left',
      scaleFactor: 1,
    },
    {
      id: 'sell_kwh',
      rawHeader: 'Netzeinspeisung [kWh]',
      label: 'Netzeinspeisung',
      role: 'grid_sell',
      unit: 'kWh',
      color: ROLE_COLORS.grid_sell,
      visible: true,
      isEnergy: true,
      axis: 'left',
      scaleFactor: 1,
    },
    {
      id: 'bat_in_kwh',
      rawHeader: 'Speicher-Beladung [kWh]',
      label: 'Speicher-Beladung',
      role: 'battery_charge',
      unit: 'kWh',
      color: ROLE_COLORS.battery_charge,
      visible: true,
      isEnergy: true,
      axis: 'left',
      scaleFactor: 1,
    },
    {
      id: 'bat_out_kwh',
      rawHeader: 'Speicher-Entladung [kWh]',
      label: 'Speicher-Entladung',
      role: 'battery_discharge',
      unit: 'kWh',
      color: ROLE_COLORS.battery_discharge,
      visible: true,
      isEnergy: true,
      axis: 'left',
      scaleFactor: 1,
    },
  ];

  // Realistic South-Germany 10 kWp + 11 kWh FENECON Home monthly energy (kWh)
  const monthlyRows: [number, number, number, number, number, number][] = [
    // [pv, cons, gridBuy, gridSell, batCharge, batDischarge]
    [245, 620, 412, 18, 92, 85], // Jan
    [430, 540, 218, 86, 155, 144], // Feb
    [820, 510, 95, 378, 212, 198], // Mär
    [1080, 465, 32, 620, 238, 224], // Apr
    [1290, 440, 14, 835, 226, 213], // Mai
    [1385, 430, 9, 938, 215, 203], // Jun
    [1350, 445, 11, 888, 220, 208], // Jul
    [1190, 450, 18, 730, 230, 217], // Aug
    [910, 470, 42, 456, 224, 210], // Sep
    [560, 525, 145, 158, 178, 166], // Okt
    [280, 595, 354, 24, 108, 99], // Nov
    [195, 650, 478, 10, 74, 68], // Dez
  ];

  const points: DataPoint[] = monthlyRows.map((row, monthIdx) => {
    const ts = new Date(2025, monthIdx, 1).getTime();
    return {
      timestamp: ts,
      label: formatTimestamp(ts, 'monthly', 'de'),
      values: {
        pv_kwh: row[0],
        cons_kwh: row[1],
        buy_kwh: row[2],
        sell_kwh: row[3],
        bat_in_kwh: row[4],
        bat_out_kwh: row[5],
      },
    };
  });

  return {
    id: 'demo-fems-annual',
    fileName: 'FEMS-24819_Jahresbericht_2025.xlsx (Demo)',
    format: 'demo',
    metadata: {
      'FEMS-Nummer': 'fems24819',
      System: 'FENECON Home 10 (11,0 kWh)',
      Zeitraum: '01.01.2025 – 31.12.2025',
      Auflösung: 'Monatswerte (kWh)',
    },
    series,
    points,
    resolution: 'monthly',
    intervalMinutes: 43200,
    warnings: [],
  };
}

/**
 * Generates a realistic downloadable FENECON German CSV report so the user
 * can immediately test drag-and-drop import or inspect expected formatting.
 */
export function generateSampleFeneconCsv(): string {
  const report = createDemoWeekReport();
  const metaLines = [
    'FEMS-Bericht;FENECON Home 10',
    'FEMS-ID;fems24819',
    'Zeitraum;15.06.2026 - 21.06.2026',
    '',
    'Zeitstempel;PV-Erzeugung [kW];Verbrauch [kW];Speicher-Beladung [kW];Speicher-Entladung [kW];Netzbezug [kW];Netzeinspeisung [kW];Wallbox [kW];Ladezustand [%]',
  ];

  const dataLines = report.points.slice(0, 192).map((pt) => {
    const d = new Date(pt.timestamp);
    const stamp = `${String(d.getDate()).padStart(2, '0')}.${String(
      d.getMonth() + 1
    ).padStart(2, '0')}.${d.getFullYear()} ${String(d.getHours()).padStart(
      2,
      '0'
    )}:${String(d.getMinutes()).padStart(2, '0')}`;
    const fmt = (id: string) =>
      String((pt.values[id] ?? 0).toFixed(2)).replace('.', ',');
    return [
      stamp,
      fmt('pv_erzeugung'),
      fmt('verbrauch'),
      fmt('speicher_beladung'),
      fmt('speicher_entladung'),
      fmt('netzbezug'),
      fmt('netzeinspeisung'),
      fmt('wallbox'),
      fmt('soc'),
    ].join(';');
  });

  return '\uFEFF' + [...metaLines, ...dataLines].join('\n');
}
