import type { Cells, Row, SliceData, Value } from './types';

export const str = (v: Value | undefined): string => (typeof v === 'string' ? v : '');
export const num = (v: Value | undefined): number =>
  typeof v === 'number' && Number.isFinite(v) ? v : 0;
export const rows = (v: Value | undefined): Row[] =>
  Array.isArray(v) ? v.filter((x): x is Row => typeof x === 'object') : [];
export const list = (v: Value | undefined): string[] =>
  Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
export const cells = (v: Value | undefined): Cells =>
  v && typeof v === 'object' && !Array.isArray(v) ? v : {};
export const lines = (v: Value | undefined): string[] =>
  str(v)
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

export const slice = (store: Record<string, SliceData>, name: string): SliceData =>
  store[name] ?? {};

const money = new Intl.NumberFormat('pl-PL', { maximumFractionDigits: 2 });
export const fmt = (n: number): string => (Number.isFinite(n) ? money.format(n) : '—');
export const pln = (n: number): string => (Number.isFinite(n) ? `${money.format(n)} zł` : '—');

let counter = 0;
export const newId = (): string => `r${Date.now().toString(36)}${(counter++).toString(36)}`;
