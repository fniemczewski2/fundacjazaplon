import type { ReactNode } from 'react';

export type Option = { value: string; label: string };

/** Wiersz listy (zadanie, ryzyko, interesariusz…). `id` służy do powiązań między listami. */
export type Row = { id: string; [key: string]: Value };
export type Cells = Record<string, string>;
export type Value = string | number | string[] | Cells | Row[];
export type SliceData = Record<string, Value>;
export type Store = Record<string, SliceData>;

/** `raw`: tekst używany w obliczeniach (kod, data, nazwa pliku); edycja w okienku, nie w miejscu. */
type Base = { key: string; label: string; hint?: string; raw?: boolean };

/** `extra`: kolumna pokazywana w wierszu dopiero po rozwinięciu „Dodatkowe pola”. */
type ColumnBase = Base & { extra?: boolean };

export type Column = ColumnBase &
  (
    | { type: 'text' | 'textarea' }
    | { type: 'number'; min?: number; max?: number; initial?: number }
    | { type: 'select'; options: Option[] }
    /** Odwołanie do wiersza z listy `slice.field` (jedno: `ref`, wiele: `refs`). */
    | { type: 'ref' | 'refs'; slice: string; field: string; labelKeys: string[] }
    /** Komórki macierzy: jedna na każdy wiersz listy `from` z tego samego zbioru. */
    | { type: 'cells'; from: string; options: Option[] }
    /** Pole bez kontrolki w formularzu (np. położenie węzła na diagramie). */
    | { type: 'hidden' }
  );

export type Field = Base &
  (
    | { type: 'text' | 'textarea' | 'date'; showIf?: (data: SliceData) => boolean }
    | { type: 'number'; min?: number; max?: number; showIf?: (data: SliceData) => boolean }
    | { type: 'select'; options: Option[]; showIf?: (data: SliceData) => boolean }
    | { type: 'rows'; itemLabel: string; columns: Column[]; showIf?: (data: SliceData) => boolean }
  );

/** Zbiór danych. Kilka narzędzi może korzystać z tego samego (CPM i Gantt, WBS i kosztorys). */
export type Slice = { title: string; fields: Field[]; example: SliceData };

export type Drawing = { width: number; height: number; content: ReactNode };

export type Category = 'projekt' | 'analiza' | 'rozwoj' | 'samorzad' | 'komunikacja';

export type Tool = {
  id: string;
  name: string;
  category: Category;
  summary: string;
  /** Krótka instrukcja wyświetlana nad formularzem. */
  howTo: string;
  /** Rozwijana instrukcja krok po kroku: sekcje z listami punktów. */
  guide?: { title: string; items: string[] }[];
  /** Zbiory danych, z których korzysta narzędzie. Pierwszy jest główny. */
  slices: string[];
  draw: (store: Store) => Drawing;
  /** Ostrzeżenia merytoryczne (np. dwie role „A” w wierszu RACI). */
  check?: (store: Store) => string[];
  /**
   * `own` mówi, czy zbiór zawiera dane użytkownika (a nie przykład). Tekst zamiast danych to
   * powód, dla którego akcja nic nie zmieniła.
   */
  actions?: {
    label: string;
    confirm?: string;
    run: (store: Store, own: (slice: string) => boolean) => Store | string;
  }[];
  /** Węzły z atrybutem `data-drag` można przeciągać (zapis do `slice.field[].x/y`). */
  drag?: { slice: string; field: string };
  /** Listy (`zbiór.pole`), w których wiersze są zebrane według wartości tych kolumn. */
  groups?: Record<string, string[]>;
  /** Listy układane automatycznie (np. według daty): ręczna kolejność nie zmienia schematu. */
  sorted?: string[];
  /** Dane do arkusza: pierwszy wiersz to nagłówki. */
  /** Pola `extra` w wierszach rozwinięte od razu. */
  expandExtra?: boolean;
  /** Pismo: eksport bez nagłówka narzędzia i podpisu strony. */
  plain?: boolean;
  csv?: (store: Store) => (string | number)[][];
};
