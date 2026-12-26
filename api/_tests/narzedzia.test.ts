import type { ServerResponse } from 'node:http';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ApiRequest } from '../_lib/http.js';

const auth = vi.hoisted(() => ({ identifyUser: vi.fn(), authenticateStaff: vi.fn() }));
vi.mock('../_lib/auth.js', () => auth);

import handler from '../staff.js';

type Rows = Record<string, unknown[]>;

/** Minimalny atrapa klienta bazy: tylko łańcuchy używane przez funkcję. */
function fakeDb(tables: Rows) {
  const calls: { table: string; op: string; arg?: unknown }[] = [];
  const db = {
    from(table: string) {
      const rows = () => tables[table] ?? [];
      const result = (data: unknown) => ({ data, error: null });
      const chain = {
        select: () => ({
          eq: () => ({ maybeSingle: async () => result(rows()[0] ?? null) }),
          order: async () => result(rows()),
          then: (resolve: (v: unknown) => void) => resolve(result(rows())),
        }),
        upsert: async (arg: unknown) => {
          calls.push({ table, op: 'upsert', arg });
          return { error: null };
        },
        insert: async (arg: unknown) => {
          calls.push({ table, op: 'insert', arg });
          return { error: null };
        },
        delete: () => ({
          in: async (_col: string, arg: unknown) => {
            calls.push({ table, op: 'delete', arg });
            return { error: null };
          },
        }),
      };
      return chain;
    },
  };
  return { db, calls };
}

function request(body: unknown, method = 'POST') {
  return { method, body } as unknown as ApiRequest;
}

function response() {
  const out = { status: 0, body: undefined as unknown, headers: {} as Record<string, string> };
  const res = {
    statusCode: 0,
    setHeader: (k: string, v: string) => (out.headers[k] = v),
    end: (text: string) => {
      out.status = res.statusCode;
      out.body = text ? JSON.parse(text) : undefined;
    },
  } as unknown as ServerResponse;
  return { res, out };
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});

describe('api/staff: narzędzia (beta)', () => {
  it('odrzuca metodę inną niż POST', async () => {
    const { res, out } = response();
    await handler(request({}, 'GET'), res);
    expect(out.status).toBe(405);
  });

  it('odrzuca nieznaną operację (staff)', async () => {
    const { res, out } = response();
    await handler(request({ action: 'tools-x' }), res);
    expect(out.status).toBe(400);
  });

  it('me: wpuszcza osobę z listy i zwraca wyłączone narzędzia', async () => {
    const { db } = fakeDb({
      tools_settings: [{ enabled: true, disabled_tools: ['swot'] }],
      tools_access: [{ email: 'jan@zaplon.org.pl' }],
    });
    auth.identifyUser.mockResolvedValue({ db, email: 'jan@zaplon.org.pl', role: null });
    const { res, out } = response();
    await handler(request({ action: 'tools-me' }), res);
    expect(out.body).toEqual({ enabled: true, allowed: true, disabledTools: ['swot'] });
  });

  it('me: przy błędzie odczytu zamyka dostęp', async () => {
    const db = {
      from: () => ({
        select: () => ({
          eq: () => ({ maybeSingle: async () => ({ data: null, error: { code: '42P01' } }) }),
          order: async () => ({ data: [], error: null }),
        }),
      }),
    };
    auth.identifyUser.mockResolvedValue({ db, email: 'a@zaplon.org.pl', role: 'super_admin' });
    const { res, out } = response();
    await handler(request({ action: 'tools-me' }), res);
    expect(out.body).toEqual({ enabled: false, allowed: false, disabledTools: [] });
  });

  it('me: nie odpowiada, gdy uwierzytelnienie samo wysłało odpowiedź', async () => {
    auth.identifyUser.mockResolvedValue(null);
    const { res, out } = response();
    await handler(request({ action: 'tools-me' }), res);
    expect(out.status).toBe(0);
  });

  it('save: odrzuca nieprawidłową konfigurację i nic nie zapisuje', async () => {
    const { db, calls } = fakeDb({});
    auth.authenticateStaff.mockResolvedValue({
      db,
      adminEmail: 'root@zaplon.org.pl',
      role: 'super_admin',
    });
    const { res, out } = response();
    await handler(
      request({
        action: 'tools-save',
        config: { enabled: true, disabledTools: [], allowed: ['to-nie-jest-email'] },
      }),
      res,
    );
    expect(out.status).toBe(400);
    expect(calls).toEqual([]);
  });

  it('save: dopisuje nowe adresy, usuwa brakujące i wymaga roli super_admin', async () => {
    const { db, calls } = fakeDb({
      tools_settings: [{ enabled: true, disabled_tools: [] }],
      tools_access: [{ email: 'stary@zaplon.org.pl' }],
    });
    auth.authenticateStaff.mockResolvedValue({
      db,
      adminEmail: 'root@zaplon.org.pl',
      role: 'super_admin',
    });
    const { res } = response();
    await handler(
      request({
        action: 'tools-save',
        config: { enabled: true, disabledTools: ['swot'], allowed: ['nowy@zaplon.org.pl'] },
      }),
      res,
    );
    expect(auth.authenticateStaff).toHaveBeenCalledWith(
      expect.anything(),
      res,
      'narzedzia',
      'super_admin',
    );
    expect(calls.map((c) => `${c.op}:${c.table}`)).toEqual([
      'upsert:tools_settings',
      'insert:tools_access',
      'delete:tools_access',
    ]);
    expect(calls[1]?.arg).toEqual([
      { email: 'nowy@zaplon.org.pl', added_by: 'root@zaplon.org.pl' },
    ]);
    expect(calls[2]?.arg).toEqual(['stary@zaplon.org.pl']);
  });
});
