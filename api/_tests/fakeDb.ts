// Prosta atrapa klienta Supabase w pamięci: tylko łańcuchy używane przez funkcje rozliczeń.
type Row = Record<string, unknown>;
export type Tables = Record<string, Row[]>;

type Filter = (row: Row) => boolean;

export function fakeDb(tables: Tables) {
  const db = {
    tables,
    from(name: string) {
      const rows = (tables[name] ??= []);
      const filters: Filter[] = [];
      let patch: Row | null = null;
      let limit = Infinity;

      const matching = () => rows.filter((row) => filters.every((f) => f(row))).slice(0, limit);
      const run = () => {
        const hit = matching();
        if (patch) for (const row of hit) Object.assign(row, patch);
        return hit;
      };

      const chain = {
        select: () => chain,
        update(values: Row) {
          patch = values;
          return chain;
        },
        upsert(values: Row | Row[]) {
          for (const value of Array.isArray(values) ? values : [values]) {
            const key = (value.name_key ?? value.id) as unknown;
            const found = rows.find((r) => (r.name_key ?? r.id) === key);
            if (found) Object.assign(found, value);
            else rows.push({ ...value });
          }
          return Promise.resolve({ error: null });
        },
        insert(values: Row) {
          rows.push({ ...values });
          return Promise.resolve({ error: null });
        },
        delete() {
          patch = null;
          const removing = chain;
          return Object.assign(removing, {
            in(column: string, values: unknown[]) {
              for (let i = rows.length - 1; i >= 0; i--)
                if (values.includes(rows[i]?.[column])) rows.splice(i, 1);
              return Promise.resolve({ error: null });
            },
          });
        },
        eq(column: string, value: unknown) {
          filters.push((row) => row[column] === value);
          return chain;
        },
        in(column: string, values: unknown[]) {
          filters.push((row) => values.includes(row[column]));
          return chain;
        },
        is(column: string, value: unknown) {
          filters.push((row) => (row[column] ?? null) === value);
          return chain;
        },
        lte(column: string, value: string) {
          filters.push((row) => String(row[column]) <= value);
          return chain;
        },
        gt(column: string, value: string) {
          filters.push((row) => String(row[column]) > value);
          return chain;
        },
        order: () => chain,
        limit(n: number) {
          limit = n;
          return chain;
        },
        maybeSingle: async () => ({ data: run()[0] ?? null, error: null }),
        then: (resolve: (value: unknown) => unknown) => resolve({ data: run(), error: null }),
      };
      return chain;
    },
    storage: {
      from: () => ({
        createSignedUrl: async (path: string) => ({
          data: { signedUrl: `https://files.test/${path}` },
          error: null,
        }),
        remove: async () => ({ error: null }),
      }),
    },
  };
  return db;
}
