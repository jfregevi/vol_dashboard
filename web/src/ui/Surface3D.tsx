import { useEffect, useMemo, useRef, useState } from 'react';
import type { Config, Data, Layout } from 'plotly.js-dist-min';
import type { SurfaceSnapshot, SurfaceTenor } from '../types';

interface SurfaceRow {
  index: number;
  tenor: SurfaceTenor;
  values: (number | null)[];
}

const MIN_MONEYNESS = 0.85;
const MAX_MONEYNESS = 1.10;

export function Surface3D({ surface, onSelectTenor }: {
  surface: SurfaceSnapshot;
  onSelectTenor: (index: number) => void;
}) {
  const plotRef = useRef<HTMLDivElement>(null);
  const hoveredTenorIndex = useRef<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const surfaceColumns = useMemo(
    () => surface.moneynessGrid.flatMap((moneyness, index) => (
      moneyness >= MIN_MONEYNESS && moneyness <= MAX_MONEYNESS ? [{ moneyness, index }] : []
    )),
    [surface.moneynessGrid],
  );
  const rows = useMemo(() => surface.tenors.flatMap((tenor, tenorIndex): SurfaceRow[] => {
    const values = surfaceColumns.map(({ index }) => surface.ivPct[tenorIndex]?.[index] ?? null);
    let lastObservedIndex = -1;
    values.forEach((value, index) => {
      if (value != null) lastObservedIndex = index;
    });
    if (lastObservedIndex >= 0) {
      const edgeValue = values[lastObservedIndex];
      for (let index = lastObservedIndex + 1; index < values.length; index += 1) {
        values[index] = edgeValue;
      }
    }
    return tenor.dte != null && values.some((value) => value != null)
      ? [{ index: tenorIndex, tenor, values }]
      : [];
  }), [surface, surfaceColumns]);
  const observed = useMemo(
    () => rows.flatMap((row) => surfaceColumns
      .map(({ index }) => surface.ivPct[row.index]?.[index] ?? null)
      .filter((value): value is number => value != null)),
    [rows, surface, surfaceColumns],
  );
  const sortedObserved = useMemo(() => [...observed].sort((a, b) => a - b), [observed]);
  const minDte = rows.length ? Math.min(...rows.map((row) => row.tenor.dte!)) : 0;
  const maxDte = rows.length ? Math.max(...rows.map((row) => row.tenor.dte!)) : 1;
  const zMin = observed.length ? Math.floor(Math.min(...observed) / 5) * 5 : 0;
  const zMax = observed.length ? Math.ceil(Math.max(...observed) / 5) * 5 : 5;
  const colorRange = useMemo<[number, number]>(() => {
    if (!sortedObserved.length) return [zMin, zMax];
    const low = sortedObserved[Math.floor((sortedObserved.length - 1) * 0.05)];
    const high = sortedObserved[Math.ceil((sortedObserved.length - 1) * 0.95)];
    const lower = Math.floor(low / 5) * 5;
    const upper = Math.ceil(high / 5) * 5;
    return lower === upper ? [lower - 5, upper + 5] : [lower, upper];
  }, [sortedObserved, zMax, zMin]);
  const zRange = useMemo<[number, number]>(
    () => zMin === zMax ? [Math.max(0, zMin - 5), zMax + 5] : [zMin, zMax],
    [zMax, zMin],
  );
  const yTickRows = useMemo(() => rows.filter((_, index) => [
    0,
    Math.round((rows.length - 1) * 0.5),
    Math.round((rows.length - 1) * 0.75),
    rows.length - 2,
    rows.length - 1,
  ].includes(index)), [rows]);

  const data = useMemo<Data[]>(() => [{
    type: 'surface',
    x: surfaceColumns.map(({ moneyness }) => moneyness),
    y: rows.map((row) => row.tenor.dte!),
    z: rows.map((row) => row.values),
    cmin: colorRange[0],
    cmax: colorRange[1],
    colorscale: [[0, '#1d4ed8'], [0.25, '#38bdf8'], [0.5, '#34d399'], [0.75, '#facc15'], [1, '#e45d5d']],
    contours: {
      x: { show: false },
      y: { show: false },
      z: { show: false },
    },
    connectgaps: false,
    hovertemplate: 'Tenor %{y:.0f} DTE<br>K/S %{x:.2f}<br>IV %{z:.1f}%<extra></extra>',
    showscale: false,
  }], [colorRange, rows, surfaceColumns]);
  const layout = useMemo<Partial<Layout>>(() => ({
    autosize: true,
    margin: { l: 52, r: 32, t: 16, b: 48 },
    paper_bgcolor: 'rgba(0,0,0,0)',
    plot_bgcolor: 'rgba(0,0,0,0)',
    showlegend: false,
    scene: {
      aspectmode: 'manual',
      aspectratio: { x: 1.6, y: 1.45, z: 0.8 },
      camera: { eye: { x: 0, y: -2.0, z: 1.1 } },
      xaxis: {
        title: { text: 'Moneyness (K/S)', standoff: 20 },
        range: [MIN_MONEYNESS, MAX_MONEYNESS],
        autorange: false,
        tickvals: [0.85, 0.9, 0.95, 1, 1.05, 1.1],
        tickformat: '.2f',
        showbackground: true,
        backgroundcolor: '#f8fafc',
        gridcolor: '#d9e1eb',
        zerolinecolor: '#94a3b8',
      },
      yaxis: {
        title: { text: 'Tenor (DTE)', standoff: 18 },
        range: [minDte, maxDte],
        tickvals: yTickRows.map((row) => row.tenor.dte!),
        ticktext: yTickRows.map((row) => `${row.tenor.dte}d`),
        showbackground: true,
        backgroundcolor: '#f8fafc',
        gridcolor: '#d9e1eb',
      },
      zaxis: {
        title: { text: 'IV (%)', standoff: 18 },
        range: zRange,
        tickformat: '.0f',
        showbackground: true,
        backgroundcolor: '#f8fafc',
        gridcolor: '#d9e1eb',
      },
    },
  }), [maxDte, minDte, rows, yTickRows, zRange]);
  const config = useMemo<Partial<Config>>(() => ({
    responsive: true,
    displaylogo: false,
    scrollZoom: true,
    modeBarButtonsToRemove: ['sendChartToCloud'],
  }), []);

  useEffect(() => {
    const element = plotRef.current;
    if (!element || rows.length < 2) {
      setLoading(false);
      return;
    }

    let cancelled = false;
    let plotly: typeof import('plotly.js-gl3d-dist-min').default | undefined;
    setLoading(true);
    setError(null);

    const render = async () => {
      try {
        const module = await import('plotly.js-gl3d-dist-min');
        plotly = module.default;
        if (cancelled) return;

        const chart = await plotly.newPlot(element, data, layout, config);
        chart.on('plotly_hover', (event) => {
          const dte = Number(event.points[0]?.y);
          if (!Number.isFinite(dte)) {
            hoveredTenorIndex.current = null;
            return;
          }
          const nearest = rows.reduce((best, row) => (
            Math.abs(row.tenor.dte! - dte) < Math.abs(best.tenor.dte! - dte) ? row : best
          ));
          hoveredTenorIndex.current = nearest.index;
        });
        chart.on('plotly_unhover', () => { hoveredTenorIndex.current = null; });
        if (!cancelled) setLoading(false);
        else plotly.purge(element);
      } catch (renderError) {
        if (!cancelled) {
          setError(renderError instanceof Error ? renderError.message : String(renderError));
          setLoading(false);
        }
      }
    };

    void render();
    return () => {
      cancelled = true;
      if (plotly) plotly.purge(element);
    };
  }, [config, data, layout, onSelectTenor, rows]);

  if (rows.length < 2) {
    return <p className="surface-plot-empty" role="status">Not enough reliable quotes across distinct expirations to draw a 3D surface. The available smile remains below.</p>;
  }

  return (
    <div className="surface-plot-wrap">
      <p className="surface-interaction">Drag to rotate · scroll to zoom · hover for tenor, K/S and IV · click the surface to select a smile tenor.</p>
      <div
        ref={plotRef}
        className="surface-plotly"
        role="img"
        aria-label="Interactive Plotly 3D implied volatility surface"
        onClick={() => {
          if (hoveredTenorIndex.current != null) onSelectTenor(hoveredTenorIndex.current);
        }}
      />
      {loading && <p className="surface-plot-empty" role="status">Loading interactive WebGL surface…</p>}
      {error && <p className="surface-plot-empty" role="alert">The 3D surface could not be rendered: {error}. The 2D smile remains available.</p>}
    </div>
  );
}
