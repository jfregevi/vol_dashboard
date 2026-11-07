import { useMemo, useState } from 'react';
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { COLORS } from '../config';
import { REGIME_READING } from '../content';
import { signStreak } from '../lib/data';
import { bandOf, fmt, ordinal, signed, WINDOW_LABEL } from '../lib/interpret';
import type { DashboardData, WindowKey } from '../types';
import { Chip } from '../ui/Chip';
import { Info } from '../ui/Info';
import { PageIntro } from '../ui/PageIntro';
import { PageNav } from '../ui/PageNav';
import { Rich } from '../ui/Rich';
import { RowTooltip } from '../ui/RowTooltip';

// Curve points, shortest maturity first.
const CURVE = [
  { key: 'VIX9D', label: 'VIX9D · 9d' },
  { key: 'VIX', label: 'VIX · 30d' },
  { key: 'VIX3M', label: 'VIX3M · 3m' },
  { key: 'VIX6M', label: 'VIX6M · 6m' },
];
const REQUIRED = CURVE.map((c) => c.key);

export function Regime({ data, win }: { data: DashboardData; win: WindowKey }) {
  const { series, snapshot, episodes, meta } = data;
  const [episode, setEpisode] = useState<string | null>(null);   // optional comparison, off by default

  const snap = snapshot.metrics.spread_3m_1m;
  const regime = snap.level > 0 ? 'contango' : 'backwardation';
  const pct = win === '1y' ? snap.pct1y : snap.pct5y;
  const band = bandOf(pct, meta.thresholds);
  const streak = signStreak(series, 'spread_3m_1m');

  // Latest day on which the four required points exist.
  const today = useMemo(() => {
    for (let i = series.dates.length - 1; i >= 0; i--) {
      if (REQUIRED.every((k) => series.cols[k][i] != null)) {
        return { date: series.dates[i], values: CURVE.map((c) => series.cols[c.key][i]) };
      }
    }
    return null;
  }, [series]);

  const selected = episodes.find((e) => e.date === episode) ?? null;
  const points = CURVE.map((c, i) => ({
    date: today?.date ?? '', label: c.label,
    today: today ? today.values[i] : null,
    episode: selected ? selected.curve[i] : null,
  }));

  const vix = today ? today.values[1] : null;
  const vix3m = today ? today.values[2] : null;

  return (
    <>
      <header className="page-head"><h1>Regime</h1></header>
      <PageIntro page="regime" />

      <div className="regime-top">
        <article className="card regime-card">
          <Chip tone={regime === 'contango' ? 'good' : 'bad'}>{regime === 'contango' ? 'Contango' : 'Backwardation'}</Chip>
          <div className="regime-value"><span className="num">{signed(snap.level)}</span><span className="muted"> VIX3M − VIX</span></div>
          <p className="muted">In {regime} for {streak} trading day{streak === 1 ? '' : 's'}
            {pct != null && <> · spread at the {ordinal(pct)} percentile ({WINDOW_LABEL[win]}){band === 'low' && ', flatter than usual'}</>}</p>
          <div className="reading">
            {vix != null && vix3m != null && (
              <p><b>Today</b>: the market prices {fmt(vix, 1)}% volatility for the next month and {fmt(vix3m, 1)}% for the next 3 months.</p>
            )}
            <Rich lines={REGIME_READING[regime]} />
          </div>
        </article>

        <article className="card chart-card">
          <div className="chart-head"><h3>Today's curve <Info id="term-structure" align="right" /></h3>
            {today && <span className="muted small">as of {today.date}</span>}</div>
          <div className="chart">
            <ResponsiveContainer width="100%" height={250}>
              <LineChart data={points} margin={{ top: 8, right: 16, bottom: 0, left: 0 }}>
                <CartesianGrid stroke={COLORS.grid} vertical={false} />
                <XAxis dataKey="label" tickLine={false} axisLine={false} fontSize={12} />
                <YAxis tickLine={false} axisLine={false} fontSize={12} width={36} domain={['auto', 'auto']} />
                <Tooltip content={<RowTooltip lines={[
                  { key: 'today', name: 'Latest', color: COLORS.navy, digits: 1 },
                  { key: 'episode', name: selected ? selected.date : 'Episode', color: COLORS.red, digits: 1 },
                ]} />} />
                <Line dataKey="today" stroke={COLORS.navy} strokeWidth={2.5} dot={{ r: 3.5 }} isAnimationActive={false} />
                {selected && <Line dataKey="episode" stroke={COLORS.red} strokeWidth={2} strokeDasharray="5 4" dot={{ r: 3 }} isAnimationActive={false} />}
              </LineChart>
            </ResponsiveContainer>
          </div>
          <p className="muted small">Implied volatility (%) by maturity, from 9 days to 6 months.</p>
          {episodes.length > 0 && (
            <div className="episodes">
              <span className="muted">Compare with a past inversion:</span>
              {episodes.map((e) => (
                <button key={e.date} type="button" className="pill" aria-pressed={episode === e.date}
                  onClick={() => setEpisode(episode === e.date ? null : e.date)}>
                  {e.date} <span className="muted">({signed(e.spread, 1)})</span>
                </button>
              ))}
            </div>
          )}
        </article>
      </div>

      <PageNav index={1} />
    </>
  );
}
