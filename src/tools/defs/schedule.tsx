import { computeCpm, computePert, type CpmTask } from '../calc';
import { Arrow, Box, C, empty, table, Txt, wrap } from '../draw';
import { area, example, list, pairs, select } from '../fields';
import type { Drawing, Slice, Store, Tool } from '../types';
import { fmt, num, rows, slice, str } from '../values';

const UNITS = pairs({ tyg: 'tygodnie', d: 'dni kalendarzowe', mc: 'miesiące' });

export const scheduleSlices: Record<string, Slice> = {
  cpm: {
    title: 'Zadania i zależności',
    fields: [
      select('unit', 'Jednostka czasu', UNITS),
      { type: 'date', key: 'start', label: 'Data rozpoczęcia (opcjonalnie)' },
      list('tasks', 'Zadania', 'zadanie', [
        { type: 'text', key: 'code', label: 'Kod' },
        { type: 'text', key: 'name', label: 'Nazwa' },
        {
          type: 'number',
          key: 'duration',
          label: 'Czas trwania (0 = kamień milowy)',
          min: 0,
          max: 1000,
          initial: 1,
        },
        {
          type: 'refs',
          key: 'preds',
          label: 'Poprzedniki',
          slice: 'cpm',
          field: 'tasks',
          labelKeys: ['code', 'name'],
        },
        { type: 'number', key: 'opt', label: 'Czas optymistyczny (PERT)', min: 0, extra: true },
        { type: 'number', key: 'pes', label: 'Czas pesymistyczny (PERT)', min: 0, extra: true },
        { type: 'hidden', key: 'x', label: 'x' },
        { type: 'hidden', key: 'y', label: 'y' },
      ]),
      {
        type: 'number',
        key: 'deadline',
        label: 'Termin do sprawdzenia w PERT (w jednostkach czasu, 0 = brak)',
        min: 0,
        max: 100000,
      },
      area('notes', 'Założenia'),
    ],
    example: {
      unit: 'tyg',
      start: '',
      notes: '',
      deadline: 12,
      tasks: example('t', [
        { code: 'A', name: 'Diagnoza potrzeb', duration: 2, preds: [], opt: 1, pes: 4 },
        { code: 'B', name: 'Scenariusze warsztatów', duration: 3, preds: ['t1'], opt: 2, pes: 6 },
        { code: 'C', name: 'Rekrutacja szkół', duration: 2, preds: ['t1'], opt: 1, pes: 4 },
        { code: 'D', name: 'Warsztaty', duration: 4, preds: ['t2', 't3'], opt: 3, pes: 7 },
        { code: 'E', name: 'Ewaluacja', duration: 1, preds: ['t4'], opt: 1, pes: 2 },
        { code: 'F', name: 'Raport końcowy oddany', duration: 0, preds: ['t5'] },
      ]),
    },
  },
};

const unitLabel = (store: Store) => str(slice(store, 'cpm').unit) || 'tyg';
const compute = (store: Store) => computeCpm(rows(slice(store, 'cpm').tasks));

const cpmCheck = (store: Store): string[] => {
  const { cycle } = compute(store);
  return cycle.length
    ? [
        `Cykl zależności: zadania ${cycle.join(', ')} nie mogą zostać zaplanowane. Usuń jedną z zależności.`,
      ]
    : [];
};

const NODE_W = 196;
const NODE_H = 104;

function positions(tasks: CpmTask[]) {
  const used = new Map<number, number>();
  return new Map(
    tasks.map((t) => {
      const index = used.get(t.level) ?? 0;
      used.set(t.level, index + 1);
      const x = Number(t.row.x) || t.level * (NODE_W + 56) + 1;
      const y = Number(t.row.y) || index * (NODE_H + 28) + 1;
      return [t.row.id, { x, y }];
    }),
  );
}

function network(store: Store): Drawing {
  const { tasks, end } = compute(store);
  if (!tasks.length) return empty();
  const unit = unitLabel(store);
  const at = positions(tasks);
  const byId = new Map(tasks.map((t) => [t.row.id, t]));
  const all = [...at.values()];
  const width = Math.max(...all.map((p) => p.x)) + NODE_W + 2;
  const bottom = Math.max(...all.map((p) => p.y)) + NODE_H;
  const edges = tasks.flatMap((t) =>
    t.preds.map((id) => {
      const from = byId.get(id);
      const a = at.get(id);
      const b = at.get(t.row.id);
      if (!from || !a || !b) return null;
      const critical = from.critical && t.critical && Math.abs(from.ef - t.es) < 1e-6;
      const [x1, y1, x2, y2] = [a.x + NODE_W, a.y + NODE_H / 2, b.x, b.y + NODE_H / 2];
      const mid = (x1 + x2) / 2;
      return (
        <Arrow
          key={`${id}-${t.row.id}`}
          d={`M${x1},${y1} C${mid},${y1} ${mid},${y2} ${x2 - 8},${y2}`}
          tip={[x2, y2]}
          color={critical ? C.danger : C.brand}
          width={critical ? 2.8 : 1.6}
        />
      );
    }),
  );
  return {
    width,
    height: bottom + 34,
    content: (
      <>
        {edges}
        {tasks.map((t) => {
          const p = at.get(t.row.id);
          if (!p) return null;
          const name = wrap(str(t.row.name), NODE_W - 20, 12.5, 600)
            .slice(0, 2)
            .join('\n');
          return (
            <g
              key={t.row.id}
              data-row={`cpm.tasks.${t.row.id}`}
              data-drag={t.row.id}
              data-x={p.x}
              data-y={p.y}
            >
              <Box
                x={p.x}
                y={p.y}
                w={NODE_W}
                h={NODE_H}
                fill={t.critical ? C.dangerSoft : C.raised}
                stroke={t.critical ? C.danger : C.brand}
                sw={t.critical ? 2 : 1}
              />
              <Txt x={p.x + 8} y={p.y + 4} text={`ES ${fmt(t.es)}`} size={11} />
              <Txt
                x={p.x + NODE_W / 2}
                y={p.y + 4}
                text={`t = ${fmt(t.duration)}`}
                size={11}
                weight={600}
                anchor="middle"
              />
              <Txt
                x={p.x + NODE_W - 8}
                y={p.y + 4}
                text={`EF ${fmt(t.ef)}`}
                size={11}
                anchor="end"
              />
              <Txt
                x={p.x + NODE_W / 2}
                y={p.y + 25}
                text={t.code}
                size={12}
                weight={700}
                fill={C.emberInk}
                anchor="middle"
              />
              <Txt
                x={p.x + NODE_W / 2}
                y={p.y + 42}
                text={name}
                width={NODE_W - 16}
                size={12.5}
                weight={600}
                anchor="middle"
              />
              <Txt x={p.x + 8} y={p.y + NODE_H - 22} text={`LS ${fmt(t.ls)}`} size={11} />
              <Txt
                x={p.x + NODE_W / 2}
                y={p.y + NODE_H - 22}
                text={`zapas ${fmt(t.slack)}`}
                size={11}
                anchor="middle"
                fill={t.critical ? C.danger : C.success}
                weight={600}
              />
              <Txt
                x={p.x + NODE_W - 8}
                y={p.y + NODE_H - 22}
                text={`LF ${fmt(t.lf)}`}
                size={11}
                anchor="end"
              />
            </g>
          );
        })}
        <Txt
          x={0}
          y={bottom + 12}
          size={13}
          weight={600}
          text={`Czas projektu: ${fmt(end)} ${unit}. Czerwone: ścieżka krytyczna.`}
        />
      </>
    ),
  };
}

function shift(start: string, offset: number, unit: string, extraDays = 0): Date {
  const date = new Date(`${start}T00:00:00Z`);
  if (unit === 'mc') date.setUTCMonth(date.getUTCMonth() + offset);
  else date.setUTCDate(date.getUTCDate() + offset * (unit === 'tyg' ? 7 : 1));
  date.setUTCDate(date.getUTCDate() + extraDays);
  return date;
}

function addPeriod(start: string, offset: number, unit: string): string {
  const date = shift(start, offset, unit);
  return `${String(date.getUTCDate()).padStart(2, '0')}.${String(date.getUTCMonth() + 1).padStart(2, '0')}`;
}

function gantt(store: Store): Drawing {
  const { tasks, end } = compute(store);
  if (!tasks.length) return empty();
  const data = slice(store, 'cpm');
  const unit = unitLabel(store);
  const start = str(data.start);
  const periods = Math.max(1, Math.ceil(end));
  const step = Math.max(1, Math.ceil(periods / 20));
  const LABEL = 250;
  const col = Math.min(64, Math.max(6, 760 / periods));
  const ROW = 32;
  const HEAD_H = 40;
  const ordered = [...tasks].sort((a, b) => a.es - b.es || a.ef - b.ef);
  const height = HEAD_H + ordered.length * ROW;
  const width = LABEL + periods * col;
  const ticks = Array.from({ length: Math.ceil(periods / step) }, (_, i) => i * step);
  return {
    width: width + 24,
    height: height + 34,
    content: (
      <>
        <Box x={0} y={0} w={width} h={height} r={0} />
        <Box x={0} y={0} w={width} h={HEAD_H} r={0} fill={C.cool} />
        <Txt x={8} y={10} text="Zadanie" weight={600} />
        {ticks.map((i) => (
          <g key={i}>
            <line x1={LABEL + i * col} y1={0} x2={LABEL + i * col} y2={height} stroke={C.line} />
            <Txt x={LABEL + i * col + 3} y={4} text={`${i + 1}`} size={11} weight={600} />
            {start && (
              <Txt
                x={LABEL + i * col + 3}
                y={21}
                text={addPeriod(start, i, unit)}
                size={10}
                fill={C.muted}
              />
            )}
          </g>
        ))}
        {ordered.map((t, i) => {
          const y = HEAD_H + i * ROW;
          const x = LABEL + t.es * col;
          return (
            <g key={t.row.id} data-row={`cpm.tasks.${t.row.id}`}>
              <line x1={0} y1={y} x2={width} y2={y} stroke={C.line} />
              <Txt
                x={8}
                y={y + 7}
                size={12.5}
                text={wrap(`${t.code}  ${str(t.row.name)}`, LABEL - 14, 12.5)[0] ?? ''}
              />
              {t.slack > 0 && (
                <Box
                  x={LABEL + t.ef * col}
                  y={y + 13}
                  w={t.slack * col}
                  h={6}
                  r={2}
                  fill={C.sky}
                  stroke="none"
                />
              )}
              {t.duration === 0 ? (
                <path
                  d={`M${x},${y + 7} l9,9 l-9,9 l-9,-9 z`}
                  fill={t.critical ? C.danger : C.brand}
                />
              ) : (
                <Box
                  x={x}
                  y={y + 8}
                  w={t.duration * col}
                  h={16}
                  r={4}
                  fill={t.critical ? C.danger : C.brand}
                  stroke="none"
                />
              )}
            </g>
          );
        })}
        <Txt
          x={0}
          y={height + 12}
          size={12}
          text={`Jednostka: ${unit}. Czerwone: zadania krytyczne. Błękitne: zapas czasu.`}
        />
      </>
    ),
  };
}

function ganttTable(store: Store): Drawing {
  const chart = gantt(store);
  const { tasks } = compute(store);
  if (!tasks.length) return chart;
  const t = table(
    [60, 280, 80, 70, 70, 70, 70, 80],
    ['Kod', 'Zadanie', 'Czas', 'ES', 'EF', 'LS', 'LF', 'Zapas'],
    tasks.map((x) => [
      x.code,
      str(x.row.name),
      ...[x.duration, x.es, x.ef, x.ls, x.lf, x.slack].map(fmt),
    ]),
    chart.height + 8,
  );
  return {
    width: Math.max(chart.width, t.width),
    height: t.bottom,
    content: (
      <>
        {chart.content}
        {t.nodes}
      </>
    ),
  };
}

function scheduleCsv(store: Store): (string | number)[][] {
  const { tasks } = compute(store);
  const data = slice(store, 'cpm');
  const start = str(data.start);
  const unit = unitLabel(store);
  const codes = new Map(tasks.map((t) => [t.row.id, t.code]));
  const iso = (date: Date) => date.toISOString().slice(0, 10);
  return [
    [
      'Kod',
      'Zadanie',
      'Czas',
      'Jednostka',
      'Poprzedniki',
      'ES',
      'EF',
      'LS',
      'LF',
      'Zapas',
      'Krytyczne',
      ...(start ? ['Data rozpoczęcia', 'Data zakończenia'] : []),
    ],
    ...tasks.map((t) => [
      t.code,
      str(t.row.name),
      t.duration,
      unit,
      t.preds.map((id) => codes.get(id) ?? '').join(', '),
      t.es,
      t.ef,
      t.ls,
      t.lf,
      t.slack,
      t.critical ? 'tak' : 'nie',
      // Zakończenie to ostatni dzień zadania (dzień przed początkiem następnego).
      ...(start
        ? [iso(shift(start, t.es, unit)), iso(shift(start, t.ef, unit, t.duration ? -1 : 0))]
        : []),
    ]),
  ];
}

/** Czas oczekiwany PERT jako czas trwania zadań; brak oszacowania = czas najbardziej prawdopodobny. */
function pertResult(store: Store) {
  return computePert(rows(slice(store, 'cpm').tasks), num(slice(store, 'cpm').deadline));
}

const percent = (p: number) =>
  p > 0.99 ? 'powyżej 99%' : p < 0.01 ? 'poniżej 1%' : `${Math.round(p * 100)}%`;

function pert(store: Store): Drawing {
  const r = pertResult(store);
  if (!r.tasks.length) return empty();
  const unit = unitLabel(store);
  const t = table(
    [60, 250, 80, 80, 80, 90, 90, 80],
    ['Kod', 'Zadanie', 'a (opt.)', 'm', 'b (pes.)', 'te', 'Odch. std.', 'Krytyczne'],
    r.tasks.map((x) => [
      x.code,
      str(x.row.name),
      fmt(x.a),
      fmt(x.m),
      fmt(x.b),
      { text: fmt(x.te), bold: true },
      fmt(x.sd),
      x.critical ? { text: 'tak', color: C.danger, bold: true } : 'nie',
    ]),
  );
  const summary = [
    `Oczekiwany czas projektu: ${fmt(r.end)} ${unit}. Odchylenie standardowe ścieżki krytycznej: ${fmt(r.sd)}.`,
    r.deadline
      ? `Szacowane prawdopodobieństwo zakończenia do ${fmt(r.deadline)} ${unit}: ${r.probability === null ? 'brak (zerowa niepewność)' : percent(r.probability)}.`
      : '',
    'te = (a + 4m + b) / 6. Rozkład czasu projektu przybliżony normalnym.',
  ].filter(Boolean);
  return {
    width: t.width,
    height: t.bottom + 12 + summary.length * 22,
    content: (
      <>
        {t.nodes}
        {summary.map((line, i) => (
          <Txt key={i} x={0} y={t.bottom + 12 + i * 22} text={line} weight={i < 2 ? 600 : 400} />
        ))}
      </>
    ),
  };
}

export const scheduleTools: Tool[] = [
  {
    id: 'diagram-projektowy',
    sorted: ['cpm.tasks'],
    name: 'Edytor diagramu projektowego (CPM)',
    category: 'projekt',
    summary: 'Diagram sieciowy zadań: zależności, ścieżka krytyczna, zapasy czasu.',
    howTo:
      'Dodaj zadania i zaznacz poprzedniki. Węzły można przeciągać po podglądzie. ES/EF i LS/LF liczone są od 0.',
    slices: ['cpm'],
    draw: network,
    check: cpmCheck,
    csv: scheduleCsv,
    drag: { slice: 'cpm', field: 'tasks' },
    actions: [
      {
        label: 'Ułóż automatycznie',
        run: (store) => ({
          ...store,
          cpm: {
            ...slice(store, 'cpm'),
            tasks: rows(slice(store, 'cpm').tasks).map((r) => ({ ...r, x: 0, y: 0 })),
          },
        }),
      },
    ],
  },
  {
    id: 'harmonogram-gantta',
    sorted: ['cpm.tasks'],
    name: 'Harmonogram Gantta z CPM',
    category: 'projekt',
    summary: 'Oś czasu wyliczana z tych samych zadań co diagram CPM, z tabelą ES/EF/LS/LF.',
    howTo:
      'Dane są wspólne z edytorem diagramu projektowego. Każde zadanie zaczyna się w najwcześniejszym możliwym terminie.',
    slices: ['cpm'],
    draw: ganttTable,
    check: cpmCheck,
    csv: scheduleCsv,
  },
  {
    id: 'pert',
    name: 'PERT – szacowanie czasu',
    category: 'projekt',
    summary: 'Czas oczekiwany z trzech oszacowań i ryzyko przekroczenia terminu.',
    howTo:
      'W „Dodatkowych polach” zadania wpisz czas optymistyczny i pesymistyczny. Czas trwania to wariant najbardziej prawdopodobny.',
    slices: ['cpm'],
    draw: pert,
    expandExtra: true,
    check: (store) => {
      const bad = pertResult(store)
        .tasks.filter((t) => t.a > t.m || t.b < t.m)
        .map((t) => t.code);
      return [
        ...cpmCheck(store),
        ...(bad.length
          ? [
              `Zadania ${bad.join(', ')}: wymagane optymistyczny ≤ najbardziej prawdopodobny ≤ pesymistyczny.`,
            ]
          : []),
      ];
    },
  },
];
