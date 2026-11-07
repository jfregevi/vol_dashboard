import { useContext, useEffect, useRef, useState } from 'react';
import { POPOVER, type InfoId } from '../content';
import { ThresholdContext } from '../lib/context';

/** Small "?" button opening a popover with a short explanation and a link to the Help page. */
export function Info({ id, align = 'left' }: { id: InfoId; align?: 'left' | 'right' }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLSpanElement>(null);
  const thr = useContext(ThresholdContext);

  // Close on outside click or Escape.
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey); };
  }, [open]);

  const text = POPOVER[id].replace('{low}', String(thr.low)).replace('{high}', String(thr.high));
  return (
    <span className="info" ref={ref}>
      <button type="button" className="info-btn" aria-label="What does this mean?" aria-expanded={open} onClick={() => setOpen((o) => !o)}>?</button>
      <span className={`popover ${align} ${open ? 'open' : ''}`} role="dialog">
        <span className="popover-text">{text}</span>
        <a href={`#/help/${id}`} onClick={() => setOpen(false)}>Learn more in Help →</a>
      </span>
    </span>
  );
}
