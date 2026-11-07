import type { ReactNode } from 'react';
import { Tex } from './Tex';

/** Inline markup: **bold** and $latex$. */
export function inline(text: string): ReactNode[] {
  return text.split(/(\*\*[^*]+\*\*|\$[^$]+\$)/g).map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**')) return <strong key={i}>{part.slice(2, -2)}</strong>;
    if (part.length > 2 && part.startsWith('$') && part.endsWith('$')) return <Tex key={i} tex={part.slice(1, -1)} />;
    return part;
  });
}

/**
 * Paragraphs, "- " bullet groups and "$$ ... $$" display formulas.
 * `vars` replaces {name} placeholders.
 */
export function Rich({ lines, vars = {} }: { lines: string[]; vars?: Record<string, string | number> }) {
  const fill = (s: string) => s.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m));
  const blocks: ReactNode[] = [];
  let bullets: string[] = [];
  const flush = () => {
    if (bullets.length) {
      blocks.push(<ul key={`ul${blocks.length}`}>{bullets.map((b, i) => <li key={i}>{inline(fill(b))}</li>)}</ul>);
      bullets = [];
    }
  };
  lines.forEach((line) => {
    if (line.startsWith('- ')) { bullets.push(line.slice(2)); return; }
    flush();
    if (line.startsWith('$$') && line.endsWith('$$')) blocks.push(<Tex key={`m${blocks.length}`} tex={line.slice(2, -2)} block />);
    else blocks.push(<p key={`p${blocks.length}`}>{inline(fill(line))}</p>);
  });
  flush();
  return <>{blocks}</>;
}
