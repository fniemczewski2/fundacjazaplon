/**
 * Znaczniki pochodzenia tekstu. W trybie edycji każdy tekst użytkownika dostaje na początku
 * niewidoczny znacznik (znaki z prywatnego obszaru Unicode) wskazujący pole danych. Funkcje
 * rysujące składają teksty jak zwykle, a `Txt` odczytuje znacznik i usuwa go przed wyświetleniem.
 * Eksport korzysta z danych bez znaczników.
 *
 * Ścieżka: `zbiór.pole` albo `zbiór.pole.wiersz.kolumna`.
 */
const OPEN = '\uE000';
const FILLED = '\uE001';
const BLANK = '\uE002';
const DIGIT = 0xe010;
const ANY = /[\uE000-\uE002\uE010-\uE019]/g;
const MARK = /\uE000([\uE010-\uE019]+)([\uE001\uE002])/g;

type Entry = { path: string; label: string };
const entries: Entry[] = [];
const indexOf = new Map<string, number>();

export const plain = (text: string): string => text.replace(ANY, '');

function marker(path: string, label: string, end: string): string {
  let index = indexOf.get(path);
  if (index === undefined) {
    index = entries.push({ path, label }) - 1;
    indexOf.set(path, index);
  }
  const digits = [...String(index)].map((d) => String.fromCharCode(DIGIT + Number(d))).join('');
  return `${OPEN}${digits}${end}`;
}

/** Każda linia dostaje własny znacznik, bo część narzędzi dzieli tekst na punkty. */
export function mark(value: string, path: string, label: string): string {
  const text = plain(value);
  if (!text.trim()) return marker(path, label, BLANK);
  const prefix = marker(path, label, FILLED);
  return text
    .split('\n')
    .map((line) => (line.trim() ? prefix + line : line))
    .join('\n');
}

const entryOf = (digits: string) =>
  entries[Number([...digits].map((d) => d.charCodeAt(0) - DIGIT).join(''))];

/** Ścieżki pól zapisanych w tekście, bez powtórzeń. */
export function pathsIn(text: string): string[] {
  const out = new Set<string>();
  for (const [, digits = ''] of text.matchAll(MARK)) {
    const entry = entryOf(digits);
    if (entry) out.add(entry.path);
  }
  return [...out];
}

/** Same znaczniki z tekstu, bez treści. */
export const marksIn = (text: string): string => (text.match(MARK) ?? []).join('');

/** Etykieta pustego pola do pokazania w miejscu brakującej treści. */
export function blankLabel(text: string): string | undefined {
  for (const [, digits = '', end] of text.matchAll(MARK)) {
    if (end === BLANK) return entryOf(digits)?.label;
  }
  return undefined;
}

/** Wstawia nazwę pustego pola w środek zdania, np. „Wniosek w sprawie [W sprawie]”. */
export const fillBlanks = (text: string): string =>
  text.replace(MARK, (found, digits: string, end: string) => {
    const label = end === BLANK ? entryOf(digits)?.label : undefined;
    if (!label) return found;
    return `${found}[${label.length > 28 ? `${label.slice(0, 27).trimEnd()}…` : label}]`;
  });

/** Skraca widoczną treść i zachowuje znaczniki. */
export const cut = (text: string, length: number): string =>
  marksIn(text) + plain(text).slice(0, length);

/** `zbiór.pole.wiersz` dla ścieżki kolumny; `undefined` dla pola spoza listy. */
export function rowPath(path: string): string | undefined {
  const parts = path.split('.');
  return parts.length > 2 ? parts.slice(0, 3).join('.') : undefined;
}

/** Pierwszy wiersz danych, którego dotyczą teksty. */
export const firstRow = (texts: string[]): string | undefined =>
  texts.flatMap(pathsIn).map(rowPath).find(Boolean);
