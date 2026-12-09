import type { MeasurementSystem } from '@/db/sqlite';

/**
 * Everything is stored in metric (kg, °C, ml, minutes). These helpers convert
 * for display and back again when the person types a value.
 */

export type MetricKind = 'weight' | 'temperature' | 'water' | 'sleep';

type UnitSpec = {
  unit: string;
  toDisplay: (metric: number) => number;
  fromDisplay: (display: number) => number;
  decimals: number;
  min: number;
  max: number;
  step: number;
};

const round = (n: number, d: number) => Math.round(n * 10 ** d) / 10 ** d;

const SPECS: Record<MeasurementSystem, Record<MetricKind, UnitSpec>> = {
  SI: {
    weight: { unit: 'kg', toDisplay: (v) => v, fromDisplay: (v) => v, decimals: 1, min: 25, max: 250, step: 0.1 },
    temperature: { unit: '°C', toDisplay: (v) => v, fromDisplay: (v) => v, decimals: 2, min: 34, max: 42, step: 0.05 },
    water: { unit: 'ml', toDisplay: (v) => v, fromDisplay: (v) => v, decimals: 0, min: 0, max: 8000, step: 250 },
    sleep: { unit: 'h', toDisplay: (v) => v / 60, fromDisplay: (v) => v * 60, decimals: 1, min: 0, max: 24, step: 0.5 },
  },
  Imperial: {
    weight: {
      unit: 'lb',
      toDisplay: (v) => v * 2.20462,
      fromDisplay: (v) => v / 2.20462,
      decimals: 1,
      min: 55,
      max: 550,
      step: 0.2,
    },
    temperature: {
      unit: '°F',
      toDisplay: (v) => (v * 9) / 5 + 32,
      fromDisplay: (v) => ((v - 32) * 5) / 9,
      decimals: 2,
      min: 93,
      max: 108,
      step: 0.1,
    },
    water: {
      unit: 'fl oz',
      toDisplay: (v) => v / 29.5735,
      fromDisplay: (v) => v * 29.5735,
      decimals: 0,
      min: 0,
      max: 270,
      step: 8,
    },
    sleep: { unit: 'h', toDisplay: (v) => v / 60, fromDisplay: (v) => v * 60, decimals: 1, min: 0, max: 24, step: 0.5 },
  },
};

export function unitSpec(system: MeasurementSystem, kind: MetricKind): UnitSpec {
  return SPECS[system === 'Imperial' ? 'Imperial' : 'SI'][kind];
}

export function toDisplay(system: MeasurementSystem, kind: MetricKind, metric: number | null | undefined): number | null {
  if (metric === null || metric === undefined || Number.isNaN(metric)) return null;
  const spec = unitSpec(system, kind);
  return round(spec.toDisplay(metric), spec.decimals);
}

export function fromDisplay(system: MeasurementSystem, kind: MetricKind, display: number): number {
  const spec = unitSpec(system, kind);
  const metric = spec.fromDisplay(display);
  return kind === 'water' || kind === 'sleep' ? Math.round(metric) : round(metric, 2);
}

export function formatMetric(system: MeasurementSystem, kind: MetricKind, metric: number | null | undefined): string {
  const v = toDisplay(system, kind, metric);
  if (v === null) return '—';
  const spec = unitSpec(system, kind);
  return `${v.toFixed(kind === 'temperature' ? 1 : spec.decimals === 0 ? 0 : 1)} ${spec.unit}`;
}

export function formatSleep(minutes: number | null | undefined): string {
  if (minutes === null || minutes === undefined) return '—';
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  return m ? `${h}h ${m}m` : `${h}h`;
}

/** Parse user input that may use a comma as decimal separator. */
export function parseNumber(input: string): number | null {
  const n = parseFloat(input.replace(',', '.').trim());
  return Number.isFinite(n) ? n : null;
}
