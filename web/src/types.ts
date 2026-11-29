// Shapes of the JSON files written by engine/export_json.py.

export type WindowKey = '1y' | '5y';
export type MetricKey = 'VIX' | 'spread_3m_1m' | 'SKEW' | 'VVIX' | 'IV_RV_gap' | 'VRP';

export interface Thresholds { low: number; high: number }

export interface Meta {
  generatedUtc: string;
  lastDate: string;
  refreshMinutes: number;
  thresholds: Thresholds;
  windows: Record<WindowKey, number>;
  warnings: string[];
}

/** Columnar daily history: cols[name][i] is the value on dates[i] (null = no data). */
export interface Series {
  dates: string[];
  cols: Record<string, (number | null)[]>;
}

export interface MetricSnap {
  asOf: string;
  level: number;
  prev: number | null;
  change: number | null;
  pct1y: number | null;
  pct5y: number | null;
  z1y: number | null;
  z5y: number | null;
}

export interface PremiumStats {
  mean: number;
  positiveShare: number;
  worst: { date: string; value: number };
}

export interface Snapshot {
  metrics: Record<MetricKey, MetricSnap>;
  premium: Record<'IV_RV_gap' | 'VRP', PremiumStats>;
  correlations: Record<'spotVol20d' | 'spotVol60d', { asOf: string | null; value: number | null }>;
}

export interface SurfaceTenor {
  label: string;
  targetDte: number;
  expiration: string | null;
  dte: number | null;
}

export interface SurfaceSmile extends SurfaceTenor {
  smileIvPct: (number | null)[];
  marketPoints: SurfaceMarketPoint[];
}

export interface SurfaceMarketPoint {
  moneyness: number;
  strike: number;
  optionType: 'put' | 'call';
  ivPct: number;
}

export interface SurfaceSnapshot {
  available: boolean;
  symbol: string;
  spot: number | null;
  snapshotDate: string | null;
  snapshotTimestamp: string | null;
  moneynessConvention: string;
  moneynessGrid: number[];
  tenors: SurfaceTenor[];
  ivPct: (number | null)[][];
  smiles: SurfaceSmile[];
  message?: string;
}

/** A past stress episode: date, VIX3M - VIX, and the curve points [VIX9D, VIX, VIX3M, VIX6M]. */
export interface Episode {
  date: string;
  spread: number;
  curve: number[];
}

export interface DashboardData {
  meta: Meta;
  series: Series;
  snapshot: Snapshot;
  episodes: Episode[];
  surface: SurfaceSnapshot;
}
