import { C, empty, grid, table, Txt, type Card, type Cell } from '../draw';
import { area, example, list, opts, text } from '../fields';
import type { Drawing, Row, Slice, Store, Tool } from '../types';
import { fmt, lines, num, rows, slice, str } from '../values';

const SCALE = opts('1', '2', '3', '4', '5');
const HYPOTHESIS = 'Hipoteza (niesprawdzone)';
const SOURCES = opts(
  HYPOTHESIS,
  'Ankieta',
  'Wywiady',
  'Obserwacja',
  'Dane publiczne (np. GUS)',
  'Dokumenty i raporty',
  'Dane własne organizacji',
);

const SEGMENT = [
  ['age', 'Wiek'],
  ['location', 'Miejsce'],
  ['traits', 'Charakterystyka i sytuacja'],
  ['needs', 'Potrzeby'],
  ['barriers', 'Bariery udziału'],
  ['channels', 'Jak do nich dotrzeć'],
  ['recruitment', 'Sposób i kryteria rekrutacji'],
  ['access', 'Dostępność (potrzebne usprawnienia)'],
] as const;

export const audienceSlices: Record<string, Slice> = {
  diagnosis: {
    title: 'Diagnoza',
    fields: [
      text('area', 'Obszar i teren diagnozy'),
      text('period', 'Kiedy zbierano dane'),
      list('needs', 'Potrzeby i problemy', 'potrzebę', [
        { type: 'textarea', key: 'need', label: 'Potrzeba lub problem' },
        { type: 'text', key: 'group', label: 'Kogo dotyczy' },
        { type: 'select', key: 'source', label: 'Źródło', options: SOURCES },
        { type: 'textarea', key: 'evidence', label: 'Dane (liczby, cytaty, odnośniki)' },
        { type: 'text', key: 'sample', label: 'Wielkość próby lub rok danych' },
        { type: 'select', key: 'scale', label: 'Skala problemu (1–5)', options: SCALE },
        { type: 'select', key: 'urgency', label: 'Pilność (1–5)', options: SCALE },
      ]),
      area('conclusions', 'Wnioski dla projektu'),
    ],
    example: {
      area: 'Samorządy uczniowskie w szkołach ponadpodstawowych, powiat (przykład)',
      period: 'styczeń–luty',
      conclusions: 'Priorytetem jest znajomość uprawnień i plan pracy samorządu.',
      needs: example('dn', [
        {
          need: 'Brak znajomości uprawnień samorządu',
          group: 'Członkowie samorządów',
          source: 'Ankieta',
          evidence: '34 z 50 osób nie wskazało żadnego uprawnienia (dane przykładowe)',
          sample: '50 osób',
          scale: '5',
          urgency: '4',
        },
        {
          need: 'Brak planu pracy',
          group: 'Samorządy',
          source: 'Wywiady',
          evidence: '5 z 6 opiekunów potwierdza brak planu (dane przykładowe)',
          sample: '6 wywiadów',
          scale: '4',
          urgency: '3',
        },
        {
          need: 'Niskie zaufanie uczniów do samorządu',
          group: 'Uczniowie',
          source: HYPOTHESIS,
          evidence: '',
          sample: '',
          scale: '3',
          urgency: '2',
        },
      ]),
    },
  },
  audience: {
    title: 'Grupy docelowe',
    fields: [
      list(
        'segments',
        'Grupy',
        'grupę',
        [
          { type: 'text', key: 'name', label: 'Nazwa grupy' },
          { type: 'number', key: 'size', label: 'Liczba osób w projekcie', min: 0 },
          ...SEGMENT.map(([key, label]) => ({ type: 'textarea' as const, key, label })),
        ],
        'Opisuj grupy, nie konkretne osoby. Nie wpisuj danych osobowych.',
      ),
    ],
    example: {
      segments: example('au', [
        {
          name: 'Członkowie samorządów',
          size: 120,
          age: '15–19 lat',
          location: 'Szkoły ponadpodstawowe w powiecie',
          traits: 'Działają w samorządzie od niedawna',
          needs: 'Znajomość uprawnień\nNarzędzia pracy zespołowej',
          barriers: 'Zajęcia do popołudnia\nDojazdy',
          channels: 'Opiekunowie samorządów\nMedia społecznościowe',
          recruitment: 'Zgłoszenie szkoły, kolejność zgłoszeń',
          access: 'Sala dostępna bez barier',
        },
        {
          name: 'Opiekunowie samorządów',
          size: 8,
          age: 'dorośli',
          location: 'Te same szkoły',
          traits: 'Nauczyciele pełniący funkcję dodatkowo',
          needs: 'Gotowe scenariusze',
          barriers: 'Brak czasu',
          channels: 'Dyrekcje, e-mail',
          recruitment: 'Po jednej osobie ze szkoły',
          access: '',
        },
      ]),
    },
  },
};

const priority = (r: Row) => num(Number(r.scale)) * num(Number(r.urgency));

function diagnosis(store: Store): Drawing {
  const data = slice(store, 'diagnosis');
  const needs = [...rows(data.needs)].sort((a, b) => priority(b) - priority(a));
  if (!needs.length) return empty();
  const width = 960;
  const info = [str(data.area), str(data.period) && `Dane: ${str(data.period)}`]
    .filter(Boolean)
    .join('. ');
  const t = table(
    [220, 150, 130, 240, 110, 110],
    ['Potrzeba lub problem', 'Kogo dotyczy', 'Źródło', 'Dane', 'Próba / rok', 'Priorytet'],
    needs.map((r): Cell[] => {
      const score = priority(r);
      const unverified = r.source === HYPOTHESIS;
      return [
        { text: str(r.need), bold: true },
        str(r.group),
        { text: str(r.source), color: unverified ? C.danger : C.ink },
        str(r.evidence) || { text: 'brak', color: C.danger },
        str(r.sample),
        {
          text: `${score} / 25`,
          bold: true,
          fill: score >= 15 ? C.dangerSoft : score >= 8 ? C.cream : C.successSoft,
        },
      ];
    }),
    info ? 34 : 0,
  );
  const conclusions = str(data.conclusions);
  const g = grid(
    conclusions ? [{ title: 'Wnioski dla projektu', body: lines(conclusions), fill: C.cool }] : [],
    1,
    width,
    14,
    t.bottom + 16,
  );
  return {
    width,
    height: g.bottom,
    content: (
      <>
        {info && <Txt x={0} y={0} width={width} text={info} weight={600} />}
        {t.nodes}
        {g.nodes}
      </>
    ),
  };
}

function audience(store: Store): Drawing {
  const segments = rows(slice(store, 'audience').segments);
  if (!segments.length) return empty();
  const columns = Math.min(3, segments.length);
  const width = columns === 1 ? 520 : columns * 340;
  const total = segments.reduce((s, r) => s + num(r.size), 0);
  const cards = segments.map((r): Card => ({
    title: `${str(r.name) || 'Grupa'}: ${fmt(num(r.size))} os.`,
    accent: C.brand,
    body: SEGMENT.flatMap(([key, label]) =>
      str(r[key]) ? [`${label}: ${lines(r[key]).join('; ')}`] : [],
    ),
  }));
  const g = grid(cards, columns, width);
  return {
    width,
    height: g.bottom + 34,
    content: (
      <>
        {g.nodes}
        <Txt x={0} y={g.bottom + 12} text={`Łącznie: ${fmt(total)} os.`} weight={600} />
      </>
    ),
  };
}

export const audienceTools: Tool[] = [
  {
    id: 'diagnoza-grupy',
    sorted: ['diagnosis.needs'],
    name: 'Diagnoza potrzeb grupy docelowej',
    category: 'analiza',
    summary: 'Potrzeby, dane na ich potwierdzenie i priorytety.',
    howTo:
      'Przy każdej potrzebie podaj źródło i dane. Priorytet to skala razy pilność. Nie wpisuj danych osobowych.',
    slices: ['diagnosis'],
    draw: diagnosis,
    check: (store) => {
      const needs = rows(slice(store, 'diagnosis').needs);
      const weak = needs.filter((r) => r.source === HYPOTHESIS || !str(r.evidence)).length;
      return weak
        ? [`Potrzeby bez potwierdzenia w danych: ${weak}. Zweryfikuj je przed złożeniem wniosku.`]
        : [];
    },
  },
  {
    id: 'opis-grupy',
    name: 'Opis grupy docelowej',
    category: 'analiza',
    summary: 'Kto, ilu, z jakimi potrzebami i barierami oraz jak do nich dotrzeć.',
    howTo: 'Dodaj osobną kartę dla każdej grupy. Liczba osób powinna zgadzać się ze wskaźnikami.',
    slices: ['audience'],
    draw: audience,
    check: (store) => {
      const incomplete = rows(slice(store, 'audience').segments).filter(
        (r) => !num(r.size) || !str(r.needs) || !str(r.recruitment),
      ).length;
      return incomplete
        ? [`Grupy bez liczebności, potrzeb lub sposobu rekrutacji: ${incomplete}.`]
        : [];
    },
  },
];
