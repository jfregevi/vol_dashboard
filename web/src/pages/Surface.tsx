import { useState } from 'react';
import { CartesianGrid, Legend, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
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
      callIvPct: selected.smile.callIvPct[index],
      putIvPct: selected.smile.putIvPct[index],
    }))
    : [];
  const hasSmile = smileRows.some((row) => row.callIvPct != null || row.putIvPct != null);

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
        Single-day snapshot only: no historical comparison or percentiles yet. Moneyness is K/S (strike ÷ spot): 1.00 = ATM; below 1.00 are lower strikes (typically OTM puts), above 1.00 are higher strikes (typically OTM calls).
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
                <p className="muted small">Interactive SVG mesh · axes show K/S, actual DTE and implied volatility.</p>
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
                      domain={['dataMin', 'dataMax']}
                      tickFormatter={(value: number) => Number(value).toFixed(2)}
                      label={{ value: 'Moneyness (K/S)', position: 'insideBottom', offset: -2 }}
                    />
                    <YAxis
                      tickFormatter={(value: number) => `${value}%`}
                      label={{ value: 'Implied volatility', angle: -90, position: 'insideLeft' }}
                    />
                    <Tooltip
                      formatter={(value: number, name: string) => [`${Number(value).toFixed(1)}%`, name === 'callIvPct' ? 'Call IV' : 'Put IV']}
                      labelFormatter={(value: number) => `K/S ${Number(value).toFixed(2)}`}
                    />
                    <Legend />
                    <ReferenceLine x={1} stroke={COLORS.grey} strokeDasharray="4 4" />
                    <Line name="Call IV" dataKey="callIvPct" stroke={COLORS.navy} dot={false} connectNulls={false} isAnimationActive={false} />
                    <Line name="Put IV" dataKey="putIvPct" stroke={COLORS.red} dot={false} connectNulls={false} isAnimationActive={false} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <p className="surface-plot-empty">No reliable smile quotes are available for this tenor.</p>
            )}
            <p className="muted small">Calls and puts are shown separately where reliable quotes exist; gaps are left blank rather than extrapolated.</p>
          </article>
        </>
      )}
      <PageNav index={5} last={{ to: '/help', label: 'Help', hint: 'Definitions and formulas for every indicator' }} />
    </>
  );
}
