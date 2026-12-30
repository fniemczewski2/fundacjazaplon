import { C, empty, table, Txt, textHeight, type Cell } from '../draw';
import { area, example, list, number, pairs, select, text } from '../fields';
import type { Drawing, Slice, Store, Tool } from '../types';
import { fmt, num, pln, rows, slice, str } from '../values';

const ANSWER = pairs({ '': 'nie sprawdzono', yes: 'tak', part: 'częściowo', no: 'nie' });
const LAW = 'art. 85';

/** Wymogi z art. 85 Prawa oświatowego (klucz `law`) i dobre praktyki (bez podstawy). */
const RULES: { key: string; label: string; law?: string }[] = [
  { key: 'exists', label: 'Samorząd ma regulamin', law: `${LAW} ust. 2` },
  {
    key: 'vote',
    label: 'Regulamin uchwalił ogół uczniów w głosowaniu równym, tajnym i powszechnym',
    law: `${LAW} ust. 2`,
  },
  { key: 'elections', label: 'Regulamin określa zasady wybierania organów', law: `${LAW} ust. 2` },
  { key: 'bodies', label: 'Regulamin określa zasady działania organów', law: `${LAW} ust. 2` },
  { key: 'statute', label: 'Regulamin nie jest sprzeczny ze statutem', law: `${LAW} ust. 4` },
  { key: 'guardian', label: 'Samorząd sam wybiera opiekuna', law: `${LAW} ust. 5 pkt 6` },
  { key: 'term', label: 'Określono długość kadencji i tryb odwołania' },
  { key: 'opinions', label: 'Określono, kto i jak przyjmuje wnioski i opinie samorządu' },
  { key: 'meetings', label: 'Określono częstotliwość spotkań i sposób dokumentowania' },
  { key: 'money', label: 'Opisano zasady gromadzenia i wydawania pieniędzy' },
  { key: 'change', label: 'Opisano tryb zmiany regulaminu' },
  { key: 'public', label: 'Regulamin jest dostępny dla wszystkich uczniów' },
];

const MONTHS = [
  'wrzesień',
  'październik',
  'listopad',
  'grudzień',
  'styczeń',
  'luty',
  'marzec',
  'kwiecień',
  'maj',
  'czerwiec',
];
const MONTH_OPTIONS = pairs(Object.fromEntries(MONTHS.map((m) => [m, m])));
const PLAN_STATUS = pairs({ plan: 'planowane', doing: 'w realizacji', done: 'zrobione' });
const CASE_STATUS = pairs({
  new: 'nowa',
  doing: 'w toku',
  sent: 'przekazana dyrekcji',
  done: 'załatwiona',
  rejected: 'odrzucona',
});
const BASIS = pairs({
  general: 'art. 85 ust. 5 Prawa oświatowego (sprawy szkoły)',
  program: 'art. 85 ust. 5 pkt 1 (program nauczania i wymagania)',
  grades: 'art. 85 ust. 5 pkt 2 (jawna i umotywowana ocena)',
  life: 'art. 85 ust. 5 pkt 3 (organizacja życia szkolnego)',
  paper: 'art. 85 ust. 5 pkt 4 (gazeta szkolna)',
  events: 'art. 85 ust. 5 pkt 5 (działalność kulturalna, sportowa i rozrywkowa)',
  volunteer: 'art. 85 ust. 6 (wolontariat)',
  own: 'inna (wpisana ręcznie)',
});

export const councilSlices: Record<string, Slice> = {
  regulation: {
    title: 'Przegląd regulaminu',
    fields: [
      text('school', 'Szkoła'),
      ...RULES.map((r) =>
        select(r.key, `${r.law ? `[${r.law}] ` : '[dobra praktyka] '}${r.label}`, ANSWER),
      ),
      area('notes', 'Co poprawić i do kiedy'),
    ],
    example: {
      school: 'Liceum (przykład)',
      exists: 'yes',
      vote: 'no',
      elections: 'yes',
      bodies: 'part',
      statute: 'yes',
      guardian: 'yes',
      term: 'yes',
      opinions: 'no',
      meetings: 'part',
      money: 'no',
      change: 'no',
      public: 'part',
      notes: 'Przygotować projekt zmian i przeprowadzić głosowanie do końca semestru.',
    },
  },
  elections: {
    title: 'Wybory',
    fields: [
      text('name', 'Czego dotyczą wybory'),
      text('date', 'Termin głosowania'),
      number('eligible', 'Uprawnieni do głosowania', 0, 100000),
      number('issued', 'Oddane karty', 0, 100000),
      number('invalid', 'Karty nieważne', 0, 100000),
      number('perVoter', 'Ile głosów może oddać jedna osoba', 1, 50),
      number('seats', 'Liczba miejsc do obsadzenia', 1, 50),
      list(
        'candidates',
        'Kandydaci i wyniki',
        'kandydata',
        [
          { type: 'text', key: 'name', label: 'Kandydat (numer lub pseudonim)' },
          { type: 'number', key: 'votes', label: 'Liczba głosów', min: 0 },
        ],
        'Nazwiska wpisuj tylko w wersji, która zostaje w szkole.',
      ),
      area('schedule', 'Harmonogram (każdy etap w osobnej linii)'),
      area('commission', 'Komisja wyborcza (role)'),
    ],
    example: {
      name: 'Rada Samorządu Uczniowskiego',
      date: 'ostatni tydzień września',
      eligible: 400,
      issued: 248,
      invalid: 8,
      perVoter: 1,
      seats: 3,
      candidates: example('ka', [
        { name: 'Kandydat 1', votes: 92 },
        { name: 'Kandydat 2', votes: 71 },
        { name: 'Kandydat 3', votes: 48 },
        { name: 'Kandydat 4', votes: 29 },
      ]),
      schedule:
        'Ogłoszenie wyborów: 1 września\nZgłaszanie kandydatów: do 10 września\nKampania: 11–22 września\nGłosowanie: 25 września\nOgłoszenie wyników: 26 września',
      commission: 'Po jednej osobie z każdego rocznika, opiekun jako obserwator',
    },
  },
  workplan: {
    title: 'Plan pracy',
    fields: [
      text('year', 'Rok szkolny'),
      list('items', 'Działania', 'działanie', [
        { type: 'select', key: 'month', label: 'Miesiąc', options: MONTH_OPTIONS },
        { type: 'text', key: 'name', label: 'Działanie' },
        { type: 'text', key: 'team', label: 'Odpowiada (sekcja lub rola)' },
        { type: 'text', key: 'needs', label: 'Potrzebne zgody i zasoby' },
        { type: 'select', key: 'status', label: 'Status', options: PLAN_STATUS },
      ]),
    ],
    example: {
      year: '2026/2027',
      items: example('pp', [
        {
          month: 'wrzesień',
          name: 'Wybory do samorządu',
          team: 'Komisja wyborcza',
          needs: 'Sala i karty do głosowania',
          status: 'done',
        },
        {
          month: 'październik',
          name: 'Ankieta potrzeb uczniów',
          team: 'Zarząd samorządu',
          needs: '',
          status: 'done',
        },
        {
          month: 'grudzień',
          name: 'Zbiórka charytatywna',
          team: 'Rada wolontariatu',
          needs: 'Porozumienie z dyrektorem',
          status: 'doing',
        },
        {
          month: 'marzec',
          name: 'Dzień projektów uczniowskich',
          team: 'Sekcja wydarzeń',
          needs: 'Zgoda dyrektora, nagłośnienie',
          status: 'plan',
        },
      ]),
    },
  },
  petition: {
    title: 'Treść pisma',
    fields: [
      select('kind', 'Rodzaj pisma', pairs({ Wniosek: 'Wniosek', Opinia: 'Opinia' })),
      text('school', 'Szkoła'),
      text('place', 'Miejscowość i data'),
      select(
        'to',
        'Adresat',
        pairs({
          'Dyrektor szkoły': 'Dyrektor szkoły',
          'Rada Pedagogiczna': 'Rada Pedagogiczna',
          'Dyrektor szkoły i Rada Pedagogiczna': 'Dyrektor i Rada Pedagogiczna',
        }),
      ),
      text('subject', 'W sprawie'),
      select('basis', 'Podstawa prawna', BASIS),
      {
        type: 'text',
        key: 'ownBasis',
        label: 'Własna podstawa (np. punkt statutu)',
        showIf: (d) => d.basis === 'own',
      },
      area('request', 'O co wnosimy lub jak opiniujemy'),
      area('reasons', 'Uzasadnienie'),
      text('deadline', 'Prosimy o odpowiedź do'),
      text('signer', 'Podpisuje (funkcja)'),
    ],
    example: {
      kind: 'Wniosek',
      school: 'Liceum (przykład)',
      place: 'Poznań, 5 października',
      to: 'Dyrektor szkoły',
      subject: 'terminów zapowiadanych sprawdzianów',
      basis: 'life',
      ownBasis: '',
      request:
        'Wnosimy o wprowadzenie wspólnego kalendarza sprawdzianów dostępnego dla uczniów i nauczycieli.',
      reasons:
        'Kumulacja sprawdzianów utrudnia przygotowanie i łączenie nauki z innymi zajęciami. W ankiecie problem wskazała większość odpowiadających (dane przykładowe).',
      deadline: '31 października',
      signer: 'Przewodnicząca lub przewodniczący samorządu',
    },
  },
  cases: {
    title: 'Sprawy uczniów',
    fields: [
      list(
        'items',
        'Zgłoszone sprawy',
        'sprawę',
        [
          { type: 'text', key: 'name', label: 'Sprawa (bez danych osobowych)' },
          { type: 'text', key: 'date', label: 'Data zgłoszenia' },
          { type: 'text', key: 'owner', label: 'Zajmuje się (rola)' },
          { type: 'select', key: 'status', label: 'Status', options: CASE_STATUS },
          { type: 'textarea', key: 'answer', label: 'Odpowiedź dla uczniów' },
        ],
        'Sprawy dotyczące bezpieczeństwa konkretnej osoby przekaż od razu pedagogowi lub dyrektorowi i nie wpisuj ich tutaj.',
      ),
    ],
    example: {
      items: example('sp', [
        {
          name: 'Brak miejsca do nauki po lekcjach',
          date: '3 października',
          owner: 'Zarząd samorządu',
          status: 'sent',
          answer: '',
        },
        {
          name: 'Automat z wodą na drugim piętrze',
          date: '10 października',
          owner: 'Sekcja spraw uczniowskich',
          status: 'done',
          answer: 'Dyrekcja zamówiła urządzenie.',
        },
        {
          name: 'Gazetka szkolna',
          date: '12 października',
          owner: 'Sekcja medialna',
          status: 'doing',
          answer: '',
        },
      ]),
    },
  },
  councilBudget: {
    title: 'Przychody i wydatki',
    fields: [
      text('year', 'Okres'),
      number('opening', 'Stan na początek okresu (zł)'),
      list('items', 'Operacje', 'operację', [
        { type: 'text', key: 'date', label: 'Data' },
        { type: 'text', key: 'name', label: 'Opis' },
        {
          type: 'select',
          key: 'kind',
          label: 'Rodzaj',
          options: pairs({ in: 'Przychód', out: 'Wydatek' }),
        },
        { type: 'number', key: 'amount', label: 'Kwota (zł)', min: 0 },
        { type: 'text', key: 'document', label: 'Dowód (numer rachunku, protokół)' },
      ]),
    ],
    example: {
      year: '2026/2027',
      opening: 250,
      items: example('bs', [
        {
          date: '15 września',
          name: 'Dofinansowanie z rady rodziców',
          kind: 'in',
          amount: 600,
          document: 'uchwała 2',
        },
        {
          date: '20 września',
          name: 'Karty do głosowania',
          kind: 'out',
          amount: 45,
          document: 'rachunek 1',
        },
        { date: '5 grudnia', name: 'Kiermasz', kind: 'in', amount: 420, document: 'protokół 3' },
        { date: '8 grudnia', name: 'Materiały na zbiórkę', kind: 'out', amount: 130, document: '' },
      ]),
    },
  },
};

function regulation(store: Store): Drawing {
  const data = slice(store, 'regulation');
  const label: Record<string, Exclude<Cell, string>> = {
    yes: { text: 'tak', color: C.success, bold: true },
    part: { text: 'częściowo', color: C.emberInk, bold: true },
    no: { text: 'nie', color: C.danger, bold: true },
    '': { text: 'nie sprawdzono', color: C.muted },
  };
  const met = RULES.filter((r) => data[r.key] === 'yes').length;
  const t = table(
    [470, 150, 140],
    ['Kryterium', 'Podstawa', 'Spełnione'],
    RULES.map((r): Cell[] => [
      r.label,
      r.law ?? { text: 'dobra praktyka', color: C.muted },
      { text: '', ...label[str(data[r.key])], edit: `regulation.${r.key}` },
    ]),
    46,
  );
  const notes = str(data.notes);
  const notesH = notes ? textHeight(notes, 760, 13) + 34 : 0;
  return {
    width: 760,
    height: t.bottom + notesH + 4,
    content: (
      <>
        <Txt
          x={0}
          y={0}
          width={760}
          text={`${str(data.school) || 'Szkoła'}: spełnione ${met} z ${RULES.length} kryteriów.`}
          weight={600}
          size={14}
        />
        <Txt
          x={0}
          y={22}
          text="art. 85 oznacza ustawę z 14 grudnia 2016 r. – Prawo oświatowe."
          size={11}
          fill={C.muted}
        />
        {t.nodes}
        {notes && (
          <>
            <Txt x={0} y={t.bottom + 12} text="Co poprawić" weight={700} />
            <Txt x={0} y={t.bottom + 32} width={760} text={notes} />
          </>
        )}
      </>
    ),
  };
}

function electionResult(store: Store) {
  const data = slice(store, 'elections');
  const candidates = [...rows(data.candidates)].sort((a, b) => num(b.votes) - num(a.votes));
  const eligible = num(data.eligible);
  const issued = num(data.issued);
  const valid = Math.max(0, issued - num(data.invalid));
  const cast = candidates.reduce((s, r) => s + num(r.votes), 0);
  const seats = Math.max(1, num(data.seats));
  const last = candidates[seats - 1];
  const next = candidates[seats];
  const tie = Boolean(last && next && num(last.votes) === num(next.votes));
  return { data, candidates, eligible, issued, valid, cast, seats, tie };
}

function elections(store: Store): Drawing {
  const r = electionResult(store);
  const { data } = r;
  if (!r.candidates.length && !str(data.schedule)) return empty();
  const turnout = r.eligible ? (r.issued / r.eligible) * 100 : 0;
  const lastIn = num(r.candidates[r.seats - 1]?.votes);
  const summary = table(
    [200, 560],
    ['Protokół', str(data.name) || 'Wybory'],
    [
      ['Termin głosowania', str(data.date)],
      ['Uprawnieni / oddane karty', `${fmt(r.eligible)} / ${fmt(r.issued)}`],
      ['Frekwencja', `${fmt(turnout)}%`],
      ['Karty ważne / nieważne', `${fmt(r.valid)} / ${fmt(num(data.invalid))}`],
      ['Komisja wyborcza', str(data.commission)],
      ['Harmonogram', str(data.schedule)],
    ],
  );
  const results = table(
    [60, 400, 100, 200],
    ['Lp.', 'Kandydat', 'Głosy', 'Wynik'],
    r.candidates.map((c, i): Cell[] => {
      const tied = r.tie && num(c.votes) === lastIn;
      const chosen = i < r.seats && !tied;
      return [
        `${i + 1}`,
        str(c.name),
        fmt(num(c.votes)),
        tied
          ? { text: 'remis: rozstrzygnąć wg regulaminu', color: C.danger, bold: true }
          : chosen
            ? { text: 'mandat', color: C.success, bold: true }
            : '—',
      ];
    }),
    summary.bottom + 16,
  );
  const sign = results.bottom + 40;
  return {
    width: 760,
    height: sign + 24,
    content: (
      <>
        {summary.nodes}
        {results.nodes}
        <Txt x={0} y={sign} text="Podpisy komisji: ........................................." />
      </>
    ),
  };
}

const planItems = (store: Store) =>
  [...rows(slice(store, 'workplan').items)].sort(
    (a, b) => MONTHS.indexOf(str(a.month)) - MONTHS.indexOf(str(b.month)),
  );
const labelOf = (options: { value: string; label: string }[], value: string) =>
  options.find((o) => o.value === value)?.label ?? '';

function workplan(store: Store): Drawing {
  const items = planItems(store);
  if (!items.length) return empty();
  const t = table(
    [110, 250, 170, 190, 110],
    ['Miesiąc', 'Działanie', 'Odpowiada', 'Zgody i zasoby', 'Status'],
    items.map((r, i): Cell[] => [
      { text: items[i - 1]?.month === r.month ? '' : str(r.month), bold: true, fill: C.cool },
      str(r.name),
      str(r.team),
      str(r.needs),
      {
        text: labelOf(PLAN_STATUS, str(r.status)),
        fill: r.status === 'done' ? C.successSoft : r.status === 'doing' ? C.cream : C.raised,
      },
    ]),
    34,
  );
  return {
    width: t.width,
    height: t.bottom,
    content: (
      <>
        <Txt x={0} y={0} text={`Rok szkolny ${str(slice(store, 'workplan').year)}`} weight={600} />
        {t.nodes}
      </>
    ),
  };
}

function basisText(store: Store): string {
  const data = slice(store, 'petition');
  return data.basis === 'own' ? str(data.ownBasis) : labelOf(BASIS, str(data.basis));
}

/** Pismo układane blok po bloku; wysokość wynika z długości tekstów. */
function petition(store: Store): Drawing {
  const data = slice(store, 'petition');
  const W = 700;
  let y = 0;
  const block = (
    value: string,
    options: { x?: number; width?: number; size?: number; weight?: number; gap?: number } = {},
  ) => {
    const { x = 0, width = W, size = 14, weight = 400, gap = 14 } = options;
    const top = y;
    y += textHeight(value, width, size, weight) + gap;
    return (
      <Txt
        key={`${top}-${x}`}
        x={x}
        y={top}
        width={width}
        text={value}
        size={size}
        weight={weight}
      />
    );
  };
  const kind = str(data.kind) || 'Wniosek';
  const nodes = [
    block(str(data.place), { x: 420, width: 280 }),
    block(`Samorząd Uczniowski\n${str(data.school)}`, { width: 360, weight: 600 }),
    block(`Do: ${str(data.to)}\n${str(data.school)}`, { x: 380, width: 320, gap: 30 }),
    block(`${kind} w sprawie ${str(data.subject) || '……'}`, { size: 18, weight: 700, gap: 20 }),
    block(`Podstawa: ${basisText(store) || '……'}.`),
    block(str(data.request) || '……', { gap: 22 }),
    block('Uzasadnienie', { weight: 700, gap: 6 }),
    block(str(data.reasons) || '……', { gap: 22 }),
    ...(str(data.deadline) ? [block(`Prosimy o odpowiedź do ${str(data.deadline)}.`)] : []),
  ];
  y += 40;
  nodes.push(
    block(`.........................................\n${str(data.signer)}`, { x: 380, width: 320 }),
  );
  return { width: W, height: y, content: nodes };
}

function cases(store: Store): Drawing {
  const items = rows(slice(store, 'cases').items);
  if (!items.length) return empty();
  const fill: Record<string, string> = {
    done: C.successSoft,
    sent: C.cream,
    doing: C.cool,
    rejected: C.dangerSoft,
  };
  const open = items.filter((r) => r.status !== 'done' && r.status !== 'rejected').length;
  const t = table(
    [260, 110, 170, 130, 230],
    ['Sprawa', 'Zgłoszona', 'Zajmuje się', 'Status', 'Odpowiedź'],
    items.map((r): Cell[] => [
      { text: str(r.name), bold: true },
      str(r.date),
      str(r.owner),
      { text: labelOf(CASE_STATUS, str(r.status)), fill: fill[str(r.status)] },
      str(r.answer),
    ]),
    34,
  );
  return {
    width: t.width,
    height: t.bottom,
    content: (
      <>
        <Txt x={0} y={0} text={`Sprawy otwarte: ${open} z ${items.length}.`} weight={600} />
        {t.nodes}
      </>
    ),
  };
}

function balance(store: Store) {
  const data = slice(store, 'councilBudget');
  let state = num(data.opening);
  let income = 0;
  let expense = 0;
  const lines = rows(data.items).map((r) => {
    const amount = num(r.amount);
    if (r.kind === 'out') expense += amount;
    else income += amount;
    state += r.kind === 'out' ? -amount : amount;
    return { row: r, amount, state };
  });
  return { data, lines, income, expense, closing: state };
}

function councilBudget(store: Store): Drawing {
  const b = balance(store);
  if (!b.lines.length && !num(b.data.opening)) return empty();
  const t = table(
    [120, 260, 110, 110, 160],
    ['Data', 'Opis', 'Kwota', 'Stan po', 'Dowód'],
    [
      [
        '',
        'Stan na początek',
        '',
        { text: pln(num(b.data.opening)), edit: 'councilBudget.opening' },
        '',
      ],
      ...b.lines.map((l): Cell[] => [
        str(l.row.date),
        str(l.row.name),
        {
          text: `${l.row.kind === 'out' ? '−' : '+'}${pln(l.amount)}`,
          color: l.row.kind === 'out' ? C.danger : C.success,
        },
        { text: pln(l.state), color: l.state < 0 ? C.danger : C.ink },
        str(l.row.document) || { text: 'brak', color: C.danger },
      ]),
    ],
    34,
  );
  return {
    width: t.width,
    height: t.bottom + 30,
    content: (
      <>
        <Txt x={0} y={0} text={`Okres: ${str(b.data.year)}`} weight={600} />
        {t.nodes}
        <Txt
          x={0}
          y={t.bottom + 10}
          weight={700}
          text={`Przychody: ${pln(b.income)}. Wydatki: ${pln(b.expense)}. Stan końcowy: ${pln(b.closing)}.`}
        />
      </>
    ),
  };
}

export const councilTools: Tool[] = [
  {
    id: 'su-regulamin',
    name: 'Przegląd regulaminu samorządu',
    category: 'samorzad',
    summary: 'Lista wymogów ustawowych i dobrych praktyk dla regulaminu.',
    howTo:
      'Porównaj regulamin ze statutem i aktualnym brzmieniem art. 85 Prawa oświatowego (isap.sejm.gov.pl). Lista nie zastępuje analizy prawnej.',
    slices: ['regulation'],
    draw: regulation,
    check: (store) => {
      const data = slice(store, 'regulation');
      const failed = RULES.filter((r) => r.law && data[r.key] !== 'yes').length;
      return failed ? [`Wymogi ustawowe niespełnione lub niesprawdzone: ${failed}.`] : [];
    },
  },
  {
    id: 'su-wybory',
    sorted: ['elections.candidates'],
    name: 'Wybory do samorządu',
    category: 'samorzad',
    summary: 'Harmonogram, frekwencja, wyniki i protokół komisji.',
    howTo: 'Zasady głosowania i rozstrzygania remisów wynikają z regulaminu samorządu w szkole.',
    slices: ['elections'],
    draw: elections,
    check: (store) => {
      const r = electionResult(store);
      const out: string[] = [];
      if (r.issued > r.eligible) out.push('Oddanych kart jest więcej niż uprawnionych.');
      if (num(r.data.invalid) > r.issued) out.push('Kart nieważnych jest więcej niż oddanych.');
      if (r.cast > r.valid * Math.max(1, num(r.data.perVoter)))
        out.push('Suma głosów przekracza liczbę możliwą przy tej liczbie ważnych kart.');
      if (r.tie) out.push('Remis o ostatni mandat.');
      return out;
    },
  },
  {
    id: 'su-plan-pracy',
    sorted: ['workplan.items'],
    name: 'Roczny plan pracy samorządu',
    category: 'samorzad',
    summary: 'Działania w miesiącach roku szkolnego, odpowiedzialni i status.',
    howTo: 'Dodaj działania i przypisz je do miesięcy. Lista sortuje się od września do czerwca.',
    slices: ['workplan'],
    draw: workplan,
    csv: (store) => [
      ['Miesiąc', 'Działanie', 'Odpowiada', 'Zgody i zasoby', 'Status'],
      ...planItems(store).map((r) => [
        str(r.month),
        str(r.name),
        str(r.team),
        str(r.needs),
        labelOf(PLAN_STATUS, str(r.status)),
      ]),
    ],
  },
  {
    id: 'su-wniosek',
    name: 'Wniosek lub opinia do dyrekcji',
    category: 'samorzad',
    summary: 'Pismo z podstawą prawną, uzasadnieniem i miejscem na podpis.',
    howTo:
      'Art. 85 nie określa terminu odpowiedzi, więc wpisany termin jest prośbą. Sprawdź podstawę przed wysłaniem.',
    slices: ['petition'],
    plain: true,
    draw: petition,
    check: (store) => {
      const data = slice(store, 'petition');
      return ['subject', 'request', 'reasons'].some((key) => !str(data[key])) || !basisText(store)
        ? ['Uzupełnij temat, treść, uzasadnienie i podstawę.']
        : [];
    },
  },
  {
    id: 'su-sprawy',
    name: 'Rejestr spraw uczniów',
    category: 'samorzad',
    summary: 'Zgłoszenia, osoby odpowiedzialne, status i odpowiedź.',
    howTo: 'Opisuj sprawy bez nazwisk i klas, które pozwalałyby rozpoznać zgłaszającego.',
    slices: ['cases'],
    draw: cases,
    csv: (store) => [
      ['Sprawa', 'Zgłoszona', 'Zajmuje się', 'Status', 'Odpowiedź'],
      ...rows(slice(store, 'cases').items).map((r) => [
        str(r.name),
        str(r.date),
        str(r.owner),
        labelOf(CASE_STATUS, str(r.status)),
        str(r.answer),
      ]),
    ],
  },
  {
    id: 'su-budzet',
    name: 'Budżet samorządu',
    category: 'samorzad',
    summary: 'Przychody, wydatki, dowody i stan środków.',
    howTo:
      'To ewidencja pomocnicza. Samorząd nie ma osobowości prawnej: ustal w szkole, kto formalnie przyjmuje i wydaje pieniądze.',
    slices: ['councilBudget'],
    draw: councilBudget,
    check: (store) => {
      const b = balance(store);
      const out: string[] = [];
      if (b.lines.some((l) => l.state < 0)) out.push('Stan środków spada poniżej zera.');
      const missing = b.lines.filter((l) => !str(l.row.document)).length;
      if (missing) out.push(`Operacje bez dowodu: ${missing}.`);
      return out;
    },
    csv: (store) => [
      ['Data', 'Opis', 'Rodzaj', 'Kwota (zł)', 'Stan po (zł)', 'Dowód'],
      ...balance(store).lines.map((l) => [
        str(l.row.date),
        str(l.row.name),
        l.row.kind === 'out' ? 'wydatek' : 'przychód',
        l.amount,
        Math.round(l.state * 100) / 100,
        str(l.row.document),
      ]),
    ],
  },
];
