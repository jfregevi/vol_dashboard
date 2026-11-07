import { useMemo } from 'react';
import { Area, AreaChart, CartesianGrid, ComposedChart, Line, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { COLORS } from '../config';
import type { RangeKey, Row } from '../lib/data';
import { tickDate } from '../lib/format';
import { RowTooltip } from './RowTooltip';

interface Props {
  rows: Row[];
  metric: string;              // column plotted
  name: string;                // label in the tooltip
  range: RangeKey;
  lo?: string; hi?: string;    // columns of the usual-range band (optional)
  signSplit?: boolean;         // spread: one curve, green above 0 and red below
  digits?: number;
  height?: number;
}

/** One metric over time: a line with its usual range shaded, or (signSplit) a green/red area around zero. */
export function MetricChart({ rows, metric, name, range, lo, hi, signSplit = false, digits = 2, height = 230 }: Props) {
  const data = useMemo(
    () => rows.map((r) => ({ ...r, band: lo && hi && r[lo] != null && r[hi] != null ? [r[lo], r[hi]] : undefined })),
    [rows, lo, hi],
  );

  // Position of zero between the highest (0) and lowest (1) value, to colour the curve by sign.
  const values = rows.map((r) => r[metric] as number).filter((v) => v != null);
  const max = values.length ? Math.max(...values) : 0;
  const min = values.length ? Math.min(...values) : 0;
  const zeroAt = max <= 0 ? 0 : min >= 0 ? 1 : max / (max - min);
  const gid = `g-${metric}`;

  const axes = (
    <>
      <CartesianGrid stroke={COLORS.grid} vertical={false} />
      <XAxis dataKey="date" tickFormatter={tickDate(range)} tickLine={false} axisLine={false} fontSize={12} minTickGap={48} />
      <YAxis tickLine={false} axisLine={false} fontSize={12} width={38} domain={['auto', 'auto']} />
      <Tooltip content={<RowTooltip lines={[
        { key: metric, name, color: COLORS.navy, digits },
        ...(lo && hi ? [{ key: 'band', name: 'Usual range', color: '#b8c6dc',
          format: (r: Row) => (r[lo] != null ? `${Number(r[lo]).toFixed(digits)} to ${Number(r[hi]).toFixed(digits)}` : null) }] : []),
      ]} />} />
    </>
  );

  return (
    <ResponsiveContainer width="100%" height={height}>
      {signSplit ? (
        <AreaChart data={data} margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
          <defs>
            <linearGradient id={`${gid}-s`} x1="0" y1="0" x2="0" y2="1">
              <stop offset={zeroAt} stopColor={COLORS.green} /><stop offset={zeroAt} stopColor={COLORS.red} />
            </linearGradient>
            <linearGradient id={`${gid}-f`} x1="0" y1="0" x2="0" y2="1">
              <stop offset={zeroAt} stopColor={COLORS.green} stopOpacity={0.22} /><stop offset={zeroAt} stopColor={COLORS.red} stopOpacity={0.28} />
            </linearGradient>
          </defs>
          {axes}
          <ReferenceLine y={0} stroke={COLORS.grey} />
          <Area dataKey={metric} baseValue={0} stroke={`url(#${gid}-s)`} fill={`url(#${gid}-f)`} strokeWidth={1.5} dot={false} isAnimationActive={false} />
        </AreaChart>
      ) : (
        <ComposedChart data={data} margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
          {axes}
          <Area dataKey="band" stroke="none" fill={COLORS.navy} fillOpacity={0.1} isAnimationActive={false} />
          <Line dataKey={metric} stroke={COLORS.navy} strokeWidth={2} dot={false} isAnimationActive={false} />
        </ComposedChart>
      )}
    </ResponsiveContainer>
  );
}
