import { C, empty, grid, table, Txt, type Card, type Cell } from '../draw';
import { area, example, list, pairs, select, text } from '../fields';
import { MAX_ROWS } from '../schema';
import type { Drawing, Row, Slice, Store, Tool } from '../types';
import { fmt, newId, num, rows, slice, str } from '../values';

const yesNo = pairs({ '': 'nie sprawdzono', yes: 'tak', no: 'nie', na: 'nie dotyczy' });
const YES_NO_STATE: Record<string, string> = {
  yes: 'tak',
  no: 'NIE',
  na: 'nie dotyczy',
  '': 'nie sprawdzono',
};

const PLATFORM = pairs({ instagram: 'Instagram', facebook: 'Facebook', linkedin: 'LinkedIn' });
const PLATFORM_NAME: Record<string, string> = {
  instagram: 'Instagram',
  facebook: 'Facebook',
  linkedin: 'LinkedIn',
};
const FORMAT = pairs({
  post: 'Post ze zdjęciem lub grafiką',
  carousel: 'Karuzela',
  reel: 'Rolka',
  text: 'Post tekstowy',
});
const FORMAT_NAME: Record<string, string> = {
  post: 'post',
  carousel: 'karuzela',
  reel: 'rolka',
  text: 'tekst',
};
const GOAL = pairs({
  inform: 'Poinformować',
  invite: 'Zaprosić na wydarzenie',
  recruit: 'Zrekrutować wolontariuszy',
  show: 'Pokazać efekt projektu',
});

/**
 * Limity znaków. Instagram: dokumentacja API Meta („Maximum 2200 characters, 30 hashtags, and 20 @ tags”).
 * LinkedIn: pomoc LinkedIn (3000 znaków). Facebook: Meta nie podaje limitu w dokumentacji, wartość
 * 63 206 pochodzi ze źródeł zewnętrznych.
 */
export const LIMITS: Record<
  string,
  { max: number; hashtags?: number; mentions?: number; note: string }
> = {
  instagram: {
    max: 2200,
    hashtags: 30,
    mentions: 20,
    note: 'Podpis: do 2200 znaków, 30 hashtagów i 20 oznaczeń @ (dokumentacja API Meta).',
  },
  linkedin: { max: 3000, note: 'Post: do 3000 znaków (pomoc LinkedIn).' },
  facebook: {
    max: 63206,
    note: 'Limit niepotwierdzony przez Meta; wartość podają źródła zewnętrzne.',
  },
};

/** Orientacyjna liczba znaków widocznych przed „więcej” (źródła zewnętrzne, mogą się zmieniać). */
const FOLD: Record<string, number> = { instagram: 125, linkedin: 140 };

/** Liczy znaki Unicode (nie jednostki UTF-16), hashtagi i oznaczenia @. */
export function textStats(value: string) {
  return {
    chars: [...value].length,
    hashtags: value.match(/(?:^|\s)#[\p{L}\p{N}_]+/gu)?.length ?? 0,
    mentions: value.match(/(?:^|\s)@[\p{L}\p{N}_.]+/gu)?.length ?? 0,
  };
}

const joinParts = (...parts: string[]) =>
  parts
    .map((p) => p.trim())
    .filter(Boolean)
    .join('\n\n');

const isDate = (value: string): boolean => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(value);
};

const HOOK_KIND = pairs({
  visual: 'Wizualny',
  narrative: 'Narracyjny',
  text: 'Tekstowy (napis na ekranie)',
  caption: 'Pierwsza linia opisu',
});
const HOOK_KIND_NAME: Record<string, string> = {
  visual: 'wizualny',
  narrative: 'narracyjny',
  text: 'tekstowy',
  caption: 'opis',
};
const THREE_C = pairs({ '': '—', yes: 'tak', no: 'nie' });

/** Własne schematy do uzupełnienia. Nie kopiuj ich dosłownie: dopasuj do tematu i odbiorców. */
const HOOK_TEMPLATES: readonly (readonly [string, string])[] = [
  ['narrative', 'Największy błąd w (temat) to (błąd).'],
  ['narrative', 'Spędziliśmy tydzień nad (temat). Oto, czego się nauczyliśmy.'],
  ['text', 'Mało kto mówi o (temat) w kontekście (sytuacja).'],
  ['text', '(Liczba) rzeczy, które warto wiedzieć o (temat), zanim zaczniesz (działanie).'],
  ['narrative', 'Myślisz, że (częsta opinia)? Sprawdziliśmy, jak jest naprawdę.'],
  ['narrative', 'Zacznijmy od końca: (wynik). Oto jak do tego doszliśmy.'],
];

const REEL_PART = pairs({
  hook: 'Hook',
  value: 'Treść',
  payoff: 'Payoff',
  cta: 'Wezwanie do działania',
});
const REEL_PART_NAME: Record<string, string> = {
  hook: 'Hook',
  value: 'Treść',
  payoff: 'Payoff',
  cta: 'CTA',
};

const STATUS = pairs({
  idea: 'Pomysł',
  work: 'W pracy',
  review: 'Do akceptacji',
  approved: 'Zatwierdzone',
  done: 'Opublikowane',
});
const STATUS_NAME: Record<string, string> = {
  idea: 'pomysł',
  work: 'w pracy',
  review: 'do akceptacji',
  approved: 'zatwierdzone',
  done: 'opublikowane',
};

/** Lista przed publikacją; `group` to nagłówek w podglądzie. */
const CHECKS = [
  { key: 'goal', group: 'Treść', label: 'Post ma jeden cel i jedną myśl' },
  {
    key: 'hook',
    group: 'Treść',
    label: 'Hook mieści się w pierwszych 3 sekundach rolki albo w pierwszej linii tekstu',
  },
  { key: 'cta', group: 'Treść', label: 'Jedno wezwanie do działania' },
  { key: 'facts', group: 'Treść', label: 'Liczby i fakty mają źródło' },
  {
    key: 'ratio',
    group: 'Format',
    label: 'Proporcje i rozdzielczość pasują do platformy (rolka 9:16, 1080×1920)',
  },
  { key: 'safe', group: 'Format', label: 'Napisy i twarze są poza zasłoniętymi strefami kadru' },
  { key: 'subs', group: 'Format', label: 'Są napisy na ekranie albo tekst alternatywny' },
  { key: 'mark', group: 'Format', label: 'Brak znaku wodnego innej aplikacji' },
  { key: 'length', group: 'Format', label: 'Rolka nie jest dłuższa niż 3 minuty' },
  { key: 'music', group: 'Prawo', label: 'Muzyka jest dozwolona dla konta organizacji' },
  {
    key: 'image',
    group: 'Prawo',
    label: 'Każda rozpoznawalna osoba zgodziła się na publikację wizerunku',
  },
  {
    key: 'minors',
    group: 'Prawo',
    label: 'Osoby niepełnoletnie: jest zgoda rodzica lub opiekuna prawnego',
  },
  { key: 'data', group: 'Prawo', label: 'Brak danych osobowych bez podstawy prawnej (RODO)' },
  {
    key: 'rights',
    group: 'Prawo',
    label: 'Teksty, zdjęcia i nagrania są nasze albo mamy do nich prawa',
  },
  { key: 'funder', group: 'Prawo', label: 'Oznaczono grantodawcę lub partnera, jeśli wymagane' },
  {
    key: 'approved',
    group: 'Zatwierdzenie',
    label: 'Treść zatwierdziła wskazana w organizacji osoba',
  },
];

export const socialSlices: Record<string, Slice> = {
  postbrief: {
    title: 'Brief posta',
    fields: [
      select('platform', 'Platforma', PLATFORM),
      select('format', 'Format', FORMAT),
      select('goal', 'Cel posta', GOAL),
      text('audience', 'Do kogo mówimy', 'Konkretna grupa, np. uczniowie klas 7–8.'),
      text('idea', 'Jedna myśl posta'),
      text('hook', 'Hook: pierwsze zdanie'),
      area('body', 'Treść'),
      text('cta', 'Wezwanie do działania (jedno)'),
      text('tags', 'Hashtagi i oznaczenia (opcjonalnie)'),
    ],
    example: {
      platform: 'instagram',
      format: 'carousel',
      goal: 'recruit',
      audience: 'Uczniowie szkół średnich zainteresowani działaniem w samorządzie (przykład)',
      idea: 'Wolontariusze mogą dołączyć do zespołu bez doświadczenia.',
      hook: 'Nie masz doświadczenia? To nie przeszkoda, żeby dołączyć.',
      body: 'Szukamy osób do pomocy przy wydarzeniach. Pokażemy, jak zacząć, i damy zadania na Twoją miarę.',
      cta: 'Wyślij zgłoszenie przez formularz w profilu.',
      tags: '#wolontariat',
    },
  },
  hookworkshop: {
    title: 'Warsztat hooków',
    fields: [
      text('topic', 'Temat i obietnica rolki lub posta'),
      list(
        'items',
        'Wersje hooka',
        'wersja',
        [
          { type: 'select', key: 'kind', label: 'Rodzaj', options: HOOK_KIND },
          { type: 'textarea', key: 'text', label: 'Treść hooka' },
          {
            type: 'select',
            key: 'clarity',
            label: 'Jasny: wiadomo, o czym to jest',
            options: THREE_C,
          },
          {
            type: 'select',
            key: 'context',
            label: 'Kontekst: wiadomo, dla kogo',
            options: THREE_C,
          },
          {
            type: 'select',
            key: 'curiosity',
            label: 'Ciekawość: chcę zobaczyć dalej',
            options: THREE_C,
          },
        ],
        'Zasada 3C (jasność, kontekst, ciekawość) pochodzi z e-booka „Hooki, które sprzedają”. Pisz co najmniej 5 wersji.',
      ),
    ],
    example: {
      topic: 'Rekrutacja wolontariuszy bez doświadczenia (przykład)',
      items: example('hk', [
        {
          kind: 'narrative',
          text: 'Nie masz doświadczenia? To nie przeszkoda, żeby dołączyć.',
          clarity: 'yes',
          context: 'yes',
          curiosity: 'yes',
        },
        {
          kind: 'text',
          text: '3 rzeczy, które warto wiedzieć, zanim zostaniesz wolontariuszem.',
          clarity: 'yes',
          context: 'no',
          curiosity: 'yes',
        },
      ]),
    },
  },
  reelscript: {
    title: 'Skrypt rolki',
    fields: [
      text('title', 'Temat rolki'),
      list(
        'scenes',
        'Sceny',
        'scena',
        [
          { type: 'select', key: 'part', label: 'Część', options: REEL_PART },
          { type: 'number', key: 'sec', label: 'Czas (s)', min: 1, max: 600, initial: 5 },
          { type: 'textarea', key: 'spoken', label: 'Co mówimy' },
          { type: 'text', key: 'onscreen', label: 'Napis na ekranie' },
          { type: 'text', key: 'visual', label: 'Obraz' },
        ],
        'Kolejność: hook, treść, payoff (spełnienie obietnicy), wezwanie do działania.',
      ),
    ],
    example: {
      title: 'Jak dołączyć do wolontariatu (przykład)',
      scenes: example('sc', [
        {
          part: 'hook',
          sec: 3,
          spoken: 'Nie masz doświadczenia? To nie przeszkoda.',
          onscreen: 'Bez doświadczenia? Dołącz!',
          visual: 'Osoba mówi do kamery, w tle plakat wydarzenia',
        },
        {
          part: 'value',
          sec: 15,
          spoken: 'Pokażemy Ci zadania krok po kroku i przydzielimy je do Twoich możliwości.',
          onscreen: 'Zadania na Twoją miarę',
          visual: 'Ujęcia z poprzedniego wydarzenia',
        },
        {
          part: 'payoff',
          sec: 7,
          spoken: 'Wystarczy jedno zgłoszenie, a my odezwiemy się w kilka dni.',
          onscreen: 'Jedno zgłoszenie',
          visual: 'Ekran z formularzem',
        },
        {
          part: 'cta',
          sec: 5,
          spoken: 'Link do formularza jest w profilu.',
          onscreen: 'Link w profilu',
          visual: 'Osoba wskazuje na profil',
        },
      ]),
    },
  },
  charlimits: {
    title: 'Tekst do sprawdzenia',
    fields: [
      select('platform', 'Platforma docelowa', PLATFORM),
      area('text', 'Tekst', 'Maksymalnie 4000 znaków w tym polu.'),
    ],
    example: {
      platform: 'instagram',
      text: 'Szukamy wolontariuszy na wydarzenie w kwietniu. Zgłoś się przez formularz w profilu. #wolontariat',
    },
  },
  contentcal: {
    title: 'Kalendarz treści',
    fields: [
      list('items', 'Wpisy', 'wpis', [
        { type: 'text', key: 'date', label: 'Data (RRRR-MM-DD)' },
        { type: 'select', key: 'platform', label: 'Platforma', options: PLATFORM },
        { type: 'select', key: 'format', label: 'Format', options: FORMAT },
        { type: 'text', key: 'topic', label: 'Temat' },
        { type: 'text', key: 'owner', label: 'Osoba odpowiedzialna' },
        { type: 'select', key: 'status', label: 'Status', options: STATUS },
      ]),
    ],
    example: {
      items: example('kl', [
        {
          date: '2027-04-06',
          platform: 'instagram',
          format: 'reel',
          topic: 'Zaproszenie na wydarzenie (przykład)',
          owner: 'Osoba A',
          status: 'review',
        },
        {
          date: '2027-04-08',
          platform: 'linkedin',
          format: 'text',
          topic: 'Podsumowanie kwartału (przykład)',
          owner: 'Osoba B',
          status: 'work',
        },
        {
          date: '2027-04-13',
          platform: 'facebook',
          format: 'post',
          topic: 'Relacja z wydarzenia (przykład)',
          owner: 'Osoba A',
          status: 'idea',
        },
      ]),
    },
  },
  pubcheck: {
    title: 'Kontrola przed publikacją',
    fields: [
      text('name', 'Nazwa posta lub rolki'),
      ...CHECKS.map((c) => select(c.key, `[${c.group}] ${c.label}`, yesNo)),
      area('notes', 'Do poprawienia'),
    ],
    example: {
      name: 'Zaproszenie na wydarzenie (przykład)',
      ...Object.fromEntries(CHECKS.map((c) => [c.key, ''])),
      notes: '',
    },
  },
  poststats: {
    title: 'Wyniki postów',
    fields: [
      list(
        'items',
        'Posty i rolki',
        'wynik',
        [
          { type: 'text', key: 'name', label: 'Nazwa' },
          { type: 'select', key: 'platform', label: 'Platforma', options: PLATFORM },
          { type: 'select', key: 'format', label: 'Format', options: FORMAT },
          { type: 'number', key: 'reach', label: 'Zasięg', min: 0 },
          { type: 'number', key: 'watch', label: 'Średni czas oglądania (s)', min: 0 },
          { type: 'number', key: 'likes', label: 'Polubienia', min: 0 },
          { type: 'number', key: 'sends', label: 'Wysłania dalej', min: 0 },
          { type: 'text', key: 'hook', label: 'Użyty hook' },
        ],
        'Dane weź ze statystyk platformy. Porównuj podobne rolki i zmieniaj jedną rzecz naraz.',
      ),
    ],
    example: {
      items: example('ws', [
        {
          name: 'Rolka: zaproszenie (przykład)',
          platform: 'instagram',
          format: 'reel',
          reach: 1200,
          watch: 6,
          likes: 60,
          sends: 18,
          hook: 'Nie masz doświadczenia?',
        },
        {
          name: 'Rolka: relacja (przykład)',
          platform: 'instagram',
          format: 'reel',
          reach: 900,
          watch: 4,
          likes: 30,
          sends: 5,
          hook: 'Zobacz, jak to wyglądało',
        },
      ]),
    },
  },
};

function postBrief(store: Store): Drawing {
  const data = slice(store, 'postbrief');
  const platform = str(data.platform);
  const limit = LIMITS[platform];
  const full = joinParts(str(data.hook), str(data.body), str(data.cta), str(data.tags));
  const stats = textStats(full);
  const ratio = limit ? Math.min(1, stats.chars / limit.max) : 0;
  const lines = [
    `${stats.chars} z ${limit ? fmt(limit.max) : '—'} znaków`,
    ...(platform === 'instagram'
      ? [`Hashtagi: ${stats.hashtags} z 30; oznaczenia @: ${stats.mentions} z 20`]
      : []),
    ...(limit ? [limit.note] : []),
  ];
  const missing = (value: string) => value || 'do uzupełnienia';
  const cards: Card[] = [
    {
      title: `${PLATFORM_NAME[platform] ?? ''}: ${FORMAT_NAME[str(data.format)] ?? ''}`,
      body: [
        `Cel: ${GOAL.find((g) => g.value === str(data.goal))?.label ?? ''}`,
        `Odbiorca: ${missing(str(data.audience))}`,
        `Jedna myśl: ${missing(str(data.idea))}`,
      ],
      fill: C.cool,
      accent: C.brand,
    },
    { title: 'Hook', body: [missing(str(data.hook))], fill: C.cream, accent: C.ember },
    { title: 'Treść', body: [missing(str(data.body))], fill: C.raised, accent: C.brand },
    {
      title: 'Wezwanie do działania',
      body: [missing(str(data.cta))],
      fill: C.successSoft,
      accent: C.success,
    },
    {
      title: 'Długość tekstu',
      body: lines,
      fill: C.warm,
      accent: ratio >= 1 ? C.danger : C.ember,
      bar: ratio,
    },
  ];
  const W = 760;
  const g = grid(cards, 2, W, 14, 0);
  return { width: W, height: g.bottom, content: g.nodes };
}

function hookTable(store: Store): Drawing {
  const data = slice(store, 'hookworkshop');
  const items = rows(data.items);
  if (!items.length) return empty('Brak wersji hooka. Dodaj wersje w formularzu.');
  const score = (r: Row) => [r.clarity, r.context, r.curiosity].filter((v) => v === 'yes').length;
  const t = table(
    [110, 330, 60, 60, 80, 70],
    ['Rodzaj', 'Hook', 'Jasny', 'Kontekst', 'Ciekawość', '3C'],
    items.map((r): Cell[] => {
      const s = score(r);
      const mark = (v: unknown) => (v === 'yes' ? 'tak' : v === 'no' ? 'nie' : '—');
      return [
        HOOK_KIND_NAME[str(r.kind)] ?? '',
        str(r.text) || { text: 'do uzupełnienia', color: C.danger },
        mark(r.clarity),
        mark(r.context),
        mark(r.curiosity),
        { text: `${s} z 3`, bold: true, fill: s === 3 ? C.successSoft : undefined },
      ];
    }),
    str(data.topic) ? 30 : 0,
  );
  return {
    width: t.width,
    height: t.bottom,
    content: (
      <>
        {str(data.topic) && <Txt x={0} y={0} text={str(data.topic)} weight={600} width={t.width} />}
        {t.nodes}
      </>
    ),
  };
}

const sceneSeconds = (store: Store) => rows(slice(store, 'reelscript').scenes);

function reelScript(store: Store): Drawing {
  const data = slice(store, 'reelscript');
  const scenes = sceneSeconds(store);
  if (!scenes.length) return empty('Brak scen. Dodaj sceny w formularzu.');
  const total = scenes.reduce((sum, r) => sum + num(r.sec), 0);
  let at = 0;
  const t = table(
    [60, 70, 210, 190, 230],
    ['Czas', 'Część', 'Co mówimy', 'Napis na ekranie', 'Obraz'],
    scenes.map((r): Cell[] => {
      const from = at;
      at += num(r.sec);
      return [
        `${from}–${at} s`,
        { text: REEL_PART_NAME[str(r.part)] ?? '', bold: true, fill: C.cool },
        str(r.spoken),
        str(r.onscreen),
        str(r.visual),
      ];
    }),
    30,
  );
  return {
    width: t.width,
    height: t.bottom,
    content: (
      <>
        <Txt
          x={0}
          y={0}
          width={t.width}
          weight={600}
          text={`${str(data.title) || 'Rolka'}: łącznie ${total} s`}
        />
        {t.nodes}
      </>
    ),
  };
}

function charLimits(store: Store): Drawing {
  const data = slice(store, 'charlimits');
  const selected = str(data.platform);
  const stats = textStats(str(data.text));
  const cards: Card[] = Object.entries(LIMITS).map(([id, limit]) => {
    const ratio = Math.min(1, stats.chars / limit.max);
    const over = stats.chars > limit.max;
    const fold = FOLD[id];
    return {
      title: `${PLATFORM_NAME[id]}${id === selected ? ' (wybrana)' : ''}`,
      body: [
        `${stats.chars} z ${fmt(limit.max)} znaków${over ? ': za dużo' : ''}`,
        ...(limit.hashtags
          ? [
              `Hashtagi: ${stats.hashtags} z ${limit.hashtags}; oznaczenia @: ${stats.mentions} z ${limit.mentions}`,
            ]
          : []),
        ...(fold ? [`Przed „więcej” widać orientacyjnie ok. ${fold} znaków.`] : []),
        limit.note,
      ],
      fill: id === selected ? C.cream : C.raised,
      accent: over ? C.danger : C.brand,
      bar: ratio,
    };
  });
  const W = 900;
  const g = grid(cards, 3, W, 14, 0);
  return { width: W, height: g.bottom, content: g.nodes };
}

const byDate = (a: Row, b: Row) => {
  const x = str(a.date);
  const y = str(b.date);
  if (x === y) return 0;
  if (!x) return 1;
  if (!y) return -1;
  return x < y ? -1 : 1;
};

function contentCalendar(store: Store): Drawing {
  const items = [...rows(slice(store, 'contentcal').items)].sort(byDate);
  if (!items.length) return empty('Brak wpisów. Dodaj wpisy w formularzu.');
  const t = table(
    [90, 90, 80, 250, 120, 110],
    ['Data', 'Platforma', 'Format', 'Temat', 'Odpowiedzialna osoba', 'Status'],
    items.map((r): Cell[] => {
      const status = str(r.status);
      return [
        str(r.date) || { text: 'brak', color: C.danger },
        PLATFORM_NAME[str(r.platform)] ?? '',
        FORMAT_NAME[str(r.format)] ?? '',
        str(r.topic),
        str(r.owner),
        {
          text: STATUS_NAME[status] ?? '',
          bold: true,
          fill: status === 'approved' || status === 'done' ? C.successSoft : undefined,
        },
      ];
    }),
  );
  return { width: t.width, height: t.bottom, content: t.nodes };
}

function pubCheck(store: Store): Drawing {
  const data = slice(store, 'pubcheck');
  const done = CHECKS.filter((c) => data[c.key] === 'yes' || data[c.key] === 'na').length;
  const t = table(
    [120, 490, 150],
    ['Obszar', 'Sprawdzenie', 'Stan'],
    CHECKS.map((c, i): Cell[] => [
      { text: CHECKS[i - 1]?.group === c.group ? '' : c.group, bold: true, fill: C.cool },
      c.label,
      data[c.key] === 'no'
        ? { text: 'NIE', bold: true, color: C.danger }
        : (YES_NO_STATE[str(data[c.key])] ?? ''),
    ]),
    28,
  );
  const notes = str(data.notes);
  return {
    width: 760,
    height: t.bottom + (notes ? 60 : 0),
    content: (
      <>
        <Txt
          x={0}
          y={0}
          weight={600}
          width={760}
          text={`${str(data.name) || 'Publikacja'}: gotowe ${done} z ${CHECKS.length}.`}
        />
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

const rate = (part: number, whole: number): number | null =>
  whole > 0 ? (part / whole) * 100 : null;
const pct = (value: number | null) =>
  value === null ? '—' : `${fmt(Math.round(value * 10) / 10)}%`;

function postStats(store: Store): Drawing {
  const items = rows(slice(store, 'poststats').items);
  if (!items.length) return empty('Brak wyników. Dodaj posty w formularzu.');
  const t = table(
    [190, 80, 70, 70, 70, 80, 80, 80],
    [
      'Nazwa',
      'Platforma',
      'Zasięg',
      'Czas (s)',
      'Polubienia',
      'Polub./zasięg',
      'Wysłania',
      'Wysł./zasięg',
    ],
    items.map((r): Cell[] => [
      str(r.name),
      PLATFORM_NAME[str(r.platform)] ?? '',
      fmt(num(r.reach)),
      fmt(num(r.watch)),
      fmt(num(r.likes)),
      pct(rate(num(r.likes), num(r.reach))),
      fmt(num(r.sends)),
      pct(rate(num(r.sends), num(r.reach))),
    ]),
  );
  return { width: t.width, height: t.bottom, content: t.nodes };
}

export const socialTools: Tool[] = [
  {
    id: 'brief-posta',
    name: 'Brief posta (Instagram, Facebook, LinkedIn)',
    category: 'komunikacja',
    summary: 'Cel, odbiorca, hook, treść i jedno wezwanie do działania w limicie platformy.',
    howTo:
      'Wypełnij od góry do dołu. Licznik w podglądzie pokazuje długość całego tekstu względem limitu wybranej platformy.',
    slices: ['postbrief'],
    draw: postBrief,
    guide: [
      {
        title: 'Zanim napiszesz',
        items: [
          'Ustal cel posta (informować, zaprosić, zrekrutować, pokazać efekt) i konkretnego odbiorcę.',
          'Jeden post to jedna myśl. Jeśli masz dwa tematy, napisz dwa posty.',
        ],
      },
      {
        title: 'Struktura posta',
        items: [
          'Hook: pierwsze zdanie, które mówi, o czym jest post.',
          'Treść: konkret dla odbiorcy, krótkie zdania.',
          'Jedno wezwanie do działania na końcu (zapis, link w profilu, udostępnienie).',
        ],
      },
      {
        title: 'Instagram',
        items: [
          'Podpis do 2200 znaków, do 30 hashtagów i 20 oznaczeń @ (dokumentacja API Meta).',
          'Karuzela może mieć do 20 zdjęć lub filmów (zapowiedź Instagrama z 2024 r.).',
          'Zdjęcie pionowe: 4:5, 1080×1350 px (zalecenie serwisów branżowych).',
          'Przed „więcej” widać orientacyjnie ok. 125 znaków, więc hook musi być na początku.',
        ],
      },
      {
        title: 'Facebook',
        items: [
          'Meta nie podaje limitu długości posta w dokumentacji. Wartość 63 206 znaków pochodzi ze źródeł zewnętrznych i jest niepotwierdzona.',
          'Ważne zdanie umieść na początku: długie teksty są skracane przyciskiem rozwijania.',
        ],
      },
      {
        title: 'LinkedIn',
        items: [
          'Post do 3000 znaków (pomoc LinkedIn); dłuższe treści publikuje się jako artykuł.',
          'Przed „zobacz więcej” widać orientacyjnie 140–210 znaków.',
        ],
      },
      {
        title: 'Przed publikacją',
        items: ['Przejdź listę w narzędziu „Kontrola przed publikacją”, zwłaszcza część Prawo.'],
      },
    ],
    check: (store) => {
      const data = slice(store, 'postbrief');
      const platform = str(data.platform);
      const limit = LIMITS[platform];
      const out: string[] = [];
      if (!str(data.idea)) out.push('Brak jednej myśli posta.');
      if (!str(data.hook)) out.push('Brak hooka.');
      if (!str(data.cta)) out.push('Brak wezwania do działania.');
      const full = joinParts(str(data.hook), str(data.body), str(data.cta), str(data.tags));
      const stats = textStats(full);
      if (limit && stats.chars > limit.max)
        out.push(
          `Tekst przekracza limit ${PLATFORM_NAME[platform]}: ${stats.chars} z ${limit.max}.`,
        );
      if (platform === 'instagram') {
        if (stats.hashtags > 30) out.push(`Hashtagów jest ${stats.hashtags}, a limit to 30.`);
        if (stats.mentions > 20) out.push(`Oznaczeń @ jest ${stats.mentions}, a limit to 20.`);
      }
      const fold = FOLD[platform];
      const hookLength = [...str(data.hook)].length;
      if (fold && hookLength > fold)
        out.push(
          `Hook ma ${hookLength} znaków; przed „więcej” widać orientacyjnie ok. ${fold}. Skróć go.`,
        );
      return out;
    },
  },
  {
    id: 'warsztat-hookow',
    name: 'Warsztat hooków',
    category: 'komunikacja',
    summary: 'Kilka wersji hooka oceniane zasadą 3C: jasność, kontekst, ciekawość.',
    howTo:
      'Napisz co najmniej 5 wersji i oceń każdą. Przycisk poniżej dodaje własne schematy do uzupełnienia.',
    slices: ['hookworkshop'],
    draw: hookTable,
    guide: [
      {
        title: 'Rodzaje hooków',
        items: [
          'Wizualny: nietypowy kadr, ruch lub rekwizyt w pierwszej sekundzie.',
          'Narracyjny: pierwsze zdanie wypowiedziane do kamery.',
          'Tekstowy: napis na ekranie; działa, gdy widz ogląda bez dźwięku.',
          'Opis: pierwsza linia opisu pod rolką lub postem.',
        ],
      },
      {
        title: 'Jak pracować',
        items: [
          'Napisz co najmniej 5 wersji do jednej rolki.',
          'Zacznij od puenty i cofnij się do początku.',
          'Dopasuj pierwsze sekundy obrazu do obietnicy hooka, bo rozbieżność zniechęca widza.',
          'Testuj jedną zmienną naraz (sam hook) i porównuj podobne rolki.',
        ],
      },
      {
        title: 'Źródła',
        items: [
          'Zasada 3C i podział na rodzaje: e-book „Hooki, które sprzedają” (materiał sprzedażowy; teza o 2–3 sekundach nie ma tam źródła).',
          'Instagram potwierdza tylko, że pierwsze 3 sekundy rolki mają angażować (Instagram Creators FAQ).',
        ],
      },
    ],
    actions: [
      {
        label: 'Dodaj schematy do uzupełnienia',
        run: (store, own) => {
          const data = slice(store, 'hookworkshop');
          const current = own('hookworkshop') ? rows(data.items) : [];
          const added: Row[] = HOOK_TEMPLATES.map(([kind, value]) => ({
            id: newId(),
            kind,
            text: value,
            clarity: '',
            context: '',
            curiosity: '',
          }));
          return {
            ...store,
            hookworkshop: { ...data, items: [...current, ...added].slice(0, MAX_ROWS) },
          };
        },
      },
    ],
    check: (store) => {
      const items = rows(slice(store, 'hookworkshop').items);
      const out: string[] = [];
      if (items.length < 5) out.push(`Wersji hooka: ${items.length}. Napisz co najmniej 5.`);
      const best = items.filter(
        (r) => r.clarity === 'yes' && r.context === 'yes' && r.curiosity === 'yes',
      ).length;
      if (items.length && best === 0) out.push('Żadna wersja nie spełnia wszystkich trzech C.');
      if (items.some((r) => /\(.+\)/.test(str(r.text))))
        out.push('Część wersji ma jeszcze nawiasy do uzupełnienia.');
      return out;
    },
  },
  {
    id: 'skrypt-rolki',
    name: 'Skrypt rolki',
    category: 'komunikacja',
    summary: 'Sceny rolki: hook, treść, payoff i wezwanie do działania z czasem trwania.',
    howTo:
      'Rozpisz rolkę na sceny. Hook powinien zająć pierwsze 3 sekundy, a napis na ekranie dodaj do każdej mówionej sceny.',
    slices: ['reelscript'],
    draw: reelScript,
    guide: [
      {
        title: 'Parametry techniczne',
        items: [
          'Format pionowy 9:16, zalecane 1080×1920 px.',
          'Instagram: wgrywaj w najwyższej możliwej rozdzielczości; rolki do 3 minut mogą być polecane osobom, które Cię nie obserwują (Instagram Creators FAQ).',
          'TikTok: MP4 lub WebM, co najmniej 720×1280 px (pomoc TikTok). Limity długości różnią się między stronami pomocy, więc sprawdź je w aplikacji.',
          'YouTube Shorts: pionowe lub kwadratowe, do 3 minut (pomoc Google).',
          'Tekst i twarze trzymaj w środku kadru: interfejs zasłania ok. 14% góry, 35% dołu i 6% boków (opracowanie oparte na wytycznych Meta).',
        ],
      },
      {
        title: 'Zasady publikacji',
        items: [
          'Nie wgrywaj rolek ze znakiem wodnym innej aplikacji: Instagram wskazuje, że ogranicza to zasięg.',
          'Publikuj treści oryginalne.',
          'Muzyka: biblioteka Instagrama ma ograniczenia licencyjne, a nie każde konto firmowe ma do niej dostęp. Sprawdź to w aplikacji dla konta organizacji.',
        ],
      },
      {
        title: 'Układ rolki',
        items: [
          'Hook obiecuje, treść dostarcza, payoff spełnia obietnicę, a wezwanie do działania mówi, co zrobić dalej.',
          'Standard według slajdów Fundacji „Social Media”: hook, treść, wezwanie do działania.',
        ],
      },
    ],
    csv: (store) => [
      ['Część', 'Czas (s)', 'Co mówimy', 'Napis na ekranie', 'Obraz'],
      ...sceneSeconds(store).map((r) => [
        REEL_PART_NAME[str(r.part)] ?? '',
        num(r.sec),
        str(r.spoken),
        str(r.onscreen),
        str(r.visual),
      ]),
    ],
    check: (store) => {
      const scenes = sceneSeconds(store);
      const out: string[] = [];
      const first = scenes[0];
      if (first && first.part !== 'hook') out.push('Pierwsza scena powinna być hookiem.');
      if (first && first.part === 'hook' && num(first.sec) > 3)
        out.push(`Hook trwa ${num(first.sec)} s. Instagram zaleca, by angażowały pierwsze 3 s.`);
      const total = scenes.reduce((sum, r) => sum + num(r.sec), 0);
      if (total > 180)
        out.push(
          'Rolka jest dłuższa niż 3 minuty: Instagram nie poleca takich rolek nowym odbiorcom.',
        );
      const ctas = scenes.filter((r) => r.part === 'cta').length;
      if (scenes.length && ctas === 0) out.push('Brak wezwania do działania.');
      if (ctas > 1) out.push('Jest więcej niż jedno wezwanie do działania.');
      if (scenes.length && !scenes.some((r) => r.part === 'payoff'))
        out.push('Brak payoffu: rolka nie spełnia obietnicy z hooka.');
      const silent = scenes.filter((r) => str(r.spoken) && !str(r.onscreen)).length;
      if (silent)
        out.push(`Sceny bez napisu na ekranie: ${silent}. Część widzów ogląda bez dźwięku.`);
      return out;
    },
  },
  {
    id: 'licznik-znakow',
    name: 'Licznik znaków dla platform',
    category: 'komunikacja',
    summary: 'Długość tekstu względem limitów Instagrama, Facebooka i LinkedIna.',
    howTo:
      'Wklej tekst i wybierz platformę. Limity pochodzą z dokumentacji platform; Facebook jest oznaczony jako niepotwierdzony.',
    slices: ['charlimits'],
    draw: charLimits,
    guide: [
      {
        title: 'Skąd limity',
        items: [
          'Instagram: 2200 znaków, 30 hashtagów, 20 oznaczeń @ (dokumentacja API Meta).',
          'LinkedIn: 3000 znaków (pomoc LinkedIn).',
          'Facebook: Meta nie podaje limitu w dokumentacji; 63 206 to wartość ze źródeł zewnętrznych.',
          'Liczba znaków widocznych przed „więcej” jest orientacyjna i może się zmieniać.',
        ],
      },
    ],
    check: (store) => {
      const data = slice(store, 'charlimits');
      const platform = str(data.platform);
      const limit = LIMITS[platform];
      const stats = textStats(str(data.text));
      const out: string[] = [];
      if (limit && stats.chars > limit.max)
        out.push(
          `Tekst przekracza limit ${PLATFORM_NAME[platform]}: ${stats.chars} z ${limit.max}.`,
        );
      if (platform === 'instagram') {
        if (stats.hashtags > 30) out.push(`Hashtagów jest ${stats.hashtags}, a limit to 30.`);
        if (stats.mentions > 20) out.push(`Oznaczeń @ jest ${stats.mentions}, a limit to 20.`);
      }
      return out;
    },
  },
  {
    id: 'kalendarz-tresci',
    name: 'Kalendarz treści',
    category: 'komunikacja',
    summary: 'Plan publikacji z platformą, formatem, osobą odpowiedzialną i statusem akceptacji.',
    howTo:
      'Dodaj wpisy z datą w formacie RRRR-MM-DD. Status „Zatwierdzone” ustaw dopiero po akceptacji przez wskazaną w organizacji osobę.',
    slices: ['contentcal'],
    draw: contentCalendar,
    csv: (store) => [
      ['Data', 'Platforma', 'Format', 'Temat', 'Osoba odpowiedzialna', 'Status'],
      ...[...rows(slice(store, 'contentcal').items)]
        .sort(byDate)
        .map((r) => [
          str(r.date),
          PLATFORM_NAME[str(r.platform)] ?? '',
          FORMAT_NAME[str(r.format)] ?? '',
          str(r.topic),
          str(r.owner),
          STATUS_NAME[str(r.status)] ?? '',
        ]),
    ],
    check: (store) => {
      const items = rows(slice(store, 'contentcal').items);
      const out: string[] = [];
      const bad = items.filter((r) => !isDate(str(r.date))).length;
      if (bad) out.push(`Wpisy z nieprawidłową lub pustą datą: ${bad}.`);
      const seen = new Map<string, number>();
      for (const r of items) {
        const key = `${str(r.date)}|${str(r.platform)}`;
        seen.set(key, (seen.get(key) ?? 0) + 1);
      }
      const dup = [...seen.entries()].filter(([key, n]) => n > 1 && !key.startsWith('|')).length;
      if (dup) out.push(`Dni z kilkoma wpisami na tej samej platformie: ${dup}.`);
      const noOwner = items.filter((r) => !str(r.owner)).length;
      if (noOwner) out.push(`Wpisy bez osoby odpowiedzialnej: ${noOwner}.`);
      return out;
    },
  },
  {
    id: 'kontrola-publikacji',
    name: 'Kontrola przed publikacją',
    category: 'komunikacja',
    summary:
      'Treść, format, zgody i zatwierdzenie w jednej liście przed wrzuceniem posta lub rolki.',
    howTo:
      'Przejdź listę dla jednego posta. Brak zgody na wizerunek lub zatwierdzenia treści wstrzymuje publikację.',
    slices: ['pubcheck'],
    draw: pubCheck,
    guide: [
      {
        title: 'Wizerunek i dane',
        items: [
          'Publikacja wizerunku osoby wymaga jej zgody (art. 81 ustawy o prawie autorskim i prawach pokrewnych).',
          'Zgoda na udział w wydarzeniu nie jest zgodą na publikację wizerunku (stanowisko UODO); zgoda powinna wskazywać, gdzie wizerunek zostanie opublikowany.',
          'Osoby niepełnoletnie: potrzebna jest zgoda rodzica lub opiekuna prawnego.',
          'To informacja ogólna, nie porada prawna. Wątpliwości rozstrzygnij z prawnikiem organizacji.',
        ],
      },
    ],
    check: (store) => {
      const data = slice(store, 'pubcheck');
      const no = CHECKS.filter((c) => data[c.key] === 'no').length;
      const open = CHECKS.filter((c) => !['yes', 'na'].includes(str(data[c.key]))).length;
      const out: string[] = [];
      if (no) out.push(`Punkty oznaczone „nie”: ${no}. Nie publikuj, dopóki ich nie poprawisz.`);
      if (open - no > 0) out.push(`Punkty niesprawdzone: ${open - no}.`);
      return out;
    },
  },
  {
    id: 'analiza-postow',
    name: 'Analiza wyników postów i rolek',
    category: 'komunikacja',
    summary: 'Zasięg, czas oglądania, polubienia i wysłania dalej w przeliczeniu na zasięg.',
    howTo:
      'Wpisz dane ze statystyk platformy. Według Adama Mosseriego (styczeń 2025) rolki są oceniane głównie po czasie oglądania, polubieniach i wysłaniach dalej.',
    slices: ['poststats'],
    draw: postStats,
    csv: (store) => [
      ['Nazwa', 'Platforma', 'Format', 'Zasięg', 'Czas (s)', 'Polubienia', 'Wysłania', 'Hook'],
      ...rows(slice(store, 'poststats').items).map((r) => [
        str(r.name),
        PLATFORM_NAME[str(r.platform)] ?? '',
        FORMAT_NAME[str(r.format)] ?? '',
        num(r.reach),
        num(r.watch),
        num(r.likes),
        num(r.sends),
        str(r.hook),
      ]),
    ],
    check: (store) => {
      const items = rows(slice(store, 'poststats').items);
      const out: string[] = [];
      if (items.length < 5) out.push('Mało danych do porównania: dodaj co najmniej 5 postów.');
      const noReach = items.filter((r) => num(r.reach) === 0).length;
      if (noReach) out.push(`Wpisy bez zasięgu (nie da się policzyć wskaźników): ${noReach}.`);
      return out;
    },
  },
];
