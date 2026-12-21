import type { Column, Field, Option, Row, SliceData } from './types';

/** Skróty do zwięzłego opisu formularzy i przykładów. */
export const text = (key: string, label: string, hint?: string) =>
  ({ type: 'text', key, label, hint }) as const;
export const area = (key: string, label: string, hint?: string) =>
  ({ type: 'textarea', key, label, hint }) as const;
export const number = (key: string, label: string, min = 0, max?: number) =>
  ({ type: 'number', key, label, min, max }) as const;
export const select = (key: string, label: string, options: Option[]) =>
  ({ type: 'select', key, label, options }) as const;
export const list = (
  key: string,
  label: string,
  itemLabel: string,
  columns: Column[],
  hint?: string,
): Field => ({ type: 'rows', key, label, itemLabel, columns, hint });
export const opts = (...values: string[]): Option[] => values.map((v) => ({ value: v, label: v }));
export const pairs = (values: Record<string, string>): Option[] =>
  Object.entries(values).map(([value, label]) => ({ value, label }));

/** Przykładowe wiersze z czytelnymi identyfikatorami (`prefix1`, `prefix2`…). */
export const example = (prefix: string, items: SliceData[]): Row[] =>
  items.map((item, i) => ({ id: `${prefix}${i + 1}`, ...item }));
