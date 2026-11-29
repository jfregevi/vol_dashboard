import { useState } from 'react';
import { CartesianGrid, ComposedChart, Line, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { COLORS } from '../config';
import { fullDate } from '../lib/format';
import type { SurfaceSnapshot } from '../types';
import { PageNav } from '../ui/PageNav';
import { Surface3D } from '../ui/Surface3D';

export function Surface({ surface }: { surface: SurfaceSnapshot }) {
  const [selectedIndex, setSelectedIndex] = useState(0);
  const smileChoices = surface.smiles
    .map((smile, index) => ({ smile, index }))
    .filter(({ smile }) => smile.dte != null);
  const selected = smileChoices.find(({ index }) => index === selectedIndex) ?? smileChoices[0];
  const smileRows = selected
    ? surface.moneynessGrid.map((moneyness, index) => ({
      moneyness,
      ivPct: selected.smile.smileIvPct[index],
    }))
    : [];
  const fittedRows = smileRows.filter(
    (row): row is { moneyness: number; ivPct: number } => row.ivPct != null,
  );
  const smileValues = fittedRows.map((row) => row.ivPct);
  const hasSmile = smileValues.length > 0;
  const minSmileIv = hasSmile ? Math.min(...smileValues) : 0;
  const maxSmileIv = hasSmile ? Math.max(...smileValues) : 1;
  const minMoneyness = fittedRows[0]?.moneyness ?? 0.85;
  const maxMoneyness = fittedRows[fittedRows.length - 1]?.moneyness ?? 1.15;
  const gradientOffset = (moneyness: number) => {
    if (maxMoneyness === minMoneyness) return 50;
    return Math.max(0, Math.min(100, ((moneyness - minMoneyness) / (maxMoneyness - minMoneyness)) * 100));
  };
  const atmGradientStart = gradientOffset(0.995);
  const atmGradientEnd = gradientOffset(1.005);
  const yPadding = Math.max(1, (maxSmileIv - minSmileIv) * 0.12);
  const yDomain: [number, number] = [
    Math.max(0, Math.floor(minSmileIv - yPadding)),
    Math.ceil(maxSmileIv + yPadding),
  ];

  return (
    <>
      <header className="page-head">
        <h1>Surface</h1>
        {surface.available && surface.snapshotDate && (
          <p className="datebar">
            {surface.symbol} · spot {surface.spot?.toFixed(2)} · snapshot {fullDate(surface.snapshotDate)}
          </p>
        )}
      </header>
      <div className="banner surface-note" role="note">
        Single-day snapshot only: no historical comparison or percentiles yet. Moneyness is K/S (strike ÷ spot): OTM puts below 0.99, a volume/spread-weighted blend of valid puts and calls from 0.99 to 1.01 that tapers to the OTM side at each edge, and OTM calls above 1.01.
        {surface.snapshotTimestamp && <> Captured {surface.snapshotTimestamp}.</>}
      </div>

      {!surface.available ? (
        <article className="card surface-empty" role="status">
          <h2>Surface data unavailable</h2>
          <p>{surface.message ?? 'No reliable options-chain quotes are available for this snapshot.'}</p>
          <p className="muted small">The other dashboard pages remain available. Try regenerating the data when Yahoo Finance is reachable.</p>
        </article>
      ) : (
        <>
          {surface.message && <div className="banner surface-note">{surface.message}</div>}
          <article className="card surface-panel">
            <div className="surface-heading">
              <div>
                <h2>{surface.symbol} implied-volatility surface</h2>
                <p className="muted small">Interactive WebGL surface · 61 K/S points · actual DTE and implied volatility.</p>
              </div>
            </div>
            <Surface3D surface={surface} onSelectTenor={setSelectedIndex} />
          </article>

          <article className="card surface-panel">
            <div className="surface-heading">
              <div>
                <h2>Smile{selected ? ` · ${selected.smile.label} (${selected.smile.dte} DTE)` : ''}</h2>
                {selected?.smile.expiration && <p className="muted small">Expiration {selected.smile.expiration}</p>}
              </div>
              <label className="surface-select">
                Smile tenor
                <select
                  aria-label="Smile tenor"
                  value={selected?.index ?? ''}
                  onChange={(event) => setSelectedIndex(Number(event.target.value))}
                  disabled={smileChoices.length === 0}
                >
                  {smileChoices.map(({ smile, index }) => (
                    <option key={smile.label} value={index}>{smile.label} · {smile.dte}d</option>
                  ))}
                </select>
              </label>
            </div>
            {hasSmile ? (
              <div className="chart surface-smile-chart">
                <ResponsiveContainer width="100%" height={360}>
                  <ComposedChart data={smileRows} margin={{ top: 8, right: 18, bottom: 28, left: 8 }}>
                    <CartesianGrid stroke={COLORS.grid} vertical={false} />
                    <XAxis
                      dataKey="moneyness"
                      type="number"
                      domain={[0.85, 1.15]}
                      ticks={[0.85, 0.9, 0.95, 1, 1.05, 1.1, 1.15]}
                      tickFormatter={(value: number) => Number(value).toFixed(2)}
                      label={{ value: 'Moneyness (K/S)', position: 'insideBottom', offset: -2 }}
                    />
                    <YAxis
                      domain={yDomain}
                      tickFormatter={(value: number) => `${value}%`}
                      label={{ value: 'Implied volatility', angle: -90, position: 'insideLeft' }}
                    />
                    <Tooltip
                      formatter={(value: number, name: string) => [`${Number(value).toFixed(1)}%`, name]}
                      labelFormatter={(value: number) => `K/S ${Number(value).toFixed(2)}`}
                    />
                    <defs>
                      <linearGradient id="smile-side-gradient" x1="0" y1="0" x2="1" y2="0">
                        <stop offset="0%" stopColor={COLORS.green} />
                        <stop offset={`${atmGradientStart}%`} stopColor={COLORS.green} />
                        <stop offset={`${atmGradientEnd}%`} stopColor={COLORS.red} />
                        <stop offset="100%" stopColor={COLORS.red} />
                      </linearGradient>
                    </defs>
                    <ReferenceLine x={1} stroke={COLORS.grey} strokeDasharray="4 4" />
                    <Line name="OTM smile" dataKey="ivPct" stroke="url(#smile-side-gradient)" strokeWidth={2.5} dot={false} activeDot={false} connectNulls={false} isAnimationActive={false} type="linear" />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <p className="surface-plot-empty">No reliable smile quotes are available for this tenor.</p>
            )}
            <p className="muted small">
              <span style={{ color: COLORS.green, fontWeight: 600 }}>Green: OTM puts (K/S &lt; 1.00)</span>
              {' · '}
              <span style={{ color: COLORS.red, fontWeight: 600 }}>Red: OTM calls (K/S &gt; 1.00)</span>
              {' · '}
              Using OTM options avoids noisy, illiquid deep-ITM Yahoo quotes while keeping one continuous smile.
            </p>
          </article>
        </>
      )}
      <PageNav index={5} last={{ to: '/help', label: 'Help', hint: 'Definitions and formulas for every indicator' }} />
    </>
  );
}
