import type { Cells, Column, Field, Row, Slice, SliceData, Value } from './types';
import { newId } from './values';

export const MAX_TEXT = 4000;
export const MAX_ROWS = 100;
const SAFE_ID = /^[A-Za-z0-9_-]{1,64}$/;
const FORBIDDEN = new Set(['__proto__', 'constructor', 'prototype']);
const safeId = (v: unknown): v is string =>
  typeof v === 'string' && SAFE_ID.test(v) && !FORBIDDEN.has(v);

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

function clamp(n: number, min = -1e12, max = 1e12): number {
  return Math.min(max, Math.max(min, n));
}

function cleanColumn(column: Column, raw: unknown): Value {
  switch (column.type) {
    case 'number':
      return typeof raw === 'number' && Number.isFinite(raw)
        ? clamp(raw, column.min, column.max)
        : (column.initial ?? column.min ?? 0);
    case 'hidden':
      return typeof raw === 'number' && Number.isFinite(raw) ? clamp(raw, 0, 20000) : 0;
    case 'select':
      return column.options.some((o) => o.value === raw)
        ? (raw as string)
        : (column.options[0]?.value ?? '');
    case 'refs':
      return Array.isArray(raw) ? raw.filter(safeId).slice(0, MAX_ROWS) : [];
    case 'ref':
      return safeId(raw) ? raw : '';
    case 'cells': {
      const out: Cells = {};
      if (!isObject(raw)) return out;
      for (const [key, value] of Object.entries(raw).slice(0, MAX_ROWS)) {
        if (safeId(key) && column.options.some((o) => o.value === value))
          out[key] = value as string;
      }
      return out;
    }
    default:
      return typeof raw === 'string' ? raw.slice(0, MAX_TEXT) : '';
  }
}

export function emptyRow(columns: Column[]): Row {
  const row: Row = { id: newId() };
  for (const c of columns) row[c.key] = cleanColumn(c, undefined);
  return row;
}

function cleanField(field: Field, raw: unknown): Value {
  if (field.type === 'rows') {
    if (!Array.isArray(raw)) return [];
    const seen = new Set<string>();
    return raw
      .filter(isObject)
      .slice(0, MAX_ROWS)
      .map((item) => {
        const id = safeId(item.id) && !seen.has(item.id) ? item.id : newId();
        seen.add(id);
        const row: Row = { id };
        for (const c of field.columns) row[c.key] = cleanColumn(c, item[c.key]);
        return row;
      });
  }
  if (field.type === 'number') {
    return typeof raw === 'number' && Number.isFinite(raw)
      ? clamp(raw, field.min, field.max)
      : (field.min ?? 0);
  }
  if (field.type === 'select') {
    return field.options.some((o) => o.value === raw)
      ? (raw as string)
      : (field.options[0]?.value ?? '');
  }
  if (field.type === 'date') {
    return typeof raw === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw) ? raw : '';
  }
  return typeof raw === 'string' ? raw.slice(0, MAX_TEXT) : '';
}

/**
 * Buduje dane wyłącznie z kluczy opisanych w schemacie. Wszystko, co pochodzi z pliku JSON albo
 * z pamięci przeglądarki, przechodzi przez tę funkcję.
 */
export function cleanSlice(definition: Slice, raw: unknown): SliceData {
  const source = isObject(raw) ? raw : {};
  const out: SliceData = {};
  for (const field of definition.fields) out[field.key] = cleanField(field, source[field.key]);
  return out;
}

export const emptySlice = (definition: Slice): SliceData => cleanSlice(definition, {});
