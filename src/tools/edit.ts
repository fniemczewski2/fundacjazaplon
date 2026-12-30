import { mark } from './marks';
import { emptyRow, MAX_ROWS } from './schema';
import { SLICES } from './slices';
import type { Column, Field, Row, SliceData, Store, Value } from './types';
import { newId, rows, slice, str } from './values';

type RowsField = Field & { type: 'rows' };

export type Target = {
  path: string;
  slice: string;
  field: Field;
  /** Ustawione dla komórek wierszy listy. */
  row?: Row;
  column?: Column;
};

const fieldOf = (name: string, key: string): Field | undefined =>
  SLICES[name]?.fields.find((f) => f.key === key);

export const visibleFields = (name: string, data: SliceData): Field[] =>
  (SLICES[name]?.fields ?? []).filter((f) => f.type === 'rows' || !f.showIf || f.showIf(data));

/** Opis pola wskazanego ścieżką; `undefined`, gdy pole albo wiersz już nie istnieje. */
export function resolve(store: Store, path: string): Target | undefined {
  const [name = '', key = '', id, columnKey] = path.split('.');
  const field = fieldOf(name, key);
  if (!field) return undefined;
  if (id === undefined) return { path, slice: name, field };
  if (field.type !== 'rows') return undefined;
  const row = rows(slice(store, name)[key]).find((r) => r.id === id);
  if (!row) return undefined;
  return {
    path,
    slice: name,
    field,
    row,
    column: field.columns.find((c) => c.key === columnKey),
  };
}

export const valueOf = (store: Store, t: Target): Value | undefined =>
  t.row ? t.row[t.column?.key ?? ''] : slice(store, t.slice)[t.field.key];

/** Tekst do edycji w miejscu (nie liczba, wybór ani pole używane w obliczeniach). */
export const isInlineText = (t: Target): boolean => {
  const definition = t.row ? t.column : t.field;
  return (
    !!definition &&
    !definition.raw &&
    (definition.type === 'text' || definition.type === 'textarea')
  );
};

type Change = { name: string; data: SliceData };

const withRows = (store: Store, path: string, change: (items: Row[]) => Row[]): Change => {
  const [name = '', key = ''] = path.split('.');
  const data = slice(store, name);
  return { name, data: { ...data, [key]: change(rows(data[key])) } };
};

export function setValue(store: Store, path: string, value: Value): Change {
  const [name = '', key = '', id, column] = path.split('.');
  if (id === undefined || column === undefined)
    return { name, data: { ...slice(store, name), [key]: value } };
  return withRows(store, path, (items) =>
    items.map((r) => (r.id === id ? { ...r, [column]: value } : r)),
  );
}

const idOf = (path: string) => path.split('.')[2] ?? '';

export const canAdd = (store: Store, listPath: string): boolean => {
  const [name = '', key = ''] = listPath.split('.');
  return rows(slice(store, name)[key]).length < MAX_ROWS;
};

/** Nowy pusty wiersz na końcu listy albo za wierszem `after`. Zwraca zmianę i ścieżkę wiersza. */
export function addRow(
  store: Store,
  listPath: string,
  preset: Record<string, string> = {},
  after?: string,
): Change & { row: string } {
  const [name = '', key = ''] = listPath.split('.');
  const field = fieldOf(name, key) as RowsField;
  const row: Row = { ...emptyRow(field.columns), ...preset };
  const change = withRows(store, listPath, (items) => {
    const index = after ? items.findIndex((r) => r.id === after) : -1;
    return index < 0
      ? [...items, row]
      : [...items.slice(0, index + 1), row, ...items.slice(index + 1)];
  });
  return { ...change, row: `${name}.${key}.${row.id}` };
}

export function duplicateRow(store: Store, path: string): Change & { row: string } {
  const id = newId();
  const change = withRows(store, path, (items) =>
    items.flatMap((r) => (r.id === idOf(path) ? [r, { ...r, id }] : [r])),
  );
  const [name, key] = path.split('.');
  return { ...change, row: `${name}.${key}.${id}` };
}

export const removeRow = (store: Store, path: string): Change =>
  withRows(store, path, (items) => items.filter((r) => r.id !== idOf(path)));

const sameGroup = (a: Row, b: Row, keys: string[]) => keys.every((k) => str(a[k]) === str(b[k]));

/** Zamienia wiersz z sąsiadem z tej samej grupy; `null`, gdy nie ma dokąd go przesunąć. */
export function shiftRow(
  store: Store,
  path: string,
  step: -1 | 1,
  keys: string[] = [],
): Change | null {
  const [name = '', key = ''] = path.split('.');
  const items = rows(slice(store, name)[key]);
  const from = items.findIndex((r) => r.id === idOf(path));
  const row = items[from];
  if (!row) return null;
  let to = from + step;
  while (items[to] && !sameGroup(items[to] as Row, row, keys)) to += step;
  const other = items[to];
  if (!other) return null;
  return withRows(store, path, (list) =>
    list.map((r, i) => (i === from ? other : i === to ? row : r)),
  );
}

/** Czy lista tworzy drzewo (kolumna wskazuje wiersz nadrzędny z tej samej listy). */
export function parentKey(listPath: string): string | undefined {
  const [name = '', key = ''] = listPath.split('.');
  const field = fieldOf(name, key);
  if (field?.type !== 'rows') return undefined;
  return field.columns.find((c) => c.type === 'ref' && c.slice === name && c.field === key)?.key;
}

export type Drop =
  /** Przed lub za wierszem; wiersz przejmuje jego grupę. */
  | { kind: 'row'; path: string; after: boolean }
  /** Na koniec grupy (kolumny). */
  | { kind: 'group'; values: Record<string, string> };

/** Przeniesienie wiersza po upuszczeniu; `null`, gdy nic się nie zmienia albo ruch jest niedozwolony. */
export function dropRow(
  store: Store,
  path: string,
  drop: Drop,
  keys: string[] = [],
): Change | null {
  const [name = '', key = ''] = path.split('.');
  const items = rows(slice(store, name)[key]);
  const row = items.find((r) => r.id === idOf(path));
  if (!row) return null;
  const rest = items.filter((r) => r !== row);
  const parent = parentKey(path);

  if (drop.kind === 'group') {
    if (Object.entries(drop.values).every(([k, v]) => str(row[k]) === v)) return null;
    return withRows(store, path, () => [...rest, { ...row, ...drop.values }]);
  }
  const target = items.find((r) => r.id === idOf(drop.path));
  if (!target || target === row) return null;
  if (parent) {
    // Upuszczenie na element drzewa podpina pod niego; element nie może trafić pod własną gałąź.
    const byId = new Map(items.map((r) => [r.id, r]));
    const seen = new Set<string>();
    for (let up: Row | undefined = target; up && !seen.has(up.id); up = byId.get(str(up[parent]))) {
      if (up === row) return null;
      seen.add(up.id);
    }
    if (str(row[parent]) === target.id) return null;
    return withRows(store, path, () =>
      items.map((r) => (r === row ? { ...row, [parent]: target.id } : r)),
    );
  }
  const at = rest.indexOf(target) + (drop.after ? 1 : 0);
  const group = Object.fromEntries(keys.map((k) => [k, str(target[k])]));
  const next = [...rest.slice(0, at), { ...row, ...group }, ...rest.slice(at)];
  if (sameGroup(row, target, keys) && next.every((r, i) => r.id === items[i]?.id)) return null;
  return withRows(store, path, () => next);
}

/** `zbiór.pole?kolumna=wartość` → lista i wartości początkowe wiersza. */
export function parseGroup(group: string): { list: string; values: Record<string, string> } {
  const [list = '', query = ''] = group.split('?');
  return { list, values: Object.fromEntries(new URLSearchParams(query)) };
}

/** Dane do rysowania na ekranie edycji: teksty ze znacznikami pól. */
export function markStore(store: Store): Store {
  return Object.fromEntries(
    Object.entries(store).map(([name, data]) => {
      const out: SliceData = { ...data };
      for (const field of SLICES[name]?.fields ?? []) {
        const path = `${name}.${field.key}`;
        if (field.type === 'rows') {
          out[field.key] = rows(data[field.key]).map((row) => {
            const next = { ...row };
            for (const c of field.columns)
              if ((c.type === 'text' || c.type === 'textarea') && !c.raw)
                next[c.key] = mark(str(row[c.key]), `${path}.${row.id}.${c.key}`, c.label);
            return next;
          });
        } else if ((field.type === 'text' || field.type === 'textarea') && !field.raw) {
          out[field.key] = mark(str(data[field.key]), path, field.label);
        }
      }
      return [name, out];
    }),
  );
}

const simplify = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');

/** Kolumna odpowiadająca klikniętej komórce: po nagłówku, a potem po treści. */
export function guessColumn(target: Target, head: string, text: string): string | undefined {
  if (target.field.type !== 'rows') return undefined;
  const columns = target.field.columns.filter((c) => c.type !== 'hidden');
  const wanted = simplify(head);
  const byHead =
    wanted.length > 1 &&
    columns.find((c) => simplify(c.label).startsWith(wanted) || c.key.toLowerCase() === wanted);
  if (byHead) return byHead.key;
  return columns.find((c) => c.type === 'select' && c.options.some((o) => o.label === text.trim()))
    ?.key;
}
