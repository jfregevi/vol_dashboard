import { useEffect, useState } from 'react';
import { loadAll, loadMeta } from './lib/data';
import { ThresholdContext } from './lib/context';
import { longDate, refreshLabel } from './lib/format';
import { PAGES } from './lib/pages';
import { parseHash, type Route } from './lib/route';
import type { DashboardData, WindowKey } from './types';
import { Context } from './pages/Context';
import { Help } from './pages/Help';
import { KeyIndicators } from './pages/KeyIndicators';
import { Overview } from './pages/Overview';
import { Premium } from './pages/Premium';
import { Regime } from './pages/Regime';
import { Surface } from './pages/Surface';
import { Segmented } from './ui/Segmented';

const POLL_MS = 5 * 60 * 1000;   // check every 5 minutes whether new data was generated

function useRoute(): Route {
  const [route, setRoute] = useState<Route>(parseHash);
  useEffect(() => {
    const onChange = () => setRoute(parseHash());
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  return route;
}

/** Position of a route in the analysis sequence (-1 for Help). */
const PAGE_INDEX: Record<Route['page'], number> = { overview: 0, indicators: 1, regime: 2, premium: 3, context: 4, surface: 5, help: -1 };

export default function App() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [win, setWin] = useState<WindowKey>('1y');
  const route = useRoute();

  useEffect(() => {
    loadAll().then(setData).catch((e) => setError(e instanceof Error ? e.message : String(e)));
  }, []);

  // Auto-refresh: when the JSON files are regenerated (watch.py locally, the scheduled workflow online),
  // the open page picks up the new data by itself.
  useEffect(() => {
    if (!data) return;
    const id = window.setInterval(async () => {
      try {
        const meta = await loadMeta();
        if (meta.generatedUtc !== data.meta.generatedUtc) setData(await loadAll());
      } catch { /* keep showing the current data */ }
    }, POLL_MS);
    return () => window.clearInterval(id);
  }, [data]);

  // New page: back to the top (Context and Help manage their own scrolling).
  useEffect(() => {
    if (route.page !== 'help' && route.page !== 'context') window.scrollTo({ top: 0 });
  }, [route.page]);

  if (error) {
    return (
      <div className="state">
        <h1>Data not available</h1>
        <p>{error}</p>
        <p className="muted">Generate it with <code>python engine/export_json.py</code>, then reload.</p>
      </div>
    );
  }
  if (!data) return <div className="state"><p className="muted">Loading…</p></div>;

  const { meta } = data;
  const active = PAGE_INDEX[route.page];

  return (
    <ThresholdContext.Provider value={meta.thresholds}>
      <header className="topbar">
        <div className="brandbar">
          <div className="bar-inner">
            <a className="brand" href="#/">Volatility Dashboard</a>
            <span className="brand-sub hide-sm">S&amp;P 500 implied volatility monitor</span>
            <div className="brand-right">
              <span className="asof hide-sm">Data as of {longDate(meta.lastDate)}</span>
              <span className="winlabel hide-sm">Reference window</span>
              <Segmented options={['1y', '5y'] as const} value={win} onChange={setWin} label="Reference window" dark />
            </div>
          </div>
        </div>
        <nav className="tabs" aria-label="Pages">
          <div className="bar-inner">
            {PAGES.map((p, i) => (
              <a key={p.path} href={`#${p.path}`} className={`tab ${active === i ? 'on' : ''}`} aria-current={active === i ? 'page' : undefined}>
                <span className="tab-n">{i + 1}</span>{p.label}
              </a>
            ))}
            <a href="#/help" className={`tab tab-help ${route.page === 'help' ? 'on' : ''}`} aria-current={route.page === 'help' ? 'page' : undefined}>
              <span className="tab-n">?</span>Help
            </a>
          </div>
        </nav>
      </header>

      <main className="container">
        {meta.warnings.map((w) => <div className="banner" key={w}>{w}</div>)}
        {route.page === 'overview' && <Overview data={data} win={win} />}
        {route.page === 'indicators' && <KeyIndicators data={data} win={win} />}
        {route.page === 'regime' && <Regime data={data} win={win} />}
        {route.page === 'premium' && <Premium data={data} win={win} />}
        {route.page === 'context' && <Context data={data} win={win} focus={route.param} />}
        {route.page === 'surface' && <Surface surface={data.surface} />}
        {route.page === 'help' && <Help section={route.param} />}
      </main>

      <footer className="footer">
        Source: Cboe public indices · Data as of {longDate(meta.lastDate)} · Refreshed {meta.generatedUtc} (every {refreshLabel(meta.refreshMinutes)}) ·
        Educational tool, not investment advice.
      </footer>
    </ThresholdContext.Provider>
  );
}
