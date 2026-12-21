import { useCallback, useState } from 'react';
import { emptySlice, cleanSlice } from '../schema';
import { SLICES } from '../slices';
import { loadStore, saveSlices, storageKey } from '../storage';
import type { SliceData, Store } from '../types';

/** Dane narzędzia: tylko w pamięci karty i w `localStorage` tej przeglądarki. Nic nie trafia na serwer. */
export function useToolStore(names: string[]) {
  const [state, setState] = useState(() => loadStore(names));

  const replace = useCallback((changes: Store) => {
    saveSlices(changes, Object.keys(changes));
    setState((prev) => ({
      store: { ...prev.store, ...changes },
      own: [...new Set([...prev.own, ...Object.keys(changes)])],
    }));
  }, []);

  const update = useCallback(
    (name: string, data: SliceData) => replace({ [name]: data }),
    [replace],
  );

  const clear = (targets: string[]) =>
    replace(
      Object.fromEntries(targets.flatMap((n) => (SLICES[n] ? [[n, emptySlice(SLICES[n])]] : []))),
    );

  const restoreExample = (targets: string[]) => {
    for (const name of targets) {
      try {
        globalThis.localStorage?.removeItem(storageKey(name));
      } catch {
        // Pamięć niedostępna: wystarczy stan w karcie.
      }
    }
    setState((prev) => ({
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

  return { ...state, update, replace, clear, restoreExample };
}
