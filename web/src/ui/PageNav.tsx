import { PAGES } from '../lib/pages';

/** Previous / next links at the bottom of a page. `index` is the page's position in PAGES. */
export function PageNav({ index, last }: { index: number; last?: { to: string; label: string; hint: string } }) {
  const prev = PAGES[index - 1];
  const next = PAGES[index + 1];
  return (
    <nav className="pagenav" aria-label="Page navigation">
      {prev ? (
        <a className="pn pn-prev" href={`#${prev.path}`}><span className="pn-dir">← Previous</span><span className="pn-label">{prev.label}</span><span className="pn-hint">{prev.question}</span></a>
      ) : <span />}
      {next ? (
        <a className="pn pn-next" href={`#${next.path}`}><span className="pn-dir">Next →</span><span className="pn-label">{next.label}</span><span className="pn-hint">{next.question}</span></a>
      ) : last ? (
        <a className="pn pn-next" href={`#${last.to}`}><span className="pn-dir">Next →</span><span className="pn-label">{last.label}</span><span className="pn-hint">{last.hint}</span></a>
      ) : null}
    </nav>
  );
}
