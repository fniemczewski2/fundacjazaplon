import { useCallback, useRef, useState } from 'react';
import { emptySlice, cleanSlice } from '../schema';
import { SLICES } from '../slices';
import { loadStore, saveSlices, storageKey } from '../storage';
import type { SliceData, Store } from '../types';

type Snapshot = { store: Store; own: string[] };
type History = Snapshot & { past: Snapshot[]; future: Snapshot[] };

const MAX_HISTORY = 100;
/** Kolejne zmiany tego samego pola w tym czasie (ms) to jeden krok cofania. */
const MERGE_MS = 900;

function forget(names: string[]) {
  for (const name of names) {
    try {
      globalThis.localStorage?.removeItem(storageKey(name));
    } catch {
      // Pamięć niedostępna: wystarczy stan w karcie.
    }
  }
}

/** Zapisuje w przeglądarce stan po cofnięciu: dane użytkownika zostają, reszta wraca do przykładu. */
function persist({ store, own }: Snapshot) {
  forget(Object.keys(store).filter((name) => !own.includes(name)));
  saveSlices(store, own);
}

/** Dane narzędzia: tylko w pamięci karty i w `localStorage` tej przeglądarki. Nic nie trafia na serwer. */
export function useToolStore(names: string[]) {
  const [state, setState] = useState<History>(() => ({
    ...loadStore(names),
    past: [],
    future: [],
  }));
  const last = useRef({ tag: '', at: 0 });

  /** `tag` łączy serię zmian jednego pola (pisanie, przeciąganie) w jeden krok cofania. */
  const commit = useCallback((change: (prev: Snapshot) => Snapshot, tag = '') => {
    const now = Date.now();
    const merge = tag !== '' && last.current.tag === tag && now - last.current.at < MERGE_MS;
    last.current = { tag, at: now };
    setState((prev) => ({
      ...change(prev),
      past:
        merge && prev.past.length
          ? prev.past
          : [...prev.past, { store: prev.store, own: prev.own }].slice(-MAX_HISTORY),
      future: [],
    }));
  }, []);

  const replace = useCallback(
    (changes: Store, tag?: string) => {
      saveSlices(changes, Object.keys(changes));
      commit(
        (prev) => ({
          store: { ...prev.store, ...changes },
          own: [...new Set([...prev.own, ...Object.keys(changes)])],
        }),
        tag,
      );
    },
    [commit],
  );

  const update = useCallback(
    (name: string, data: SliceData, tag?: string) => replace({ [name]: data }, tag),
    [replace],
  );

  const clear = (targets: string[]) =>
    replace(
      Object.fromEntries(targets.flatMap((n) => (SLICES[n] ? [[n, emptySlice(SLICES[n])]] : []))),
    );

  const restoreExample = (targets: string[]) => {
    forget(targets);
    commit((prev) => ({
      store: {
        ...prev.store,
        ...Object.fromEntries(
          targets.flatMap((n) =>
            SLICES[n] ? [[n, cleanSlice(SLICES[n], SLICES[n].example)]] : [],
          ),
        ),
      },
      own: prev.own.filter((n) => !targets.includes(n)),
    }));
  };

  const step = (from: 'past' | 'future') => {
    const target = state[from].at(from === 'past' ? -1 : 0);
    if (!target) return;
    last.current = { tag: '', at: 0 };
    persist(target);
    const current = { store: state.store, own: state.own };
    setState({
      ...target,
      past: from === 'past' ? state.past.slice(0, -1) : [...state.past, current],
      future: from === 'past' ? [current, ...state.future] : state.future.slice(1),
    });
  };

  return {
    store: state.store,
    own: state.own,
    update,
    replace,
    clear,
    restoreExample,
    undo: () => step('past'),
    redo: () => step('future'),
    canUndo: state.past.length > 0,
    canRedo: state.future.length > 0,
  };
}
