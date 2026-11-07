/** Segmented control (e.g. 1M | 1Y | 5Y | Max). `dark` = variant for the dark top band. */
export function Segmented<T extends string>({ options, value, onChange, label, dark = false }: {
  options: readonly T[]; value: T; onChange: (v: T) => void; label: string; dark?: boolean;
}) {
  return (
    <div className={`seg ${dark ? 'seg-dark' : ''}`} role="group" aria-label={label}>
      {options.map((o) => (
        <button key={o} type="button" aria-pressed={o === value} className={o === value ? 'on' : ''} onClick={() => onChange(o)}>{o}</button>
      ))}
    </div>
  );
}
