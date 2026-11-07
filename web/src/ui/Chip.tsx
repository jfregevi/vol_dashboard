import type { ReactNode } from 'react';

export type ChipTone = 'low' | 'normal' | 'high' | 'good' | 'bad';

export function Chip({ tone, children }: { tone: ChipTone; children: ReactNode }) {
  return <span className={`chip chip-${tone}`}>{children}</span>;
}
