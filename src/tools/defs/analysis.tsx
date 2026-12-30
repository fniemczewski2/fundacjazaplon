import {
  Arrow,
  Box,
  C,
  CardBox,
  cardHeight,
  empty,
  grid,
  table,
  Txt,
  textHeight,
  wrap,
  type Card,
  type Cell,
} from '../draw';
import { area, example, list, opts, text } from '../fields';
import type { Column, Drawing, Row, Slice, Store, Tool } from '../types';
import { lines, newId, rows, slice, str } from '../values';

const treeColumns = (name: string, field: string, label: string): Column[] => [
  { type: 'text', key: 'name', label },
  {
    type: 'ref',
    key: 'parent',
    label: 'Podrzędne wobec (puste = bezpośrednio przy elemencie centralnym)',
    slice: name,
    field,
    labelKeys: ['name'],
  },
];

const treeSlice = (
  name: string,
  title: string,
  core: string,
  below: string,
  above: string,
  sample: Slice['example'],
): Slice => ({
  title,
  fields: [
    text('core', core),
    list('below', below, 'element', treeColumns(name, 'below', 'Treść')),
    list('above', above, 'element', treeColumns(name, 'above', 'Treść')),
  ],
  example: sample,
});

const WH = [
  ['what', 'Co? (What)'],
  ['why', 'Dlaczego? (Why)'],
  ['who', 'Kto? (Who)'],
  ['where', 'Gdzie? (Where)'],
  ['when', 'Kiedy? (When)'],
  ['how', 'Jak? (How)'],
  ['howMuch', 'Za ile? (How much)'],
] as const;

const SWOT = [
  ['strengths', 'Mocne strony (wewnętrzne)', C.successSoft],
  ['weaknesses', 'Słabe strony (wewnętrzne)', C.dangerSoft],
  ['opportunities', 'Szanse (zewnętrzne)', C.cool],
  ['threats', 'Zagrożenia (zewnętrzne)', C.warm],
] as const;

const SMART = [
  ['s', 'S – konkretny'],
  ['m', 'M – mierzalny'],
  ['a', 'A – osiągalny'],
  ['r', 'R – istotny'],
  ['t', 'T – określony w czasie'],
] as const;

const SCALE = opts('1', '2', '3', '4', '5');
const BRANCHES = ['Ludzie', 'Metody', 'Narzędzia', 'Materiały', 'Pomiar', 'Otoczenie'];

export const analysisSlices: Record<string, Slice> = {
  problemTree: treeSlice(
    'problemTree',
    'Drzewo problemów',
    'Problem główny',
    'Przyczyny (korzenie)',
    'Skutki (korona)',
    {
      core: 'Niska aktywność samorządu uczniowskiego',
      below: example('pc', [
        { name: 'Brak znajomości praw', parent: '' },
        { name: 'Brak planu pracy', parent: '' },
        { name: 'Regulamin nie opisuje uprawnień', parent: 'pc1' },
      ]),
      above: example('pe', [
        { name: 'Mało inicjatyw uczniowskich', parent: '' },
        { name: 'Spadek zaufania do samorządu', parent: 'pe1' },
      ]),
    },
  ),
  goalTree: treeSlice(
    'goalTree',
    'Drzewo celów',
    'Cel główny',
    'Środki do celu (korzenie)',
    'Efekty (korona)',
    {
      core: 'Aktywny samorząd uczniowski',
      below: example('gc', [
        { name: 'Uczniowie znają swoje prawa', parent: '' },
        { name: 'Samorząd pracuje według planu', parent: '' },
        { name: 'Regulamin opisuje uprawnienia', parent: 'gc1' },
      ]),
      above: example('ge', [
        { name: 'Więcej inicjatyw uczniowskich', parent: '' },
        { name: 'Wzrost zaufania do samorządu', parent: 'ge1' },
      ]),
    },
  ),
  w5h2: {
    title: '5W2H',
    fields: [text('subject', 'Temat'), ...WH.map(([key, label]) => area(key, label))],
    example: {
      subject: 'Warsztaty dla samorządów',
      what: 'Osiem warsztatów po 90 minut',
      why: 'Samorządy nie korzystają ze swoich uprawnień',
      who: 'Trenerzy i koordynacja',
      where: 'Szkoły ponadpodstawowe w powiecie',
      when: 'Marzec–maj',
      how: 'Praca warsztatowa na regulaminie szkoły',
      howMuch: 'Około 20 000 zł',
    },
  },
  swot: {
    title: 'SWOT',
    fields: SWOT.map(([key, label]) => area(key, label, 'Każdy punkt w osobnej linii.')),
    example: {
      strengths: 'Doświadczenie zespołu\nRelacje ze szkołami',
      weaknesses: 'Mały zespół\nBrak stałego finansowania',
      opportunities: 'Nowe konkursy dotacyjne',
      threats: 'Rotacja wolontariuszy\nOpóźnienia rozstrzygnięć',
    },
  },
  stakeholders: {
    title: 'Interesariusze',
    fields: [
      list('items', 'Interesariusze', 'interesariusza', [
        { type: 'text', key: 'name', label: 'Grupa lub rola' },
        { type: 'select', key: 'power', label: 'Wpływ (1–5)', options: SCALE },
        { type: 'select', key: 'interest', label: 'Zainteresowanie (1–5)', options: SCALE },
        {
          type: 'select',
          key: 'attitude',
          label: 'Postawa',
          options: opts('Wspierająca', 'Neutralna', 'Sceptyczna', 'Przeciwna'),
        },
        { type: 'textarea', key: 'strategy', label: 'Sposób współpracy i komunikacji' },
      ]),
    ],
    example: {
      items: example('st', [
        {
          name: 'Dyrekcje szkół',
          power: '5',
          interest: '3',
          attitude: 'Neutralna',
          strategy: 'Spotkanie przed startem, krótkie podsumowanie po.',
        },
        {
          name: 'Samorządy uczniowskie',
          power: '2',
          interest: '5',
          attitude: 'Wspierająca',
          strategy: 'Współtworzenie programu.',
        },
        {
          name: 'Grantodawca',
          power: '5',
          interest: '4',
          attitude: 'Wspierająca',
          strategy: 'Terminowe sprawozdania.',
        },
        {
          name: 'Rodzice',
          power: '2',
          interest: '2',
          attitude: 'Neutralna',
          strategy: 'Informacja przez szkołę.',
        },
      ]),
    },
  },
  smart: {
    title: 'Cele SMART',
    fields: [
      list('goals', 'Cele', 'cel', [
        { type: 'text', key: 'name', label: 'Cel w jednym zdaniu' },
        ...SMART.map(([key, label]): Column => ({ type: 'textarea', key, label })),
      ]),
    ],
    example: {
      goals: example('sm', [
        {
          name: 'Przeszkolić 120 osób z samorządów',
          s: 'Warsztaty dla samorządów szkół ponadpodstawowych',
          m: '120 osób na listach obecności',
          a: '8 warsztatów po 15 osób',
          r: 'Realizuje cel statutowy dotyczący edukacji',
          t: 'Do 31 maja',
        },
      ]),
    },
  },
  fishbone: {
    title: 'Diagram Ishikawy',
    fields: [
      text('effect', 'Problem (głowa ryby)'),
      list('branches', 'Kategorie przyczyn', 'kategorię', [
        { type: 'text', key: 'name', label: 'Kategoria' },
        { type: 'textarea', key: 'causes', label: 'Przyczyny (każda w osobnej linii)' },
      ]),
    ],
    example: {
      effect: 'Niska frekwencja na warsztatach',
      branches: example(
        'br',
        BRANCHES.map((name, i) => ({
          name,
          causes:
            [
              'Brak czasu uczestników\nNieaktualne listy kontaktów',
              'Późne zaproszenia',
              'Skomplikowany formularz',
              'Mało atrakcyjna grafika',
              'Brak ankiet o przyczynach nieobecności',
              'Termin w czasie egzaminów',
            ][i] ?? '',
        })),
      ),
    },
  },
};

type TreeNode = { row: Row; children: TreeNode[] };

/** Las z płaskiej listy; cykle i brakujący rodzic sprowadzają element na najwyższy poziom. */
function forest(items: Row[]): TreeNode[] {
  const byId = new Map(items.map((r) => [r.id, { row: r, children: [] as TreeNode[] }]));
  const roots: TreeNode[] = [];
  for (const node of byId.values()) {
    const seen = new Set([node.row.id]);
    let up = byId.get(str(node.row.parent));
    while (up && !seen.has(up.row.id)) {
      seen.add(up.row.id);
      up = byId.get(str(up.row.parent));
    }
    const parent = byId.get(str(node.row.parent));
    if (parent && !up) parent.children.push(node);
    else roots.push(node);
  }
  return roots;
}

const leaves = (n: TreeNode): number =>
  Math.max(
    1,
    n.children.reduce((s, c) => s + leaves(c), 0),
  );
const depth = (n: TreeNode): number => 1 + Math.max(0, ...n.children.map(depth));

const NODE_W = 172;
const SLOT = NODE_W + 16;

function tree(name: string, store: Store): Drawing {
  const data = slice(store, name);
  const below = forest(rows(data.below));
  const above = forest(rows(data.above));
  const all = [...rows(data.below), ...rows(data.above)];
  const nodeH = Math.max(52, ...all.map((r) => textHeight(str(r.name), NODE_W - 16, 13) + 18));
  const step = nodeH + 36;
  const count = (f: TreeNode[]) => f.reduce((s, n) => s + leaves(n), 0);
  const width = Math.max(3, count(below), count(above)) * SLOT;
  const aboveDepth = Math.max(0, ...above.map(depth));
  const belowDepth = Math.max(0, ...below.map(depth));
  const coreY = aboveDepth * step;
  const coreH = Math.max(64, textHeight(str(data.core), 320, 16, 700) + 26);

  const branch = (
    nodes: TreeNode[],
    left: number,
    level: number,
    dir: 1 | -1,
    anchor: [number, number],
    fill: string,
  ): React.ReactNode[] => {
    let x = left;
    return nodes.map((n) => {
      const span = leaves(n) * SLOT;
      const cx = x + span / 2;
      const y = dir === 1 ? coreY + coreH + 36 + level * step : coreY - (level + 1) * step;
      const near = dir === 1 ? y : y + nodeH;
      const mid = (anchor[1] + near) / 2;
      const element = (
        <g key={n.row.id} data-row={`${name}.${dir === 1 ? 'below' : 'above'}.${n.row.id}`}>
          <path
            d={`M${anchor[0]},${anchor[1]} V${mid} H${cx} V${near}`}
            fill="none"
            stroke={C.brand}
            strokeWidth={1.4}
          />
          <Box x={cx - NODE_W / 2} y={y} w={NODE_W} h={nodeH} fill={fill} />
          <Txt x={cx} y={y + 9} text={str(n.row.name)} width={NODE_W - 16} anchor="middle" />
          {branch(n.children, x, level + 1, dir, [cx, dir === 1 ? y + nodeH : y], fill)}
        </g>
      );
      x += span;
      return element;
    });
  };

  return {
    width,
    height: coreY + coreH + belowDepth * step + 4,
    content: (
      <>
        {branch(above, (width - count(above) * SLOT) / 2, 0, -1, [width / 2, coreY], C.warm)}
        {branch(below, (width - count(below) * SLOT) / 2, 0, 1, [width / 2, coreY + coreH], C.cool)}
        <Box x={width / 2 - 180} y={coreY} w={360} h={coreH} fill={C.brand} stroke={C.brand} />
        <Txt
          x={width / 2}
          y={coreY + 14}
          text={str(data.core)}
          width={320}
          size={16}
          weight={700}
          fill={C.white}
          anchor="middle"
          head
        />
      </>
    ),
  };
}

function problemsToGoals(store: Store): Store {
  const problems = slice(store, 'problemTree');
  const copy = (items: Row[]) => {
    const ids = new Map(items.map((r) => [r.id, newId()]));
    return items.map((r) => ({
      id: ids.get(r.id) ?? newId(),
      name: str(r.name),
      parent: ids.get(str(r.parent)) ?? '',
    }));
  };
  return {
    ...store,
    goalTree: {
      core: str(problems.core),
      below: copy(rows(problems.below)),
      above: copy(rows(problems.above)),
    },
  };
}

function w5h2(store: Store): Drawing {
  const data = slice(store, 'w5h2');
  const t = table(
    [200, 600],
    ['Pytanie', str(data.subject) || 'Odpowiedź'],
    WH.map(([key, label]): Cell[] => [{ text: label, bold: true, fill: C.cool }, str(data[key])]),
  );
  return { width: t.width, height: t.bottom, content: t.nodes };
}

function swot(store: Store): Drawing {
  const data = slice(store, 'swot');
  const g = grid(
    SWOT.map(([key, label, fill]): Card => ({
      title: label,
      fill,
      accent: C.brand,
      body: lines(data[key]).map((l) => `• ${l}`),
    })),
    2,
    800,
  );
  return { width: 800, height: g.bottom, content: g.nodes };
}

function stakeholders(store: Store): Drawing {
  const items = rows(slice(store, 'stakeholders').items);
  if (!items.length) return empty();
  const S = 520;
  const half = S / 2;
  const quads = [
    [0, 0, 'Utrzymuj zadowolenie', C.warm],
    [half, 0, 'Zarządzaj blisko', C.dangerSoft],
    [0, half, 'Monitoruj', C.surface],
    [half, half, 'Informuj', C.cool],
  ] as const;
  const used = new Map<string, number>();
  const points = items.map((r, i) => {
    const key = `${r.interest}/${r.power}`;
    const k = used.get(key) ?? 0;
    used.set(key, k + 1);
    const x = 40 + ((Number(r.interest) - 1) / 4) * (S - 80) + (k % 3) * 24;
    const y = 40 + ((5 - Number(r.power)) / 4) * (S - 80) + Math.floor(k / 3) * 24;
    return (
      <g key={r.id} data-row={`stakeholders.items.${r.id}`}>
        <circle cx={x} cy={y} r={13} fill={C.brand} />
        <Txt
          x={x}
          y={y - 9}
          text={`${i + 1}`}
          size={12}
          weight={700}
          anchor="middle"
          fill={C.white}
        />
      </g>
    );
  });
  const t = table(
    [40, 200, 130, 370],
    ['Nr', 'Interesariusz', 'Postawa', 'Współpraca i komunikacja'],
    items.map((r, i): Cell[] => [`${i + 1}`, str(r.name), str(r.attitude), str(r.strategy)]),
    S + 46,
  );
  return {
    width: t.width,
    height: t.bottom,
    content: (
      <>
        <g transform={`translate(${(t.width - S) / 2} 0)`}>
          {quads.map(([x, y, label, fill]) => (
            <g key={label}>
              <Box x={x} y={y} w={half} h={half} r={0} fill={fill} />
              <Txt
                x={x + half / 2}
                y={y + half / 2 - 9}
                text={label}
                anchor="middle"
                weight={600}
                fill={C.muted}
              />
            </g>
          ))}
          {points}
          <Txt x={S / 2} y={S + 8} text="Zainteresowanie →" anchor="middle" size={12} />
          <g transform={`translate(-24 ${S / 2}) rotate(-90)`}>
            <Txt x={0} y={0} text="Wpływ →" anchor="middle" size={12} />
          </g>
        </g>
        {t.nodes}
      </>
    ),
  };
}

function smart(store: Store): Drawing {
  const goals = rows(slice(store, 'smart').goals);
  if (!goals.length) return empty();
  const t = table(
    [180, ...SMART.map(() => 160)],
    ['Cel', ...SMART.map(([, label]) => label)],
    goals.map((g): Cell[] => [
      { text: str(g.name), bold: true, fill: C.cool },
      ...SMART.map(([key]): Cell =>
        str(g[key]) ? str(g[key]) : { text: 'brak', color: C.danger },
      ),
    ]),
  );
  return { width: t.width, height: t.bottom, content: t.nodes };
}

function fishbone(store: Store): Drawing {
  const data = slice(store, 'fishbone');
  const branches = rows(data.branches);
  if (!branches.length) return empty();
  const W = 210;
  const cards = branches.map((b): Card => ({
    title: str(b.name),
    body: lines(b.causes).map((l) => `• ${l}`),
    fill: C.cool,
    accent: C.brand,
  }));
  const upper = cards.filter((_, i) => i % 2 === 0);
  const lower = cards.filter((_, i) => i % 2 === 1);
  const h = (list: Card[]) => Math.max(0, ...list.map((c) => cardHeight(c, W)));
  const spine = h(upper) + 60;
  const columns = upper.length;
  const bones = columns * (W + 24);
  const HEAD = 230;
  const effect = str(data.effect);
  const headH = Math.max(90, textHeight(effect, HEAD - 28, 16, 700) + 30);
  const place = (list: Card[], up: boolean) =>
    list.map((card, i) => {
      const x = i * (W + 24);
      const height = cardHeight(card, W);
      const y = up ? spine - 60 - height : spine + 60;
      return (
        <g key={i}>
          <line
            x1={x + W / 2}
            y1={up ? y + height : y}
            x2={x + W / 2 + 40}
            y2={spine}
            stroke={C.brand}
            strokeWidth={2}
          />
          <CardBox x={x} y={y} w={W} card={card} />
        </g>
      );
    });
  return {
    width: bones + 20 + HEAD,
    height: Math.max(spine + 60 + h(lower), spine + headH / 2),
    content: (
      <>
        <Arrow d={`M0,${spine} H${bones + 12}`} tip={[bones + 20, spine]} width={4} />
        {place(upper, true)}
        {place(lower, false)}
        <Box
          x={bones + 20}
          y={spine - headH / 2}
          w={HEAD}
          h={headH}
          fill={C.brand}
          stroke={C.brand}
          r={16}
        />
        <Txt
          x={bones + 20 + HEAD / 2}
          y={spine - (wrap(effect, HEAD - 28, 16, 700).length * 22) / 2}
          text={effect}
          width={HEAD - 28}
          size={16}
          weight={700}
          anchor="middle"
          fill={C.white}
          head
        />
      </>
    ),
  };
}

export const analysisTools: Tool[] = [
  {
    id: 'drzewo-problemow',
    groups: { 'problemTree.below': ['parent'], 'problemTree.above': ['parent'] },
    name: 'Drzewo problemów',
    category: 'analiza',
    summary: 'Problem główny, jego przyczyny i skutki.',
    howTo:
      'Wpisz problem w centrum. Przyczyny trafiają pod spód, skutki nad. Zagnieżdżaj je polem „Podrzędne wobec”.',
    slices: ['problemTree'],
    draw: (store) => tree('problemTree', store),
  },
  {
    id: 'drzewo-celow',
    groups: { 'goalTree.below': ['parent'], 'goalTree.above': ['parent'] },
    name: 'Drzewo celów',
    category: 'analiza',
    summary: 'Cel główny, środki do niego i efekty.',
    howTo:
      'Możesz skopiować strukturę drzewa problemów, a potem przeformułować każdy element na stan pożądany.',
    slices: ['goalTree', 'problemTree'],
    draw: (store) => tree('goalTree', store),
    actions: [
      {
        label: 'Skopiuj z drzewa problemów',
        confirm: 'Skopiować drzewo problemów? Bieżące drzewo celów zostanie zastąpione.',
        run: problemsToGoals,
      },
    ],
  },
  {
    id: '5w2h',
    name: '5W2H',
    category: 'analiza',
    summary: 'Siedem pytań porządkujących zadanie lub pomysł.',
    howTo: 'Odpowiedz na wszystkie pytania. Puste pole oznacza lukę w planie.',
    slices: ['w5h2'],
    draw: w5h2,
  },
  {
    id: 'swot',
    name: 'Analiza SWOT',
    category: 'analiza',
    summary: 'Mocne i słabe strony, szanse i zagrożenia.',
    howTo: 'Mocne i słabe strony dotyczą organizacji. Szanse i zagrożenia pochodzą z otoczenia.',
    slices: ['swot'],
    draw: swot,
  },
  {
    id: 'mapa-interesariuszy',
    name: 'Mapa interesariuszy',
    category: 'analiza',
    summary: 'Macierz wpływu i zainteresowania z planem komunikacji.',
    howTo: 'Wpisuj grupy i role, nie dane osobowe.',
    slices: ['stakeholders'],
    draw: stakeholders,
  },
  {
    id: 'cele-smart',
    name: 'Cele SMART',
    category: 'analiza',
    summary: 'Sprawdzenie celu w pięciu kryteriach.',
    howTo: 'Uzupełnij każde kryterium. Braki są oznaczone w podglądzie.',
    slices: ['smart'],
    draw: smart,
  },
  {
    id: 'model-ryby',
    name: 'Model ryby (Ishikawa)',
    category: 'analiza',
    summary: 'Przyczyny problemu pogrupowane w kategorie.',
    howTo: 'Wpisz problem i przyczyny w kategoriach. Kategorie możesz zmieniać.',
    slices: ['fishbone'],
    draw: fishbone,
  },
];
