import { Box, C, table, Txt, type Cell } from '../draw';
import { area, number, pairs, select, text } from '../fields';
import { cut } from '../marks';
import type { Drawing, Slice, Store, Tool } from '../types';
import { num, slice, str } from '../values';

/** Cztery grupy motywacji po trzy archetypy, w kolejności na kole (od godziny 12). */
const GROUPS = [
  { name: 'Niezależność i spełnienie', fill: C.cool },
  { name: 'Ryzyko i zmiana', fill: C.dangerSoft },
  { name: 'Przynależność i bliskość', fill: C.cream },
  { name: 'Stabilność i porządek', fill: C.successSoft },
] as const;

type Archetype = { id: string; name: string; desire: string; fear: string; voice: string };

const a = (id: string, name: string, desire: string, fear: string, voice: string): Archetype => ({
  id,
  name,
  desire,
  fear,
  voice,
});

export const ARCHETYPES: Archetype[] = [
  a(
    'innocent',
    'Niewinny',
    'dobro i prostota',
    'wyrządzenie zła',
    'szczery, optymistyczny, prosty',
  ),
  a('sage', 'Mędrzec', 'poznanie prawdy', 'błąd i niewiedza', 'rzeczowy, oparty na danych'),
  a('explorer', 'Odkrywca', 'wolność i odkrywanie', 'ograniczenie', 'ciekawy, zachęcający do prób'),
  a('outlaw', 'Buntownik', 'zmiana tego, co nie działa', 'bezsilność', 'bezpośredni, wyrazisty'),
  a('magician', 'Czarodziej', 'przemiana', 'niezamierzone skutki', 'wizjonerski, inspirujący'),
  a('hero', 'Bohater', 'dowieść wartości działaniem', 'słabość', 'mobilizujący, konkretny'),
  a('lover', 'Kochanek', 'bliskość', 'odrzucenie', 'ciepły, zmysłowy, osobisty'),
  a('jester', 'Błazen', 'radość z chwili', 'nuda', 'lekki, zabawny'),
  a('everyman', 'Towarzysz', 'przynależność', 'wykluczenie', 'równy z równym, bez żargonu'),
  a('caregiver', 'Opiekun', 'ochrona i pomoc', 'krzywda podopiecznych', 'troskliwy, wspierający'),
  a('ruler', 'Władca', 'porządek i wpływ', 'chaos', 'pewny, uporządkowany'),
  a('creator', 'Twórca', 'tworzenie trwałej wartości', 'przeciętność', 'pomysłowy, obrazowy'),
];

const CHOICES = pairs({
  '': '—',
  ...Object.fromEntries(ARCHETYPES.map((x) => [x.id, x.name])),
});

export const brandSlices: Record<string, Slice> = {
  archetypes: {
    title: 'Archetyp marki',
    fields: [
      text('brand', 'Nazwa organizacji lub projektu'),
      select('primary', 'Archetyp wiodący', CHOICES),
      select('secondary', 'Archetyp wspierający', CHOICES),
      area('why', 'Uzasadnienie wyboru (misja, odbiorcy, dowody z działań)'),
      area('voice', 'Jak mówimy'),
      area('avoid', 'Czego unikamy'),
      ...ARCHETYPES.map((x) => number(x.id, `Dopasowanie: ${x.name} (0–5)`, 0, 5)),
    ],
    example: {
      brand: 'Aktywny samorząd',
      primary: 'hero',
      secondary: 'everyman',
      why: 'Pomagamy uczniom działać samodzielnie; prowadzą to osoby z doświadczeniem w samorządzie.',
      voice: 'Krótko i konkretnie: co zrobić, do kiedy, z kim.',
      avoid: 'Moralizowania i języka urzędowego.',
      innocent: 1,
      sage: 3,
      explorer: 2,
      outlaw: 2,
      magician: 2,
      hero: 5,
      lover: 0,
      jester: 1,
      everyman: 4,
      caregiver: 3,
      ruler: 1,
      creator: 2,
    },
  },
};

const CX = 380;
const CY = 270;
const INNER = 72;
const OUTER = 220;
const STEP = 30;

const polar = (r: number, deg: number): [number, number] => {
  const rad = ((deg - 90) * Math.PI) / 180;
  return [CX + r * Math.cos(rad), CY + r * Math.sin(rad)];
};

/** Wycinek pierścienia między promieniami `r0` i `r1`. */
function sector(r0: number, r1: number, from: number, to: number) {
  const p = (r: number, deg: number) =>
    polar(r, deg)
      .map((n) => n.toFixed(2))
      .join(',');
  return `M${p(r0, from)} L${p(r1, from)} A${r1},${r1} 0 0 1 ${p(r1, to)} L${p(r0, to)} A${r0},${r0} 0 0 0 ${p(r0, from)} Z`;
}

function wheel(store: Store): Drawing {
  const data = slice(store, 'archetypes');
  const primary = str(data.primary);
  const secondary = str(data.secondary);
  const chosen = [primary, secondary]
    .map((id) => ARCHETYPES.find((x) => x.id === id))
    .filter((x): x is Archetype => Boolean(x));
  const rows: Cell[][] = chosen.map((x) => [
    { text: `${x.name}${x.id === primary ? ' (wiodący)' : ' (wspierający)'}`, bold: true },
    x.desire,
    x.fear,
    x.voice,
  ]);
  const summary = table(
    [200, 190, 160, 210],
    ['Archetyp', 'Pragnienie', 'Obawa', 'Typowy głos'],
    rows,
    570,
  );
  const notes = table(
    [200, 560],
    ['Nasze ustalenia', str(data.brand) || 'Organizacja'],
    (
      [
        ['Uzasadnienie', 'why'],
        ['Jak mówimy', 'voice'],
        ['Czego unikamy', 'avoid'],
      ] as const
    ).map(([label, key]): Cell[] => [
      { text: label, bold: true, fill: C.cool },
      str(data[key]) || { text: 'do uzupełnienia', color: C.danger },
    ]),
    (chosen.length ? summary.bottom : 554) + 16,
  );

  // Wycinki wyróżnione rysujemy na końcu, żeby sąsiednie nie zakryły obrysu.
  const order = [...ARCHETYPES.entries()].sort(
    ([, x], [, y]) =>
      Number(x.id === primary || x.id === secondary) -
      Number(y.id === primary || y.id === secondary),
  );

  return {
    width: 760,
    height: notes.bottom,
    content: (
      <>
        {order.map(([i, x]) => {
          const from = i * STEP - STEP * 1.5;
          const to = from + STEP;
          const score = num(data[x.id]);
          const stroke = x.id === primary ? C.brand : x.id === secondary ? C.emberInk : C.white;
          const [lx, ly] = polar(OUTER + 16, from + STEP / 2);
          const anchor = Math.abs(lx - CX) < 40 ? 'middle' : lx > CX ? 'start' : 'end';
          return (
            <g key={x.id} data-field={`archetypes.${x.id}`}>
              <path d={sector(INNER, OUTER, from, to)} fill={GROUPS[Math.floor(i / 3)]?.fill} />
              {score > 0 && (
                <path
                  d={sector(INNER, INNER + (score / 5) * (OUTER - INNER), from, to)}
                  fill={C.brand}
                  opacity={0.55}
                />
              )}
              <path
                d={sector(INNER, OUTER, from, to)}
                fill="none"
                stroke={stroke}
                strokeWidth={stroke === C.white ? 2 : 5}
                strokeDasharray={x.id === secondary && x.id !== primary ? '8 4' : undefined}
              />
              <Txt
                x={lx}
                y={ly - 10}
                text={x.name}
                anchor={anchor}
                size={13}
                weight={x.id === primary || x.id === secondary ? 700 : 500}
                fill={x.id === primary ? C.brand : x.id === secondary ? C.emberInk : C.ink}
              />
            </g>
          );
        })}
        <Txt
          x={CX}
          y={CY - 18}
          text={cut(str(data.brand) || 'Marka', 36)}
          width={INNER * 2 - 20}
          anchor="middle"
          weight={700}
          fill={C.brand}
          head
        />
        {GROUPS.map((g, i) => (
          <g key={g.name}>
            <Box
              x={(i % 2) * 380 + 40}
              y={516 + Math.floor(i / 2) * 22}
              w={14}
              h={14}
              r={3}
              fill={g.fill}
            />
            <Txt x={(i % 2) * 380 + 62} y={514 + Math.floor(i / 2) * 22} text={g.name} size={12} />
          </g>
        ))}
        {chosen.length > 0 && summary.nodes}
        {notes.nodes}
      </>
    ),
  };
}

export const brandTools: Tool[] = [
  {
    id: 'kolo-archetypow',
    name: 'Koło archetypów marki',
    category: 'analiza',
    summary: 'Dwanaście archetypów i wybór głosu organizacji.',
    howTo:
      'Oceń dopasowanie archetypów od 0 do 5, potem wybierz wiodący i wspierający. To heurystyka komunikacyjna, nie zweryfikowany naukowo test.',
    slices: ['archetypes'],
    draw: wheel,
    check: (store) => {
      const data = slice(store, 'archetypes');
      const primary = str(data.primary);
      const secondary = str(data.secondary);
      const out: string[] = [];
      if (primary && primary === secondary)
        out.push('Archetyp wiodący i wspierający to ten sam archetyp.');
      const top = Math.max(...ARCHETYPES.map((x) => num(data[x.id])));
      if (primary && num(data[primary]) < top)
        out.push('Inny archetyp ma wyższą ocenę niż wybrany jako wiodący.');
      return out;
    },
  },
];
