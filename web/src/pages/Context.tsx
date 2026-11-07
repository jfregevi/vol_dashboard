import { useEffect, useRef } from 'react';
import { bandOf, bandWord, fmt, signed, WINDOW_LABEL } from '../lib/interpret';
import { longDate } from '../lib/format';
import type { InfoId } from '../content';
import type { DashboardData, MetricKey, WindowKey } from '../types';
import { Chip } from '../ui/Chip';
import { Info } from '../ui/Info';
import { PageIntro } from '../ui/PageIntro';
import { PageNav } from '../ui/PageNav';

const ROWS: { key: MetricKey; label: string; digits: number; info: InfoId }[] = [
  { key: 'VIX', label: 'VIX', digits: 2, info: 'vix' },
  { key: 'spread_3m_1m', label: 'Spread VIX3M − VIX', digits: 2, info: 'term-structure' },
  { key: 'SKEW', label: 'SKEW', digits: 1, info: 'skew' },
  { key: 'VVIX', label: 'VVIX', digits: 1, info: 'vvix' },
  { key: 'IV_RV_gap', label: 'Premium: VIX − realized vol (21d)', digits: 1, info: 'premium' },
  { key: 'VRP', label: 'Realized premium: VIX − following realized vol', digits: 1, info: 'premium' },
];

/** Horizontal 0-100 bar with the verdict thresholds marked. */
function PctBar({ value, low, high }: { value: number | null; low: number; high: number }) {
  if (value == null) return <span className="muted">–</span>;
  return (
    <div className="pctbar" title={`${value.toFixed(0)}th percentile`}>
      <span className="zone" style={{ left: `${low}%`, width: `${high - low}%` }} />
      <span className="dot" style={{ left: `${value}%` }} />
      <span className="pctnum">{value.toFixed(0)}</span>
    </div>
  );
}

/** `focus` (from the URL, "#/context/SKEW") highlights one row and scrolls to it. */
export function Context({ data, win, focus }: { data: DashboardData; win: WindowKey; focus: string | null }) {
  const { snapshot, meta } = data;
  const { low, high } = meta.thresholds;
  const focusRow = useRef<HTMLTableRowElement>(null);
  useEffect(() => {
    if (focusRow.current) focusRow.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
    else window.scrollTo({ top: 0 });
  }, [focus]);

  return (
    <>
      <header className="page-head"><h1>Context</h1></header>
      <PageIntro page="context" />
      <article className="card table-card">
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Metric</th><th className="r">Level</th><th>Percentile 1Y</th><th>Percentile 5Y</th>
                <th className="r">z 1Y</th><th className="r">z 5Y</th>
                <th>Reading <Info id="conventions" align="right" /></th>
              </tr>
            </thead>
            <tbody>
              {ROWS.map((r) => {
                const s = snapshot.metrics[r.key];
                const pct = win === '1y' ? s.pct1y : s.pct5y;
                const band = bandOf(pct, meta.thresholds);
                const isFocus = focus === r.key;
                return (
                  <tr key={r.key} className={isFocus ? 'focus' : ''} ref={isFocus ? focusRow : undefined}>
                    <td>{r.label} <Info id={r.info} />{s.asOf !== meta.lastDate && <div className="muted small">as of {longDate(s.asOf)}</div>}</td>
                    <td className="r num">{r.key === 'spread_3m_1m' ? signed(s.level, r.digits) : fmt(s.level, r.digits)}</td>
                    <td><PctBar value={s.pct1y} low={low} high={high} /></td>
                    <td><PctBar value={s.pct5y} low={low} high={high} /></td>
                    <td className="r num">{signed(s.z1y)}</td>
                    <td className="r num">{signed(s.z5y)}</td>
                    <td>{band ? <Chip tone={band}>{bandWord(r.key, band)}</Chip> : '–'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="muted small">The bar shows the percentile; the shaded zone is the usual range ({low}th to {high}th). Reading uses the {WINDOW_LABEL[win]} window (switch it in the top bar).</p>
      </article>
      <PageNav index={3} last={{ to: '/help', label: 'Help', hint: 'Definitions and formulas for every indicator' }} />
    </>
  );
}
