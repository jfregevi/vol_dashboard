import { longDate } from '../lib/format';

export interface TooltipLine { key: string; name: string; digits?: number; color?: string; format?: (row: any) => string | null }

/** Recharts tooltip showing chosen fields of the hovered row. */
export function RowTooltip({ active, payload, lines }: { active?: boolean; payload?: any[]; lines: TooltipLine[] }) {
  if (!active || !payload?.length) return null;
  const row = payload[0].payload;
  return (
    <div className="tooltip">
      <div className="tt-date">{row.label ?? longDate(row.date)}</div>
      {lines.map((l) => {
        const text = l.format ? l.format(row) : row[l.key] == null ? null : Number(row[l.key]).toFixed(l.digits ?? 2);
        if (text == null) return null;
        return (
          <div className="tt-line" key={l.key}>
            <span><i style={{ background: l.color ?? '#1f3a5f' }} />{l.name}</span><b>{text}</b>
          </div>
        );
      })}
    </div>
  );
}
