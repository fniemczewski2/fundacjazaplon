import { useId, useState } from 'react';
import { FaArrowDown, FaArrowUp, FaChevronDown, FaPlus, FaTrashCan } from 'react-icons/fa6';
import { emptyRow, MAX_ROWS, MAX_TEXT } from '../schema';
import type { Column, Field, Row, SliceData, Store, Value } from '../types';
import { cells, list, num, rows, slice, str } from '../values';

const INPUT = 'input-plain px-3 py-2 text-sm';
const SELECT = 'input-select px-3 py-2 text-sm';
const AREA = 'input-textarea min-h-24 px-3 py-2 text-sm';

function NumberInput({
  id,
  value,
  min,
  max,
  onChange,
}: Readonly<{
  id: string;
  value: number;
  min?: number;
  max?: number;
  onChange: (n: number) => void;
}>) {
  // Szkic pozwala wpisać np. „-” albo skasować zawartość bez natychmiastowego nadpisania zerem.
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <input
      id={id}
      type="number"
      inputMode="decimal"
      step="any"
      min={min}
      max={max}
      className={INPUT}
      value={draft ?? String(value)}
      onChange={(e) => {
        setDraft(e.target.value);
        const next = Number(e.target.value);
        if (e.target.value !== '' && Number.isFinite(next)) {
          onChange(Math.min(max ?? 1e12, Math.max(min ?? -1e12, next)));
        }
      }}
      onBlur={() => setDraft(null)}
    />
  );
}

const rowLabel = (row: Row, keys: string[], index: number) =>
  keys
    .map((k) => str(row[k]))
    .filter(Boolean)
    .join(' – ') || `pozycja ${index + 1}`;

type ColumnProps = {
  column: Column;
  row: Row;
  data: SliceData;
  store: Store;
  onChange: (value: Value) => void;
};

/** Kontrolka jednej kolumny wiersza (formularz i okienko na schemacie). */
export function ColumnInput({ column, row, data, store, onChange }: Readonly<ColumnProps>) {
  const id = useId();
  const value = row[column.key];
  const label = (
    <label htmlFor={id} className="field-label mb-1 text-xs">
      {column.label}
    </label>
  );

  if (column.type === 'refs' || column.type === 'ref') {
    const options = rows(slice(store, column.slice)[column.field])
      .map((r, i) => ({ id: r.id, label: rowLabel(r, column.labelKeys, i) }))
      .filter((o) => o.id !== row.id);
    if (column.type === 'ref') {
      return (
        <div>
          {label}
          <select
            id={id}
            className={SELECT}
            value={str(value)}
            onChange={(e) => onChange(e.target.value)}
          >
            <option value="">—</option>
            {options.map((o) => (
              <option key={o.id} value={o.id}>
                {o.label}
              </option>
            ))}
          </select>
        </div>
      );
    }
    const selected = list(value);
    return (
      <fieldset className="min-w-0">
        <legend className="field-label mb-1 text-xs">{column.label}</legend>
        <div className="max-h-32 overflow-y-auto rounded-xl border p-2">
          {options.length === 0 && <p className="field-hint">Brak innych pozycji.</p>}
          {options.map((o) => (
            <label key={o.id} className="flex items-center gap-2 py-1 text-sm">
              <input
                type="checkbox"
                className="size-4 accent-brand"
                checked={selected.includes(o.id)}
                onChange={(e) =>
                  onChange(
                    e.target.checked ? [...selected, o.id] : selected.filter((x) => x !== o.id),
                  )
                }
              />
              {o.label}
            </label>
          ))}
        </div>
      </fieldset>
    );
  }

  if (column.type === 'cells') {
    const marks = cells(value);
    const heads = rows(data[column.from]);
    return (
      <fieldset className="col-span-full min-w-0">
        <legend className="field-label mb-1 text-xs">{column.label}</legend>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
          {heads.map((head, i) => (
            <label key={head.id} className="text-xs font-semibold">
              {rowLabel(head, ['name'], i)}
              <select
                className={`${SELECT} mt-1 font-normal`}
                value={marks[head.id] ?? column.options[0]?.value ?? ''}
                onChange={(e) => onChange({ ...marks, [head.id]: e.target.value })}
              >
                {column.options.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </label>
          ))}
        </div>
      </fieldset>
    );
  }

  return (
    <div className={column.type === 'textarea' ? 'sm:col-span-2' : ''}>
      {label}
      {column.type === 'textarea' && (
        <textarea
          id={id}
          className={AREA}
          maxLength={MAX_TEXT}
          value={str(value)}
          onChange={(e) => onChange(e.target.value)}
        />
      )}
      {column.type === 'text' && (
        <input
          id={id}
          type="text"
          className={INPUT}
          maxLength={MAX_TEXT}
          value={str(value)}
          onChange={(e) => onChange(e.target.value)}
        />
      )}
      {column.type === 'number' && (
        <NumberInput
          id={id}
          value={num(value)}
          min={column.min}
          max={column.max}
          onChange={onChange}
        />
      )}
      {column.type === 'select' && (
        <select
          id={id}
          className={SELECT}
          value={str(value)}
          onChange={(e) => onChange(e.target.value)}
        >
          {column.options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      )}
    </div>
  );
}

type FieldProps = {
  field: Field;
  data: SliceData;
  store: Store;
  onChange: (value: Value) => void;
  expandExtra?: boolean;
};

/** Nazwa wiersza w nagłówku: pierwsze wypełnione pole tekstowe (nazwa ma pierwszeństwo przed kodem). */
export function rowTitle(row: Row, columns: Column[]): string {
  const value = (key: string) => str(row[key]).trim();
  const [first] = columns
    .filter((c) => (c.type === 'text' || c.type === 'textarea') && value(c.key))
    .map((c) => value(c.key));
  const code = value('code');
  if (code && value('name')) return `${code} – ${value('name')}`;
  const choice = columns.find((c) => c.type === 'select');
  const label =
    choice?.type === 'select' && choice.options.find((o) => o.value === row[choice.key])?.label;
  return first ?? (label || 'Nowa pozycja');
}

type RowProps = {
  row: Row;
  index: number;
  count: number;
  columns: Column[];
  data: SliceData;
  store: Store;
  defaultOpen: boolean;
  expandExtra?: boolean;
  onMove: (step: -1 | 1) => void;
  onRemove: () => void;
  onChange: (key: string, value: Value) => void;
};

function RowItem({
  row,
  index,
  count,
  columns,
  data,
  store,
  defaultOpen,
  expandExtra,
  onMove,
  onRemove,
  onChange,
}: Readonly<RowProps>) {
  const [open, setOpen] = useState(defaultOpen);
  const bodyId = useId();
  const visible = columns.filter((c) => c.type !== 'hidden' && !c.extra);
  const extra = columns.filter((c) => c.type !== 'hidden' && c.extra);
  const inputs = (list: Column[]) => (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {list.map((column) => (
        <ColumnInput
          key={column.key}
          column={column}
          row={row}
          data={data}
          store={store}
          onChange={(value) => onChange(column.key, value)}
        />
      ))}
    </div>
  );
  const action = 'btn btn-ghost min-w-11 px-3';

  return (
    <li className="rounded-2xl border">
      <div className="flex items-center gap-1 p-2">
        <button
          type="button"
          className="flex min-h-11 min-w-0 flex-1 cursor-pointer items-center gap-3 rounded-xl px-2 text-left"
          aria-expanded={open}
          aria-controls={bodyId}
          onClick={() => setOpen((o) => !o)}
        >
          <FaChevronDown
            aria-hidden="true"
            className={`shrink-0 text-xs transition-transform ${open ? '' : '-rotate-90'}`}
          />
          <span className="badge shrink-0">{index + 1}</span>
          <span className="truncate text-sm font-semibold">{rowTitle(row, columns)}</span>
        </button>
        <button
          type="button"
          className={`${action} text-danger`}
          onClick={onRemove}
          aria-label={`Usuń pozycję ${index + 1}`}
        >
          <FaTrashCan aria-hidden="true" />
        </button>
      </div>
      {open && (
        <div id={bodyId} className="space-y-3 border-t p-4">
          {inputs(visible)}
          {extra.length > 0 && (
            <details open={expandExtra}>
              <summary className="cursor-pointer py-1 text-sm font-semibold">
                Dodatkowe pola
              </summary>
              <div className="mt-3">{inputs(extra)}</div>
            </details>
          )}
          {count > 1 && (
            <div className="flex justify-end gap-1">
              <button
                type="button"
                className={action}
                disabled={index === 0}
                onClick={() => onMove(-1)}
                aria-label={`Przesuń wyżej pozycję ${index + 1}`}
              >
                <FaArrowUp aria-hidden="true" />
              </button>
              <button
                type="button"
                className={action}
                disabled={index === count - 1}
                onClick={() => onMove(1)}
                aria-label={`Przesuń niżej pozycję ${index + 1}`}
              >
                <FaArrowDown aria-hidden="true" />
              </button>
            </div>
          )}
        </div>
      )}
    </li>
  );
}

function RowsInput({
  field,
  data,
  store,
  onChange,
  expandExtra,
}: Readonly<FieldProps & { field: Field & { type: 'rows' } }>) {
  const items = rows(data[field.key]);
  // Krótkie listy otwieramy w całości; dłuższe zwijamy. Nowo dodane wiersze są otwarte.
  const [initial] = useState(() => new Set(items.map((r) => r.id)));
  const move = (index: number, step: -1 | 1) => {
    const next = [...items];
    const [item] = next.splice(index, 1);
    if (item) next.splice(index + step, 0, item);
    onChange(next);
  };

  return (
    <fieldset className="col-span-full min-w-0">
      <legend className="font-heading text-lg font-semibold">
        {field.label} ({items.length})
      </legend>
      {field.hint && <p className="field-hint mt-1">{field.hint}</p>}
      <ol className="mt-3 space-y-2">
        {items.map((row, index) => (
          <RowItem
            key={row.id}
            row={row}
            index={index}
            count={items.length}
            columns={field.columns}
            data={data}
            store={store}
            defaultOpen={!initial.has(row.id) || initial.size <= 3}
            expandExtra={expandExtra}
            onMove={(step) => move(index, step)}
            onRemove={() => onChange(items.filter((x) => x.id !== row.id))}
            onChange={(key, value) =>
              onChange(items.map((x) => (x.id === row.id ? { ...x, [key]: value } : x)))
            }
          />
        ))}
      </ol>
      <button
        type="button"
        className="btn btn-secondary mt-3 w-full sm:w-auto"
        disabled={items.length >= MAX_ROWS}
        onClick={() => onChange([...items, emptyRow(field.columns)])}
      >
        <FaPlus aria-hidden="true" /> Dodaj {field.itemLabel}
      </button>
    </fieldset>
  );
}

export function FieldInput(props: Readonly<FieldProps>) {
  const { field, data, onChange } = props;
  const id = useId();
  if (field.type === 'rows') return <RowsInput {...props} field={field} />;
  const value = data[field.key];
  return (
    <div className={field.type === 'textarea' ? 'md:col-span-1' : ''}>
      <label htmlFor={id} className="field-label">
        {field.label}
      </label>
      {field.type === 'textarea' && (
        <textarea
          id={id}
          className={AREA}
          maxLength={MAX_TEXT}
          value={str(value)}
          onChange={(e) => onChange(e.target.value)}
        />
      )}
      {(field.type === 'text' || field.type === 'date') && (
        <input
          id={id}
          type={field.type}
          className={INPUT}
          maxLength={MAX_TEXT}
          value={str(value)}
          onChange={(e) => onChange(e.target.value)}
        />
      )}
      {field.type === 'number' && (
        <NumberInput
          id={id}
          value={num(value)}
          min={field.min}
          max={field.max}
          onChange={onChange}
        />
      )}
      {field.type === 'select' && (
        <select
          id={id}
          className={SELECT}
          value={str(value)}
          onChange={(e) => onChange(e.target.value)}
        >
          {field.options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      )}
      {field.hint && <p className="field-hint mt-1">{field.hint}</p>}
    </div>
  );
}
