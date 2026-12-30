import { progress } from '../calc';
import {
  Arrow,
  C,
  CardBox,
  cardHeight,
  empty,
  grid,
  table,
  Txt,
  type Card,
  type Cell,
  DropZone,
} from '../draw';
import { area, example, list, number, pairs, select, text } from '../fields';
import type { Drawing, Field, Option, Slice, Store, Tool } from '../types';
import { cells, fmt, lines, num, rows, slice, str } from '../values';

const MOSCOW = pairs({
  M: 'Must – konieczne',
  S: 'Should – ważne',
  C: 'Could – opcjonalne',
  W: 'Won’t – nie teraz',
});
const COLUMNS = pairs({
  todo: 'Do zrobienia',
  doing: 'W trakcie',
  review: 'Do sprawdzenia',
  done: 'Gotowe',
});
const RACI = pairs({
  '': '–',
  R: 'R – wykonuje',
  A: 'A – odpowiada',
  C: 'C – konsultuje',
  I: 'I – informowany',
});
const LEVELS = pairs({
  '0': '0 – brak',
  '1': '1 – podstawy',
  '2': '2 – samodzielnie',
  '3': '3 – ekspercko',
});

/** Bloki kanwy: klucz, nazwa, kolumna, rząd, szerokość, wysokość (siatka 10 × 3 rzędy). */
type Block = [string, string, number, number, number, number];
const LEAN: Block[] = [
  ['leanProblem', 'Problem', 0, 0, 2, 2],
  ['leanSolution', 'Rozwiązanie', 2, 0, 2, 1],
  ['leanMetrics', 'Kluczowe wskaźniki', 2, 1, 2, 1],
  ['leanUvp', 'Unikalna propozycja wartości', 4, 0, 2, 2],
  ['leanAdvantage', 'Przewaga trudna do skopiowania', 6, 0, 2, 1],
  ['leanChannels', 'Kanały', 6, 1, 2, 1],
  ['leanSegments', 'Segmenty odbiorców', 8, 0, 2, 2],
  ['leanCosts', 'Struktura kosztów', 0, 2, 5, 1],
  ['leanRevenue', 'Źródła przychodów / finansowania', 5, 2, 5, 1],
];
const BMC: Block[] = [
  ['bmcPartners', 'Kluczowi partnerzy', 0, 0, 2, 2],
  ['bmcActivities', 'Kluczowe działania', 2, 0, 2, 1],
  ['bmcResources', 'Kluczowe zasoby', 2, 1, 2, 1],
  ['bmcValue', 'Propozycja wartości', 4, 0, 2, 2],
  ['bmcRelations', 'Relacje z odbiorcami', 6, 0, 2, 1],
  ['bmcChannels', 'Kanały', 6, 1, 2, 1],
  ['bmcSegments', 'Segmenty odbiorców', 8, 0, 2, 2],
  ['bmcCosts', 'Struktura kosztów', 0, 2, 5, 1],
  ['bmcRevenue', 'Strumienie przychodów / finansowania', 5, 2, 5, 1],
];

const canvasFields = (mode: string, blocks: Block[]): Field[] =>
  blocks.map(([key, label]) => ({ type: 'textarea', key, label, showIf: (d) => d.mode === mode }));

const LOG_ROWS = [
  ['goal', 'Cel ogólny'],
  ['purpose', 'Cel projektu'],
  ['outputs', 'Produkty / rezultaty'],
  ['activities', 'Działania'],
] as const;
const LOG_COLS = [
  ['Logic', 'Logika interwencji'],
  ['Indicators', 'Wskaźniki'],
  ['Sources', 'Źródła weryfikacji'],
  ['Assumptions', 'Założenia i ryzyka'],
] as const;

const TOC = [
  ['inputs', 'Zasoby (nakłady)'],
  ['activities', 'Działania'],
  ['outputs', 'Produkty'],
  ['outcomes', 'Rezultaty (zmiana u odbiorców)'],
  ['impact', 'Oddziaływanie'],
] as const;

export const organizationSlices: Record<string, Slice> = {
  moscow: {
    title: 'Elementy zakresu',
    fields: [
      list('items', 'Wymagania', 'wymaganie', [
        { type: 'text', key: 'name', label: 'Wymaganie' },
        { type: 'select', key: 'priority', label: 'Priorytet', options: MOSCOW },
        { type: 'number', key: 'effort', label: 'Nakład (punkty)', min: 0, initial: 1 },
        { type: 'textarea', key: 'why', label: 'Uzasadnienie' },
      ]),
    ],
    example: {
      items: example('m', [
        { name: 'Scenariusz warsztatu', priority: 'M', effort: 5, why: 'Bez niego nie ma zajęć.' },
        {
          name: 'Formularz ewaluacyjny',
          priority: 'M',
          effort: 2,
          why: 'Wymagany do sprawozdania.',
        },
        { name: 'Poradnik PDF', priority: 'S', effort: 3, why: 'Zwiększa trwałość efektów.' },
        { name: 'Film instruktażowy', priority: 'C', effort: 5, why: '' },
        { name: 'Aplikacja mobilna', priority: 'W', effort: 13, why: 'Poza budżetem tej edycji.' },
      ]),
    },
  },
  canvas: {
    title: 'Kanwa',
    fields: [
      select('mode', 'Rodzaj kanwy', pairs({ lean: 'Lean Canvas', bmc: 'Business Model Canvas' })),
      ...canvasFields('lean', LEAN),
      ...canvasFields('bmc', BMC),
    ],
    example: {
      mode: 'lean',
      leanProblem: 'Samorządy uczniowskie nie znają swoich praw\nBrak narzędzi pracy zespołowej',
      leanSegments: 'Samorządy szkół ponadpodstawowych\nOpiekunowie samorządów',
      leanUvp: 'Praktyczny warsztat prowadzony przez osoby z doświadczeniem w samorządzie',
      leanSolution: 'Warsztaty 90 min\nPoradnik ze scenariuszami',
      leanChannels: 'Szkoły\nMedia społecznościowe',
      leanRevenue: 'Dotacje\nDarowizny',
      leanCosts: 'Trenerzy\nMateriały\nKoordynacja',
      leanMetrics: 'Liczba przeszkolonych osób\nLiczba przyjętych regulaminów',
      leanAdvantage: 'Sieć kontaktów w organizacjach młodzieżowych',
    },
  },
  raci: {
    title: 'Macierz odpowiedzialności',
    fields: [
      list(
        'roles',
        'Role',
        'rolę',
        [{ type: 'text', key: 'name', label: 'Nazwa roli' }],
        'Używaj nazw ról zamiast imion i nazwisk.',
      ),
      list('tasks', 'Zadania', 'zadanie', [
        { type: 'text', key: 'name', label: 'Zadanie' },
        { type: 'cells', key: 'marks', label: 'Przydział', from: 'roles', options: RACI },
      ]),
    ],
    example: {
      roles: example('r', [
        { name: 'Zarząd' },
        { name: 'Koordynacja' },
        { name: 'Trenerzy' },
        { name: 'Komunikacja' },
      ]),
      tasks: example('z', [
        { name: 'Harmonogram i budżet', marks: { r1: 'A', r2: 'R', r3: 'C', r4: 'I' } },
        { name: 'Scenariusze warsztatów', marks: { r2: 'A', r3: 'R' } },
        { name: 'Promocja', marks: { r2: 'A', r4: 'R', r3: 'C' } },
      ]),
    },
  },
  kanban: {
    title: 'Tablica',
    fields: [
      number('wipDoing', 'Limit WIP „W trakcie” (0 = brak)', 0, 100),
      number('wipReview', 'Limit WIP „Do sprawdzenia” (0 = brak)', 0, 100),
      list('cards', 'Karty', 'kartę', [
        { type: 'text', key: 'name', label: 'Zadanie' },
        { type: 'select', key: 'column', label: 'Kolumna', options: COLUMNS },
        { type: 'text', key: 'owner', label: 'Wykonuje (rola)' },
        { type: 'text', key: 'due', label: 'Termin' },
      ]),
    ],
    example: {
      wipDoing: 3,
      wipReview: 2,
      cards: example('n', [
        { name: 'Zaproszenia do szkół', column: 'doing', owner: 'Koordynacja', due: '' },
        { name: 'Scenariusz nr 2', column: 'doing', owner: 'Trenerzy', due: '' },
        { name: 'Grafiki kampanii', column: 'review', owner: 'Komunikacja', due: '' },
        { name: 'Ankieta ewaluacyjna', column: 'todo', owner: 'Koordynacja', due: '' },
        { name: 'Harmonogram', column: 'done', owner: 'Koordynacja', due: '' },
      ]),
    },
  },
  skills: {
    title: 'Kompetencje zespołu',
    fields: [
      list(
        'people',
        'Osoby lub role',
        'osobę',
        [{ type: 'text', key: 'name', label: 'Pseudonim lub rola' }],
        'RODO: nie wpisuj nazwisk, jeśli plik ma trafić poza zespół.',
      ),
      list('skills', 'Kompetencje', 'kompetencję', [
        { type: 'text', key: 'name', label: 'Kompetencja' },
        {
          type: 'number',
          key: 'required',
          label: 'Ile osób potrzeba na poziomie ≥ 2',
          min: 0,
          initial: 1,
        },
        { type: 'cells', key: 'levels', label: 'Poziomy', from: 'people', options: LEVELS },
      ]),
    ],
    example: {
      people: example('o', [{ name: 'Osoba A' }, { name: 'Osoba B' }, { name: 'Osoba C' }]),
      skills: example('u', [
        { name: 'Prowadzenie warsztatów', required: 2, levels: { o1: '3', o2: '2', o3: '1' } },
        { name: 'Księgowość i rozliczenia', required: 2, levels: { o1: '1', o2: '2', o3: '0' } },
        {
          name: 'Grafika i media społecznościowe',
          required: 1,
          levels: { o1: '1', o2: '0', o3: '3' },
        },
      ]),
    },
  },
  logframe: {
    title: 'Matryca logiczna',
    fields: [
      ...LOG_ROWS.flatMap(([row, rowLabel]) =>
        LOG_COLS.map(([col, colLabel]): Field => ({
          type: 'textarea',
          key: `${row}${col}`,
          label: `${rowLabel}: ${colLabel.toLowerCase()}`,
        })),
      ),
      area('preconditions', 'Warunki wstępne'),
    ],
    example: {
      goalLogic: 'Większy udział młodzieży w życiu szkoły',
      goalIndicators: 'Odsetek szkół z aktywnym samorządem',
      goalSources: 'Ankiety w szkołach',
      purposeLogic: 'Samorządy działają według własnego regulaminu i planu',
      purposeIndicators: '6 z 8 samorządów przyjmuje plan działań do końca projektu',
      purposeSources: 'Protokoły samorządów',
      purposeAssumptions: 'Dyrekcje wspierają zmiany',
      outputsLogic: 'Przeprowadzone warsztaty i wydany poradnik',
      outputsIndicators: '8 warsztatów, 120 uczestników, 1 poradnik',
      outputsSources: 'Listy obecności, plik poradnika',
      outputsAssumptions: 'Frekwencja co najmniej 80%',
      activitiesLogic: 'Rekrutacja szkół, scenariusze, warsztaty, ewaluacja',
      activitiesIndicators: 'Nakłady: zespół, trenerzy, materiały, budżet',
      activitiesSources: 'Sprawozdanie finansowe',
      activitiesAssumptions: 'Terminowa wypłata dotacji',
      preconditions: 'Podpisana umowa dotacyjna',
    },
  },
  okr: {
    title: 'Cele i kluczowe rezultaty',
    fields: [
      text('period', 'Okres'),
      list('objectives', 'Cele (Objectives)', 'cel', [
        { type: 'text', key: 'name', label: 'Cel jakościowy' },
      ]),
      list('results', 'Kluczowe rezultaty', 'rezultat', [
        {
          type: 'ref',
          key: 'objective',
          label: 'Cel',
          slice: 'okr',
          field: 'objectives',
          labelKeys: ['name'],
        },
        { type: 'text', key: 'name', label: 'Rezultat mierzalny' },
        { type: 'number', key: 'start', label: 'Wartość początkowa', min: -1e9 },
        { type: 'number', key: 'target', label: 'Wartość docelowa', min: -1e9 },
        { type: 'number', key: 'current', label: 'Wartość bieżąca', min: -1e9 },
      ]),
    ],
    example: {
      period: 'I kwartał',
      objectives: example('q', [{ name: 'Zbudować rozpoznawalność warsztatów' }]),
      results: example('kr', [
        { objective: 'q1', name: 'Liczba zgłoszonych szkół', start: 0, target: 12, current: 7 },
        { objective: 'q1', name: 'Obserwujący profil', start: 200, target: 500, current: 320 },
      ]),
    },
  },
  kpi: {
    title: 'Wskaźniki',
    fields: [
      list('items', 'Karty KPI', 'wskaźnik', [
        { type: 'text', key: 'name', label: 'Nazwa' },
        { type: 'textarea', key: 'definition', label: 'Definicja i sposób liczenia' },
        { type: 'text', key: 'unit', label: 'Jednostka' },
        { type: 'number', key: 'start', label: 'Wartość bazowa', min: -1e9 },
        { type: 'number', key: 'target', label: 'Cel', min: -1e9 },
        { type: 'number', key: 'current', label: 'Wykonanie', min: -1e9 },
        { type: 'text', key: 'source', label: 'Źródło danych' },
        { type: 'text', key: 'frequency', label: 'Częstotliwość pomiaru' },
        { type: 'text', key: 'owner', label: 'Właściciel (rola)' },
      ]),
    ],
    example: {
      items: example('i', [
        {
          name: 'Liczba uczestników',
          definition: 'Unikalne osoby z list obecności',
          unit: 'os.',
          start: 0,
          target: 120,
          current: 75,
          source: 'Listy obecności',
          frequency: 'po każdym warsztacie',
          owner: 'Koordynacja',
        },
        {
          name: 'Średnia ocena warsztatu',
          definition: 'Średnia z ankiet w skali 1–5',
          unit: 'pkt',
          start: 1,
          target: 4.5,
          current: 4.3,
          source: 'Ankiety',
          frequency: 'miesięcznie',
          owner: 'Trenerzy',
        },
      ]),
    },
  },
  toc: {
    title: 'Teoria zmiany',
    fields: [
      area('problem', 'Problem i kontekst'),
      ...TOC.map(([key, label]) => area(key, label, 'Każdy element w osobnej linii.')),
      area('assumptions', 'Założenia (dlaczego jedno prowadzi do drugiego)'),
    ],
    example: {
      problem: 'Samorządy uczniowskie mają uprawnienia, z których nie korzystają.',
      inputs: 'Zespół i trenerzy\nDotacja\nPoradniki',
      activities: 'Warsztaty\nKonsultacje po warsztatach',
      outputs: '8 warsztatów\n1 poradnik',
      outcomes: 'Uczniowie znają prawa samorządu\nSamorządy planują pracę',
      impact: 'Większa partycypacja obywatelska młodych osób',
      assumptions:
        'Znajomość praw i narzędzi przekłada się na działanie, gdy szkoła daje na to przestrzeń.',
    },
  },
};

/** Cała kolumna tablicy przyjmuje upuszczane karty, także gdy jest pusta. */
const zones = (columns: Option[], group: string, w: number, h: number) =>
  columns.map((c, i) => (
    <DropZone key={`zone-${c.value}`} group={group + c.value} x={i * (w + 12)} w={w} h={h} />
  ));

function moscow(store: Store): Drawing {
  const items = rows(slice(store, 'moscow').items);
  const fills = [C.dangerSoft, C.warm, C.successSoft, C.cool];
  const W = 250;
  let height = 0;
  const nodes = MOSCOW.map((priority, col) => {
    const own = items.filter((r) => r.priority === priority.value);
    const effort = own.reduce((s, r) => s + num(r.effort), 0);
    const header: Card = {
      title: priority.label,
      body: [`Nakład: ${fmt(effort)} pkt`],
      fill: fills[col],
      accent: C.brand,
      group: `moscow.items?priority=${priority.value}`,
    };
    const cards = [
      header,
      ...own.map((r): Card => ({
        title: str(r.name),
        body: [`${fmt(num(r.effort))} pkt`, str(r.why)].filter(Boolean),
      })),
    ];
    let y = 0;
    const column = cards.map((card, i) => {
      const node = <CardBox key={i} x={col * (W + 12)} y={y} w={W} card={card} />;
      y += cardHeight(card, W) + 10;
      return node;
    });
    height = Math.max(height, y);
    return <g key={priority.value}>{column}</g>;
  });
  return {
    width: 4 * W + 36,
    height,
    content: [...zones(MOSCOW, 'moscow.items?priority=', W, height), ...nodes],
  };
}

function canvas(store: Store): Drawing {
  const data = slice(store, 'canvas');
  const blocks = data.mode === 'bmc' ? BMC : LEAN;
  const U = 108;
  const card = (key: string, label: string): Card => ({ title: label, body: lines(data[key]) });
  const heights = [160, 160, 140];
  for (const [key, label, , row, w, h] of blocks) {
    const needed = cardHeight(card(key, label), w * U - 4) + 8;
    const share = needed / h;
    for (let r = row; r < row + h; r++) heights[r] = Math.max(heights[r] ?? 0, share);
  }
  const top = (row: number) => heights.slice(0, row).reduce((a, b) => a + b, 0);
  return {
    width: 10 * U,
    height: top(3),
    content: blocks.map(([key, label, col, row, w, h]) => (
      <CardBox
        key={key}
        x={col * U + 2}
        y={top(row) + 2}
        w={w * U - 4}
        h={top(row + h) - top(row) - 4}
        card={card(key, label)}
      />
    )),
  };
}

function raci(store: Store): Drawing {
  const data = slice(store, 'raci');
  const roles = rows(data.roles);
  const tasks = rows(data.tasks);
  if (!roles.length || !tasks.length) return empty('Dodaj co najmniej jedną rolę i jedno zadanie.');
  const fills: Record<string, string> = { R: C.sky, A: C.ember, C: C.cream, I: C.cool };
  const w = Math.max(96, Math.min(140, 700 / roles.length));
  const t = table(
    [260, ...roles.map(() => w)],
    ['Zadanie', ...roles.map((r) => str(r.name))],
    tasks.map((task): Cell[] => [
      str(task.name),
      ...roles.map((role): Cell => {
        const mark = cells(task.marks)[role.id] ?? '';
        return { text: mark, fill: fills[mark], bold: true };
      }),
    ]),
  );
  return {
    width: t.width,
    height: t.bottom + 30,
    content: (
      <>
        {t.nodes}
        <Txt
          x={0}
          y={t.bottom + 10}
          size={12}
          text="R: wykonuje, A: ostatecznie odpowiada, C: konsultowany, I: informowany."
        />
      </>
    ),
  };
}

function raciCheck(store: Store): string[] {
  const data = slice(store, 'raci');
  const ids = rows(data.roles).map((r) => r.id);
  return rows(data.tasks).flatMap((task) => {
    const marks = ids.map((id) => cells(task.marks)[id]);
    const a = marks.filter((m) => m === 'A').length;
    const out: string[] = [];
    if (a !== 1) out.push(`„${str(task.name)}”: liczba ról A = ${a}, powinna wynosić 1.`);
    if (!marks.includes('R')) out.push(`„${str(task.name)}”: brak roli R (wykonującej).`);
    return out;
  });
}

const limits = (store: Store): Record<string, number> => {
  const data = slice(store, 'kanban');
  return { doing: num(data.wipDoing), review: num(data.wipReview) };
};

function kanban(store: Store): Drawing {
  const all = rows(slice(store, 'kanban').cards);
  const limit = limits(store);
  const W = 232;
  let height = 0;
  const nodes = COLUMNS.map((column, col) => {
    const own = all.filter((r) => r.column === column.value);
    const max = limit[column.value] ?? 0;
    const over = max > 0 && own.length > max;
    const x = col * (W + 12);
    let y = 0;
    const cards: Card[] = [
      {
        title: column.label,
        body: [max ? `${own.length} / limit ${max}` : `${own.length}`],
        fill: over ? C.dangerSoft : C.cool,
        accent: over ? C.danger : C.brand,
        group: `kanban.cards?column=${column.value}`,
      },
      ...own.map((r): Card => ({
        title: str(r.name),
        body: [str(r.owner), str(r.due)].filter(Boolean),
      })),
    ];
    const out = cards.map((card, i) => {
      const node = <CardBox key={i} x={x} y={y} w={W} card={card} />;
      y += cardHeight(card, W) + 10;
      return node;
    });
    height = Math.max(height, y);
    return <g key={column.value}>{out}</g>;
  });
  return {
    width: 4 * W + 36,
    height,
    content: [...zones(COLUMNS, 'kanban.cards?column=', W, height), ...nodes],
  };
}

function skillGaps(store: Store) {
  const data = slice(store, 'skills');
  const people = rows(data.people);
  return rows(data.skills).map((skill) => ({
    skill,
    able: people.filter((p) => Number(cells(skill.levels)[p.id] ?? 0) >= 2).length,
  }));
}

function skills(store: Store): Drawing {
  const people = rows(slice(store, 'skills').people);
  const gaps = skillGaps(store);
  if (!people.length || !gaps.length)
    return empty('Dodaj co najmniej jedną osobę i jedną kompetencję.');
  const fills = [C.surface, C.cool, C.sky, '#7fb0e6'];
  const w = Math.max(84, Math.min(130, 640 / people.length));
  const t = table(
    [260, ...people.map(() => w), 120],
    ['Kompetencja', ...people.map((p) => str(p.name)), 'Pokrycie'],
    gaps.map(({ skill, able }): Cell[] => {
      const required = num(skill.required);
      return [
        str(skill.name),
        ...people.map((p): Cell => {
          const level = cells(skill.levels)[p.id] ?? '0';
          return { text: level, fill: fills[Number(level)], bold: true };
        }),
        {
          text: `${able} / ${fmt(required)}`,
          fill: able < required ? C.dangerSoft : C.successSoft,
          bold: true,
        },
      ];
    }),
  );
  return {
    width: t.width,
    height: t.bottom + 30,
    content: (
      <>
        {t.nodes}
        <Txt
          x={0}
          y={t.bottom + 10}
          size={12}
          text="0: brak, 1: podstawy, 2: samodzielnie, 3: ekspercko."
        />
      </>
    ),
  };
}

function logframe(store: Store): Drawing {
  const data = slice(store, 'logframe');
  const t = table(
    [150, 230, 210, 190, 210],
    ['Poziom', ...LOG_COLS.map(([, label]) => label)],
    LOG_ROWS.map(([row, label]): Cell[] => [
      { text: label, bold: true, fill: C.cool },
      ...LOG_COLS.map(([col]) => str(data[`${row}${col}`])),
    ]),
  );
  const pre = str(data.preconditions);
  const card: Card = { title: 'Warunki wstępne', body: [pre], fill: C.warm };
  return {
    width: t.width,
    height: t.bottom + (pre ? 12 + cardHeight(card, t.width) : 0),
    content: (
      <>
        {t.nodes}
        {pre && <CardBox x={0} y={t.bottom + 12} w={t.width} card={card} />}
      </>
    ),
  };
}

function okr(store: Store): Drawing {
  const data = slice(store, 'okr');
  const objectives = rows(data.objectives);
  if (!objectives.length) return empty();
  const results = rows(data.results);
  const W = 820;
  let y = 0;
  const nodes = objectives.map((objective, i) => {
    const own = results.filter((r) => r.objective === objective.id);
    const scores = own.map((r) => progress(num(r.start), num(r.target), num(r.current)));
    const score = scores.length ? scores.reduce((a, b) => a + b, 0) / scores.length : 0;
    const cards: { x: number; card: Card }[] = [
      {
        x: 0,
        card: {
          title: `O${i + 1}: ${str(objective.name)}`,
          body: [`Postęp: ${Math.round(score * 100)}%`],
          fill: C.cool,
          accent: C.brand,
          bar: score,
        },
      },
      ...own.map((r, j) => ({
        x: 32,
        card: {
          title: `KR${j + 1}: ${str(r.name)}`,
          body: [
            `${fmt(num(r.start))} → ${fmt(num(r.target))}, obecnie ${fmt(num(r.current))} (${Math.round((scores[j] ?? 0) * 100)}%)`,
          ],
          bar: scores[j],
        },
      })),
    ];
    return (
      <g key={objective.id}>
        {cards.map(({ x, card }, k) => {
          const node = <CardBox key={k} x={x} y={y} w={W - x} card={card} />;
          y += cardHeight(card, W - x) + 10;
          return node;
        })}
      </g>
    );
  });
  return { width: W, height: y, content: nodes };
}

function kpi(store: Store): Drawing {
  const items = rows(slice(store, 'kpi').items);
  if (!items.length) return empty();
  const g = grid(
    items.map((r): Card => {
      const value = progress(num(r.start), num(r.target), num(r.current));
      const unit = str(r.unit);
      return {
        title: str(r.name),
        body: [
          str(r.definition),
          `Baza: ${fmt(num(r.start))} ${unit} · Cel: ${fmt(num(r.target))} ${unit}`,
          `Wykonanie: ${fmt(num(r.current))} ${unit} (${Math.round(value * 100)}% drogi do celu)`,
          str(r.source) && `Źródło: ${str(r.source)}`,
          str(r.frequency) && `Pomiar: ${str(r.frequency)}`,
          str(r.owner) && `Właściciel: ${str(r.owner)}`,
        ].filter(Boolean),
        bar: value,
      };
    }),
    Math.min(3, items.length),
    Math.min(3, items.length) * 320,
  );
  return { width: Math.min(3, items.length) * 320, height: g.bottom, content: g.nodes };
}

function toc(store: Store): Drawing {
  const data = slice(store, 'toc');
  const W = 190;
  const GAP = 28;
  const width = TOC.length * (W + GAP) - GAP;
  const problem: Card = { title: 'Problem i kontekst', body: [str(data.problem)], fill: C.warm };
  const assumptions: Card = {
    title: 'Założenia',
    body: [str(data.assumptions)],
    fill: C.warm,
    accent: C.brand,
  };
  const top = cardHeight(problem, width) + 18;
  const cards = TOC.map(([key, label]): Card => ({
    title: label,
    body: lines(data[key]).map((l) => `• ${l}`),
    fill: key === 'impact' ? C.successSoft : C.raised,
  }));
  const h = Math.max(160, ...cards.map((c) => cardHeight(c, W)));
  return {
    width,
    height: top + h + 18 + cardHeight(assumptions, width),
    content: (
      <>
        <CardBox x={0} y={0} w={width} card={problem} />
        {cards.map((card, i) => {
          const x = i * (W + GAP);
          return (
            <g key={card.title}>
              <CardBox x={x} y={top} w={W} h={h} card={card} />
              {i > 0 && (
                <Arrow d={`M${x - GAP + 4},${top + h / 2} H${x - 8}`} tip={[x - 2, top + h / 2]} />
              )}
            </g>
          );
        })}
        <CardBox x={0} y={top + h + 18} w={width} card={assumptions} />
      </>
    ),
  };
}

export const organizationTools: Tool[] = [
  {
    id: 'moscow',
    groups: { 'moscow.items': ['priority'] },
    name: 'MoSCoW',
    category: 'projekt',
    summary: 'Priorytety zakresu: Must, Should, Could, Won’t.',
    howTo: 'Przypisz priorytet i nakład. Elementy Must nie powinny przekraczać około 60% nakładu.',
    slices: ['moscow'],
    draw: moscow,
    check: (store) => {
      const items = rows(slice(store, 'moscow').items).filter((r) => r.priority !== 'W');
      const total = items.reduce((s, r) => s + num(r.effort), 0);
      const share = total
        ? (items.filter((r) => r.priority === 'M').reduce((s, r) => s + num(r.effort), 0) / total) *
          100
        : 0;
      return share > 60
        ? [`Must to ${fmt(share)}% planowanego nakładu (bez Won’t). Brakuje bufora.`]
        : [];
    },
  },
  {
    id: 'canvas',
    name: 'Lean Canvas / Business Model Canvas',
    category: 'projekt',
    summary: 'Model działania inicjatywy na jednej stronie.',
    howTo: 'Wybierz rodzaj kanwy. Każdy punkt wpisz w osobnej linii. Obie kanwy mają osobne pola.',
    slices: ['canvas'],
    draw: canvas,
  },
  {
    id: 'raci',
    name: 'Macierz RACI',
    category: 'projekt',
    summary: 'Kto wykonuje, odpowiada, konsultuje i jest informowany.',
    howTo: 'Dodaj role, potem zadania. Każde zadanie ma dokładnie jedno A i co najmniej jedno R.',
    slices: ['raci'],
    draw: raci,
    check: raciCheck,
  },
  {
    id: 'kanban',
    groups: { 'kanban.cards': ['column'] },
    name: 'Tablica Kanban z limitem WIP',
    category: 'projekt',
    summary: 'Przepływ pracy z limitami zadań w toku.',
    howTo:
      'Przeciągnij kartę uchwytem do innej kolumny albo zmień kolumnę w okienku karty. Przekroczony limit WIP jest oznaczony na czerwono.',
    slices: ['kanban'],
    draw: kanban,
    check: (store) => {
      const limit = limits(store);
      return COLUMNS.flatMap((c) => {
        const count = rows(slice(store, 'kanban').cards).filter((r) => r.column === c.value).length;
        const max = limit[c.value] ?? 0;
        return max && count > max
          ? [`Przekroczony limit WIP w kolumnie „${c.label}”: ${count} / ${max}.`]
          : [];
      });
    },
  },
  {
    id: 'matryca-kompetencji',
    name: 'Matryca kompetencji',
    category: 'projekt',
    summary: 'Poziomy umiejętności zespołu i luki.',
    howTo: 'Oceń poziomy 0–3. Pokrycie pokazuje, ile osób pracuje samodzielnie względem potrzeby.',
    slices: ['skills'],
    draw: skills,
    check: (store) =>
      skillGaps(store)
        .filter((g) => g.able < num(g.skill.required))
        .map((g) => `Luka: „${str(g.skill.name)}” (${g.able} z ${fmt(num(g.skill.required))}).`),
  },
  {
    id: 'logframe',
    name: 'Matryca logiczna (Logframe)',
    category: 'projekt',
    summary: 'Cele, wskaźniki, źródła weryfikacji i założenia.',
    howTo:
      'Czytaj od dołu: działania dają produkty, produkty dają cel projektu, przy spełnionych założeniach.',
    slices: ['logframe'],
    draw: logframe,
  },
  {
    id: 'okr',
    groups: { 'okr.results': ['objective'] },
    name: 'OKR',
    category: 'projekt',
    summary: 'Cele i mierzalne kluczowe rezultaty z postępem.',
    howTo: 'Dla każdego celu dodaj 2–5 rezultatów z wartością początkową, docelową i bieżącą.',
    slices: ['okr'],
    draw: okr,
  },
  {
    id: 'karta-kpi',
    name: 'Karta KPI',
    category: 'projekt',
    summary: 'Definicja, baza, cel, źródło i właściciel wskaźnika.',
    howTo: 'Opisz wskaźnik tak, aby inna osoba policzyła go tak samo.',
    slices: ['kpi'],
    draw: kpi,
  },
  {
    id: 'teoria-zmiany',
    name: 'Teoria zmiany',
    category: 'projekt',
    summary: 'Łańcuch: zasoby, działania, produkty, rezultaty, oddziaływanie.',
    howTo: 'Zacznij od oddziaływania i cofaj się. Zapisz założenia łączące ogniwa.',
    slices: ['toc'],
    draw: toc,
  },
];
