import { C, empty, grid, table, Txt, type Card, type Cell } from '../draw';
import { area, example, list, opts, pairs, text } from '../fields';
import { plain } from '../marks';
import type { Drawing, Slice, Store, Tool } from '../types';
import { newId, rows, slice, str } from '../values';

const CHARTER = [
  ['problem', 'Uzasadnienie (jaki problem rozwiązujemy)'],
  ['goal', 'Cel projektu'],
  ['scopeIn', 'W zakresie'],
  ['scopeOut', 'Poza zakresem'],
  ['deliverables', 'Produkty i rezultaty'],
  ['success', 'Kryteria sukcesu'],
  ['milestones', 'Kamienie milowe i terminy'],
  ['roles', 'Role i odpowiedzialność'],
  ['budget', 'Budżet i źródła finansowania'],
  ['constraints', 'Ograniczenia'],
  ['assumptions', 'Założenia'],
  ['risks', 'Główne ryzyka'],
] as const;

const CHANNELS = opts(
  'E-mail',
  'Spotkanie',
  'Telefon',
  'Media społecznościowe',
  'Strona WWW',
  'Komunikator',
  'Pismo',
  'Materiały drukowane',
);
const YES_NO = pairs({ no: 'Nie', yes: 'Tak' });

export const planningSlices: Record<string, Slice> = {
  charter: {
    title: 'Karta projektu',
    fields: [
      text('title', 'Tytuł projektu'),
      text('owner', 'Kierownik projektu (rola)'),
      text('period', 'Termin realizacji'),
      ...CHARTER.map(([key, label]) => area(key, label)),
    ],
    example: {
      title: 'Aktywny samorząd',
      owner: 'Koordynacja',
      period: 'marzec–sierpień',
      problem: 'Samorządy uczniowskie nie korzystają ze swoich uprawnień.',
      goal: 'Osiem samorządów przyjmuje plan działań do końca projektu.',
      scopeIn: 'Warsztaty\nPoradnik\nEwaluacja',
      scopeOut: 'Zmiany w statutach szkół\nWsparcie szkół podstawowych',
      deliverables: '8 warsztatów\n1 poradnik',
      success: '6 z 8 samorządów z planem działań',
      milestones: 'Rekrutacja szkół: marzec\nWarsztaty: kwiecień–czerwiec\nRaport: sierpień',
      roles: 'Koordynacja: harmonogram i budżet\nTrenerzy: scenariusze i warsztaty',
      budget: 'Około 20 000 zł: dotacja i wkład własny',
      constraints: 'Terminy egzaminów w maju',
      assumptions: 'Dyrekcje udostępnią sale',
      risks: 'Rezygnacja szkół\nChoroba trenera',
    },
  },
  comms: {
    title: 'Plan komunikacji',
    fields: [
      list('items', 'Działania komunikacyjne', 'działanie', [
        { type: 'text', key: 'audience', label: 'Odbiorca (grupa lub rola)' },
        { type: 'textarea', key: 'message', label: 'Przekaz' },
        { type: 'select', key: 'channel', label: 'Kanał', options: CHANNELS },
        { type: 'text', key: 'when', label: 'Termin lub częstotliwość' },
        { type: 'text', key: 'owner', label: 'Odpowiada (rola)' },
        { type: 'text', key: 'measure', label: 'Po czym poznamy skutek' },
      ]),
    ],
    example: {
      items: example('co', [
        {
          audience: 'Dyrekcje szkół',
          message: 'Warsztaty są bezpłatne i trwają 90 minut.',
          channel: 'E-mail',
          when: 'luty, przypomnienie po tygodniu',
          owner: 'Koordynacja',
          measure: 'Liczba zgłoszeń',
        },
        {
          audience: 'Samorządy uczniowskie',
          message: 'Zaproszenie do współtworzenia programu.',
          channel: 'Media społecznościowe',
          when: 'raz w tygodniu',
          owner: 'Komunikacja',
          measure: 'Liczba odpowiedzi',
        },
      ]),
    },
  },
  evaluation: {
    title: 'Plan ewaluacji',
    fields: [
      list('items', 'Pytania ewaluacyjne', 'pytanie', [
        { type: 'textarea', key: 'question', label: 'Pytanie ewaluacyjne' },
        { type: 'text', key: 'indicator', label: 'Wskaźnik' },
        { type: 'text', key: 'baseline', label: 'Wartość bazowa' },
        { type: 'text', key: 'target', label: 'Wartość docelowa' },
        { type: 'text', key: 'method', label: 'Metoda i źródło danych' },
        { type: 'text', key: 'when', label: 'Termin pomiaru' },
        { type: 'text', key: 'owner', label: 'Odpowiada (rola)' },
      ]),
    ],
    example: {
      items: example('ev', [
        {
          question: 'Czy uczestnicy znają uprawnienia samorządu?',
          indicator: 'Odsetek poprawnych odpowiedzi w teście',
          baseline: 'pomiar przed warsztatem',
          target: 'wzrost o 30 punktów procentowych',
          method: 'Test przed i po warsztacie',
          when: 'każdy warsztat',
          owner: 'Trenerzy',
        },
        {
          question: 'Czy samorządy wdrożyły plan działań?',
          indicator: 'Liczba samorządów z przyjętym planem',
          baseline: '0',
          target: '6',
          method: 'Protokoły samorządów',
          when: 'miesiąc po warsztatach',
          owner: 'Koordynacja',
        },
      ]),
    },
  },
  meeting: {
    title: 'Spotkanie',
    fields: [
      text('title', 'Temat spotkania'),
      { type: 'date', key: 'date', label: 'Data' },
      text('attendees', 'Obecni (role)', 'Wpisuj role zamiast imion i nazwisk.'),
      list('agenda', 'Punkty agendy', 'punkt', [
        { type: 'text', key: 'name', label: 'Punkt' },
        { type: 'number', key: 'minutes', label: 'Czas (min)', min: 0, max: 600, initial: 10 },
        { type: 'textarea', key: 'notes', label: 'Notatki' },
        { type: 'textarea', key: 'decision', label: 'Decyzja' },
      ]),
      list('actions', 'Zadania po spotkaniu', 'zadanie', [
        { type: 'text', key: 'name', label: 'Zadanie' },
        { type: 'text', key: 'owner', label: 'Wykonuje (rola)' },
        { type: 'text', key: 'due', label: 'Termin' },
      ]),
    ],
    example: {
      title: 'Start projektu',
      date: '',
      attendees: 'Koordynacja, trenerzy, komunikacja',
      agenda: example('ag', [
        {
          name: 'Harmonogram',
          minutes: 20,
          notes: 'Maj zajęty przez egzaminy.',
          decision: 'Warsztaty od kwietnia do czerwca z przerwą w maju.',
        },
        {
          name: 'Rekrutacja szkół',
          minutes: 15,
          notes: '',
          decision: 'Lista rezerwowa: 3 szkoły.',
        },
      ]),
      actions: example('ac', [
        { name: 'Wysłać zaproszenia', owner: 'Komunikacja', due: 'do 10 lutego' },
        { name: 'Przygotować scenariusz', owner: 'Trenerzy', due: 'do 1 marca' },
      ]),
    },
  },
  eisenhower: {
    title: 'Zadania',
    fields: [
      list('items', 'Zadania', 'zadanie', [
        { type: 'text', key: 'name', label: 'Zadanie' },
        { type: 'select', key: 'urgent', label: 'Pilne', options: YES_NO },
        { type: 'select', key: 'important', label: 'Ważne', options: YES_NO },
        { type: 'text', key: 'owner', label: 'Wykonuje (rola)' },
      ]),
    ],
    example: {
      items: example('ei', [
        { name: 'Złożyć sprawozdanie', urgent: 'yes', important: 'yes', owner: 'Zarząd' },
        { name: 'Plan rekrutacji wolontariuszy', urgent: 'no', important: 'yes', owner: 'HR' },
        { name: 'Odpowiedzieć na zapytanie o ulotki', urgent: 'yes', important: 'no', owner: '' },
        { name: 'Zmiana koloru nagłówków', urgent: 'no', important: 'no', owner: '' },
      ]),
    },
  },
};

function charter(store: Store): Drawing {
  const data = slice(store, 'charter');
  const head = [str(data.title), str(data.owner), str(data.period)];
  if (!head.some(Boolean) && !CHARTER.some(([key]) => str(data[key]))) return empty();
  const row = (label: string, value: string): Cell[] => [
    { text: label, bold: true, fill: C.cool },
    value || { text: 'do uzupełnienia', color: C.danger },
  ];
  const t = table(
    [240, 560],
    ['Element', str(data.title) || 'Projekt'],
    [
      row('Kierownik projektu', str(data.owner)),
      row('Termin realizacji', str(data.period)),
      ...CHARTER.map(([key, label]) => row(label, str(data[key]))),
    ],
  );
  return { width: t.width, height: t.bottom, content: t.nodes };
}

function comms(store: Store): Drawing {
  const items = rows(slice(store, 'comms').items);
  if (!items.length) return empty();
  const t = table(
    [160, 240, 130, 140, 110, 150],
    ['Odbiorca', 'Przekaz', 'Kanał', 'Termin', 'Odpowiada', 'Miara skutku'],
    items.map((r): Cell[] => [
      { text: str(r.audience), bold: true, fill: C.cool },
      str(r.message),
      str(r.channel),
      str(r.when),
      str(r.owner),
      str(r.measure),
    ]),
  );
  return { width: t.width, height: t.bottom, content: t.nodes };
}

/** Dodaje do planu interesariuszy, których jeszcze w nim nie ma. */
function fromStakeholders(store: Store, own: (name: string) => boolean): Store | string {
  if (!own('stakeholders')) return 'Najpierw uzupełnij własne dane w mapie interesariuszy.';
  const current = own('comms') ? rows(slice(store, 'comms').items) : [];
  const known = new Set(current.map((r) => str(r.audience)));
  const added = rows(slice(store, 'stakeholders').items)
    .filter((r) => str(r.name) && !known.has(str(r.name)))
    .map((r) => ({
      id: newId(),
      audience: str(r.name),
      message: str(r.strategy),
      channel: CHANNELS[0]?.value ?? '',
      when: '',
      owner: '',
      measure: '',
    }));
  if (!added.length) return 'Wszyscy interesariusze są już w planie.';
  return { ...store, comms: { items: [...current, ...added] } };
}

function evaluation(store: Store): Drawing {
  const items = rows(slice(store, 'evaluation').items);
  if (!items.length) return empty();
  const t = table(
    [220, 180, 110, 110, 170, 110, 100],
    ['Pytanie', 'Wskaźnik', 'Baza', 'Cel', 'Metoda i źródło', 'Termin', 'Odpowiada'],
    items.map((r): Cell[] => [
      { text: str(r.question), bold: true, fill: C.cool },
      str(r.indicator),
      str(r.baseline),
      str(r.target),
      str(r.method),
      str(r.when),
      str(r.owner),
    ]),
  );
  return { width: t.width, height: t.bottom, content: t.nodes };
}

function meeting(store: Store): Drawing {
  const data = slice(store, 'meeting');
  const agenda = rows(data.agenda);
  const actions = rows(data.actions);
  if (!agenda.length && !actions.length) return empty();
  const minutes = agenda.reduce((s, r) => s + (typeof r.minutes === 'number' ? r.minutes : 0), 0);
  const date = str(data.date).split('-').reverse().join('.');
  const info = [
    str(data.title),
    date,
    str(data.attendees) && `Obecni: ${str(data.attendees)}`,
    `Czas z agendy: ${minutes} min`,
  ]
    .filter(Boolean)
    .join('. ');
  const points = table(
    [40, 180, 60, 270, 250],
    ['Nr', 'Punkt', 'Min', 'Notatki', 'Decyzja'],
    agenda.map((r, i): Cell[] => [
      `${i + 1}`,
      { text: str(r.name), bold: true },
      `${r.minutes}`,
      str(r.notes),
      str(r.decision),
    ]),
    48,
  );
  const tasks = table(
    [440, 200, 160],
    ['Zadanie po spotkaniu', 'Wykonuje', 'Termin'],
    actions.map((r): Cell[] => [str(r.name), str(r.owner), str(r.due)]),
    points.bottom + 16,
  );
  return {
    width: 800,
    height: actions.length ? tasks.bottom : points.bottom,
    content: (
      <>
        <Txt x={0} y={0} width={800} text={info} weight={600} />
        {points.nodes}
        {actions.length > 0 && tasks.nodes}
      </>
    ),
  };
}

function toKanban(store: Store, own: (name: string) => boolean): Store | string {
  if (!own('meeting')) return 'Najpierw wpisz własne zadania po spotkaniu.';
  const board = slice(store, 'kanban');
  const cards = own('kanban') ? rows(board.cards) : [];
  const known = new Set(cards.map((r) => str(r.name)));
  const added = rows(slice(store, 'meeting').actions)
    .filter((r) => str(r.name) && !known.has(str(r.name)))
    .map((r) => ({
      id: newId(),
      name: str(r.name),
      column: 'todo',
      owner: str(r.owner),
      due: str(r.due),
    }));
  if (!added.length) return 'Nie ma nowych zadań do dodania.';
  return { ...store, kanban: { ...board, cards: [...cards, ...added] } };
}

function eisenhower(store: Store): Drawing {
  const items = rows(slice(store, 'eisenhower').items);
  const quad = (urgent: string, important: string, title: string, fill: string): Card => ({
    title,
    fill,
    accent: C.brand,
    group: `eisenhower.items?urgent=${urgent}&important=${important}`,
    body: items
      .filter((r) => r.urgent === urgent && r.important === important)
      .map((r) => `• ${str(r.name)}${plain(str(r.owner)) ? ` (${str(r.owner)})` : ''}`),
  });
  const g = grid(
    [
      quad('yes', 'yes', 'Ważne i pilne: zrób teraz', C.dangerSoft),
      quad('no', 'yes', 'Ważne, niepilne: zaplanuj', C.cool),
      quad('yes', 'no', 'Pilne, mniej ważne: deleguj', C.warm),
      quad('no', 'no', 'Niepilne i mniej ważne: odpuść', C.surface),
    ],
    2,
    800,
  );
  return {
    width: 800,
    height: g.bottom,
    content: g.nodes,
  };
}

const overtime = (store: Store) =>
  rows(slice(store, 'meeting').agenda).reduce(
    (s, r) => s + (typeof r.minutes === 'number' ? r.minutes : 0),
    0,
  );

export const planningTools: Tool[] = [
  {
    id: 'karta-projektu',
    name: 'Karta projektu',
    category: 'projekt',
    summary: 'Cel, zakres, role, terminy i ograniczenia na jednej stronie.',
    howTo: 'Uzupełnij przed startem prac. Puste pola są oznaczone w podglądzie.',
    slices: ['charter'],
    draw: charter,
  },
  {
    id: 'plan-komunikacji',
    name: 'Plan komunikacji',
    category: 'projekt',
    summary: 'Odbiorca, przekaz, kanał, termin i odpowiedzialna rola.',
    howTo: 'Odbiorców możesz pobrać z mapy interesariuszy i uzupełnić o kanał oraz termin.',
    slices: ['comms', 'stakeholders'],
    draw: comms,
    actions: [{ label: 'Pobierz z mapy interesariuszy', run: fromStakeholders }],
  },
  {
    id: 'plan-ewaluacji',
    name: 'Plan ewaluacji',
    category: 'projekt',
    summary: 'Pytania ewaluacyjne, wskaźniki, źródła i terminy pomiaru.',
    howTo: 'Zapisz wartość bazową przed rozpoczęciem działań, inaczej nie zmierzysz zmiany.',
    slices: ['evaluation'],
    draw: evaluation,
    check: (store) => {
      const items = rows(slice(store, 'evaluation').items);
      const missing = items.filter((r) => !str(r.indicator) || !str(r.baseline) || !str(r.method));
      return missing.length
        ? [`Pytania bez wskaźnika, wartości bazowej lub metody: ${missing.length}.`]
        : [];
    },
  },
  {
    id: 'notatka-ze-spotkania',
    name: 'Agenda i notatka ze spotkania',
    category: 'rozwoj',
    summary: 'Punkty spotkania, decyzje, zadania i terminy.',
    howTo:
      'Przed spotkaniem wpisz agendę z czasem, w trakcie decyzje i zadania. To notatka robocza, nie protokół uchwał.',
    slices: ['meeting', 'kanban'],
    draw: meeting,
    check: (store) =>
      overtime(store) > 90
        ? [`Agenda trwa ${overtime(store)} min. Rozważ przerwę lub podział spotkania.`]
        : [],
    actions: [{ label: 'Dodaj zadania do tablicy Kanban', run: toKanban }],
  },
  {
    id: 'eisenhower',
    groups: { 'eisenhower.items': ['urgent', 'important'] },
    name: 'Macierz Eisenhowera',
    category: 'rozwoj',
    summary: 'Podział zadań według pilności i ważności.',
    howTo: 'Oceń każde zadanie w dwóch kryteriach. Zadania trafiają do czterech pól.',
    slices: ['eisenhower'],
    draw: eisenhower,
    check: (store) => {
      const now = rows(slice(store, 'eisenhower').items).filter(
        (r) => r.urgent === 'yes' && r.important === 'yes',
      ).length;
      return now > 7 ? [`W polu „zrób teraz” jest ${now} zadań. Sprawdź priorytety.`] : [];
    },
  },
];
