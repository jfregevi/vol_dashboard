import type { DashboardData, Series, SurfaceSnapshot } from '../types';

export type RangeKey = '1M' | '1Y' | '5Y' | 'Max';

/** Number of trading days shown for each range button. */
export const RANGE_DAYS: Record<RangeKey, number> = { '1M': 21, '1Y': 252, '5Y': 1260, Max: Infinity };

const fileUrl = (name: string) => `${import.meta.env.BASE_URL}data/${name}`;

async function getJson<T>(name: string): Promise<T> {
  // The timestamp avoids a stale cached copy when the files are regenerated.
  const res = await fetch(`${fileUrl(name)}?t=${Date.now()}`, { cache: 'no-store' });
  if (!res.ok) throw new Error(`${name}: HTTP ${res.status}`);
  return res.json() as Promise<T>;
}

/** Only meta.json: cheap check used to detect that new data was generated. */
export const loadMeta = () => getJson<DashboardData['meta']>('meta.json');

async function loadSurface(): Promise<SurfaceSnapshot> {
  try {
    return await getJson<SurfaceSnapshot>('surface.json');
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    return {
      available: false,
      symbol: 'SPY',
      spot: null,
      snapshotDate: null,
      snapshotTimestamp: null,
      moneynessConvention: 'K/S = strike divided by spot; 1.00 is ATM.',
      moneynessGrid: [],
      tenors: [],
      ivPct: [],
      smiles: [],
      message: `Surface snapshot could not be loaded (${detail}). Regenerate the data to try again.`,
    };
  }
}

/** Loads every JSON file produced by `python engine/export_json.py`. */
export async function loadAll(): Promise<DashboardData> {
  const [meta, series, snapshot, episodes, surface] = await Promise.all([
    getJson<DashboardData['meta']>('meta.json'),
    getJson<DashboardData['series']>('series.json'),
    getJson<DashboardData['snapshot']>('snapshot.json'),
    getJson<DashboardData['episodes']>('episodes.json'),
    loadSurface(),
  ]);
  return { meta, series, snapshot, episodes, surface };
}

export type Row = Record<string, any> & { date: string };

const MAX_POINTS = 1400; // charts stay smooth: longer ranges are thinned out

/**
 * Builds chart rows for the last `range` trading days.
 * `requireKey`: rows where this column is null are dropped (e.g. the spread only exists from 2009).
 * The most recent point is always kept when thinning.
 */
export function buildRows(series: Series, keys: string[], range: RangeKey, requireKey?: string): Row[] {
  const n = series.dates.length;
  const start = Number.isFinite(RANGE_DAYS[range]) ? Math.max(0, n - RANGE_DAYS[range]) : 0;
  const rows: Row[] = [];
  for (let i = start; i < n; i++) {
    if (requireKey && series.cols[requireKey][i] == null) continue;
    const row: Row = { date: series.dates[i] };
    for (const k of keys) row[k] = series.cols[k][i];
    rows.push(row);
  }
  if (rows.length <= MAX_POINTS) return rows;
  const step = Math.ceil(rows.length / MAX_POINTS);
  const thinned = rows.filter((_, i) => i % step === 0);
  if (thinned[thinned.length - 1] !== rows[rows.length - 1]) thinned.push(rows[rows.length - 1]);
  return thinned;
}

/** Last non-null value of a column and the index it sits at. */
export function lastValid(series: Series, key: string): { index: number; value: number } | null {
  const col = series.cols[key];
  for (let i = col.length - 1; i >= 0; i--) if (col[i] != null) return { index: i, value: col[i] as number };
  return null;
}

/** Number of consecutive trading days (ending at the last observation) with the same sign of `key`. */
export function signStreak(series: Series, key: string): number {
  const col = series.cols[key];
  let i = col.length - 1;
  while (i >= 0 && col[i] == null) i--;
  if (i < 0) return 0;
  const positive = (col[i] as number) > 0;
  let count = 0;
  for (; i >= 0 && col[i] != null && ((col[i] as number) > 0) === positive; i--) count++;
  return count;
}
