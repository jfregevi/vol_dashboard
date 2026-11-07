import { useMemo, useState } from 'react';
import { Area, CartesianGrid, ComposedChart, Line, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { COLORS } from '../config';
import { WINDOW_PHRASE } from '../content';
import { buildRows, lastValid, type RangeKey } from '../lib/data';
import { longDate, tickDate } from '../lib/format';
import { bandOf, bandWord, fmt, ordinal, signed, WINDOW_LABEL, type Band } from '../lib/interpret';
import type { DashboardData, WindowKey } from '../types';
import { Chip } from '../ui/Chip';
import { Info } from '../ui/Info';
import { PageIntro } from '../ui/PageIntro';
import { PageNav } from '../ui/PageNav';
import { Rich } from '../ui/Rich';
import { RowTooltip } from '../ui/RowTooltip';
import { Segmented } from '../ui/Segmented';
import { Tex } from '../ui/Tex';

const RANGES: readonly RangeKey[] = ['1M', '1Y', '5Y', 'Max'];

/** Reading of the premium: one sentence, then short plain-language points. Numbers come from the data. */
function readPremium(band: Band | null, vix: number, rv: number, worst: { value: number; date: string }, win: WindowKey) {
  const w = WINDOW_PHRASE[win];
  const v = `${fmt(vix, 1)}%`, r = `${fmt(rv, 1)}%`;
  if (band === 'high') return {
    means: `The premium is high compared with ${w}: options are priced for ${v} volatility a year while the S&P 500 has recently moved at ${r}.`,
    points: [
      `**In plain terms**: an option seller receives a price based on ${v} volatility, while the index has recently moved as if at ${r}.`,
      '**For a seller**: the gap is what is earned if the market stays as calm as it has been.',
      `**The risk**: a shock lifts realized volatility above the price paid. The worst reading of the realized premium in the history is ${signed(worst.value, 1)} points on ${longDate(worst.date)}.`,
      '**For a buyer of protection** (for example a structurer hedging a product): the same gap is the extra cost compared with recent movements.',
    ],
  };
  if (band === 'low') return {
    means: `The premium is low compared with ${w}: options are priced for ${v} volatility a year while the S&P 500 has recently moved at ${r}, so protection costs little more than what the market is delivering.`,
    points: [
      `**In plain terms**: the price of options (${v}) is close to recent movements (${r}).`,
      '**For a buyer of protection**: little extra cost compared with recent movements.',
      '**For a seller**: a thin cushion if volatility rises.',
      '**Caution**: cheap compared with the past month is not a forecast; nothing says volatility will rise.',
    ],
  };
  return {
    means: `The premium is inside its usual range over ${w}: options are priced as usual relative to realized movement (${v} implied against ${r} realized).`,
    points: [] as string[],
  };
}

export function Premium({ data, win }: { data: DashboardData; win: WindowKey }) {
  const { series, snapshot, meta } = data;
  const [range, setRange] = useState<RangeKey>('1Y');
  const [showRealized, setShowRealized] = useState(false);

  const snap = snapshot.metrics.IV_RV_gap;
  const stats = snapshot.premium.IV_RV_gap;
  const pct = win === '1y' ? snap.pct1y : snap.pct5y;
  const band = bandOf(pct, meta.thresholds);
  const last = lastValid(series, 'IV_RV_gap');
  const vix = last ? (series.cols.VIX[last.index] as number) : NaN;
  const rv = last ? (series.cols.RV_21d_past[last.index] as number) : NaN;
  const reading = readPremium(band, vix, rv, snapshot.premium.VRP.worst, win);
  const sinceYear = series.dates[0].slice(0, 4);
  const lo = `IV_RV_gap_lo_${win}`, hi = `IV_RV_gap_hi_${win}`;

  const rows = useMemo(
    () => buildRows(series, ['IV_RV_gap', 'VRP', lo, hi], range, 'IV_RV_gap').map((r) => ({
      ...r, band: r[lo] != null && r[hi] != null ? [r[lo], r[hi]] : undefined,
    })),
    [series, range, lo, hi],
  );

  return (
    <>
      <header className="page-head"><h1>Premium</h1></header>
      <PageIntro page="premium" />

      <article className="card formula-card">
        <div className="chart-head">
          <h3>How the premium is computed <Info id="premium" /></h3>
          <Tex tex={String.raw`\text{Premium}_t = \text{VIX}_t - \text{RV}_{21,t}`} />
        </div>
        <div className="eq">
          <div className="eq-tile"><span className="eq-val">{fmt(vix, 1)}%</span><span className="eq-lab"><b>VIX</b>: what options charge, for the next 30 days (implied volatility)</span></div>
          <span className="eq-op">−</span>
          <div className="eq-tile"><span className="eq-val">{fmt(rv, 1)}%</span><span className="eq-lab"><b>RV 21d</b>: how much the S&P 500 actually moved over the last 21 trading days (realized volatility)</span></div>
          <span className="eq-op">=</span>
          <div className="eq-tile result"><span className="eq-val">{signed(snap.level, 1)} pts</span><span className="eq-lab"><b>Premium</b>: how much more the market charges than the index delivered</span></div>
        </div>
        <p className="muted small">A volatility point is one percentage point of annualised volatility (from 17% to 18% is +1 point).{' '}
          <a href="#/help/units">What is a volatility point? →</a> · <a href="#/help/realized">How realized volatility is computed →</a></p>
      </article>

      <article className="card verdict-card">
        <div className="verdict-main">
          {band && <Chip tone={band}>{bandWord('IV_RV_gap', band)}</Chip>}
          <span className="num">{signed(snap.level, 1)}</span><span className="muted"> pts today</span>
          {pct != null && <span className="muted"> · {ordinal(pct)} percentile ({WINDOW_LABEL[win]})</span>}
        </div>
        <p className="means">{reading.means}</p>
        {reading.points.length > 0 && (
          <details className="example" open>
            <summary>What it means in practice (illustrative)</summary>
            <Rich lines={reading.points.map((p) => `- ${p}`)} />
          </details>
        )}
        <p className="muted small">Average premium since {sinceYear}: {signed(stats.mean, 1)} pts, positive on {Math.round(stats.positiveShare * 100)}% of days.</p>
        {(band === 'low' || band === 'high') && <a className="rowlink" href="#/context/IV_RV_gap">See it ranked against its history →</a>}
      </article>

      <article className="card chart-card">
        <div className="chart-head">
          <h3>Premium over time</h3>
          <Segmented options={RANGES} value={range} onChange={setRange} label="Range" />
        </div>
        <div className="chart">
          <ResponsiveContainer width="100%" height={300}>
            <ComposedChart data={rows} margin={{ top: 8, right: 16, bottom: 0, left: 0 }}>
              <CartesianGrid stroke={COLORS.grid} vertical={false} />
              <XAxis dataKey="date" tickFormatter={tickDate(range)} tickLine={false} axisLine={false} fontSize={12} minTickGap={48} />
              <YAxis tickLine={false} axisLine={false} fontSize={12} width={36} />
              <Tooltip content={<RowTooltip lines={[
                { key: 'IV_RV_gap', name: 'Premium', color: COLORS.navy, digits: 1 },
                { key: 'VRP', name: 'Realized premium', color: COLORS.grey, digits: 1, format: (r) => (showRealized && r.VRP != null ? Number(r.VRP).toFixed(1) : null) },
                { key: 'band', name: 'Usual range', color: '#b8c6dc',
                  format: (r) => (r[lo] != null ? `${Number(r[lo]).toFixed(1)} to ${Number(r[hi]).toFixed(1)}` : null) },
              ]} />} />
              <ReferenceLine y={0} stroke={COLORS.grey} strokeDasharray="4 4" />
              <Area dataKey="band" stroke="none" fill={COLORS.navy} fillOpacity={0.1} isAnimationActive={false} />
              <Line dataKey="IV_RV_gap" stroke={COLORS.navy} strokeWidth={2} dot={false} isAnimationActive={false} />
              {showRealized && <Line dataKey="VRP" stroke={COLORS.grey} strokeWidth={1.6} strokeDasharray="5 4" dot={false} isAnimationActive={false} connectNulls={false} />}
            </ComposedChart>
          </ResponsiveContainer>
        </div>
        <div className="chart-foot">
          <span className="muted small"><i className="swatch band" /> Shaded: usual range over {WINDOW_PHRASE[win]} ({meta.thresholds.low}th to {meta.thresholds.high}th percentile)</span>
          <label className="check">
            <input type="checkbox" checked={showRealized} onChange={(e) => setShowRealized(e.target.checked)} />
            Also show the realized premium (VIX minus the following 21-day realized volatility)
          </label>
        </div>
      </article>

      <PageNav index={2} />
    </>
  );
}
