import { cleanSlice, emptySlice } from './schema';
import { SLICES } from './slices';
import type { Store } from './types';

const APP = 'zaplon-narzedzia';
const VERSION = 1;
export const MAX_FILE_BYTES = 1_000_000;
export const MAX_PROJECT_BYTES = 5_000_000;
export const storageKey = (name: string) => `zaplon:narzedzia:v1:${name}`;

/** Dane zapisane lokalnie, a przy ich braku przykład. `own` to zbiory wypełnione przez użytkownika. */
export function loadStore(names: string[]): { store: Store; own: string[] } {
  const store: Store = {};
  const own: string[] = [];
  for (const name of names) {
    const definition = SLICES[name];
    if (!definition) continue;
    let raw: unknown = definition.example;
    try {
      const saved = globalThis.localStorage?.getItem(storageKey(name));
      if (saved) {
        raw = JSON.parse(saved);
        own.push(name);
      }
    } catch {
      // Zablokowana albo uszkodzona pamięć: pracujemy na przykładzie.
    }
    store[name] = cleanSlice(definition, raw);
  }
  return { store, own };
}

/** Zwraca `false`, gdy przeglądarka nie pozwoliła zapisać któregoś zbioru. */
export function saveSlices(store: Store, names: string[]): boolean {
  let saved = true;
  for (const name of names) {
    try {
      globalThis.localStorage?.setItem(storageKey(name), JSON.stringify(store[name]));
    } catch {
      // Brak miejsca lub tryb prywatny: dane zostają w pamięci karty.
      saved = false;
    }
  }
  return saved;
}

export function toJson(toolId: string, store: Store): string {
  return JSON.stringify({ app: APP, version: VERSION, tool: toolId, data: store }, null, 2);
}

/** Zwraca tylko te zbiory z pliku, z których korzysta bieżące narzędzie. Rzuca błąd z opisem po polsku. */
export function fromJson(text: string, names: string[]): Store {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error('Plik nie jest poprawnym dokumentem JSON.');
  }
  const file = parsed as { app?: unknown; version?: unknown; data?: unknown } | null;
  if (!file || file.app !== APP || typeof file.data !== 'object' || file.data === null) {
    throw new Error('To nie jest plik wyeksportowany z Narzędzi Fundacji „Zapłon”.');
  }
  if (file.version !== VERSION) throw new Error('Nieobsługiwana wersja pliku.');

  const data = file.data as Record<string, unknown>;
  const out: Store = {};
  for (const name of names) {
    const definition = SLICES[name];
    if (definition && name !== 'meta' && Object.hasOwn(data, name)) {
      out[name] = cleanSlice(definition, data[name]);
    }
  }
  if (Object.keys(out).length === 0) throw new Error('Plik pochodzi z innego narzędzia.');
  if (Object.hasOwn(data, 'meta') && SLICES.meta) out.meta = cleanSlice(SLICES.meta, data.meta);
  return out;
}

const allSlices = () => Object.keys(SLICES);

/** Zbiory z danymi użytkownika we wszystkich narzędziach. */
export const ownSlices = (): string[] => loadStore(allSlices()).own;

/** Jeden plik ze wszystkimi danymi użytkownika (bez przykładów). */
export function projectToJson(): string {
  const { store, own } = loadStore(allSlices());
  return toJson('project', Object.fromEntries(own.map((name) => [name, store[name] ?? {}])));
}

/** Zastępuje cały projekt: zbiory nieobecne w danych wracają do przykładów. */
export function replaceProject(data: Store): boolean {
  for (const name of allSlices()) {
    try {
      globalThis.localStorage?.removeItem(storageKey(name));
    } catch {
      return false;
    }
  }
  return saveSlices(data, Object.keys(data));
}

export const readProject = (text: string): Store =>
  fromJson(
    text,
    allSlices().filter((name) => name !== 'meta'),
  );

export const emptyProject = (): Store =>
  Object.fromEntries(Object.entries(SLICES).map(([name, def]) => [name, emptySlice(def)]));
