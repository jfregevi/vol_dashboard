import { bandOf, bandWord, fmt, ordinal, signed, WINDOW_LABEL } from '../lib/interpret';
import type { DashboardData, MetricKey, WindowKey } from '../types';
import { Chip } from '../ui/Chip';
import { PageNav } from '../ui/PageNav';
import { fullDate } from '../lib/format';

const SIGNALS: { key: MetricKey; label: string; href: string }[] = [
  { key: 'VIX', label: 'VIX', href: '/context/VIX' },
  { key: 'spread_3m_1m', label: 'Curve spread', href: '/context/spread_3m_1m' },
  { key: 'SKEW', label: 'SKEW', href: '/context/SKEW' },
  { key: 'VVIX', label: 'VVIX', href: '/context/VVIX' },
  { key: 'IV_RV_gap', label: 'Premium', href: '/context/IV_RV_gap' },
  { key: 'VRP', label: 'VRP', href: '/context/VRP' },
];

function percentile(snap: DashboardData['snapshot']['metrics'][MetricKey], win: WindowKey) {
  return win === '1y' ? snap.pct1y : snap.pct5y;
}

export function Overview({ data, win }: { data: DashboardData; win: WindowKey }) {
  const { snapshot, meta } = data;
  const vix = snapshot.metrics.VIX;
  const spread = snapshot.metrics.spread_3m_1m;
  const skew = snapshot.metrics.SKEW;
  const vvix = snapshot.metrics.VVIX;
  const premium = snapshot.metrics.IV_RV_gap;
  const vrp = snapshot.metrics.VRP;
  const vixBand = bandOf(percentile(vix, win), meta.thresholds);
  const spreadBand = bandOf(percentile(spread, win), meta.thresholds);
  const skewBand = bandOf(percentile(skew, win), meta.thresholds);
  const vvixBand = bandOf(percentile(vvix, win), meta.thresholds);
  const premiumBand = bandOf(percentile(premium, win), meta.thresholds);
  const vrpBand = bandOf(percentile(vrp, win), meta.thresholds);

  return (
    <>
      <header className="page-head">
        <h1>Overview</h1>
        <p className="datebar">Market snapshot · <b>{fullDate(meta.lastDate)}</b></p>
      </header>
      <p className="overview-lede">A snapshot of volatility levels, term structure, risk premium and the recent spot/vol relationship. Readings use the selected {WINDOW_LABEL[win]} reference window.</p>

      <section className="overview-grid" aria-label="Market snapshot">
        <article className="card overview-card">
          <span className="overview-label">VIX · 30-day implied volatility</span>
          <strong className="overview-value">{fmt(vix.level)}%</strong>
          <p>{percentile(vix, win) == null ? 'Historical percentile unavailable' : `${ordinal(percentile(vix, win)!)} percentile · ${WINDOW_LABEL[win]}`}</p>
          {vixBand && <Chip tone={vixBand}>{bandWord('VIX', vixBand)}</Chip>}
          <a href="#/indicators">Key indicators →</a>
        </article>

        <article className="card overview-card">
          <span className="overview-label">Term structure · VIX3M − VIX</span>
          <strong className="overview-value">{signed(spread.level)} pts</strong>
          <p>{spread.level > 0 ? 'Longer-dated volatility is higher' : 'Near-term volatility is higher'} · {percentile(spread, win) == null ? 'percentile unavailable' : `${ordinal(percentile(spread, win)!)} percentile`}</p>
          <Chip tone={spread.level > 0 ? 'good' : 'bad'}>{spread.level > 0 ? 'Contango' : 'Backwardation'}</Chip>
          {spreadBand && <span className="overview-secondary">Context signal: {bandWord('spread_3m_1m', spreadBand)}</span>}
          <a href="#/regime">Regime details →</a>
        </article>

        <article className="card overview-card">
          <span className="overview-label">SKEW · downside protection</span>
          <strong className="overview-value">{fmt(skew.level, 1)}</strong>
          <p>{percentile(skew, win) == null ? 'Historical percentile unavailable' : `${ordinal(percentile(skew, win)!)} percentile · ${WINDOW_LABEL[win]}`}</p>
          {skewBand && <Chip tone={skewBand}>{bandWord('SKEW', skewBand)}</Chip>}
          <a href="#/context/SKEW">Context →</a>
        </article>

        <article className="card overview-card">
          <span className="overview-label">VVIX · volatility of volatility</span>
          <strong className="overview-value">{fmt(vvix.level, 1)}</strong>
          <p>{percentile(vvix, win) == null ? 'Historical percentile unavailable' : `${ordinal(percentile(vvix, win)!)} percentile · ${WINDOW_LABEL[win]}`}</p>
          {vvixBand && <Chip tone={vvixBand}>{bandWord('VVIX', vvixBand)}</Chip>}
          <a href="#/context/VVIX">Context →</a>
        </article>

        <article className="card overview-card">
          <span className="overview-label">Premium · VIX − past 21d realized vol</span>
          <strong className="overview-value">{signed(premium.level, 1)} pts</strong>
          <p>{percentile(premium, win) == null ? 'Historical percentile unavailable' : `${ordinal(percentile(premium, win)!)} percentile · ${WINDOW_LABEL[win]}`}</p>
          {premiumBand && <Chip tone={premiumBand}>{bandWord('IV_RV_gap', premiumBand)}</Chip>}
          <a href="#/premium">Premium analysis →</a>
        </article>

        <article className="card overview-card">
          <span className="overview-label">VRP · VIX − following 21d realized vol</span>
          <strong className="overview-value">{signed(vrp.level, 1)} pts</strong>
          <p>{percentile(vrp, win) == null ? 'Historical percentile unavailable' : `${ordinal(percentile(vrp, win)!)} percentile · ${WINDOW_LABEL[win]}`}</p>
          {vrpBand && <Chip tone={vrpBand}>{bandWord('VRP', vrpBand)}</Chip>}
          <span className="overview-secondary">Observed {fullDate(vrp.asOf)} · realized premium is lagged</span>
          <a href="#/context/VRP">Context →</a>
        </article>
      </section>

      <section className="card overview-bottom">
        <div>
          <h2>Signal summary</h2>
          <div className="overview-signals">
            {SIGNALS.map(({ key, label, href }) => {
              const signal = bandOf(percentile(snapshot.metrics[key], win), meta.thresholds);
              return (
                <a className="overview-signal" href={`#${href}`} key={key}>
                  <span>{label}</span>
                  {signal ? <Chip tone={signal}>{bandWord(key, signal)}</Chip> : <span className="muted">–</span>}
                </a>
              );
            })}
          </div>
        </div>
        <div className="overview-correlation">
          <h2>Recent spot / vol correlation</h2>
          <p className="overview-corr-values">
            <span><b>20d</b> {fmt(snapshot.correlations.spotVol20d.value, 2)}</span>
            <span><b>60d</b> {fmt(snapshot.correlations.spotVol60d.value, 2)}</span>
          </p>
          <p className="muted small">Rolling correlation of SPX daily log returns with VIX daily percentage changes. Latest observations: {snapshot.correlations.spotVol20d.asOf ? fullDate(snapshot.correlations.spotVol20d.asOf) : '–'} (20d), {snapshot.correlations.spotVol60d.asOf ? fullDate(snapshot.correlations.spotVol60d.asOf) : '–'} (60d).</p>
        </div>
      </section>
      <PageNav index={0} />
    </>
  );
}
