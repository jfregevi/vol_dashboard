import type { RangeKey } from './data';

/** x-axis tick formatter: "12 Oct" for one month, "Oct 2026" otherwise (UTC to avoid day shifts). */
export const tickDate = (range: RangeKey) => (iso: string) => {
  const d = new Date(`${iso}T00:00:00Z`);
  return range === '1M'
    ? d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' })
    : d.toLocaleDateString('en-GB', { month: 'short', year: 'numeric', timeZone: 'UTC' });
};

export const longDate = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

/** 1440 -> "day", 60 -> "hour", 15 -> "15 min". */
export function refreshLabel(minutes: number): string {
  if (minutes % 1440 === 0) return minutes === 1440 ? 'day' : `${minutes / 1440} days`;
  if (minutes % 60 === 0) return minutes === 60 ? 'hour' : `${minutes / 60} hours`;
  return `${minutes} min`;
}

/** "Friday 30 October 2026". */
export const fullDate = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
