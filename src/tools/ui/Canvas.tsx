import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import {
  FaArrowDown,
  FaArrowUp,
  FaCopy,
  FaGripVertical,
  FaPlus,
  FaTrashCan,
} from 'react-icons/fa6';
import { EditMode } from '../draw';
import {
  addRow,
  canAdd,
  dropRow,
  duplicateRow,
  guessColumn,
  isInlineText,
  parentKey,
  parseGroup,
  removeRow,
  resolve,
  setValue,
  shiftRow,
  valueOf,
  visibleFields,
  type Drop,
  type Target,
} from '../edit';
import { plain } from '../marks';
import { SLICES } from '../slices';
import type { Drawing, Field, Option, Row, SliceData, Store, Tool, Value } from '../types';
import { cells, fmt, num, rows, slice, str } from '../values';
import { ColumnInput, FieldInput, rowTitle } from './Editor';
import { hitAt, relative, rowBox, stopsIn, type Hit } from './hit';
import InlineEditor from './InlineEditor';
import Popover, { type Rect } from './Popover';

type Change = { name: string; data: SliceData };

type Panel =
  | { kind: 'text'; path: string; rect: Rect; fontSize: number }
  | { kind: 'row'; path: string; rect: Rect; column?: string }
  | { kind: 'fields'; paths: string[]; rect: Rect }
  | { kind: 'cell'; path: string; key: string; rect: Rect };

type Active = { row: string; rect: Rect; corner: boolean };
type NodeDrag = { id: string; fromX: number; fromY: number; x: number; y: number; on: boolean };
type RowDrag = { row: string; fromX: number; fromY: number; on: boolean };

/** Ruch wskaźnika (px), od którego zaczyna się przeciąganie zamiast kliknięcia. */
const DRAG_START = 5;
const HANDLE = 32;

const optionLabel = (options: Option[], value: string) =>
  options.find((o) => o.value === value)?.label ?? '';

/** Krótki opis wartości ustawienia, którego nie widać na schemacie. */
function summary(field: Field, value: Value | undefined): string {
  if (field.type === 'select') return optionLabel(field.options, str(value));
  if (field.type === 'number') return fmt(num(value));
  const text = str(value).replace(/\s+/g, ' ').trim();
  return text.length > 40 ? `${text.slice(0, 40)}…` : text;
}

function Choices({
  label,
  options,
  value,
  onPick,
}: Readonly<{
  label: string;
  options: Option[];
  value: string;
  onPick: (value: string) => void;
}>) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-2">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          className={`btn px-4 text-sm ${o.value === value ? 'btn-primary' : 'btn-ghost border'}`}
          aria-pressed={o.value === value}
          onClick={() => onPick(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export default function Canvas({
  tool,
  store,
  drawing,
  zoom,
  onScale,
  onChange,
  children,
}: Readonly<{
  tool: Tool;
  store: Store;
  /** Rysunek z danych ze znacznikami pól (`markStore`). */
  drawing: Drawing;
  /** `null`: dopasowanie do szerokości z zachowaniem czytelności. */
  zoom: number | null;
  onScale: (scale: number) => void;
  onChange: (change: Change, tag?: string) => void;
  children?: ReactNode;
}>) {
  const outer = useRef<HTMLDivElement>(null);
  const region = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const svg = useRef<SVGSVGElement>(null);
  const [width, setWidth] = useState(0);
  const [panel, setPanel] = useState<Panel | null>(null);
  const [active, setActive] = useState<Active | null>(null);
  const [drop, setDrop] = useState<{ rect: Rect; line?: 'top' | 'bottom' } | null>(null);
  const [seen, setSeen] = useState('');
  const pending = useRef<{ row: string; path?: string; rect?: Rect } | { path: string } | null>(
    null,
  );
  const nodeDrag = useRef<NodeDrag | null>(null);
  const rowDrag = useRef<RowDrag | null>(null);
  const skipClick = useRef(false);

  // Poniżej 72% rozmiaru tekst przestaje być czytelny: wtedy schemat się przewija.
  const fit = width ? Math.min(1, width / drawing.width) : 1;
  const scale = zoom ?? Math.max(fit, 0.72);
  useEffect(() => onScale(scale), [scale, onScale]);

  useLayoutEffect(() => {
    const element = region.current;
    if (!element) return;
    const measure = () => setWidth(element.clientWidth);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const apply = (change: Change | null, tag?: string) => {
    if (change) onChange(change, tag);
  };

  const inContent = (box: DOMRect) =>
    relative(box, content.current?.getBoundingClientRect() ?? new DOMRect());
  const inOuter = (box: DOMRect) =>
    relative(box, outer.current?.getBoundingClientRect() ?? new DOMRect());

  const keysOf = (path: string) => tool.groups?.[path.split('.').slice(0, 2).join('.')] ?? [];
  const isSorted = (path: string) =>
    tool.sorted?.includes(path.split('.').slice(0, 2).join('.')) ?? false;

  const openText = (path: string, element: SVGGraphicsElement) => {
    const cell = element.closest('[data-cell]');
    const all = [
      ...(svg.current?.querySelectorAll<SVGGraphicsElement>(`[data-edit~="${path}"]`) ?? []),
    ].filter(
      (el) =>
        el.closest('[data-card], [data-cell]') === element.closest('[data-card], [data-cell]'),
    );
    const boxes = (all.length ? all : [element]).map((el) => el.getBoundingClientRect());
    const card = element.closest('[data-card]')?.getBoundingClientRect();
    const frame = cell?.getBoundingClientRect();
    const top = frame?.top ?? Math.min(...boxes.map((b) => b.top)) - 5;
    const bottom = frame?.bottom ?? Math.max(...boxes.map((b) => b.bottom)) + 5;
    let left = frame?.left ?? (card ? card.left + 6 : Math.min(...boxes.map((b) => b.left)) - 8);
    let wide =
      frame?.width ?? (card ? card.width - 12 : Math.max(...boxes.map((b) => b.width)) + 24);
    // Wąskie teksty dostają szersze pole, wyśrodkowane na elemencie.
    if (wide < 200) {
      left -= frame ? 0 : (200 - wide) / 2;
      wide = 200;
    }
    const rect = inContent(new DOMRect(left, top, wide, bottom - top));
    const limit = content.current?.clientWidth ?? rect.left + rect.width;
    rect.left = Math.max(2, Math.min(rect.left, limit - rect.width - 2));
    const size = Number(element.getAttribute('font-size') ?? 13) * scale;
    const touch = globalThis.matchMedia('(pointer: coarse)').matches;
    setPanel({ kind: 'text', path, rect, fontSize: Math.max(size, touch ? 16 : 13) });
  };

  const openHit = (hit: Hit) => {
    const rect = inOuter(hit.element.getBoundingClientRect());
    const [first = ''] = hit.paths;
    const single = hit.paths.length === 1 ? resolve(store, first) : undefined;
    if (single && isInlineText(single)) {
      openText(first, hit.element);
      return;
    }
    if (hit.field) {
      const target = resolve(store, hit.field);
      if (target?.row)
        setPanel({
          kind: 'row',
          path: hit.field.split('.').slice(0, 3).join('.'),
          rect,
          column: hit.field.split('.')[3],
        });
      else if (target) setPanel({ kind: 'fields', paths: [hit.field], rect });
      return;
    }
    if (hit.row) {
      const target = resolve(store, hit.row);
      if (!target || target.field.type !== 'rows') return;
      const matrix = target.field.columns.find((c) => c.type === 'cells');
      const [name, key, id = ''] = (hit.column ?? '').split('.');
      if (matrix?.type === 'cells' && name === target.slice && key === matrix.from) {
        setPanel({ kind: 'cell', path: `${hit.row}.${matrix.key}`, key: id, rect });
        return;
      }
      const text = plain(hit.element.textContent ?? '');
      setPanel({
        kind: 'row',
        path: hit.row,
        rect,
        column: first.split('.')[3] ?? guessColumn(target, hit.head, text),
      });
      return;
    }
    if (hit.paths.length) setPanel({ kind: 'fields', paths: hit.paths, rect });
  };

  const activate = (hit: Hit) => {
    const table = hit.element.closest('[data-cell]') !== null;
    if (hit.row) setActive({ row: hit.row, rect: inContent(rowBox(hit)), corner: !table });
    openHit(hit);
  };

  /** Dodaje wiersz i od razu otwiera jego pierwsze pole. */
  const add = (list: string, preset: Record<string, string> = {}, after?: string, rect?: Rect) => {
    if (!canAdd(store, list)) return;
    const [name = '', key = ''] = list.split('.');
    const field = SLICES[name]?.fields.find((f) => f.key === key);
    if (field?.type !== 'rows') return;
    const values = { ...preset };
    const parent = parentKey(list);
    for (const c of field.columns) {
      // Wiersz bez wskazanego celu nie byłby widoczny na schemacie.
      if (c.type === 'ref' && c.key !== parent && values[c.key] === undefined)
        values[c.key] =
          str(rows(slice(store, name)[key]).at(-1)?.[c.key]) ||
          str(rows(slice(store, c.slice)[c.field])[0]?.id);
    }
    const change = addRow(store, list, values, after);
    const column = field.columns.find(
      (c) => (c.type === 'text' || c.type === 'textarea') && !c.raw,
    );
    pending.current = {
      row: change.row,
      path: column && `${change.row}.${column.key}`,
      rect,
    };
    apply(change);
  };

  // Po przerysowaniu: opis elementów dla klawiatury i czytnika, lista widocznych pól, kolejna edycja.
  useLayoutEffect(() => {
    const element = svg.current;
    if (!element) return;
    const stops = stopsIn(element);
    const current = stops.find((s) => s === document.activeElement) ?? stops[0];
    for (const stop of stops) {
      const text = plain(stop.textContent ?? '').trim();
      const head = stop.getAttribute('data-head');
      stop.setAttribute('role', 'button');
      stop.setAttribute('tabindex', stop === current ? '0' : '-1');
      stop.setAttribute(
        'aria-label',
        stop.hasAttribute('data-add')
          ? 'Dodaj w tej grupie'
          : `${head ? `${head}: ` : ''}${text || 'puste'}, edytuj`,
      );
    }
    const paths = new Set<string>();
    for (const el of element.querySelectorAll('[data-edit], [data-field], [data-row]'))
      for (const name of ['data-edit', 'data-field', 'data-row'])
        for (const path of (el.getAttribute(name) ?? '').split(' ')) if (path) paths.add(path);
    for (const path of [...paths]) paths.add(path.split('.').slice(0, 3).join('.'));
    setSeen([...paths].sort().join(' '));

    const next = pending.current;
    if (!next) return;
    pending.current = null;
    const found =
      next.path && element.querySelector<SVGGraphicsElement>(`[data-edit~="${next.path}"]`);
    if (next.path && found) {
      const hit = hitAt(found);
      if (hit) activate(hit);
    } else if ('row' in next) {
      setPanel({
        kind: 'row',
        path: next.row,
        rect: next.rect ?? { left: 0, top: 0, width: 0, height: 0 },
      });
    }
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [drawing]);

  const focusPath = (path: string) =>
    requestAnimationFrame(() => {
      const element = svg.current?.querySelector(`[data-edit~="${path}"]`);
      const stop = element?.closest<SVGElement>('[data-cell]') ?? (element as SVGElement | null);
      if (!stop) return;
      for (const s of svg.current?.querySelectorAll('[tabindex="0"]') ?? [])
        s.setAttribute('tabindex', '-1');
      stop.setAttribute('tabindex', '0');
      stop.focus({ preventScroll: true });
    });

  const commitText = (path: string, value: string) => {
    const target = resolve(store, path);
    if (target && str(valueOf(store, target)) !== value) {
      apply(setValue(store, path, value));
      return true;
    }
    return false;
  };

  const textPaths = () => {
    const out = new Set<string>();
    for (const el of svg.current?.querySelectorAll('[data-edit]') ?? []) {
      const [path = '', ...more] = (el.getAttribute('data-edit') ?? '').split(' ');
      const target = more.length ? undefined : resolve(store, path);
      if (target && isInlineText(target)) out.add(path);
    }
    return [...out];
  };

  const point = (x: number, y: number) => {
    const matrix = svg.current?.getScreenCTM();
    return matrix ? new DOMPoint(x, y).matrixTransform(matrix.inverse()) : null;
  };

  /** Miejsce upuszczenia pod wskaźnikiem dla wiersza `row`. */
  const dropAt = (row: string, x: number, y: number): { drop: Drop; box: DOMRect } | null => {
    const under = document.elementFromPoint(x, y);
    if (!under || !svg.current?.contains(under)) return null;
    const list = row.split('.').slice(0, 2).join('.');
    const hit = hitAt(under);
    if (hit?.row?.startsWith(`${list}.`)) {
      const box = rowBox(hit);
      return {
        drop: { kind: 'row', path: hit.row, after: y > box.top + box.height / 2 },
        box,
      };
    }
    const parent = parentKey(list);
    if (parent && hit && !hit.row)
      return {
        drop: { kind: 'group', values: { [parent]: '' } },
        box: rowBox(hit),
      };
    const zone = under.closest('[data-group]');
    const group = parseGroup(zone?.getAttribute('data-group') ?? '');
    if (zone && group.list === list)
      return { drop: { kind: 'group', values: group.values }, box: zone.getBoundingClientRect() };
    return null;
  };

  const moveTo = (stops: SVGElement[], index: number) => {
    const next = stops[Math.max(0, Math.min(stops.length - 1, index))];
    if (!next) return;
    for (const s of stops) s.setAttribute('tabindex', s === next ? '0' : '-1');
    next.focus();
  };

  const seenSet = new Set(seen.split(' '));
  const settings = visibleFields(tool.slices[0] ?? '', slice(store, tool.slices[0] ?? '')).filter(
    (f) => f.type !== 'rows' && !seenSet.has(`${tool.slices[0]}.${f.key}`),
  );
  const lists = tool.slices.flatMap((name, index) =>
    (SLICES[name]?.fields ?? []).flatMap((field) =>
      field.type === 'rows'
        ? [
            {
              path: `${name}.${field.key}`,
              field,
              shared: index > 0 ? SLICES[name]?.title : undefined,
              hidden: rows(slice(store, name)[field.key]).filter(
                (r) => !seenSet.has(`${name}.${field.key}.${r.id}`),
              ),
            },
          ]
        : [],
    ),
  );
  const rectOf = (element: Element) => inOuter(element.getBoundingClientRect());

  const closePanel = (restore: boolean) => {
    const path = panel?.kind === 'row' || panel?.kind === 'cell' ? panel.path : undefined;
    setPanel(null);
    if (!restore || !path) return;
    const row = path.split('.').slice(0, 3).join('.');
    const stop = svg.current?.querySelector<SVGElement>(`[data-row="${row}"][tabindex]`);
    stop?.focus({ preventScroll: true });
  };

  const renderPanel = () => {
    if (!panel || panel.kind === 'text') return null;
    const bounds = width;
    if (panel.kind === 'fields') {
      const targets = panel.paths
        .map((path) => resolve(store, path))
        .filter((t): t is Target => !!t);
      const [only] = targets;
      if (!only) return null;
      if (targets.length === 1 && only.field.type === 'select' && only.field.options.length <= 6) {
        const { options } = only.field;
        return (
          <Popover rect={panel.rect} bounds={bounds} title={only.field.label} onClose={closePanel}>
            <Choices
              label={only.field.label}
              options={options}
              value={str(valueOf(store, only))}
              onPick={(value) => {
                apply(setValue(store, only.path, value));
                closePanel(true);
              }}
            />
          </Popover>
        );
      }
      return (
        <Popover
          rect={panel.rect}
          bounds={bounds}
          title={targets.length === 1 ? 'Ustawienie' : 'Pola'}
          onClose={closePanel}
        >
          <div className="space-y-4">
            {targets.map((t) => {
              const { row, column } = t;
              const onEdit = (value: Value) => apply(setValue(store, t.path, value), t.path);
              return row && column ? (
                <ColumnInput
                  key={t.path}
                  column={column}
                  row={row}
                  data={slice(store, t.slice)}
                  store={store}
                  onChange={onEdit}
                />
              ) : (
                <FieldInput
                  key={t.path}
                  field={t.field}
                  data={slice(store, t.slice)}
                  store={store}
                  onChange={onEdit}
                />
              );
            })}
          </div>
        </Popover>
      );
    }
    const target = resolve(store, panel.path);
    if (!target?.row || target.field.type !== 'rows') return null;
    const { row, field } = target;
    const data = slice(store, target.slice);
    if (panel.kind === 'cell') {
      const { column } = target;
      if (column?.type !== 'cells') return null;
      const marks = cells(row[column.key]);
      const head = rows(data[column.from]).find((r) => r.id === panel.key);
      const label = `${rowTitle(row, field.columns)}: ${str(head?.name)}`;
      return (
        <Popover rect={panel.rect} bounds={bounds} title={label} onClose={closePanel}>
          <Choices
            label={label}
            options={column.options}
            value={marks[panel.key] ?? column.options[0]?.value ?? ''}
            onPick={(value) => {
              apply(setValue(store, panel.path, { ...marks, [panel.key]: value }));
              closePanel(true);
            }}
          />
        </Popover>
      );
    }
    return (
      <Popover
        key={panel.path}
        rect={panel.rect}
        bounds={bounds}
        title={rowTitle(row, field.columns)}
        focus={panel.column && `[data-key="${panel.column}"]`}
        onClose={closePanel}
      >
        <RowPanel
          target={target}
          row={row}
          store={store}
          full={canAdd(store, panel.path)}
          movable={!isSorted(panel.path)}
          itemLabel={field.itemLabel}
          nested={parentKey(panel.path) !== undefined}
          canShift={(step) => shiftRow(store, panel.path, step, keysOf(panel.path)) !== null}
          onEdit={(key, value) =>
            apply(setValue(store, `${panel.path}.${key}`, value), `${panel.path}.${key}`)
          }
          onShift={(step) => {
            setActive(null);
            apply(shiftRow(store, panel.path, step, keysOf(panel.path)));
          }}
          onAdd={() => {
            const parent = parentKey(panel.path);
            const list = panel.path.split('.').slice(0, 2).join('.');
            const keys = keysOf(panel.path);
            const preset = Object.fromEntries(keys.map((k) => [k, str(row[k])]));
            setPanel(null);
            setActive(null);
            add(list, parent ? { ...preset, [parent]: row.id } : preset, row.id, panel.rect);
          }}
          onDuplicate={() => {
            const change = duplicateRow(store, panel.path);
            pending.current = { row: change.row, rect: panel.rect };
            setActive(null);
            apply(change);
          }}
          onRemove={() => {
            setPanel(null);
            setActive(null);
            apply(removeRow(store, panel.path));
          }}
        />
      </Popover>
    );
  };

  const inline = panel?.kind === 'text' ? resolve(store, panel.path) : undefined;
  const definition = inline?.row ? inline.column : inline?.field;

  return (
    <div ref={outer} className="relative">
      {settings.length > 0 && (
        <div
          className="mb-3 flex flex-wrap items-center gap-2"
          role="group"
          aria-label="Ustawienia"
        >
          {settings.map((field) => {
            const path = `${tool.slices[0]}.${field.key}`;
            const value = summary(field, slice(store, tool.slices[0] ?? '')[field.key]);
            return (
              <button
                key={path}
                type="button"
                className="btn btn-ghost max-w-full border px-4 text-sm font-medium"
                onClick={(e) =>
                  setPanel({ kind: 'fields', paths: [path], rect: rectOf(e.currentTarget) })
                }
              >
                <span className="truncate">
                  <span className="muted">{field.label}:</span> {value || 'uzupełnij'}
                </span>
              </button>
            );
          })}
        </div>
      )}
      {children}
      {/* Fokus na przewijanym obszarze umożliwia przewijanie klawiaturą (WCAG 2.1.1). */}
      <div
        ref={region}
        className="tool-canvas max-h-[78vh] overflow-auto rounded-2xl border bg-[#faf6f3]"
        // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex
        tabIndex={0}
        role="region"
        aria-label="Edytowalny schemat. Strzałki przechodzą między elementami, Enter otwiera edycję."
        onScroll={() => panel && panel.kind !== 'text' && setPanel(null)}
      >
        <div
          ref={content}
          className="relative mx-auto"
          style={{ width: drawing.width * scale }}
          onPointerLeave={() => !rowDrag.current && !panel && setActive(null)}
          onPointerMove={(e) => {
            if (e.pointerType === 'touch' || rowDrag.current || nodeDrag.current?.on || panel)
              return;
            if (!(e.target instanceof SVGElement) || !svg.current?.contains(e.target)) return;
            const hit = hitAt(e.target);
            if (!hit?.row) return;
            if (active?.row === hit.row) return;
            setActive({
              row: hit.row,
              rect: inContent(rowBox(hit)),
              corner: hit.element.closest('[data-cell]') === null,
            });
          }}
        >
          <EditMode value={true}>
            {/* Zdarzenia obsługuje cały rysunek; elementy mają rolę przycisku i kolejność fokusu. */}
            {/* oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions */}
            <svg
              ref={svg}
              role="group"
              aria-label={tool.name}
              viewBox={`0 0 ${drawing.width} ${drawing.height}`}
              className="block h-auto"
              style={{ width: drawing.width * scale, maxWidth: 'none' }}
              onClick={(e) => {
                if (skipClick.current) {
                  skipClick.current = false;
                  return;
                }
                if (!(e.target instanceof Element)) return;
                const plus = e.target.closest('[data-add]');
                if (plus) {
                  const { list, values } = parseGroup(plus.getAttribute('data-add') ?? '');
                  add(list, values, undefined, rectOf(plus));
                  return;
                }
                const hit = hitAt(e.target);
                if (hit) activate(hit);
              }}
              onKeyDown={(e) => {
                const element = svg.current;
                if (!element || !(e.target instanceof SVGElement)) return;
                const stops = stopsIn(element);
                const index = stops.indexOf(e.target);
                if (index < 0) return;
                const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
                if (step) {
                  e.preventDefault();
                  moveTo(stops, index + step);
                } else if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  (e.target.querySelector('[data-edit], rect') ?? e.target).dispatchEvent(
                    new MouseEvent('click', { bubbles: true }),
                  );
                }
              }}
              onPointerDown={(e) => {
                skipClick.current = false;
                if (!tool.drag || e.button !== 0 || !(e.target instanceof Element)) return;
                const node = e.target.closest<SVGGElement>('[data-drag]');
                const from = point(e.clientX, e.clientY);
                if (!node?.dataset.drag || !from) return;
                nodeDrag.current = {
                  id: node.dataset.drag,
                  fromX: from.x,
                  fromY: from.y,
                  x: Number(node.dataset.x),
                  y: Number(node.dataset.y),
                  on: false,
                };
              }}
              onPointerMove={(e) => {
                const d = nodeDrag.current;
                const to = d && point(e.clientX, e.clientY);
                if (!d || !to || !tool.drag) return;
                if (!d.on) {
                  if (Math.hypot(to.x - d.fromX, to.y - d.fromY) < DRAG_START) return;
                  d.on = true;
                  setActive(null);
                  e.currentTarget.setPointerCapture(e.pointerId);
                }
                const { slice: name, field } = tool.drag;
                const x = Math.max(1, Math.round(d.x + to.x - d.fromX));
                const y = Math.max(1, Math.round(d.y + to.y - d.fromY));
                const data = slice(store, name);
                apply(
                  {
                    name,
                    data: {
                      ...data,
                      [field]: rows(data[field]).map((r) => (r.id === d.id ? { ...r, x, y } : r)),
                    },
                  },
                  `drag.${d.id}`,
                );
              }}
              onPointerUp={() => {
                skipClick.current = nodeDrag.current?.on ?? false;
                nodeDrag.current = null;
              }}
              onPointerCancel={() => (nodeDrag.current = null)}
            >
              {drawing.content}
            </svg>
          </EditMode>

          {active && !(panel?.kind === 'text') && (
            <button
              type="button"
              className="tool-handle"
              style={{
                left: active.corner
                  ? active.rect.left + active.rect.width - HANDLE - 2
                  : Math.max(0, active.rect.left - HANDLE),
                top: active.corner
                  ? active.rect.top + 2
                  : active.rect.top + (active.rect.height - HANDLE) / 2,
              }}
              title={
                isSorted(active.row) ? 'Pola i polecenia' : 'Przeciągnij albo kliknij po polecenia'
              }
              aria-label="Pola i polecenia pozycji"
              onPointerDown={(e) => {
                if (e.button !== 0) return;
                skipClick.current = false;
                e.currentTarget.setPointerCapture(e.pointerId);
                rowDrag.current = {
                  row: active.row,
                  fromX: e.clientX,
                  fromY: e.clientY,
                  on: false,
                };
              }}
              onPointerMove={(e) => {
                const d = rowDrag.current;
                if (!d || isSorted(d.row)) return;
                if (!d.on && Math.hypot(e.clientX - d.fromX, e.clientY - d.fromY) < DRAG_START)
                  return;
                d.on = true;
                const at = dropAt(d.row, e.clientX, e.clientY);
                const allowed = at && dropRow(store, d.row, at.drop, keysOf(d.row));
                setDrop(
                  at && allowed
                    ? {
                        rect: inContent(at.box),
                        line:
                          at.drop.kind === 'row' && parentKey(d.row) === undefined
                            ? at.drop.after
                              ? 'bottom'
                              : 'top'
                            : undefined,
                      }
                    : null,
                );
              }}
              onPointerUp={(e) => {
                const d = rowDrag.current;
                rowDrag.current = null;
                setDrop(null);
                if (!d?.on) return;
                skipClick.current = true;
                const at = dropAt(d.row, e.clientX, e.clientY);
                setActive(null);
                if (at) apply(dropRow(store, d.row, at.drop, keysOf(d.row)));
              }}
              onPointerCancel={() => {
                rowDrag.current = null;
                setDrop(null);
              }}
              onClick={(e) => {
                if (skipClick.current) {
                  skipClick.current = false;
                  return;
                }
                setPanel({ kind: 'row', path: active.row, rect: rectOf(e.currentTarget) });
              }}
            >
              <FaGripVertical aria-hidden="true" />
            </button>
          )}
          {drop && (
            <div
              aria-hidden="true"
              className={`tool-drop ${drop.line ? `tool-drop-${drop.line}` : ''}`}
              style={drop.rect}
            />
          )}
          {panel?.kind === 'text' && inline && definition && (
            <InlineEditor
              key={panel.path}
              rect={panel.rect}
              fontSize={panel.fontSize}
              label={definition.label}
              value={str(valueOf(store, inline))}
              multiline={definition.type === 'textarea'}
              onCancel={() => {
                setPanel(null);
                focusPath(panel.path);
              }}
              onCommit={(value, restore) => {
                commitText(panel.path, value);
                setPanel(null);
                if (restore) focusPath(panel.path);
              }}
              onNext={(value, step) => {
                const paths = textPaths();
                const next = paths[paths.indexOf(panel.path) + step];
                setPanel(null);
                if (!next) {
                  commitText(panel.path, value);
                  focusPath(panel.path);
                  return;
                }
                pending.current = { path: next };
                if (commitText(panel.path, value)) return;
                pending.current = null;
                const element = svg.current?.querySelector(`[data-edit~="${next}"]`);
                const hit = element && hitAt(element);
                if (hit) activate(hit);
              }}
              onMore={
                inline.row
                  ? (value) => {
                      commitText(panel.path, value);
                      const origin = content.current?.getBoundingClientRect() ?? new DOMRect();
                      setPanel({
                        kind: 'row',
                        path: panel.path.split('.').slice(0, 3).join('.'),
                        rect: inOuter(
                          new DOMRect(
                            origin.left + panel.rect.left,
                            origin.top + panel.rect.top,
                            panel.rect.width,
                            panel.rect.height,
                          ),
                        ),
                      });
                    }
                  : undefined
              }
            />
          )}
        </div>
      </div>

      {lists.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-x-4 gap-y-3">
          {lists.map(({ path, field, shared, hidden }) => (
            <div
              key={path}
              className={`flex max-w-full flex-wrap items-center gap-2 ${hidden.length ? 'basis-full' : ''}`}
            >
              <button
                type="button"
                className="btn btn-secondary px-4 text-sm"
                disabled={!canAdd(store, path)}
                onClick={(e) => add(path, {}, undefined, rectOf(e.currentTarget))}
              >
                <FaPlus aria-hidden="true" /> Dodaj {field.itemLabel}
                {lists.some((l) => l.path !== path && l.field.itemLabel === field.itemLabel) &&
                  `: ${field.label}`}
              </button>
              {shared && <span className="field-hint">Dane wspólne: {shared}</span>}
              {hidden.map((row) => (
                <button
                  key={row.id}
                  type="button"
                  className="btn btn-ghost max-w-full border px-4 text-sm font-medium"
                  onClick={(e) =>
                    setPanel({
                      kind: 'row',
                      path: `${path}.${row.id}`,
                      rect: rectOf(e.currentTarget),
                    })
                  }
                >
                  <span className="max-w-56 truncate">{rowTitle(row, field.columns)}</span>
                </button>
              ))}
            </div>
          ))}
        </div>
      )}
      {renderPanel()}
    </div>
  );
}

function RowPanel({
  target,
  row,
  store,
  full,
  movable,
  itemLabel,
  nested,
  canShift,
  onEdit,
  onShift,
  onAdd,
  onDuplicate,
  onRemove,
}: Readonly<{
  target: Target;
  row: Row;
  store: Store;
  /** Czy lista przyjmie kolejny wiersz. */
  full: boolean;
  movable: boolean;
  itemLabel: string;
  nested: boolean;
  canShift: (step: -1 | 1) => boolean;
  onEdit: (key: string, value: Value) => void;
  onShift: (step: -1 | 1) => void;
  onAdd: () => void;
  onDuplicate: () => void;
  onRemove: () => void;
}>) {
  if (target.field.type !== 'rows') return null;
  const columns = target.field.columns.filter((c) => c.type !== 'hidden');
  const action = 'btn btn-ghost min-w-11 border px-3 text-sm';
  return (
    <>
      <div className="grid gap-3">
        {columns.map((column) => (
          <div key={column.key} data-key={column.key}>
            <ColumnInput
              column={column}
              row={row}
              data={slice(store, target.slice)}
              store={store}
              onChange={(value) => onEdit(column.key, value)}
            />
          </div>
        ))}
      </div>
      <div className="mt-4 flex flex-wrap gap-2 border-t pt-4" role="group" aria-label="Polecenia">
        <button type="button" className={action} disabled={!full} onClick={onAdd}>
          <FaPlus aria-hidden="true" /> {nested ? 'Dodaj podrzędny' : `Dodaj ${itemLabel} niżej`}
        </button>
        <button type="button" className={action} disabled={!full} onClick={onDuplicate}>
          <FaCopy aria-hidden="true" /> Powiel
        </button>
        {movable && (
          <>
            <button
              type="button"
              className={action}
              disabled={!canShift(-1)}
              aria-label="Przesuń wcześniej"
              onClick={() => onShift(-1)}
            >
              <FaArrowUp aria-hidden="true" />
            </button>
            <button
              type="button"
              className={action}
              disabled={!canShift(1)}
              aria-label="Przesuń dalej"
              onClick={() => onShift(1)}
            >
              <FaArrowDown aria-hidden="true" />
            </button>
          </>
        )}
        <button type="button" className={`${action} text-danger`} onClick={onRemove}>
          <FaTrashCan aria-hidden="true" /> Usuń
        </button>
      </div>
    </>
  );
}
