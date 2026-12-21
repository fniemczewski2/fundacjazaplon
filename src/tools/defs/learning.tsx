import { Arrow, C, CardBox, cardHeight, grid, Txt, type Card } from '../draw';
import { area, text } from '../fields';
import type { Drawing, Slice, Store, Tool } from '../types';
import { lines, slice, str } from '../values';

/** Klucz, nazwa, pytanie pomocnicze, kolor. */
type Part = readonly [string, string, string, string];

const HATS: Part[] = [
  ['white', 'Biały: fakty', 'Co wiemy? Czego brakuje?', '#ffffff'],
  ['red', 'Czerwony: emocje', 'Co czujemy? Co podpowiada intuicja?', C.dangerSoft],
  ['black', 'Czarny: ryzyka', 'Co może się nie udać?', '#dfe3e8'],
  ['yellow', 'Żółty: korzyści', 'Co zyskamy?', C.cream],
  ['green', 'Zielony: pomysły', 'Jak można inaczej?', C.successSoft],
  ['blue', 'Niebieski: proces', 'Co ustalamy i jaki jest następny krok?', C.cool],
];
const GROW: Part[] = [
  ['goal', 'G: cel (Goal)', 'Co chcesz osiągnąć i po czym to poznasz?', C.cool],
  ['reality', 'R: rzeczywistość (Reality)', 'Jak jest teraz? Czego już próbowano?', C.warm],
  ['options', 'O: opcje (Options)', 'Co można zrobić?', C.successSoft],
  ['will', 'W: wola (Will)', 'Co zrobisz, do kiedy, z czyją pomocą?', C.cream],
];
const KOLB: Part[] = [
  ['experience', '1. Konkretne doświadczenie', 'Co się wydarzyło?', C.cool],
  ['reflection', '2. Refleksyjna obserwacja', 'Co zauważasz?', C.warm],
  ['concept', '3. Abstrakcyjna konceptualizacja', 'Jaka zasada z tego wynika?', C.successSoft],
  ['experiment', '4. Aktywne eksperymentowanie', 'Co sprawdzisz następnym razem?', C.cream],
];
const PDCA: Part[] = [
  ['plan', 'Plan: zaplanuj', 'Cel, hipoteza, działania, miara.', C.cool],
  ['do', 'Do: wykonaj', 'Próba na małą skalę.', C.successSoft],
  ['check', 'Check: sprawdź', 'Wynik względem miary.', C.warm],
  ['act', 'Act: popraw', 'Standaryzacja albo korekta.', C.cream],
];

const partsSlice = (title: string, parts: Part[], values: string[]): Slice => ({
  title,
  fields: [text('subject', 'Temat'), ...parts.map(([key, label, hint]) => area(key, label, hint))],
  example: {
    subject: values[0] ?? '',
    ...Object.fromEntries(parts.map(([key], i) => [key, values[i + 1] ?? ''])),
  },
});

export const learningSlices: Record<string, Slice> = {
  hats: partsSlice('Sześć kapeluszy', HATS, [
    'Czy organizować warsztaty online?',
    'Dwie szkoły prosiły o formę zdalną.',
    'Obawa o zaangażowanie uczestników.',
    'Problemy techniczne, niska aktywność.',
    'Niższe koszty dojazdu, większy zasięg.',
    'Model hybrydowy, praca w małych grupach.',
    'Jeden warsztat pilotażowy i ankieta.',
  ]),
  grow: partsSlice('Model GROW', GROW, [
    'Prowadzenie warsztatów',
    'Poprowadzić samodzielnie warsztat do końca kwartału.',
    'Dotąd tylko współprowadzenie.',
    'Superwizja, próba na zespole, nagranie.',
    'Próbny warsztat w przyszłym miesiącu.',
  ]),
  kolb: partsSlice('Cykl Kolba', KOLB, [
    'Pierwszy warsztat',
    'Dyskusja przeciągnęła się o 20 minut.',
    'Zabrakło ustalonego limitu na wypowiedź.',
    'Ramy czasowe trzeba ustalać z grupą na początku.',
    'Kontrakt z grupą i widoczny licznik czasu.',
  ]),
  pdca: partsSlice('Cykl PDCA', PDCA, [
    'Rekrutacja wolontariuszy',
    'Skrócić formularz do 4 pól; miara: liczba zgłoszeń.',
    'Nowy formularz przez 4 tygodnie.',
    'Porównanie z poprzednimi 4 tygodniami.',
    'Zostawić nową wersję, jeśli zgłoszeń jest więcej.',
  ]),
};

const cardsFor = (store: Store, name: string, parts: Part[]): Card[] => {
  const data = slice(store, name);
  return parts.map(([key, label, , fill]) => ({
    title: label,
    body: lines(data[key]),
    fill,
    accent: C.brand,
  }));
};

function subjectLine(store: Store, name: string, width: number) {
  const subject = str(slice(store, name).subject);
  return subject ? (
    <Txt x={width / 2} y={0} text={subject} anchor="middle" size={16} weight={600} head />
  ) : null;
}

function cardGrid(
  store: Store,
  name: string,
  parts: Part[],
  columns: number,
  width: number,
): Drawing {
  const g = grid(cardsFor(store, name, parts), columns, width, 14, 34);
  return {
    width,
    height: g.bottom,
    content: (
      <>
        {subjectLine(store, name, width)}
        {g.nodes}
      </>
    ),
  };
}

/** Cztery etapy w pętli zgodnie z ruchem wskazówek zegara. */
function cycle(store: Store, name: string, parts: Part[]): Drawing {
  const cards = cardsFor(store, name, parts);
  const W = 320;
  const GAP = 80;
  const h = Math.max(120, ...cards.map((c) => cardHeight(c, W)));
  const TOP = 34;
  const right = W + GAP;
  const low = TOP + h + GAP;
  const at = [
    [0, TOP],
    [right, TOP],
    [right, low],
    [0, low],
  ];
  return {
    width: 2 * W + GAP,
    height: low + h,
    content: (
      <>
        {subjectLine(store, name, 2 * W + GAP)}
        {cards.map((card, i) => (
          <CardBox
            key={card.title}
            x={at[i]?.[0] ?? 0}
            y={at[i]?.[1] ?? 0}
            w={W}
            h={h}
            card={card}
          />
        ))}
        <Arrow
          d={`M${W + 6},${TOP + h / 2} H${right - 12}`}
          tip={[right - 4, TOP + h / 2]}
          width={3}
        />
        <Arrow
          d={`M${right + W / 2},${TOP + h + 6} V${low - 12}`}
          tip={[right + W / 2, low - 4]}
          angle={90}
          width={3}
        />
        <Arrow
          d={`M${right - 6},${low + h / 2} H${W + 12}`}
          tip={[W + 4, low + h / 2]}
          angle={180}
          width={3}
        />
        <Arrow
          d={`M${W / 2},${low - 6} V${TOP + h + 12}`}
          tip={[W / 2, TOP + h + 4]}
          angle={-90}
          width={3}
        />
      </>
    ),
  };
}

export const learningTools: Tool[] = [
  {
    id: 'szesc-kapeluszy',
    name: 'Metoda sześciu kapeluszy',
    category: 'rozwoj',
    summary: 'Temat oglądany kolejno z sześciu perspektyw.',
    howTo: 'Cała grupa zakłada ten sam kapelusz w tym samym czasie. Niebieski otwiera i zamyka.',
    slices: ['hats'],
    draw: (store) => cardGrid(store, 'hats', HATS, 3, 900),
  },
  {
    id: 'model-grow',
    name: 'Model GROW',
    category: 'rozwoj',
    summary: 'Struktura rozmowy rozwojowej: cel, stan, opcje, decyzja.',
    howTo:
      'Idź kolejno: Goal, Reality, Options, Will. Nie zapisuj wrażliwych informacji o innych osobach.',
    slices: ['grow'],
    draw: (store) => cardGrid(store, 'grow', GROW, 2, 760),
  },
  {
    id: 'cykl-kolba',
    name: 'Cykl Kolba',
    category: 'rozwoj',
    summary: 'Uczenie się przez doświadczenie w czterech etapach.',
    howTo: 'Zacznij od konkretnego zdarzenia i przejdź cały cykl.',
    slices: ['kolb'],
    draw: (store) => cycle(store, 'kolb', KOLB),
  },
  {
    id: 'cykl-pdca',
    name: 'Cykl PDCA',
    category: 'rozwoj',
    summary: 'Ciągłe doskonalenie: zaplanuj, wykonaj, sprawdź, popraw.',
    howTo: 'Ustal miarę przed wykonaniem, inaczej nie da się sprawdzić wyniku.',
    slices: ['pdca'],
    draw: (store) => cycle(store, 'pdca', PDCA),
  },
];
