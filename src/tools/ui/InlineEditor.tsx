import { useLayoutEffect, useRef, useState } from 'react';
import { MAX_TEXT } from '../schema';
import type { Rect } from './Popover';

/** Pole tekstowe nałożone na element schematu. Zapisuje po wyjściu z pola. */
export default function InlineEditor({
  rect,
  fontSize,
  label,
  value,
  multiline,
  onCommit,
  onCancel,
  onNext,
  onMore,
}: Readonly<{
  rect: Rect;
  fontSize: number;
  label: string;
  value: string;
  multiline: boolean;
  /** `restoreFocus`: zapis klawiaturą, fokus wraca na schemat. */
  onCommit: (value: string, restoreFocus: boolean) => void;
  onCancel: () => void;
  onNext: (value: string, step: 1 | -1) => void;
  /** Otwiera wszystkie pola pozycji. */
  onMore?: (value: string) => void;
}>) {
  const [draft, setDraft] = useState(value);
  const area = useRef<HTMLTextAreaElement>(null);
  const done = useRef(false);

  useLayoutEffect(() => {
    const element = area.current;
    if (!element) return;
    element.focus({ preventScroll: true });
    element.setSelectionRange(element.value.length, element.value.length);
    element.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, []);

  useLayoutEffect(() => {
    const element = area.current;
    if (!element) return;
    element.style.height = 'auto';
    element.style.height = `${element.scrollHeight + 2}px`;
  }, [draft]);

  const finish = (action: () => void) => {
    if (done.current) return;
    done.current = true;
    action();
  };

  return (
    <div
      className="absolute z-20"
      style={{ left: rect.left, top: rect.top, width: rect.width }}
      onBlur={(e) => {
        if (e.currentTarget.contains(e.relatedTarget)) return;
        finish(() => onCommit(draft, false));
      }}
    >
      <textarea
        ref={area}
        aria-label={label}
        rows={1}
        maxLength={MAX_TEXT}
        className="block w-full resize-none overflow-hidden rounded-lg border-2 border-brand bg-white px-1.5 py-1 text-[#2a2a2a] shadow-lg outline-none"
        style={{ fontSize, lineHeight: 1.4, minHeight: rect.height }}
        value={draft}
        onChange={(e) =>
          setDraft(multiline ? e.target.value : e.target.value.replace(/\s*\n\s*/g, ' '))
        }
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.nativeEvent.isComposing) return;
          if (e.key === 'Escape') {
            e.preventDefault();
            finish(onCancel);
          } else if (e.key === 'Enter' && (!multiline || e.ctrlKey || e.metaKey)) {
            e.preventDefault();
            finish(() => onCommit(draft, true));
          } else if (e.key === 'Tab') {
            e.preventDefault();
            finish(() => onNext(draft, e.shiftKey ? -1 : 1));
          }
        }}
      />
      <div className="card mt-1 flex w-max max-w-72 items-center gap-2 px-2 py-1 shadow-lg">
        <span className="field-hint">
          {multiline ? 'Enter: nowa linia, Ctrl+Enter: zapisz' : 'Enter: zapisz, Tab: następne'}
        </span>
        {onMore && (
          <button
            type="button"
            className="link-quiet min-h-8 cursor-pointer text-xs font-semibold"
            onClick={() => finish(() => onMore(draft))}
          >
            Więcej pól
          </button>
        )}
      </div>
    </div>
  );
}
