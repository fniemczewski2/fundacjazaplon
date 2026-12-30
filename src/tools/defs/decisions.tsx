import { Arrow, Box, C, empty, grid, table, Txt, textHeight, type Card, type Cell } from '../draw';
import { area, example, list, text } from '../fields';
import { cut } from '../marks';
import type { Drawing, Row, Slice, Store, Tool } from '../types';
import { fmt, lines, num, pln, rows, slice, str } from '../values';

const PESTEL = [
  ['political', 'P: polityczne'],
  ['economic', 'E: ekonomiczne'],
  ['social', 'S: społeczne'],
  ['technological', 'T: technologiczne'],
  ['environmental', 'E: środowiskowe'],
  ['legal', 'L: prawne'],
] as const;

const TOWS = [
  ['so', 'SO: mocne strony wykorzystują szanse', 'strengths', 'opportunities', C.successSoft],
  ['wo', 'WO: szanse zmniejszają słabości', 'weaknesses', 'opportunities', C.cool],
  ['st', 'ST: mocne strony ograniczają zagrożenia', 'strengths', 'threats', C.warm],
  ['wt', 'WT: ograniczamy słabości i zagrożenia', 'weaknesses', 'threats', C.dangerSoft],
] as const;

export const decisionSlices: Record<string, Slice> = {
  why: {
    title: '5 Why',
    fields: [
      text('problem', 'Problem'),
      list(
        'whys',
        'Kolejne odpowiedzi „dlaczego?”',
        'odpowiedź',
        [{ type: 'textarea', key: 'answer', label: 'Ponieważ…' }],
        'Każda odpowiedź wyjaśnia poprzednią. Liczba 5 jest orientacyjna.',
      ),
      area('action', 'Działanie wobec przyczyny źródłowej'),
    ],
    example: {
      problem: 'Na warsztat przyszła połowa zapisanych',
      whys: example('y', [
        { answer: 'Część uczniów nie pamiętała o terminie' },
        { answer: 'Przypomnienie nie zostało wysłane' },
        { answer: 'Nikt nie miał przypisanego tego zadania' },
        { answer: 'Plan warsztatu nie obejmuje komunikacji po zapisach' },
      ]),
      action: 'Dodać do planu komunikacji przypomnienie 2 dni przed warsztatem i przypisać rolę.',
    },
  },
  pestel: {
    title: 'PESTEL',
    fields: PESTEL.map(([key, label]) => area(key, label, 'Każdy czynnik w osobnej linii.')),
    example: {
      political: 'Zmiany w polityce oświatowej',
      economic: 'Rosnące koszty wynajmu i usług',
      social: 'Niższa dyspozycyjność wolontariuszy w sesji i przed maturą',
      technological: 'Łatwy dostęp do narzędzi online',
      environmental: 'Upały w sierpniu utrudniają wydarzenia plenerowe',
      legal: 'Wymogi RODO i standardy ochrony małoletnich',
    },
  },
  tows: {
    title: 'Strategie TOWS',
    fields: TOWS.map(([key, label]) => area(key, label, 'Każde działanie w osobnej linii.')),
    example: {
      so: 'Wykorzystać relacje ze szkołami w nowym konkursie',
      wo: 'Z dotacji sfinansować koordynację',
      st: 'Doświadczony zespół szkoli nowych wolontariuszy',
      wt: 'Zaplanować rezerwę na opóźnienie rozstrzygnięć',
    },
  },
  decision: {
    title: 'Warianty i scenariusze',
    fields: [
      text('question', 'Decyzja do podjęcia'),
      list('options', 'Warianty', 'wariant', [
        { type: 'text', key: 'name', label: 'Wariant' },
        { type: 'number', key: 'cost', label: 'Koszt wariantu (zł)', min: 0 },
      ]),
      list('outcomes', 'Możliwe wyniki', 'wynik', [
        {
          type: 'ref',
          key: 'option',
          label: 'Wariant',
          slice: 'decision',
          field: 'options',
          labelKeys: ['name'],
        },
        { type: 'text', key: 'name', label: 'Wynik' },
        { type: 'number', key: 'pct', label: 'Prawdopodobieństwo (%)', min: 0, max: 100 },
        { type: 'number', key: 'value', label: 'Przychód lub korzyść (zł)', min: -1e9 },
      ]),
    ],
    example: {
      question: 'Jak zorganizować finał projektu?',
      options: example('dv', [
        { name: 'Wydarzenie w plenerze', cost: 3000 },
        { name: 'Wydarzenie w sali', cost: 4500 },
      ]),
      outcomes: example('dw', [
        { option: 'dv1', name: 'Dobra pogoda', pct: 60, value: 8000 },
        { option: 'dv1', name: 'Zła pogoda', pct: 40, value: 2000 },
        { option: 'dv2', name: 'Pełna sala', pct: 80, value: 8000 },
        { option: 'dv2', name: 'Niska frekwencja', pct: 20, value: 5000 },
      ]),
    },
  },
};

function fiveWhy(store: Store): Drawing {
  const data = slice(store, 'why');
  const whys = rows(data.whys).filter((r) => str(r.answer));
  if (!str(data.problem) && !whys.length) return empty();
  const W = 620;
  const steps = [
    { label: 'Problem', value: str(data.problem), fill: C.dangerSoft },
    ...whys.map((r, i) => ({
      label: i === whys.length - 1 ? `Dlaczego ${i + 1}: przyczyna źródłowa` : `Dlaczego ${i + 1}`,
      value: str(r.answer),
      fill: i === whys.length - 1 ? C.cream : C.cool,
    })),
    ...(str(data.action)
      ? [{ label: 'Działanie', value: str(data.action), fill: C.successSoft }]
      : []),
  ];
  let y = 0;
  const nodes = steps.map((s, i) => {
    const h = textHeight(s.value, W - 32, 14) + 44;
    const top = y;
    y += h + 30;
    return (
      <g key={i}>
        <Box x={0} y={top} w={W} h={h} fill={s.fill} />
        <Txt x={16} y={top + 10} text={s.label} size={12} weight={700} fill={C.emberInk} />
        <Txt x={16} y={top + 30} text={s.value} width={W - 32} size={14} />
        {i < steps.length - 1 && (
          <Arrow
            d={`M${W / 2},${top + h} V${top + h + 22}`}
            tip={[W / 2, top + h + 30]}
            angle={90}
          />
        )}
      </g>
    );
  });
  return { width: W, height: y - 30, content: nodes };
}

const bullets = (value: string) => lines(value).map((l) => `• ${l}`);

function pestel(store: Store): Drawing {
  const data = slice(store, 'pestel');
  const g = grid(
    PESTEL.map(([key, label]): Card => ({
      title: label,
      body: bullets(str(data[key])),
      fill: C.cool,
      accent: C.brand,
    })),
    3,
    900,
  );
  return { width: 900, height: g.bottom, content: g.nodes };
}

function tows(store: Store): Drawing {
  const data = slice(store, 'tows');
  const swot = slice(store, 'swot');
  const source = (key: string) => lines(swot[key]).join('; ') || 'brak w SWOT';
  const context = table(
    [200, 600],
    ['Z analizy SWOT', 'Treść'],
    (
      [
        ['Mocne strony', 'strengths'],
        ['Słabe strony', 'weaknesses'],
        ['Szanse', 'opportunities'],
        ['Zagrożenia', 'threats'],
      ] as const
    ).map(([label, key]): Cell[] => [{ text: label, bold: true }, source(key)]),
  );
  const g = grid(
    TOWS.map(([key, label, , , fill]): Card => ({
      title: label,
      body: bullets(str(data[key])),
      fill,
      accent: C.brand,
    })),
    2,
    800,
    14,
    context.bottom + 16,
  );
  return {
    width: 800,
    height: g.bottom,
    content: (
      <>
        {context.nodes}
        {g.nodes}
      </>
    ),
  };
}

function options(store: Store) {
  const data = slice(store, 'decision');
  const outcomes = rows(data.outcomes);
  return rows(data.options).map((option: Row) => {
    const own = outcomes.filter((o) => o.option === option.id);
    const pct = own.reduce((s, o) => s + num(o.pct), 0);
    const emv = own.reduce((s, o) => s + (num(o.pct) / 100) * num(o.value), 0) - num(option.cost);
    return { option, own, pct, emv };
  });
}

/** Wariant o najwyższej wartości oczekiwanej; tylko spośród wariantów z pełnym rozkładem. */
function best(list: ReturnType<typeof options>) {
  const complete = list.filter((o) => Math.abs(o.pct - 100) < 0.001);
  return complete.length ? complete.reduce((a, b) => (b.emv > a.emv ? b : a)).option.id : undefined;
}

function decisionTree(store: Store): Drawing {
  const data = slice(store, 'decision');
  const list = options(store);
  if (!list.length) return empty();
  const winner = best(list);
  const ROW = 56;
  const LEAF_X = 560;
  let y = str(data.question) ? 40 : 0;
  const top = y;
  const blocks = list.map((item) => {
    const height = Math.max(1, item.own.length) * ROW;
    const block = { ...item, y, cy: y + height / 2 };
    y += height + 24;
    return block;
  });
  const rootY = (top + y - 24) / 2;
  return {
    width: 900,
    height: y + 6,
    content: (
      <>
        <Txt x={0} y={0} width={900} text={str(data.question)} size={16} weight={700} head />
        <Box x={0} y={rootY - 14} w={28} h={28} r={3} fill={C.brand} stroke={C.brand} />
        {blocks.map((b) => {
          const chosen = b.option.id === winner;
          return (
            <g key={b.option.id} data-row={`decision.options.${b.option.id}`}>
              <path
                d={`M28,${rootY} H60 V${b.cy} H300`}
                fill="none"
                stroke={chosen ? C.success : C.brand}
                strokeWidth={chosen ? 3 : 1.4}
              />
              <Txt
                x={72}
                y={b.cy - 22}
                text={
                  textHeight(str(b.option.name), 210, 13, 600) > 20
                    ? `${cut(str(b.option.name), 26)}…`
                    : str(b.option.name)
                }
                weight={600}
              />
              <Txt
                x={72}
                y={b.cy + 4}
                text={`koszt ${pln(num(b.option.cost))}`}
                size={11}
                fill={C.muted}
              />
              <circle cx={314} cy={b.cy} r={14} fill={chosen ? C.success : C.brand} />
              <Txt
                x={314}
                y={b.cy + 18}
                text={`EMV ${pln(b.emv)}`}
                size={12}
                weight={700}
                anchor="middle"
                fill={chosen ? C.success : C.brand}
              />
              {b.own.map((o, i) => {
                const oy = b.y + i * ROW + ROW / 2;
                return (
                  <g key={o.id} data-row={`decision.outcomes.${o.id}`}>
                    <path
                      d={`M328,${b.cy} H360 V${oy} H${LEAF_X}`}
                      fill="none"
                      stroke={C.line}
                      strokeWidth={1.4}
                    />
                    <Txt x={372} y={oy - 19} text={`${fmt(num(o.pct))}%`} size={12} weight={600} />
                    <Box x={LEAF_X} y={oy - 22} w={340} h={44} />
                    <Txt x={LEAF_X + 10} y={oy - 20} text={cut(str(o.name), 44)} size={12.5} />
                    <Txt x={LEAF_X + 10} y={oy - 1} text={pln(num(o.value))} weight={700} />
                  </g>
                );
              })}
              {!b.own.length && <Txt x={372} y={b.cy - 8} text="brak wyników" fill={C.danger} />}
            </g>
          );
        })}
      </>
    ),
  };
}

export const decisionTools: Tool[] = [
  {
    id: '5-why',
    name: '5 Why – analiza przyczyn',
    category: 'analiza',
    summary: 'Pytanie „dlaczego?” aż do przyczyny, na którą masz wpływ.',
    howTo: 'Wpisz problem, a potem kolejne odpowiedzi. Ostatnia to przyczyna źródłowa.',
    slices: ['why'],
    draw: fiveWhy,
    check: (store) => {
      const count = rows(slice(store, 'why').whys).filter((r) => str(r.answer)).length;
      return count && count < 3
        ? ['Mniej niż 3 odpowiedzi: sprawdź, czy to nie jest objaw zamiast przyczyny.']
        : [];
    },
  },
  {
    id: 'pestel',
    name: 'Analiza PESTEL',
    category: 'analiza',
    summary: 'Czynniki otoczenia w sześciu obszarach.',
    howTo: 'Wpisuj tylko czynniki zewnętrzne, na które organizacja nie ma bezpośredniego wpływu.',
    slices: ['pestel'],
    draw: pestel,
  },
  {
    id: 'tows',
    name: 'Macierz TOWS',
    category: 'analiza',
    summary: 'Strategie wynikające z analizy SWOT.',
    howTo: 'Treść SWOT pobiera się automatycznie. Dla każdego połączenia zapisz działania.',
    slices: ['tows', 'swot'],
    draw: tows,
  },
  {
    id: 'drzewo-decyzyjne',
    groups: { 'decision.outcomes': ['option'] },
    name: 'Drzewo decyzyjne (EMV)',
    category: 'analiza',
    summary: 'Porównanie wariantów według wartości oczekiwanej.',
    howTo:
      'EMV to suma (prawdopodobieństwo × korzyść) minus koszt wariantu. Prawdopodobieństwa w wariancie muszą dawać 100%.',
    slices: ['decision'],
    draw: decisionTree,
    check: (store) =>
      options(store)
        .filter((o) => Math.abs(o.pct - 100) >= 0.001)
        .map(
          (o) =>
            `Wariant „${str(o.option.name)}”: prawdopodobieństwa sumują się do ${fmt(o.pct)}%, nie 100%.`,
        ),
  },
];
