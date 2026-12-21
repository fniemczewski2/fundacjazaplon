import type { Row } from './types';
import { list, num, str } from './values';

export type CpmTask = {
  row: Row;
  code: string;
  duration: number;
  preds: string[];
  es: number;
  ef: number;
  ls: number;
  lf: number;
  slack: number;
  critical: boolean;
  level: number;
};

const EPS = 1e-9;
const round = (n: number) => Math.round(n * 1000) / 1000;

/** Metoda ścieżki krytycznej. Zadania w cyklu zależności są pomijane i zwracane w `cycle`. */
export function computeCpm(tasks: Row[]): { tasks: CpmTask[]; end: number; cycle: string[] } {
  const ids = new Set(tasks.map((t) => t.id));
  const all: CpmTask[] = tasks.map((row, i) => ({
    row,
    code: str(row.code) || `Z${i + 1}`,
    duration: Math.max(0, num(row.duration)),
    preds: list(row.preds).filter((p) => ids.has(p) && p !== row.id),
    es: 0,
    ef: 0,
    ls: 0,
    lf: 0,
    slack: 0,
    critical: false,
    level: 0,
  }));
  const byId = new Map(all.map((t) => [t.row.id, t]));

  // Sortowanie topologiczne (Kahn).
  const waiting = new Map(all.map((t) => [t.row.id, t.preds.length]));
  const order = all.filter((t) => t.preds.length === 0);
  for (let i = 0; i < order.length; i++) {
    const done = order[i];
    if (!done) continue;
    for (const next of all) {
      if (!next.preds.includes(done.row.id)) continue;
      const left = (waiting.get(next.row.id) ?? 0) - 1;
      waiting.set(next.row.id, left);
      if (left === 0) order.push(next);
    }
  }
  const sorted = new Set(order.map((t) => t.row.id));
  const cycle = all.filter((t) => !sorted.has(t.row.id)).map((t) => t.code);

  for (const t of order) {
    for (const id of t.preds) {
      const p = byId.get(id);
      if (!p) continue;
      t.es = Math.max(t.es, p.ef);
      t.level = Math.max(t.level, p.level + 1);
    }
    t.ef = round(t.es + t.duration);
  }
  const end = Math.max(0, ...order.map((t) => t.ef));
  for (const t of [...order].reverse()) {
    const next = order.filter((s) => s.preds.includes(t.row.id));
    t.lf = next.length ? Math.min(...next.map((s) => s.ls)) : end;
    t.ls = round(t.lf - t.duration);
    t.slack = round(t.ls - t.es);
    t.critical = t.slack <= EPS;
  }
  return { tasks: order, end, cycle };
}

/** Wskaźniki wartości wypracowanej. Dzielenie przez zero daje NaN (wyświetlane jako „—”). */
export function computeEvm(bac: number, pv: number, ev: number, ac: number) {
  const div = (a: number, b: number) => (b === 0 ? Number.NaN : a / b);
  const cpi = div(ev, ac);
  const spi = div(ev, pv);
  const eac = div(bac, cpi);
  return {
    cv: ev - ac,
    sv: ev - pv,
    cpi,
    spi,
    eac,
    etc: eac - ac,
    vac: bac - eac,
    tcpi: div(bac - ev, bac - ac),
  };
}

/** NPV, wskaźnik korzyści do kosztów i okres zwrotu dla przepływów rocznych (rok 0 = dziś). */
export function computeCba(items: Row[], ratePct: number) {
  const lastYear = Math.max(0, ...items.map((r) => num(r.year)));
  let benefits = 0;
  let costs = 0;
  let cumulative = 0;
  let payback: number | null = null;
  const years = Array.from({ length: lastYear + 1 }, (_, year) => {
    const factor = (1 + ratePct / 100) ** year;
    const sum = (kind: string) =>
      items
        .filter((r) => num(r.year) === year && str(r.kind) === kind)
        .reduce((s, r) => s + num(r.amount), 0) / factor;
    const b = sum('benefit');
    const c = sum('cost');
    benefits += b;
    costs += c;
    cumulative += b - c;
    if (payback === null && cumulative >= 0 && costs > 0) payback = year;
    else if (cumulative < 0) payback = null;
    return { year, benefits: b, costs: c, cumulative };
  });
  return { years, npv: benefits - costs, bcr: costs ? benefits / costs : Number.NaN, payback };
}

/** Czy kod `child` należy do gałęzi WBS `parent` (1.2.3 należy do 1.2 i do 1). */
export const inWbsBranch = (child: string, parent: string) =>
  child === parent || child.startsWith(`${parent}.`);

export const compareWbs = (a: string, b: string) => a.localeCompare(b, 'pl', { numeric: true });

/** Postęp od wartości początkowej do docelowej (0–1), działa też dla wskaźników malejących. */
export function progress(start: number, target: number, current: number): number {
  if (target === start) return current === target ? 1 : 0;
  return Math.min(1, Math.max(0, (current - start) / (target - start)));
}

/** Dystrybuanta rozkładu normalnego (przybliżenie Abramowitza–Stegun 26.2.17). */
export function normalCdf(z: number): number {
  const t = 1 / (1 + 0.2316419 * Math.abs(z));
  const poly =
    t *
    (0.31938153 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
  const tail = (Math.exp((-z * z) / 2) / Math.sqrt(2 * Math.PI)) * poly;
  return z >= 0 ? 1 - tail : tail;
}

/**
 * PERT: CPM liczony na czasach oczekiwanych. Przy kilku ścieżkach krytycznych brana jest ta
 * o największej wariancji.
 */
export function computePert(rowsIn: Row[], deadline: number) {
  const estimate = (row: Row) => {
    const m = Math.max(0, num(row.duration));
    const a = m && num(row.opt) ? num(row.opt) : m;
    const b = m && num(row.pes) ? num(row.pes) : m;
    return { a, m, b, te: (a + 4 * m + b) / 6, sd: Math.abs(b - a) / 6 };
  };
  const cpm = computeCpm(rowsIn.map((r) => ({ ...r, duration: estimate(r).te })));
  const original = new Map(rowsIn.map((r) => [r.id, r]));
  const tasks = cpm.tasks.map((t) => {
    const row = original.get(t.row.id) ?? t.row;
    return { ...t, row, ...estimate(row) };
  });
  // Kolejność z CPM jest topologiczna, więc poprzedniki są już policzone.
  const variance = new Map<string, number>();
  for (const t of tasks) {
    if (!t.critical) continue;
    const before = t.preds.map((id) => variance.get(id) ?? 0);
    variance.set(t.row.id, t.sd ** 2 + Math.max(0, ...before));
  }
  const sd = Math.sqrt(Math.max(0, ...variance.values()));
  const probability = deadline && sd ? normalCdf((deadline - cpm.end) / sd) : null;
  return { tasks, end: cpm.end, sd, deadline, probability };
}

/**
 * Brakujący wkład przy progu procentowym. `shift`: kwota przeniesiona z dotacji (budżet bez zmian).
 * `add`: nowe koszty pokryte wkładem (budżet rośnie). `null`, gdy próg jest nieosiągalny tą drogą.
 */
export function contributionGap(
  own: number,
  base: number,
  requiredPct: number,
  basis: 'total' | 'grant',
): { shift: number | null; add: number | null } {
  const r = requiredPct / 100;
  const gap = Math.max(0, r * base - own);
  if (basis === 'grant') return { shift: gap / (1 + r), add: gap };
  return { shift: r <= 1 ? gap : null, add: r < 1 ? gap / (1 - r) : null };
}
