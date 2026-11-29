import { useRef, useState } from 'react';
import type { SurfaceSnapshot, SurfaceTenor } from '../types';

const WIDTH = 960;
const HEIGHT = 500;

interface MeshRow {
  index: number;
  tenor: SurfaceTenor;
  values: (number | null)[];
}

interface HoveredCell {
  tenor: SurfaceTenor;
  moneyness: number;
  iv: number;
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

export function Surface3D({ surface, onSelectTenor }: {
  surface: SurfaceSnapshot;
  onSelectTenor: (index: number) => void;
}) {
  const [yaw, setYaw] = useState(-0.65);
  const [pitch, setPitch] = useState(0.55);
  const [zoom, setZoom] = useState(1);
  const [hovered, setHovered] = useState<HoveredCell | null>(null);
  const dragStart = useRef<{ x: number; y: number; yaw: number; pitch: number } | null>(null);

  const grid = surface.moneynessGrid;
  const rows: MeshRow[] = surface.tenors.flatMap((tenor, index) => {
    const values = surface.ivPct[index] ?? [];
    return tenor.dte != null && values.some((value) => value != null)
      ? [{ index, tenor, values }]
      : [];
  });
  const observed = rows.flatMap((row) => row.values.filter((value): value is number => value != null));
  const minIv = observed.length ? Math.floor(Math.min(...observed) / 5) * 5 : 0;
  const maxIv = observed.length ? Math.ceil(Math.max(...observed) / 5) * 5 || minIv + 5 : 5;
  const zMax = maxIv === minIv ? minIv + 5 : maxIv;
  const minDte = rows.length ? Math.min(...rows.map((row) => row.tenor.dte!)) : 0;
  const maxDte = rows.length ? Math.max(...rows.map((row) => row.tenor.dte!)) : 1;
  const dteRange = maxDte - minDte || 1;
  const xMin = grid[0] ?? 0.7;
  const xMax = grid[grid.length - 1] ?? 1.3;
  const xRange = xMax - xMin || 1;
  const cosYaw = Math.cos(yaw);
  const sinYaw = Math.sin(yaw);
  const cosPitch = Math.cos(pitch);
  const sinPitch = Math.sin(pitch);

  const project = (moneyness: number, dte: number, iv: number) => {
    const x = ((moneyness - (xMin + xMax) / 2) / xRange) * 360;
    const y = ((dte - (minDte + maxDte) / 2) / dteRange) * 230;
    const z = ((iv - minIv) / (zMax - minIv || 1)) * 190;
    const rotatedX = x * cosYaw - y * sinYaw;
    const rotatedY = x * sinYaw + y * cosYaw;
    return {
      x: WIDTH / 2 + rotatedX * zoom,
      y: 365 - (z * cosPitch - rotatedY * sinPitch) * zoom,
      depth: rotatedY * cosPitch + z * sinPitch,
    };
  };

  const cells: {
    points: string;
    depth: number;
    color: string;
    tenorIndex: number;
    hover: HoveredCell;
  }[] = [];
  for (let rowIndex = 0; rowIndex < rows.length - 1; rowIndex++) {
    const lower = rows[rowIndex];
    const upper = rows[rowIndex + 1];
    for (let column = 0; column < grid.length - 1; column++) {
      const ivs = [
        lower.values[column], lower.values[column + 1],
        upper.values[column + 1], upper.values[column],
      ];
      if (ivs.some((value) => value == null)) continue;
      const values = ivs as number[];
      const points = [
        project(grid[column], lower.tenor.dte!, values[0]),
        project(grid[column + 1], lower.tenor.dte!, values[1]),
        project(grid[column + 1], upper.tenor.dte!, values[2]),
        project(grid[column], upper.tenor.dte!, values[3]),
      ];
      const average = values.reduce((sum, value) => sum + value, 0) / values.length;
      const normalized = clamp((average - minIv) / (zMax - minIv || 1), 0, 1);
      const nearestRow = (
        (lower.tenor.dte! + upper.tenor.dte!) / 2 - lower.tenor.dte!
      ) <= (
        upper.tenor.dte! - (lower.tenor.dte! + upper.tenor.dte!) / 2
      ) ? lower : upper;
      cells.push({
        points: points.map((point) => `${point.x},${point.y}`).join(' '),
        depth: points.reduce((sum, point) => sum + point.depth, 0) / points.length,
        color: `hsl(${220 - normalized * 210} 67% 53%)`,
        tenorIndex: nearestRow.index,
        hover: {
          tenor: nearestRow.tenor,
          moneyness: (grid[column] + grid[column + 1]) / 2,
          iv: average,
        },
      });
    }
  }
  cells.sort((a, b) => a.depth - b.depth);

  if (rows.length < 2 || cells.length === 0) {
    return <p className="surface-plot-empty">Not enough reliable quotes across distinct expirations to draw a 3D surface. Available smiles remain selectable below.</p>;
  }

  const xAxisStart = project(xMin, minDte, minIv);
  const xAxisEnd = project(xMax, minDte, minIv);
  const yAxisEnd = project(xMin, maxDte, minIv);
  const zAxisEnd = project(xMin, minDte, zMax);
  const xTicks = grid.filter((_, index) => index % 5 === 0);
  const zTicks = [minIv, (minIv + zMax) / 2, zMax];

  return (
    <div className="surface-plot-wrap">
      <p className="surface-interaction">Drag to rotate · scroll to zoom · hover a cell for details · click a tenor to select its smile.</p>
      <svg
        className="surface-svg"
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        role="img"
        aria-label="Interactive 3D implied volatility surface. Drag to rotate and scroll to zoom."
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture(event.pointerId);
          dragStart.current = { x: event.clientX, y: event.clientY, yaw, pitch };
        }}
        onPointerMove={(event) => {
          if (!dragStart.current) return;
          setYaw(dragStart.current.yaw + (event.clientX - dragStart.current.x) * 0.008);
          setPitch(clamp(dragStart.current.pitch + (event.clientY - dragStart.current.y) * 0.006, 0.15, 1.25));
        }}
        onPointerUp={() => { dragStart.current = null; }}
        onPointerCancel={() => { dragStart.current = null; }}
        onPointerLeave={() => { dragStart.current = null; setHovered(null); }}
        onWheel={(event) => {
          event.preventDefault();
          setZoom((current) => clamp(current * (event.deltaY < 0 ? 1.1 : 0.9), 0.55, 1.8));
        }}
      >
        <g className="surface-mesh">
          {cells.map((cell, index) => (
            <polygon
              key={index}
              className="surface-cell"
              data-tenor-index={cell.tenorIndex}
              points={cell.points}
              fill={cell.color}
              onMouseEnter={() => setHovered(cell.hover)}
              onClick={() => onSelectTenor(cell.tenorIndex)}
            >
              <title>{`${cell.hover.tenor.label} · ${cell.hover.tenor.dte} DTE · K/S ${cell.hover.moneyness.toFixed(2)} · IV ${cell.hover.iv.toFixed(1)}%`}</title>
            </polygon>
          ))}
        </g>
        <g className="surface-axes">
          <line x1={xAxisStart.x} y1={xAxisStart.y} x2={xAxisEnd.x} y2={xAxisEnd.y} />
          <line x1={xAxisStart.x} y1={xAxisStart.y} x2={yAxisEnd.x} y2={yAxisEnd.y} />
          <line x1={xAxisStart.x} y1={xAxisStart.y} x2={zAxisEnd.x} y2={zAxisEnd.y} />
          {xTicks.map((tick) => {
            const point = project(tick, minDte, minIv);
            return <text key={tick} x={point.x} y={point.y + 18}>{tick.toFixed(2)}</text>;
          })}
          {rows.map((row) => {
            const point = project(xMin, row.tenor.dte!, minIv);
            return <text key={row.index} x={point.x - 12} y={point.y + 17}>{row.tenor.dte}d</text>;
          })}
          {zTicks.map((tick) => {
            const point = project(xMin, minDte, tick);
            return <text key={tick} x={point.x - 35} y={point.y + 4}>{tick.toFixed(0)}%</text>;
          })}
          <text className="surface-axis-title" x={xAxisEnd.x - 60} y={xAxisEnd.y + 42}>Moneyness (K/S)</text>
          <text className="surface-axis-title" x={yAxisEnd.x - 45} y={yAxisEnd.y + 42}>Tenor (DTE)</text>
          <text className="surface-axis-title" x={zAxisEnd.x - 40} y={zAxisEnd.y - 12}>IV (%)</text>
        </g>
      </svg>
      <p className="surface-hover" role="status">
        {hovered
          ? `${hovered.tenor.label} · ${hovered.tenor.dte} DTE · K/S ${hovered.moneyness.toFixed(2)} · IV ${hovered.iv.toFixed(1)}%`
          : 'Hover the surface to inspect tenor, DTE, moneyness and implied volatility.'}
      </p>
    </div>
  );
}
