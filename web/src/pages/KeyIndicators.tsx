import { useMemo, useState } from 'react';
import { CARD_INFO, type CardKey, type InfoId } from '../content';
import { buildRows, type RangeKey } from '../lib/data';
import { fullDate } from '../lib/format';
import { bandOf, bandWord, fmt, ordinal, signed, WINDOW_LABEL } from '../lib/interpret';
import type { DashboardData, WindowKey } from '../types';
import { Chip } from '../ui/Chip';
import { Info } from '../ui/Info';
import { MetricChart } from '../ui/MetricChart';
import { PageIntro } from '../ui/PageIntro';
import { PageNav } from '../ui/PageNav';
import { Segmented } from '../ui/Segmented';

const RANGES: readonly RangeKey[] = ['1M', '1Y', '5Y', 'Max'];

interface CardDef { key: CardKey; title: string; digits: number; info: InfoId }
const CARDS: CardDef[] = [
  { key: 'VIX', title: 'VIX · 30-day implied volatility', digits: 2, info: 'vix' },
  { key: 'spread_3m_1m', title: 'Spread VIX3M − VIX', digits: 2, info: 'term-structure' },
  { key: 'SKEW', title: 'SKEW index', digits: 1, info: 'skew' },
  { key: 'VVIX', title: 'VVIX · volatility of the VIX', digits: 1, info: 'vvix' },
];

export function KeyIndicators({ data, win }: { data: DashboardData; win: WindowKey }) {
  const { meta } = data;
  const [range, setRange] = useState<RangeKey>('1Y');
  return (
    <>
      <header className="page-head">
        <h1>Key indicators</h1>
        <p className="datebar">Data as of <b>{fullDate(meta.lastDate)}</b> · refreshed {meta.generatedUtc}</p>
      </header>
      <PageIntro page="indicators" />
      <div className="range-bar">
        <span className="muted">History shown</span>
        <Segmented options={RANGES} value={range} onChange={setRange} label="History shown" />
        <span className="muted small"><i className="swatch band" /> Shaded: usual range over the reference window ({meta.thresholds.low}th to {meta.thresholds.high}th percentile)</span>
      </div>
      <div className="rows">
        {CARDS.map((c) => <Row key={c.key} def={c} data={data} win={win} range={range} />)}
      </div>
      <PageNav index={1} />
    </>
  );
}

function Row({ def, data, win, range }: { def: CardDef; data: DashboardData; win: WindowKey; range: RangeKey }) {
  const { series, snapshot, meta } = data;
  const snap = snapshot.metrics[def.key];
  const info = CARD_INFO[def.key];
  const isSpread = def.key === 'spread_3m_1m';
  const pct = win === '1y' ? snap.pct1y : snap.pct5y;
  const band = bandOf(pct, meta.thresholds);
  const lo = `${def.key}_lo_${win}`, hi = `${def.key}_hi_${win}`;
  const rows = useMemo(() => buildRows(series, [def.key, lo, hi], range, def.key), [series, def.key, lo, hi, range]);

  return (
    <article className="card krow">
      <div className="krow-info">
        <div className="kpi-head">
          <span className="kpi-title">{def.title}</span>
          <Info id={def.info} />
        </div>
        <div className="kpi-value">
          <span className="num">{isSpread ? signed(snap.level, def.digits) : fmt(snap.level, def.digits)}</span>
          <span className="delta">{signed(snap.change, def.digits)} vs previous day</span>
        </div>
        <div className="kpi-verdict">
          {isSpread
            ? <Chip tone={snap.level > 0 ? 'good' : 'bad'}>{snap.level > 0 ? 'Contango' : 'Backwardation'}</Chip>
            : band && <Chip tone={band}>{bandWord(def.key, band)}</Chip>}
          {pct != null && <span className="muted">{ordinal(pct)} percentile · {WINDOW_LABEL[win]}</span>}
        </div>
        <p className="what">{info.what}</p>
        <p className="why"><b>Why it is here.</b> {info.why}</p>
        <a className="rowlink" href={`#${info.link.to}`}>{info.link.label} →</a>
      </div>
      <div className="krow-chart">
        <MetricChart rows={rows} metric={def.key} name={def.title} range={range}
          lo={isSpread ? undefined : lo} hi={isSpread ? undefined : hi} signSplit={isSpread} digits={def.digits} height={250} />
      </div>
    </article>
  );
}
