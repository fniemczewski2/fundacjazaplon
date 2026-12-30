import { C, empty, table, Txt, textHeight, type Cell } from '../draw';
import { area, example, list, number, pairs, select, text } from '../fields';
import { plain } from '../marks';
import type { Drawing, Slice, Store, Tool } from '../types';
import { fmt, num, pln, rows, slice, str } from '../values';

const ANSWER = pairs({ '': 'nie sprawdzono', yes: 'tak', part: 'częściowo', no: 'nie' });
const KINDS = pairs({
  product: 'Produkt (to, co powstanie lub zostanie dostarczone)',
  result: 'Rezultat policzalny (zmiana u odbiorców)',
  soft: 'Rezultat miękki (wiedza, umiejętności, postawy)',
});
const KIND_SHORT: Record<string, string> = {
  product: 'produkt',
  result: 'rezultat',
  soft: 'rezultat miękki',
};

const FIT = [
  { key: 'eligible', label: 'Nasza organizacja może złożyć wniosek' },
  { key: 'theme', label: 'Cele projektu wpisują się w cele konkursu' },
  { key: 'group', label: 'Grupa docelowa i teren mieszczą się w wytycznych' },
  { key: 'plan', label: 'Projekt wynika z planu organizacji, a nie tylko z konkursu' },
  { key: 'capacity', label: 'Zespół ma czas i zasoby na realizację' },
];

/** Lista przed złożeniem: `group` to nagłówek w podglądzie. */
const CHECKS = [
  { key: 'who', group: 'Formalne', label: 'Wniosek składa właściwy podmiot' },
  { key: 'form', group: 'Formalne', label: 'Forma i miejsce złożenia zgodne z regulaminem' },
  { key: 'files', group: 'Formalne', label: 'Dołączono wszystkie załączniki' },
  { key: 'sign', group: 'Formalne', label: 'Podpisują osoby uprawnione do reprezentacji' },
  { key: 'limits', group: 'Formalne', label: 'Odpowiedzi mieszczą się w limitach znaków' },
  { key: 'logic', group: 'Spójność', label: 'Problem, cele, działania i rezultaty się łączą' },
  {
    key: 'numbers',
    group: 'Spójność',
    label: 'Liczby są takie same w opisie, tabelach i budżecie',
  },
  { key: 'budget', group: 'Spójność', label: 'Każde działanie ma koszt, a każdy koszt działanie' },
  { key: 'rates', group: 'Spójność', label: 'Stawki są rynkowe, udokumentowane i w limitach' },
  { key: 'data', group: 'Jakość', label: 'Diagnoza ma źródła i dotyczy terenu projektu' },
  { key: 'measure', group: 'Jakość', label: 'Każdy wskaźnik ma wartość docelową i źródło' },
  { key: 'fresh', group: 'Jakość', label: 'Teksty dopasowano do tego konkursu' },
  { key: 'short', group: 'Jakość', label: 'Ktoś spoza zespołu rozumie tekst po jednym czytaniu' },
  { key: 'privacy', group: 'Jakość', label: 'Brak danych osobowych, które nie są wymagane' },
];

export const grantSlices: Record<string, Slice> = {
  call: {
    title: 'Konkurs i regulamin',
    fields: [
      text('name', 'Nazwa konkursu'),
      text('funder', 'Grantodawca'),
      { type: 'date', key: 'deadline', label: 'Termin składania wniosków' },
      { type: 'date', key: 'internal', label: 'Nasz termin wysłania (z zapasem)' },
      { type: 'date', key: 'start', label: 'Planowany początek projektu' },
      number('minDays', 'Minimalna liczba dni od złożenia do startu', 0, 730),
      number('maxGrant', 'Maksymalna dotacja (zł)', 0),
      area('own', 'Wkład własny i limity kosztów'),
      area('excluded', 'Czego nie można finansować'),
      area('attachments', 'Wymagane załączniki'),
      list('criteria', 'Kryteria oceny', 'kryterium', [
        { type: 'text', key: 'name', label: 'Kryterium' },
        { type: 'number', key: 'points', label: 'Punkty', min: 0 },
        { type: 'textarea', key: 'answer', label: 'Czym na nie odpowiadamy' },
      ]),
      ...FIT.map((f) => select(f.key, f.label, ANSWER)),
    ],
    example: {
      name: 'Młodzi w działaniu (przykład)',
      funder: 'Fundacja Przykładowa',
      deadline: '2027-02-15',
      internal: '2027-02-10',
      start: '2027-05-01',
      minDays: 60,
      maxGrant: 20000,
      own: 'Wkład własny nie jest wymagany. Koszty administracyjne do 10% dotacji.',
      excluded: 'Działalność polityczna, działania dla zysku, pomoc dla pojedynczych osób.',
      attachments: 'Statut, sprawozdanie za ostatni rok',
      criteria: example('kr', [
        {
          name: 'Zgodność z celami konkursu',
          points: 20,
          answer: 'Rozwój kompetencji uczniów przez warsztaty samorządowe.',
        },
        { name: 'Diagnoza potrzeb', points: 15, answer: 'Ankieta wśród uczniów i opiekunów.' },
        { name: 'Budżet', points: 10, answer: '' },
      ]),
      eligible: 'yes',
      theme: 'yes',
      group: 'yes',
      plan: 'yes',
      capacity: 'part',
    },
  },
  activities: {
    title: 'Działania',
    fields: [
      list('items', 'Działania projektu', 'działanie', [
        { type: 'text', key: 'name', label: 'Nazwa działania' },
        { type: 'textarea', key: 'what', label: 'Na czym polega' },
        { type: 'text', key: 'term', label: 'Termin i czas trwania' },
        { type: 'text', key: 'place', label: 'Miejsce' },
        { type: 'text', key: 'participants', label: 'Uczestnicy (kto i ilu)' },
        { type: 'text', key: 'people', label: 'Kto odpowiada i kto prowadzi' },
        { type: 'textarea', key: 'resources', label: 'Zasoby i koszty (muszą być w budżecie)' },
        { type: 'textarea', key: 'goal', label: 'Który cel i rezultat realizuje' },
        { type: 'text', key: 'promo', label: 'Promocja i oznaczenie grantodawcy' },
      ]),
    ],
    example: {
      items: example('dz', [
        {
          name: 'Warsztaty dla samorządów',
          what: '8 spotkań o prawach uczniów, planowaniu pracy i prowadzeniu spotkań.',
          term: 'maj–październik 2027 (z przerwą wakacyjną), po 4 godziny',
          place: 'Sale w szkołach uczestniczących',
          participants: '120 uczniów szkół ponadpodstawowych, po 15 osób',
          people: 'Koordynacja; dwoje trenerów',
          resources: 'Honoraria trenerów, materiały warsztatowe',
          goal: 'Samorządy przyjmują plan działań',
          promo: 'Zaproszenia do szkół, logo grantodawcy na materiałach',
        },
      ]),
    },
  },
  outcomes: {
    title: 'Produkty i rezultaty',
    fields: [
      list('items', 'Produkty, rezultaty i wskaźniki', 'pozycję', [
        { type: 'select', key: 'kind', label: 'Rodzaj', options: KINDS },
        { type: 'text', key: 'name', label: 'Wskaźnik (co mierzymy)' },
        { type: 'text', key: 'base', label: 'Wartość początkowa' },
        { type: 'text', key: 'target', label: 'Wartość docelowa' },
        { type: 'text', key: 'source', label: 'Jak i na czym to sprawdzimy' },
        { type: 'text', key: 'when', label: 'Kiedy mierzymy' },
      ]),
    ],
    example: {
      items: example('wy', [
        {
          kind: 'product',
          name: 'Liczba warsztatów',
          base: '0',
          target: '8',
          source: 'Listy obecności',
          when: 'po każdym warsztacie',
        },
        {
          kind: 'result',
          name: 'Samorządy z przyjętym planem działań',
          base: '1 z 8 (przykład)',
          target: '6 z 8',
          source: 'Protokoły samorządów',
          when: 'listopad',
        },
        {
          kind: 'soft',
          name: 'Uczniowie, którzy wskazują swoje uprawnienia w teście',
          base: '',
          target: '70% uczestników',
          source: 'Test przed i po warsztacie',
          when: 'pierwszy i ostatni warsztat',
        },
      ]),
    },
  },
  applicant: {
    title: 'O wnioskodawcy',
    fields: [
      text('name', 'Organizacja'),
      area('mission', 'Cele statutowe związane z konkursem'),
      area('projects', 'Zrealizowane projekty i działania'),
      area('team', 'Doświadczenie osób w projekcie (role, bez zbędnych danych)'),
      area('assets', 'Zasoby: sprzęt, lokal, wolontariusze'),
      area('partners', 'Partnerzy i rekomendacje'),
    ],
    example: {
      name: 'Fundacja Przykładowa',
      mission: 'Edukacja obywatelska młodzieży i wsparcie samorządów uczniowskich.',
      projects: 'Cykl spotkań dla samorządów uczniowskich (dane przykładowe).',
      team: 'Koordynacja: doświadczenie w prowadzeniu projektów. Trenerzy: praktyka w samorządach.',
      assets: 'Materiały warsztatowe, zespół wolontariuszy.',
      partners: 'Szkoły uczestniczące (listy intencyjne w przygotowaniu).',
    },
  },
  answers: {
    title: 'Pytania z generatora',
    fields: [
      list(
        'items',
        'Pytania i odpowiedzi',
        'pytanie',
        [
          { type: 'text', key: 'question', label: 'Pytanie z formularza' },
          { type: 'number', key: 'limit', label: 'Limit znaków (0 = brak)', min: 0 },
          { type: 'textarea', key: 'answer', label: 'Odpowiedź' },
        ],
        'Znaki liczone ze spacjami i końcami linii. Generator konkursu może liczyć inaczej.',
      ),
    ],
    example: {
      items: example('od', [
        {
          question: 'Jaki problem rozwiązuje projekt?',
          limit: 600,
          answer:
            'Samorządy uczniowskie w szkołach objętych diagnozą nie mają planu pracy, a większość ankietowanych uczniów nie zna swoich uprawnień (dane przykładowe).',
        },
        {
          question: 'Cel główny',
          limit: 100,
          answer:
            'Do końca listopada 2027 r. 6 z 8 samorządów przyjmie plan działań na kolejny semestr.',
        },
      ]),
    },
  },
  submission: {
    title: 'Kontrola przed wysłaniem',
    fields: [
      ...CHECKS.map((c) => select(c.key, `[${c.group}] ${c.label}`, ANSWER)),
      area('notes', 'Do poprawienia'),
    ],
    example: {
      ...Object.fromEntries(CHECKS.map((c) => [c.key, 'yes'])),
      sign: '',
      numbers: 'part',
      short: 'no',
      notes: 'Ujednolicić liczbę uczestników i poprosić o przeczytanie osobę spoza zespołu.',
    },
  },
};

const STATE: Record<string, Exclude<Cell, string>> = {
  yes: { text: 'tak', color: C.success, bold: true },
  part: { text: 'częściowo', color: C.emberInk, bold: true },
  no: { text: 'nie', color: C.danger, bold: true },
  '': { text: 'nie sprawdzono', color: C.muted },
};
const missing = (value: string): Cell => value || { text: 'brak', color: C.danger };

/** Liczba dni między datami `RRRR-MM-DD`; `null`, gdy którejś brakuje. */
export function daysBetween(from: string, to: string): number | null {
  const a = Date.parse(from);
  const b = Date.parse(to);
  return Number.isNaN(a) || Number.isNaN(b) ? null : Math.round((b - a) / 86_400_000);
}

export const charCount = (value: string): number => [...plain(value)].length;

/** `RRRR-MM-DD` → `DD.MM.RRRR`. */
const plDate = (value: string) => value.split('-').reverse().join('.');

function call(store: Store): Drawing {
  const data = slice(store, 'call');
  const summary = table(
    [240, 520],
    ['Konkurs', str(data.name)],
    [
      ['Grantodawca', str(data.funder)],
      [
        'Termin składania / nasz termin',
        `${plDate(str(data.deadline))} / ${plDate(str(data.internal))}`,
      ],
      ['Początek projektu', plDate(str(data.start))],
      ['Maksymalna dotacja', num(data.maxGrant) ? pln(num(data.maxGrant)) : ''],
      ['Wkład własny i limity', str(data.own)],
      ['Koszty wykluczone', str(data.excluded)],
      ['Załączniki', str(data.attachments)],
    ],
  );
  const fit = table(
    [610, 150],
    ['Dopasowanie', 'Ocena'],
    FIT.map((f): Cell[] => [
      f.label,
      { text: '', ...STATE[str(data[f.key])], edit: `call.${f.key}` },
    ]),
    summary.bottom + 16,
  );
  const criteria = rows(data.criteria);
  const scored = criteria.length
    ? table(
        [220, 80, 460],
        ['Kryterium oceny', 'Punkty', 'Czym odpowiadamy'],
        criteria.map((r): Cell[] => [str(r.name), fmt(num(r.points)), missing(str(r.answer))]),
        fit.bottom + 16,
      )
    : null;
  return {
    width: 760,
    height: scored?.bottom ?? fit.bottom,
    content: (
      <>
        {summary.nodes}
        {fit.nodes}
        {scored?.nodes}
      </>
    ),
  };
}

const ACTIVITY: [string, string][] = [
  ['what', 'Na czym polega'],
  ['term', 'Termin'],
  ['place', 'Miejsce'],
  ['participants', 'Uczestnicy'],
  ['people', 'Odpowiada i prowadzi'],
  ['resources', 'Zasoby i koszty'],
  ['goal', 'Cel i rezultat'],
  ['promo', 'Promocja'],
];

function activities(store: Store): Drawing {
  const items = rows(slice(store, 'activities').items);
  if (!items.length) return empty();
  let y = 0;
  const tables = items.map((item, i) => {
    const t = table(
      [200, 560],
      [`Działanie ${i + 1}`, str(item.name)],
      ACTIVITY.map(([key, label]): Cell[] => [label, missing(str(item[key]))]),
      y,
    );
    y = t.bottom + 16;
    return <g key={item.id}>{t.nodes}</g>;
  });
  return { width: 760, height: y - 16, content: tables };
}

function outcomes(store: Store): Drawing {
  const items = rows(slice(store, 'outcomes').items);
  if (!items.length) return empty();
  const t = table(
    [120, 220, 110, 110, 200, 130],
    ['Rodzaj', 'Wskaźnik', 'Na początku', 'Cel', 'Weryfikacja', 'Kiedy'],
    items.map((r): Cell[] => [
      {
        text: KIND_SHORT[str(r.kind)] ?? '',
        fill: r.kind === 'product' ? C.cool : C.cream,
      },
      { text: str(r.name), bold: true },
      r.kind === 'product' ? str(r.base) : missing(str(r.base)),
      missing(str(r.target)),
      missing(str(r.source)),
      str(r.when),
    ]),
  );
  return { width: t.width, height: t.bottom, content: t.nodes };
}

const APPLICANT: [string, string][] = [
  ['mission', 'Cele statutowe'],
  ['projects', 'Zrealizowane działania'],
  ['team', 'Zespół'],
  ['assets', 'Zasoby'],
  ['partners', 'Partnerzy i rekomendacje'],
];

function applicant(store: Store): Drawing {
  const data = slice(store, 'applicant');
  const t = table(
    [200, 560],
    ['Wnioskodawca', str(data.name)],
    APPLICANT.map(([key, label]): Cell[] => [label, missing(str(data[key]))]),
  );
  return { width: t.width, height: t.bottom, content: t.nodes };
}

function answers(store: Store): Drawing {
  const items = rows(slice(store, 'answers').items);
  if (!items.length) return empty();
  const W = 700;
  let y = 0;
  const blocks = items.map((item, i) => {
    const question = `${i + 1}. ${str(item.question)}`;
    const answer = str(item.answer) || '……';
    const limit = num(item.limit);
    const count = charCount(str(item.answer));
    const top = y;
    const countY = top + textHeight(question, W, 15, 700) + 4;
    const answerY = countY + 22;
    y = answerY + textHeight(answer, W, 14) + 24;
    return (
      <g key={item.id}>
        <Txt x={0} y={top} width={W} text={question} size={15} weight={700} />
        <Txt
          x={0}
          y={countY}
          size={11}
          fill={limit && count > limit ? C.danger : C.muted}
          text={limit ? `${count} / ${limit} znaków` : `${count} znaków`}
        />
        <Txt x={0} y={answerY} width={W} text={answer} size={14} />
      </g>
    );
  });
  return { width: W, height: y - 24, content: blocks };
}

function submission(store: Store): Drawing {
  const data = slice(store, 'submission');
  const done = CHECKS.filter((c) => data[c.key] === 'yes').length;
  const t = table(
    [120, 490, 150],
    ['Obszar', 'Sprawdzenie', 'Stan'],
    CHECKS.map((c, i): Cell[] => [
      { text: CHECKS[i - 1]?.group === c.group ? '' : c.group, bold: true, fill: C.cool },
      c.label,
      { text: '', ...STATE[str(data[c.key])], edit: `submission.${c.key}` },
    ]),
    28,
  );
  const notes = str(data.notes);
  const notesH = notes ? textHeight(notes, 760, 13) + 34 : 0;
  return {
    width: 760,
    height: t.bottom + notesH,
    content: (
      <>
        <Txt x={0} y={0} weight={600} text={`Gotowe: ${done} z ${CHECKS.length}.`} />
        {t.nodes}
        {notes && (
          <>
            <Txt x={0} y={t.bottom + 12} text="Do poprawienia" weight={700} />
            <Txt x={0} y={t.bottom + 32} width={760} text={notes} />
          </>
        )}
      </>
    ),
  };
}

export const grantTools: Tool[] = [
  {
    id: 'analiza-konkursu',
    name: 'Analiza konkursu i regulaminu',
    category: 'projekt',
    summary: 'Wymogi, terminy, kryteria oceny i decyzja, czy warto składać.',
    howTo:
      'Wypełnij przed pisaniem, na podstawie regulaminu i wszystkich załączników. Gdy dopasowanie nie jest pełne, wyjaśnij to z grantodawcą albo wybierz inny konkurs.',
    slices: ['call'],
    draw: call,
    check: (store) => {
      const data = slice(store, 'call');
      const out: string[] = [];
      const open = FIT.filter((f) => data[f.key] !== 'yes').length;
      if (open) out.push(`Niepotwierdzone warunki dopasowania: ${open}.`);
      const buffer = daysBetween(str(data.internal), str(data.deadline));
      if (buffer !== null && buffer < 1) out.push('Nasz termin nie daje zapasu przed terminem.');
      const lead = daysBetween(str(data.deadline), str(data.start));
      if (lead !== null && lead < num(data.minDays))
        out.push(`Od terminu składania do startu jest ${lead} dni, wymagane ${num(data.minDays)}.`);
      return out;
    },
  },
  {
    id: 'opis-wnioskodawcy',
    name: 'Opis wnioskodawcy',
    category: 'projekt',
    summary: 'Kto realizuje projekt i dlaczego sobie z nim poradzi.',
    howTo: 'Wybierz doświadczenie i zasoby istotne dla tego konkursu. Podawaj tylko fakty.',
    slices: ['applicant'],
    draw: applicant,
  },
  {
    id: 'opis-dzialan',
    name: 'Opis działań projektu',
    category: 'projekt',
    summary: 'Zakres, termin, miejsce, uczestnicy, zespół i koszty każdego działania.',
    howTo: 'Każde działanie powinno prowadzić do celu i mieć pokrycie w budżecie i harmonogramie.',
    slices: ['activities'],
    expandExtra: true,
    draw: activities,
    check: (store) => {
      const gaps = rows(slice(store, 'activities').items).filter((r) =>
        ACTIVITY.some(([key]) => !str(r[key])),
      ).length;
      return gaps ? [`Działania z brakami w opisie: ${gaps}.`] : [];
    },
    csv: (store) => [
      ['Działanie', ...ACTIVITY.map(([, label]) => label)],
      ...rows(slice(store, 'activities').items).map((r) => [
        str(r.name),
        ...ACTIVITY.map(([key]) => str(r[key])),
      ]),
    ],
  },
  {
    id: 'rezultaty',
    name: 'Produkty, rezultaty i wskaźniki',
    category: 'projekt',
    summary: 'Rozdzielenie tego, co powstanie, od zmiany u odbiorców, z pomiarem.',
    howTo:
      '„20 warsztatów” to produkt. „Uczestnik potrafi…” to rezultat. Dla rezultatu zmierz stan przed działaniem.',
    slices: ['outcomes'],
    draw: outcomes,
    check: (store) => {
      const items = rows(slice(store, 'outcomes').items);
      const out: string[] = [];
      const gaps = items.filter((r) => !str(r.target) || !str(r.source)).length;
      if (gaps) out.push(`Wskaźniki bez wartości docelowej lub źródła: ${gaps}.`);
      const base = items.filter((r) => r.kind !== 'product' && !str(r.base)).length;
      if (base) out.push(`Rezultaty bez wartości początkowej: ${base}.`);
      if (items.length && items.every((r) => r.kind === 'product'))
        out.push('Są tylko produkty. Dodaj rezultat, czyli zmianę u odbiorców.');
      return out;
    },
    csv: (store) => [
      ['Rodzaj', 'Wskaźnik', 'Na początku', 'Cel', 'Weryfikacja', 'Kiedy'],
      ...rows(slice(store, 'outcomes').items).map((r) => [
        KIND_SHORT[str(r.kind)] ?? '',
        str(r.name),
        str(r.base),
        str(r.target),
        str(r.source),
        str(r.when),
      ]),
    ],
  },
  {
    id: 'tresc-wniosku',
    name: 'Treść wniosku i limity znaków',
    category: 'projekt',
    summary: 'Odpowiedzi na pytania z generatora z licznikiem znaków.',
    howTo:
      'Przepisz pytania z formularza w tej samej kolejności. Jedna odpowiedź mieści do 4000 znaków.',
    slices: ['answers'],
    draw: answers,
    check: (store) => {
      const over = rows(slice(store, 'answers').items).filter(
        (r) => num(r.limit) > 0 && charCount(str(r.answer)) > num(r.limit),
      ).length;
      return over ? [`Odpowiedzi przekraczające limit: ${over}.`] : [];
    },
  },
  {
    id: 'kontrola-wniosku',
    name: 'Kontrola wniosku przed wysłaniem',
    category: 'projekt',
    summary: 'Formalności, spójność i jakość w jednej liście.',
    howTo: 'Lista ogólna. Pierwszeństwo ma regulamin i karta oceny konkretnego konkursu.',
    slices: ['submission'],
    draw: submission,
    check: (store) => {
      const data = slice(store, 'submission');
      const open = CHECKS.filter((c) => data[c.key] !== 'yes').length;
      return open ? [`Punkty niezakończone: ${open}.`] : [];
    },
  },
];
