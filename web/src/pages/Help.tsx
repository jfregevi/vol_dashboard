import { useContext, useEffect } from 'react';
import { HELP } from '../content';
import { ThresholdContext } from '../lib/context';
import { Rich } from '../ui/Rich';

/** Definitions and formulas. `section` (from the URL, "#/help/skew") scrolls to one entry. */
export function Help({ section }: { section: string | null }) {
  const thr = useContext(ThresholdContext);
  useEffect(() => {
    const el = section ? document.getElementById(`help-${section}`) : null;
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    else window.scrollTo({ top: 0 });
  }, [section]);

  return (
    <div className="learn">
      <nav className="toc" aria-label="Help sections">
        {HELP.map((s) => (
          <a key={s.id} href={`#/help/${s.id}`} className={s.id === section ? 'on' : ''}>{s.title}</a>
        ))}
      </nav>
      <div className="learn-body">
        <h1>Help</h1>
        <p className="lede">Definitions and formulas for every indicator used in the dashboard.</p>
        {HELP.map((s) => (
          <section key={s.id} id={`help-${s.id}`} className="learn-section">
            <h2>{s.title}</h2>
            <Rich lines={s.body} vars={{ low: thr.low, high: thr.high }} />
          </section>
        ))}
      </div>
    </div>
  );
}
