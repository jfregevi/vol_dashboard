import type { MetricKey, Thresholds, WindowKey } from '../types';

export type Band = 'low' | 'normal' | 'high';

/** Verdict convention: below the low percentile -> "low", above the high percentile -> "high". */
export function bandOf(pct: number | null | undefined, thr: Thresholds): Band | null {
  if (pct == null) return null;
  if (pct < thr.low) return 'low';
  if (pct > thr.high) return 'high';
  return 'normal';
}

export const WINDOW_LABEL: Record<WindowKey, string> = { '1y': '1 year', '5y': '5 years' };

/** Word shown on the chip. The two premium metrics read as cheap / normal / expensive. */
export function bandWord(metric: MetricKey, band: Band): string {
  if (metric === 'IV_RV_gap' || metric === 'VRP') {
    return { low: 'Cheap', normal: 'Normal', high: 'Expensive' }[band];
  }
  return { low: 'Low', normal: 'Normal', high: 'High' }[band];
}

/** Colour family used by the chip (neutral for normal). */
export type Tone = 'low' | 'normal' | 'high' | 'good' | 'bad';
export const bandTone = (band: Band): Tone => band;

export const ordinal = (n: number): string => {
  const r = Math.round(n);
  const s = ['th', 'st', 'nd', 'rd'];
  const v = r % 100;
  return r + (s[(v - 20) % 10] || s[v] || s[0]);
};

export const fmt = (x: number | null | undefined, digits = 2): string =>
  x == null ? '–' : x.toFixed(digits);

export const signed = (x: number | null | undefined, digits = 2): string =>
  x == null ? '–' : `${x > 0 ? '+' : ''}${x.toFixed(digits)}`;
