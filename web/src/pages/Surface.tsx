import { useState } from 'react';
import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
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
  const smileValues = smileRows.flatMap((row) => row.ivPct == null ? [] : [row.ivPct]);
  const hasSmile = smileValues.length > 0;
  const minSmileIv = hasSmile ? Math.min(...smileValues) : 0;
  const maxSmileIv = hasSmile ? Math.max(...smileValues) : 1;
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
        Single-day snapshot only: no historical comparison or percentiles yet. Moneyness is K/S (strike ÷ spot): puts below 0.99, an average of valid puts and calls from 0.99 to 1.01, and calls above 1.01.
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
                <p className="muted small">Interactive WebGL surface · axes show K/S, actual DTE and implied volatility.</p>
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
                <ResponsiveContainer width="100%" height={340}>
                  <LineChart data={smileRows} margin={{ top: 8, right: 18, bottom: 8, left: 8 }}>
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
                      formatter={(value: number) => [`${Number(value).toFixed(1)}%`, 'OTM IV']}
                      labelFormatter={(value: number) => `K/S ${Number(value).toFixed(2)}`}
                    />
                    <ReferenceLine x={1} stroke={COLORS.grey} strokeDasharray="4 4" />
                    <Line name="OTM smile" dataKey="ivPct" stroke={COLORS.navy} dot={false} connectNulls={false} isAnimationActive={false} type="linear" />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <p className="surface-plot-empty">No reliable smile quotes are available for this tenor.</p>
            )}
            <p className="muted small">The OTM smile uses puts below 0.99, calls above 1.01, and averages both sides in the ATM band. Gaps are left blank rather than extrapolated.</p>
          </article>
        </>
      )}
      <PageNav index={5} last={{ to: '/help', label: 'Help', hint: 'Definitions and formulas for every indicator' }} />
    </>
  );
}
