import { compareWbs, computeCba, computeEvm, contributionGap, inWbsBranch } from '../calc';
import { Arrow, Box, C, empty, table, Txt, wrap, type Cell } from '../draw';
import { area, example, list, number, opts, pairs, select } from '../fields';
import { plain } from '../marks';
import type { Drawing, Row, Slice, Store, Tool } from '../types';
import { fmt, num, pln, rows, slice, str } from '../values';

const CATEGORIES = opts(
  'Personel',
  'Usługi zewnętrzne',
  'Materiały',
  'Sprzęt',
  'Promocja',
  'Koszty administracyjne',
  'Inne',
);
const SOURCES = opts('Dotacja', 'Wkład własny finansowy', 'Wkład osobowy / rzeczowy');
const SCALE = opts('1', '2', '3', '4', '5');

export const financeSlices: Record<string, Slice> = {
  wbs: {
    title: 'Struktura podziału prac (WBS)',
    fields: [
      list(
        'items',
        'Elementy WBS',
        'element',
        [
          { type: 'text', key: 'code', label: 'Kod (np. 1.2)', raw: true },
          { type: 'text', key: 'name', label: 'Nazwa' },
          { type: 'text', key: 'owner', label: 'Odpowiedzialny (rola)' },
          { type: 'number', key: 'hours', label: 'Godziny', min: 0 },
          { type: 'text', key: 'deliverable', label: 'Produkt' },
        ],
        'Hierarchia wynika z kodu: 1 → 1.1 → 1.1.1.',
      ),
    ],
    example: {
      items: example('w', [
        {
          code: '1',
          name: 'Zarządzanie projektem',
          owner: 'Koordynacja',
          hours: 0,
          deliverable: '',
        },
        {
          code: '1.1',
          name: 'Plan i monitoring',
          owner: 'Koordynacja',
          hours: 40,
          deliverable: 'Harmonogram',
        },
        { code: '2', name: 'Warsztaty', owner: 'Zespół merytoryczny', hours: 0, deliverable: '' },
        {
          code: '2.1',
          name: 'Scenariusze',
          owner: 'Trenerzy',
          hours: 30,
          deliverable: '2 scenariusze',
        },
        {
          code: '2.2',
          name: 'Realizacja',
          owner: 'Trenerzy',
          hours: 48,
          deliverable: '8 warsztatów',
        },
        { code: '3', name: 'Promocja', owner: 'Komunikacja', hours: 24, deliverable: 'Kampania' },
      ]),
    },
  },
  costs: {
    title: 'Pozycje kosztorysu',
    fields: [
      list('items', 'Koszty', 'koszt', [
        {
          type: 'ref',
          key: 'wbs',
          label: 'Element WBS',
          slice: 'wbs',
          field: 'items',
          labelKeys: ['code', 'name'],
        },
        { type: 'text', key: 'name', label: 'Nazwa kosztu' },
        { type: 'select', key: 'category', label: 'Kategoria', options: CATEGORIES },
        { type: 'select', key: 'source', label: 'Źródło finansowania', options: SOURCES },
        { type: 'text', key: 'unit', label: 'Jednostka' },
        { type: 'number', key: 'qty', label: 'Liczba', min: 0, initial: 1 },
        { type: 'number', key: 'price', label: 'Cena jednostkowa (zł)', min: 0 },
      ]),
    ],
    example: {
      items: example('c', [
        {
          wbs: 'w2',
          name: 'Koordynacja',
          category: 'Personel',
          source: 'Dotacja',
          unit: 'mies.',
          qty: 6,
          price: 1500,
        },
        {
          wbs: 'w4',
          name: 'Opracowanie scenariuszy',
          category: 'Usługi zewnętrzne',
          source: 'Dotacja',
          unit: 'szt.',
          qty: 2,
          price: 800,
        },
        {
          wbs: 'w5',
          name: 'Trener',
          category: 'Personel',
          source: 'Dotacja',
          unit: 'godz.',
          qty: 48,
          price: 120,
        },
        {
          wbs: 'w5',
          name: 'Wolontariat',
          category: 'Personel',
          source: 'Wkład osobowy / rzeczowy',
          unit: 'godz.',
          qty: 40,
          price: 50,
        },
        {
          wbs: 'w5',
          name: 'Materiały warsztatowe',
          category: 'Materiały',
          source: 'Wkład własny finansowy',
          unit: 'zestaw',
          qty: 8,
          price: 90,
        },
        {
          wbs: 'w6',
          name: 'Kampania w mediach społecznościowych',
          category: 'Promocja',
          source: 'Dotacja',
          unit: 'szt.',
          qty: 1,
          price: 1200,
        },
      ]),
    },
  },
  budget: {
    title: 'Limit i podział top-down',
    fields: [
      number('total', 'Budżet całkowity narzucony z góry (zł)'),
      list('shares', 'Podział na kategorie', 'kategorię', [
        { type: 'select', key: 'category', label: 'Kategoria', options: CATEGORIES },
        { type: 'number', key: 'pct', label: 'Udział (%)', min: 0, max: 100 },
      ]),
    ],
    example: {
      total: 20000,
      shares: example('s', [
        { category: 'Personel', pct: 65 },
        { category: 'Usługi zewnętrzne', pct: 10 },
        { category: 'Materiały', pct: 10 },
        { category: 'Promocja', pct: 10 },
        { category: 'Koszty administracyjne', pct: 5 },
      ]),
    },
  },
  cba: {
    title: 'Koszty i korzyści',
    fields: [
      number('rate', 'Stopa dyskontowa (% rocznie)', 0, 100),
      list('items', 'Przepływy', 'pozycję', [
        { type: 'text', key: 'name', label: 'Nazwa' },
        {
          type: 'select',
          key: 'kind',
          label: 'Rodzaj',
          options: pairs({ cost: 'Koszt', benefit: 'Korzyść' }),
        },
        { type: 'number', key: 'year', label: 'Rok (0 = start)', min: 0, max: 30 },
        { type: 'number', key: 'amount', label: 'Kwota (zł)', min: 0 },
      ]),
    ],
    example: {
      rate: 4,
      items: example('b', [
        { name: 'Zakup sprzętu', kind: 'cost', year: 0, amount: 12000 },
        { name: 'Utrzymanie', kind: 'cost', year: 1, amount: 1500 },
        { name: 'Utrzymanie', kind: 'cost', year: 2, amount: 1500 },
        { name: 'Oszczędność na wynajmie', kind: 'benefit', year: 1, amount: 7000 },
        { name: 'Oszczędność na wynajmie', kind: 'benefit', year: 2, amount: 8000 },
      ]),
    },
  },
  evm: {
    title: 'Dane wartości wypracowanej',
    fields: [
      number('bac', 'BAC: budżet całkowity (zł)'),
      list('periods', 'Okresy (wartości narastająco)', 'okres', [
        { type: 'text', key: 'label', label: 'Okres' },
        { type: 'number', key: 'pv', label: 'PV: planowana (zł)', min: 0 },
        { type: 'number', key: 'ev', label: 'EV: wypracowana (zł)', min: 0 },
        { type: 'number', key: 'ac', label: 'AC: koszt rzeczywisty (zł)', min: 0 },
      ]),
    ],
    example: {
      bac: 20000,
      periods: example('p', [
        { label: 'Mies. 1', pv: 3000, ev: 2800, ac: 2700 },
        { label: 'Mies. 2', pv: 7000, ev: 6200, ac: 6800 },
        { label: 'Mies. 3', pv: 11000, ev: 10000, ac: 10900 },
      ]),
    },
  },
  risks: {
    title: 'Ryzyka',
    fields: [
      list('items', 'Ryzyka', 'ryzyko', [
        { type: 'textarea', key: 'name', label: 'Ryzyko' },
        { type: 'select', key: 'p', label: 'Prawdopodobieństwo (1–5)', options: SCALE },
        { type: 'select', key: 'i', label: 'Skutek (1–5)', options: SCALE },
        { type: 'number', key: 'pct', label: 'Prawdopodobieństwo (%)', min: 0, max: 100 },
        { type: 'number', key: 'cost', label: 'Koszt wystąpienia (zł)', min: 0 },
        {
          type: 'select',
          key: 'response',
          label: 'Strategia',
          options: opts('Redukcja', 'Unikanie', 'Transfer', 'Akceptacja'),
        },
        { type: 'textarea', key: 'action', label: 'Działanie' },
        { type: 'text', key: 'owner', label: 'Właściciel (rola)' },
      ]),
    ],
    example: {
      items: example('k', [
        {
          name: 'Szkoły rezygnują z udziału',
          p: '3',
          i: '4',
          pct: 30,
          cost: 2000,
          response: 'Redukcja',
          action: 'Lista rezerwowa szkół',
          owner: 'Koordynacja',
        },
        {
          name: 'Choroba trenera',
          p: '2',
          i: '3',
          pct: 20,
          cost: 1200,
          response: 'Redukcja',
          action: 'Drugi trener na zastępstwo',
          owner: 'Zespół merytoryczny',
        },
        {
          name: 'Opóźnienie transzy dotacji',
          p: '2',
          i: '5',
          pct: 15,
          cost: 500,
          response: 'Akceptacja',
          action: 'Przesunięcie płatności',
          owner: 'Zarząd',
        },
      ]),
    },
  },
  reserve: {
    title: 'Parametry rezerwy',
    fields: [
      select(
        'source',
        'Podstawa obliczeń',
        pairs({ costs: 'Suma z kosztorysu', manual: 'Kwota wpisana ręcznie' }),
      ),
      {
        type: 'number',
        key: 'base',
        label: 'Kwota bazowa (zł)',
        min: 0,
        showIf: (d) => d.source === 'manual',
      },
      number('management', 'Rezerwa zarządcza (% podstawy)', 0, 100),
      area('notes', 'Zasady uruchamiania rezerwy'),
    ],
    example: {
      source: 'costs',
      base: 0,
      management: 5,
      notes: 'Uruchomienie rezerwy zarządczej wymaga uchwały zarządu.',
    },
  },
};

const value = (r: Row) => num(r.qty) * num(r.price);

export const contributionSlices: Record<string, Slice> = {
  contribution: {
    title: 'Wymagania z regulaminu konkursu',
    fields: [
      select(
        'basis',
        'Procenty liczone od',
        pairs({ total: 'całkowitej wartości projektu', grant: 'kwoty dotacji' }),
      ),
      number('minOwn', 'Minimalny wkład własny łącznie (%, 0 = brak)', 0, 1000),
      number('minCash', 'Minimalny wkład finansowy (%, 0 = brak)', 0, 1000),
      number('maxAdmin', 'Maksymalne koszty administracyjne (%, 0 = brak)', 0, 100),
      number('maxGrant', 'Maksymalna kwota dotacji (zł, 0 = brak)'),
      number('rate', 'Stawka godziny wolontariatu (zł, 0 = brak)'),
    ],
    example: { basis: 'total', minOwn: 15, minCash: 2, maxAdmin: 10, maxGrant: 18000, rate: 50 },
  },
};
const costItems = (store: Store) => rows(slice(store, 'costs').items);
const sum = (items: Row[]) => items.reduce((s, r) => s + value(r), 0);
const wbsItems = (store: Store) =>
  [...rows(slice(store, 'wbs').items)].sort((a, b) => compareWbs(str(a.code), str(b.code)));

const wbsCheck = (store: Store): string[] => {
  const codes = wbsItems(store).map((r) => str(r.code));
  const out: string[] = [];
  if (codes.some((c) => !/^\d+(\.\d+)*$/.test(c)))
    out.push('Kody WBS zapisuj liczbowo z kropkami, np. 1, 1.1, 2.3.1.');
  const duplicates = [...new Set(codes.filter((c, i) => c && codes.indexOf(c) !== i))];
  if (duplicates.length) out.push(`Powtórzone kody WBS: ${duplicates.join(', ')}.`);
  const orphans = codes.filter(
    (c) => c.includes('.') && !codes.includes(c.slice(0, c.lastIndexOf('.'))),
  );
  if (orphans.length) out.push(`Brak elementu nadrzędnego dla: ${orphans.join(', ')}.`);
  return out;
};

function wbs(store: Store): Drawing {
  const items = wbsItems(store);
  if (!items.length) return empty();
  const depth = (r: Row) => str(r.code).split('.').length;
  const roots = items.filter(
    (r) => depth(r) === 1 || !items.some((p) => p !== r && inWbsBranch(str(r.code), str(p.code))),
  );
  const W = 220;
  const GAP = 18;
  const width = Math.max(1, roots.length) * (W + GAP) - GAP;
  const hoursOf = (code: string) =>
    items.filter((r) => inWbsBranch(str(r.code), code)).reduce((s, r) => s + num(r.hours), 0);
  let height = 0;
  const columns = roots.map((root, i) => {
    const x = i * (W + GAP);
    let y = 84;
    const branch = items.filter(
      (r) => r === root || (str(root.code) && str(r.code).startsWith(`${str(root.code)}.`)),
    );
    const nodes = branch.map((r) => {
      const indent = r === root ? 0 : Math.min(3, depth(r) - 1) * 14;
      const w = W - indent;
      const title = wrap(`${str(r.code)}  ${str(r.name)}`, w - 16, 13, 600);
      const meta = [str(r.owner), `${fmt(hoursOf(str(r.code)))} h`, str(r.deliverable)]
        .filter((part) => plain(part))
        .join(' · ');
      const sub = wrap(meta, w - 16, 11);
      const h = title.length * 18 + sub.length * 15 + 16;
      const node = (
        <g key={r.id} data-row={`wbs.items.${r.id}`}>
          <Box
            x={x + indent}
            y={y}
            w={w}
            h={h}
            fill={r === root ? C.cool : C.raised}
            stroke={r === root ? C.brand : C.line}
          />
          <Txt x={x + indent + 8} y={y + 6} text={title.join('\n')} width={w - 12} weight={600} />
          <Txt
            x={x + indent + 8}
            y={y + 8 + title.length * 18}
            text={meta}
            width={w - 16}
            size={11}
            fill={C.muted}
          />
        </g>
      );
      y += h + 10;
      return node;
    });
    height = Math.max(height, y);
    return (
      <g key={root.id}>
        <path
          d={`M${width / 2},44 V64 H${x + W / 2} V84`}
          fill="none"
          stroke={C.brand}
          strokeWidth={1.4}
        />
        {nodes}
      </g>
    );
  });
  const project = str(slice(store, 'meta').project) || 'Projekt';
  return {
    width,
    height,
    content: (
      <>
        {columns}
        <Box x={width / 2 - 150} y={0} w={300} h={44} fill={C.brand} stroke={C.brand} />
        <Txt
          x={width / 2}
          y={13}
          text={wrap(project, 280, 14, 700)[0] ?? ''}
          size={14}
          weight={700}
          fill={C.white}
          anchor="middle"
        />
      </>
    ),
  };
}

function estimate(store: Store): Drawing {
  const costs = costItems(store);
  const items = wbsItems(store);
  if (!costs.length) return empty();
  const known = new Set(items.map((r) => r.id));
  const body: Cell[][] = [];
  const line = (r: Row): Cell[] => [
    '',
    str(r.name),
    str(r.category),
    str(r.source),
    `${fmt(num(r.qty))} ${str(r.unit)}`,
    pln(num(r.price)),
    pln(value(r)),
  ];
  for (const element of items) {
    const code = str(element.code);
    const own = costs.filter((c) => c.wbs === element.id);
    const inBranch = new Set(items.filter((r) => inWbsBranch(str(r.code), code)).map((r) => r.id));
    const branch = costs.filter((c) => inBranch.has(str(c.wbs)));
    if (!branch.length) continue;
    const head = (t: string, bold = true): Cell => ({ text: t, fill: C.cool, bold });
    body.push([
      head(code),
      head(str(element.name)),
      head(''),
      head(''),
      head(''),
      head(''),
      head(pln(sum(branch))),
    ]);
    body.push(...own.map(line));
  }
  const loose = costs.filter((c) => !known.has(str(c.wbs)));
  if (loose.length) {
    body.push([
      { text: '—', bold: true },
      { text: 'Bez przypisania do WBS', bold: true },
      '',
      '',
      '',
      '',
      { text: pln(sum(loose)), bold: true },
    ]);
    body.push(...loose.map(line));
  }
  const total = sum(costs);
  const totalRow = (label: string, amount: number): Cell[] => [
    '',
    { text: label, bold: true },
    '',
    '',
    '',
    { text: total ? `${fmt((amount / total) * 100)}%` : '', bold: true },
    { text: pln(amount), bold: true },
  ];
  for (const s of SOURCES)
    body.push(totalRow(s.label, sum(costs.filter((c) => c.source === s.value))));
  body.push(totalRow('RAZEM', total));
  const t = table(
    [50, 240, 150, 150, 90, 100, 110],
    ['WBS', 'Pozycja', 'Kategoria', 'Źródło', 'Liczba', 'Cena', 'Wartość'],
    body,
  );
  return { width: t.width, height: t.bottom, content: t.nodes };
}

function budgetRows(store: Store) {
  const budget = slice(store, 'budget');
  const total = num(budget.total);
  const costs = costItems(store);
  return CATEGORIES.map(({ value: category }) => {
    const pct = rows(budget.shares)
      .filter((r) => r.category === category)
      .reduce((s, r) => s + num(r.pct), 0);
    return {
      category,
      pct,
      top: (total * pct) / 100,
      bottom: sum(costs.filter((c) => c.category === category)),
    };
  }).filter((r) => r.pct || r.bottom);
}

function budgeting(store: Store): Drawing {
  const data = budgetRows(store);
  if (!data.length) return empty();
  const total = num(slice(store, 'budget').total);
  const bottom = data.reduce((s, r) => s + r.bottom, 0);
  const top = data.reduce((s, r) => s + r.top, 0);
  const diff = (d: number, bold = false): Cell => ({
    text: pln(d),
    color: d < 0 ? C.danger : C.success,
    bold,
  });
  const t = table(
    [220, 90, 150, 150, 150],
    ['Kategoria', 'Udział', 'Top-down (limit)', 'Bottom-up (kosztorys)', 'Różnica (limit − koszt)'],
    [
      ...data.map((r): Cell[] => [
        r.category,
        `${fmt(r.pct)}%`,
        pln(r.top),
        pln(r.bottom),
        diff(r.top - r.bottom),
      ]),
      [
        { text: 'RAZEM', bold: true },
        { text: `${fmt(data.reduce((s, r) => s + r.pct, 0))}%`, bold: true },
        { text: pln(top), bold: true },
        { text: pln(bottom), bold: true },
        diff(top - bottom, true),
      ],
    ],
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
          weight={600}
          text={`Limit: ${pln(total)}. Zapotrzebowanie z kosztorysu: ${pln(bottom)}.`}
        />
      </>
    ),
  };
}

type Series = { label: string; color: string; values: number[] };

function lineChart(labels: string[], series: Series[], top: number): Drawing {
  const W = 760;
  const H = 260;
  const LEFT = 84;
  const all = series.flatMap((s) => s.values);
  // Skala z „okrągłymi” podziałkami, zawsze obejmująca zero.
  const low = Math.min(0, ...all);
  const high = Math.max(0, ...all);
  const raw = (high - low || 1) / 4;
  const base = 10 ** Math.floor(Math.log10(raw));
  const unit = base * ([1, 2, 2.5, 5, 10].find((m) => m * base >= raw) ?? 10);
  const min = Math.floor(low / unit) * unit;
  const max = Math.max(min + unit, Math.ceil(high / unit) * unit);
  const ticks = Array.from(
    { length: Math.round((max - min) / unit) + 1 },
    (_, i) => min + i * unit,
  );
  const x = (i: number) =>
    LEFT + (labels.length > 1 ? (i * (W - LEFT - 30)) / (labels.length - 1) : (W - LEFT) / 2);
  const y = (v: number) => top + 10 + ((max - v) / (max - min)) * (H - 40);
  const every = Math.ceil(labels.length / 12);
  return {
    width: W,
    height: top + H + 40,
    content: (
      <>
        {ticks.map((v) => (
          <g key={v}>
            <line x1={LEFT} x2={W - 10} y1={y(v)} y2={y(v)} stroke={C.line} />
            <Txt
              x={LEFT - 8}
              y={y(v) - 8}
              text={fmt(Math.round(v))}
              size={11}
              anchor="end"
              fill={C.muted}
            />
          </g>
        ))}
        {labels.map((l, i) =>
          i % every ? null : (
            <Txt key={i} x={x(i)} y={top + H - 22} text={l} size={11} anchor="middle" />
          ),
        )}
        {series.map((s, k) => (
          <g key={s.label}>
            <polyline
              points={s.values.map((v, i) => `${x(i)},${y(v)}`).join(' ')}
              fill="none"
              stroke={s.color}
              strokeWidth={2.5}
              strokeDasharray={k === 2 ? '6 4' : undefined}
            />
            {s.values.map((v, i) => (
              <circle key={i} cx={x(i)} cy={y(v)} r={3.5} fill={s.color} />
            ))}
            <Box
              x={LEFT + k * 190}
              y={top + H + 8}
              w={14}
              h={14}
              r={3}
              fill={s.color}
              stroke="none"
            />
            <Txt x={LEFT + k * 190 + 20} y={top + H + 6} text={s.label} size={12} />
          </g>
        ))}
      </>
    ),
  };
}

function withChart(t: ReturnType<typeof table>, chart: Drawing): Drawing {
  return {
    width: Math.max(t.width, chart.width),
    height: chart.height,
    content: (
      <>
        {t.nodes}
        {chart.content}
      </>
    ),
  };
}

function evm(store: Store): Drawing {
  const data = slice(store, 'evm');
  const periods = rows(data.periods);
  const last = periods.at(-1);
  if (!last) return empty();
  const bac = num(data.bac);
  const r = computeEvm(bac, num(last.pv), num(last.ev), num(last.ac));
  const state = (bad: boolean, good: string, poor: string): Cell => ({
    text: bad ? poor : good,
    color: bad ? C.danger : C.success,
    bold: true,
  });
  const t = table(
    [280, 140, 340],
    [`Wskaźnik (stan: ${str(last.label) || 'ostatni okres'})`, 'Wartość', 'Interpretacja'],
    [
      ['CV = EV − AC', pln(r.cv), state(r.cv < 0, 'w budżecie', 'przekroczenie kosztów')],
      ['SV = EV − PV', pln(r.sv), state(r.sv < 0, 'zgodnie z planem lub przed', 'opóźnienie')],
      [
        'CPI = EV / AC',
        fmt(r.cpi),
        state(r.cpi < 1, '≥ 1: koszt pod kontrolą', '< 1: drożej niż plan'),
      ],
      [
        'SPI = EV / PV',
        fmt(r.spi),
        state(r.spi < 1, '≥ 1: tempo wystarczające', '< 1: wolniej niż plan'),
      ],
      ['EAC = BAC / CPI', pln(r.eac), 'prognoza kosztu całkowitego przy obecnym CPI'],
      ['ETC = EAC − AC', pln(r.etc), 'pozostało do wydania'],
      [
        'VAC = BAC − EAC',
        pln(r.vac),
        state(r.vac < 0, 'prognozowana nadwyżka', 'prognozowany niedobór'),
      ],
      ['TCPI = (BAC − EV) / (BAC − AC)', fmt(r.tcpi), 'wymagana wydajność, by zmieścić się w BAC'],
    ],
  );
  return withChart(
    t,
    lineChart(
      periods.map((p) => str(p.label)),
      [
        { label: 'EV: wypracowana', color: C.success, values: periods.map((p) => num(p.ev)) },
        { label: 'AC: koszt rzeczywisty', color: C.danger, values: periods.map((p) => num(p.ac)) },
        { label: 'PV: planowana', color: C.brand, values: periods.map((p) => num(p.pv)) },
      ],
      t.bottom + 20,
    ),
  );
}

function cba(store: Store): Drawing {
  const data = slice(store, 'cba');
  const items = rows(data.items);
  if (!items.length) return empty();
  const r = computeCba(items, num(data.rate));
  const t = table(
    [90, 180, 180, 220],
    ['Rok', 'Korzyści (PV)', 'Koszty (PV)', 'Skumulowane saldo (PV)'],
    [
      ...r.years.map((y): Cell[] => [
        `${y.year}`,
        pln(y.benefits),
        pln(y.costs),
        { text: pln(y.cumulative), color: y.cumulative < 0 ? C.danger : C.success },
      ]),
      [
        { text: 'Wynik', bold: true },
        { text: `NPV: ${pln(r.npv)}`, bold: true },
        { text: `BCR: ${fmt(r.bcr)}`, bold: true },
        {
          text: `Zwrot: ${r.payback === null ? 'brak w okresie analizy' : `rok ${r.payback}`}`,
          bold: true,
        },
      ],
    ],
  );
  return withChart(
    t,
    lineChart(
      r.years.map((y) => `rok ${y.year}`),
      [{ label: 'Skumulowane saldo', color: C.brand, values: r.years.map((y) => y.cumulative) }],
      t.bottom + 20,
    ),
  );
}

const riskItems = (store: Store) => rows(slice(store, 'risks').items);
const heat = (score: number) => (score >= 15 ? C.dangerSoft : score >= 8 ? C.cream : C.successSoft);

function riskRegister(store: Store): Drawing {
  const items = riskItems(store);
  if (!items.length) return empty();
  const CELL = 76;
  const LEFT = 60;
  const matrix = [5, 4, 3, 2, 1].flatMap((p, row) =>
    [1, 2, 3, 4, 5].map((i, col) => {
      const ids = items
        .map((r, n) => (r.p === `${p}` && r.i === `${i}` ? `R${n + 1}` : ''))
        .filter(Boolean)
        .join(' ');
      return (
        <g key={`${p}-${i}`}>
          <Box
            x={LEFT + col * CELL}
            y={row * CELL * 0.6}
            w={CELL}
            h={CELL * 0.6}
            r={0}
            fill={heat(p * i)}
            stroke={C.white}
            sw={2}
          />
          <Txt
            x={LEFT + col * CELL + CELL / 2}
            y={row * CELL * 0.6 + 4}
            text={ids}
            width={CELL - 6}
            size={11}
            weight={700}
            anchor="middle"
          />
        </g>
      );
    }),
  );
  const axisY = 5 * CELL * 0.6;
  const t = table(
    [44, 220, 56, 110, 220, 120, 110],
    ['ID', 'Ryzyko', 'P×S', 'Strategia', 'Działanie', 'Właściciel', 'EMV'],
    items.map((r, n): Cell[] => {
      const score = Number(r.p) * Number(r.i);
      return [
        `R${n + 1}`,
        str(r.name),
        { text: `${score}`, fill: heat(score), bold: true },
        str(r.response),
        str(r.action),
        str(r.owner),
        pln((num(r.pct) / 100) * num(r.cost)),
      ];
    }),
    axisY + 50,
  );
  return {
    width: t.width,
    height: t.bottom,
    content: (
      <>
        {matrix}
        {[5, 4, 3, 2, 1].map((p, row) => (
          <Txt
            key={p}
            x={LEFT - 10}
            y={row * CELL * 0.6 + 14}
            text={`P${p}`}
            anchor="end"
            size={12}
          />
        ))}
        {[1, 2, 3, 4, 5].map((i, col) => (
          <Txt
            key={i}
            x={LEFT + col * CELL + CELL / 2}
            y={axisY + 6}
            text={`S${i}`}
            anchor="middle"
            size={12}
          />
        ))}
        <Txt
          x={LEFT}
          y={axisY + 24}
          text="P: prawdopodobieństwo, S: skutek"
          size={11}
          fill={C.muted}
        />
        {t.nodes}
      </>
    ),
  };
}

function reserveValues(store: Store) {
  const data = slice(store, 'reserve');
  const base = data.source === 'manual' ? num(data.base) : sum(costItems(store));
  const contingency = riskItems(store).reduce((s, r) => s + (num(r.pct) / 100) * num(r.cost), 0);
  const management = (base * num(data.management)) / 100;
  return {
    base,
    contingency,
    management,
    baseline: base + contingency,
    total: base + contingency + management,
  };
}

function reserve(store: Store): Drawing {
  const v = reserveValues(store);
  if (!v.total) return empty();
  const W = 190;
  const steps = [
    ['Koszty zadań', v.base, C.cool],
    ['+ Rezerwa na ryzyka (EMV)', v.contingency, C.cream],
    ['= Plan bazowy kosztów', v.baseline, C.cool],
    ['+ Rezerwa zarządcza', v.management, C.warm],
    ['= Budżet projektu', v.total, C.successSoft],
  ] as const;
  const t = table(
    [360, 80, 140, 160],
    ['Ryzyko', '%', 'Koszt', 'EMV'],
    riskItems(store).map((r): Cell[] => [
      str(r.name),
      `${fmt(num(r.pct))}%`,
      pln(num(r.cost)),
      pln((num(r.pct) / 100) * num(r.cost)),
    ]),
    130,
  );
  return {
    width: steps.length * (W + 16) - 16,
    height: t.bottom,
    content: (
      <>
        {steps.map(([label, amount, fill], i) => (
          <g key={label}>
            <Box x={i * (W + 16)} y={0} w={W} h={96} fill={fill} />
            <Txt x={i * (W + 16) + 12} y={10} text={label} width={W - 24} weight={600} />
            <Txt
              x={i * (W + 16) + 12}
              y={60}
              text={pln(amount)}
              size={18}
              weight={700}
              fill={C.brand}
              head
            />
            {i > 0 && <Arrow d={`M${i * (W + 16) - 16},48 h8`} tip={[i * (W + 16), 48]} />}
          </g>
        ))}
        {t.nodes}
      </>
    ),
  };
}

function costCsv(store: Store): (string | number)[][] {
  const items = wbsItems(store);
  const elements = new Map(items.map((r, i) => [r.id, { row: r, order: i }]));
  const costs = [...costItems(store)].sort(
    (a, b) =>
      (elements.get(str(a.wbs))?.order ?? items.length) -
      (elements.get(str(b.wbs))?.order ?? items.length),
  );
  return [
    [
      'Kod WBS',
      'Element WBS',
      'Pozycja',
      'Kategoria',
      'Źródło',
      'Jednostka',
      'Liczba',
      'Cena jednostkowa (zł)',
      'Wartość (zł)',
    ],
    ...costs.map((c) => {
      const element = elements.get(str(c.wbs))?.row;
      return [
        str(element?.code),
        str(element?.name),
        str(c.name),
        str(c.category),
        str(c.source),
        str(c.unit),
        num(c.qty),
        num(c.price),
        Math.round(value(c) * 100) / 100,
      ];
    }),
  ];
}

/** Wkład własny i limity z regulaminu wyliczane z kosztorysu. */
function contributionValues(store: Store) {
  const data = slice(store, 'contribution');
  const costs = costItems(store);
  const bySource = (i: number) => sum(costs.filter((c) => c.source === SOURCES[i]?.value));
  const grant = bySource(0);
  const cash = bySource(1);
  const inKind = bySource(2);
  const total = sum(costs);
  const admin = sum(costs.filter((c) => c.category === 'Koszty administracyjne'));
  const base = data.basis === 'grant' ? grant : total;
  const share = (amount: number) => (base ? (amount / base) * 100 : 0);
  const limit = (
    label: string,
    actual: number,
    required: number,
    kind: 'min' | 'max',
    unit: '%' | 'zł',
    own?: number,
  ) => ({
    label,
    actual,
    required,
    kind,
    unit,
    ok: kind === 'min' ? actual + 1e-9 >= required : actual <= required + 1e-9,
    gap:
      own === undefined
        ? null
        : contributionGap(own, base, required, data.basis === 'grant' ? 'grant' : 'total'),
  });
  const checks = [
    num(data.minOwn) &&
      limit(
        'Wkład własny łącznie',
        share(cash + inKind),
        num(data.minOwn),
        'min',
        '%',
        cash + inKind,
      ),
    num(data.minCash) && limit('Wkład finansowy', share(cash), num(data.minCash), 'min', '%', cash),
    num(data.maxAdmin) &&
      limit('Koszty administracyjne', share(admin), num(data.maxAdmin), 'max', '%'),
    num(data.maxGrant) && limit('Kwota dotacji', grant, num(data.maxGrant), 'max', 'zł'),
  ].filter((c): c is ReturnType<typeof limit> => typeof c === 'object');
  return { grant, cash, inKind, total, checks, rate: num(data.rate), basis: str(data.basis) };
}

/** Jak spełnić niespełniony próg. Godziny wolontariatu liczą się tylko do wkładu łącznego. */
function advice(c: ReturnType<typeof contributionValues>['checks'][number], rate: number): string {
  if (!c.gap) return 'niespełniony';
  const up = (n: number) => Math.ceil(n * 100 - 1e-6) / 100;
  const hours =
    rate && c.label === 'Wkład własny łącznie' && c.gap.add !== null
      ? ` (${fmt(Math.ceil(up(c.gap.add) / rate))} godz. wolontariatu)`
      : '';
  return [
    c.gap.shift !== null && `przenieś z dotacji ${pln(up(c.gap.shift))}`,
    c.gap.add !== null && `dodaj nowy wkład ${pln(up(c.gap.add))}${hours}`,
  ]
    .filter(Boolean)
    .join(' albo ');
}

function contribution(store: Store): Drawing {
  const v = contributionValues(store);
  if (!v.total) return empty('Brak kosztów. Dodaj pozycje kosztorysu przyciskiem pod schematem.');
  const part = (label: string, amount: number): Cell[] => [
    label,
    pln(amount),
    `${fmt((amount / v.total) * 100)}%`,
  ];
  const sources = table(
    [420, 200, 140],
    ['Źródło finansowania', 'Kwota', 'Udział w całości'],
    [
      part('Dotacja', v.grant),
      part('Wkład własny finansowy', v.cash),
      part('Wkład osobowy / rzeczowy', v.inKind),
      [
        { text: 'Razem', bold: true },
        { text: pln(v.total), bold: true },
        { text: '100%', bold: true },
      ],
    ],
  );
  const amount = (n: number, unit: string) => (unit === '%' ? `${fmt(n)}%` : pln(n));
  const checks = table(
    [200, 140, 120, 300],
    ['Warunek', 'Wymaganie', 'W kosztorysie', 'Wynik'],
    v.checks.map((c): Cell[] => [
      c.label,
      `${c.kind === 'min' ? 'co najmniej' : 'najwyżej'} ${amount(c.required, c.unit)}`,
      amount(c.actual, c.unit),
      c.ok
        ? { text: 'spełniony', color: C.success, bold: true }
        : { text: advice(c, v.rate), color: C.danger, bold: true },
    ]),
    sources.bottom + 16,
  );
  return {
    width: 760,
    height: (v.checks.length ? checks.bottom : sources.bottom) + 30,
    content: (
      <>
        {sources.nodes}
        {v.checks.length > 0 && checks.nodes}
        <Txt
          x={0}
          y={(v.checks.length ? checks.bottom : sources.bottom) + 10}
          text={`Procenty warunków liczone od ${v.basis === 'grant' ? 'kwoty dotacji' : 'całkowitej wartości projektu'}.`}
          size={12}
          fill={C.muted}
        />
      </>
    ),
  };
}

export const financeTools: Tool[] = [
  {
    id: 'wbs',
    sorted: ['wbs.items'],
    name: 'WBS – struktura podziału prac',
    category: 'projekt',
    summary: 'Hierarchia zakresu od projektu do pakietów roboczych.',
    howTo:
      'Nadawaj kody 1, 1.1, 1.1.1. Godziny elementów nadrzędnych sumują się z podrzędnych. Te same elementy zasilają kosztorys.',
    slices: ['wbs'],
    draw: wbs,
    check: wbsCheck,
  },
  {
    id: 'kosztorys',
    groups: { 'costs.items': ['wbs'] },
    name: 'Kosztorys zadaniowy (WBS)',
    category: 'projekt',
    summary: 'Koszty przypisane do elementów WBS z sumami i źródłami finansowania.',
    howTo: 'Każdy koszt przypisz do elementu WBS. Listę elementów edytujesz w sekcji WBS.',
    slices: ['costs', 'wbs'],
    draw: estimate,
    csv: costCsv,
    check: (store) => {
      const known = new Set(wbsItems(store).map((r) => r.id));
      const loose = costItems(store).filter((c) => !known.has(str(c.wbs))).length;
      return loose ? [`Koszty bez przypisania do WBS: ${loose}.`] : [];
    },
  },
  {
    id: 'wklad-wlasny',
    name: 'Kalkulator wkładu własnego',
    category: 'projekt',
    summary: 'Dotacja, wkład finansowy i osobowy oraz limity z regulaminu.',
    howTo:
      'Koszty i ich źródła pochodzą z kosztorysu. Progi i podstawę procentów przepisz z regulaminu konkursu; sprawdź też, czy dopuszcza wkład osobowy.',
    slices: ['contribution', 'costs', 'wbs'],
    draw: contribution,
    check: (store) =>
      contributionValues(store)
        .checks.filter((c) => !c.ok)
        .map((c) => `Niespełniony warunek: ${c.label.toLocaleLowerCase('pl')}.`),
  },
  {
    id: 'budzetowanie',
    name: 'Budżetowanie bottom-up / top-down',
    category: 'projekt',
    summary: 'Porównanie narzuconego limitu z sumą kosztów z kosztorysu.',
    howTo: 'Wpisz limit i udziały kategorii (top-down). Wartości bottom-up pochodzą z kosztorysu.',
    slices: ['budget', 'costs', 'wbs'],
    draw: budgeting,
    check: (store) => {
      const data = budgetRows(store);
      const out: string[] = [];
      const pct = data.reduce((s, r) => s + r.pct, 0);
      if (Math.abs(pct - 100) > 0.001)
        out.push(`Udziały kategorii sumują się do ${fmt(pct)}%, a nie do 100%.`);
      const over = data.filter((r) => r.bottom > r.top).map((r) => r.category);
      if (over.length) out.push(`Kosztorys przekracza limit w kategoriach: ${over.join(', ')}.`);
      return out;
    },
  },
  {
    id: 'cba',
    name: 'Analiza kosztów i korzyści (CBA)',
    category: 'projekt',
    summary: 'NPV, wskaźnik korzyści do kosztów (BCR) i okres zwrotu.',
    howTo: 'Wpisz koszty i korzyści w kolejnych latach. Przepływy są dyskontowane stopą roczną.',
    slices: ['cba'],
    draw: cba,
  },
  {
    id: 'evm',
    name: 'Metoda wartości wypracowanej (EVM)',
    category: 'projekt',
    summary: 'CPI, SPI, prognoza EAC i krzywe PV, EV, AC.',
    howTo:
      'Dla każdego okresu wpisz wartości narastająco. Wskaźniki liczone są dla ostatniego okresu.',
    slices: ['evm'],
    draw: evm,
  },
  {
    id: 'rezerwa-budzetowa',
    name: 'Rezerwa budżetowa',
    category: 'projekt',
    summary: 'Rezerwa na zidentyfikowane ryzyka (EMV) i rezerwa zarządcza.',
    howTo:
      'Rezerwa na ryzyka = suma (prawdopodobieństwo × koszt) z rejestru ryzyk. Sprawdź w regulaminie konkursu, czy rezerwa jest kosztem kwalifikowalnym.',
    slices: ['reserve', 'risks', 'costs', 'wbs'],
    draw: reserve,
  },
  {
    id: 'rejestr-ryzyk',
    name: 'Rejestr ryzyk',
    category: 'projekt',
    summary: 'Macierz 5×5, strategie reakcji, właściciele i wartość oczekiwana.',
    howTo:
      'Oceń prawdopodobieństwo i skutek w skali 1–5. Procent i koszt służą do wyliczenia rezerwy.',
    slices: ['risks'],
    draw: riskRegister,
  },
];
