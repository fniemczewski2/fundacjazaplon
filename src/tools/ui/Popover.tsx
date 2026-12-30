import { useEffect, useId, useRef, type ReactNode } from 'react';
import { FaXmark } from 'react-icons/fa6';

export type Rect = { left: number; top: number; width: number; height: number };

const WIDTH = 360;

/**
 * Okienko edycji przy elemencie schematu. Na wąskim ekranie przyklejone do dołu okna.
 * `rect` jest liczony względem kontenera `bounds`.
 */
export default function Popover({
  rect,
  bounds,
  title,
  focus,
  onClose,
  children,
}: Readonly<{
  rect: Rect;
  bounds: number;
  title: string;
  /** Selektor pola, które ma dostać fokus po otwarciu. */
  focus?: string;
  onClose: (restoreFocus: boolean) => void;
  children: ReactNode;
}>) {
  const root = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  const titleId = useId();
  useEffect(() => {
    close.current = onClose;
  });

  useEffect(() => {
    const element = root.current;
    if (!element) return;
    const control = 'input, select, textarea, button';
    const target =
      (focus && element.querySelector<HTMLElement>(`${focus} :is(${control})`)) ||
      element.querySelector<HTMLElement>(`[data-body] :is(${control})`);
    element.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    target?.focus({ preventScroll: true });
    const onPointerDown = (e: PointerEvent) => {
      if (e.target instanceof Node && !element.contains(e.target)) close.current(false);
    };
    document.addEventListener('pointerdown', onPointerDown, true);
    return () => document.removeEventListener('pointerdown', onPointerDown, true);
  }, [focus]);

  return (
    // Klawisz Esc zamyka okno z każdego pola w środku.
    // oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions
    <div
      ref={root}
      role="dialog"
      aria-labelledby={titleId}
      className="tool-popover card animate-fade-in z-40 flex flex-col shadow-xl"
      style={
        {
          '--pop-left': `${Math.max(0, Math.min(rect.left, bounds - WIDTH))}px`,
          '--pop-top': `${rect.top + rect.height + 8}px`,
        } as React.CSSProperties
      }
      onKeyDown={(e) => {
        if (e.key !== 'Escape') return;
        e.stopPropagation();
        onClose(true);
      }}
    >
      <div className="flex items-center gap-2 border-b py-1 pr-1 pl-4">
        <h2 id={titleId} className="min-w-0 flex-1 truncate text-sm font-semibold">
          {title}
        </h2>
        <button
          type="button"
          className="btn btn-ghost min-w-11 px-3"
          aria-label="Zamknij"
          onClick={() => onClose(true)}
        >
          <FaXmark aria-hidden="true" />
        </button>
      </div>
      <div data-body="" className="min-h-0 overflow-y-auto p-4">
        {children}
      </div>
    </div>
  );
}
