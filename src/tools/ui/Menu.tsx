import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { FaChevronDown } from 'react-icons/fa6';

export type MenuItem = {
  label: string;
  hint?: string;
  danger?: boolean;
  disabled?: boolean;
  onSelect: () => void;
};

/** Przycisk z rozwijaną listą poleceń. Zamyka się po wyborze, kliknięciu obok i klawiszem Esc. */
export default function Menu({
  label,
  icon,
  items,
}: Readonly<{ label: string; icon: ReactNode; items: MenuItem[] }>) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const id = useId();

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (e.target instanceof Node && !root.current?.contains(e.target)) setOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [open]);

  return (
    // Klawisz Esc i utrata fokusu dotyczą całego menu, nie pojedynczego przycisku.
    // Na telefonie lista wyrównuje się do paska, a nie do przycisku, żeby nie wyjść poza ekran.
    // oxlint-disable-next-line jsx-a11y/no-static-element-interactions
    <div
      ref={root}
      className="sm:relative"
      onBlur={(e) => {
        if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) setOpen(false);
      }}
      onKeyDown={(e) => {
        if (e.key !== 'Escape' || !open) return;
        e.stopPropagation();
        setOpen(false);
        button.current?.focus();
      }}
    >
      <button
        ref={button}
        type="button"
        className="btn btn-ghost px-3 text-sm sm:px-4"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((o) => !o)}
      >
        {icon}
        <span className="sr-only sm:not-sr-only">{label}</span>
        <FaChevronDown aria-hidden="true" className="text-xs" />
      </button>
      {open && (
        <ul id={id} className="card absolute top-full right-0 z-50 mt-2 w-64 p-2 shadow-lg">
          {items.map((item) => (
            <li key={item.label}>
              <button
                type="button"
                className={`flex min-h-11 w-full cursor-pointer flex-col justify-center rounded-xl px-3 py-2 text-left text-sm font-semibold hover:bg-surface-cool disabled:cursor-not-allowed disabled:opacity-60 ${item.danger ? 'text-danger' : ''}`}
                disabled={item.disabled}
                onClick={() => {
                  setOpen(false);
                  button.current?.focus();
                  item.onSelect();
                }}
              >
                {item.label}
                {item.hint && <span className="field-hint font-normal">{item.hint}</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
