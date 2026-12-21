import type { ServerResponse } from 'node:http';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type * as GraphModule from '../_lib/graph.js';
import type { ApiRequest } from '../_lib/http.js';
import { fakeDb, type Tables } from './fakeDb.js';

const mocks = vi.hoisted(() => ({
  db: null as unknown,
  sendGraphMail: vi.fn(),
  authenticateAdmin: vi.fn(),
}));

vi.mock('../_lib/auth.js', () => ({
  supabaseEnv: () => ({ url: 'u', anonKey: 'a', serviceKey: 's' }),
  serviceClient: () => mocks.db,
  authenticateAdmin: mocks.authenticateAdmin,
}));
vi.mock('../_lib/rateLimit.js', () => ({ rateLimited: async () => false }));
vi.mock('../_lib/captcha.js', () => ({ requireCaptcha: async () => true }));
vi.mock('../_lib/securityEvents.js', () => ({ logSecurityEvent: async () => undefined }));
vi.mock('../_lib/graph.js', async (importOriginal) => ({
  ...(await importOriginal<typeof GraphModule>()),
  sendGraphMail: mocks.sendGraphMail,
}));

import decide from '../decide-settlement.js';
import submit from '../submit-settlement.js';
import { newApprovalToken, newTicket } from '../_lib/agreements/security.js';

const ID = '11111111-1111-4111-8111-111111111111';
const IBAN = 'PL61109010140000071219812874';
const DAY = 86_400_000;

function call(
  handler: typeof submit,
  body: unknown,
  init: { method?: string; auth?: string } = {},
) {
  const out = { status: 0, body: undefined as unknown };
  const res = {
    statusCode: 0,
    setHeader: () => undefined,
    end: (text: string) => {
      out.status = res.statusCode;
      out.body = text ? JSON.parse(text) : undefined;
    },
  } as unknown as ServerResponse;
  const req = {
    method: init.method ?? 'POST',
    body,
    headers: { authorization: init.auth },
    socket: {},
  } as unknown as ApiRequest;
  return handler(req, res).then(() => out);
}

const settings = (over: Record<string, unknown> = {}): Tables => ({
  settlement_settings: [
    { id: 1, auto_approve: false, notify_emails: ['panel@example.com'], ...over },
  ],
  settlement_projects: [
    { id: 'p1', name: 'Zjazd Łódź', name_key: 'zjazd lodz', approvers: ['osoba@gmail.com'] },
    { id: 'p2', name: 'Bez zatwierdzającego', name_key: 'bez zatwierdzajacego', approvers: [] },
  ],
  settlements: [],
});

const fields = {
  firstName: 'Jan',
  lastName: 'Kowalski',
  email: 'jan@example.com',
  purpose: 'Bilety na zjazd',
  iban: IBAN,
  amount: '120,50',
  ksef: '1234567890-20260101-ABCDEF123456-AB',
};

const commitBody = (extra: Record<string, unknown> = {}) => ({
  action: 'commit',
  ticket: newTicket(crypto.randomUUID(), 'ksef', 60_000),
  kind: 'ksef',
  ...fields,
  ...extra,
});

const mailTo = (to: string) =>
  mocks.sendGraphMail.mock.calls
    .map((c) => c[0] as { to: string; subject: string; html: string })
    .find((m) => m.to === to);

beforeEach(() => {
  vi.resetAllMocks();
  mocks.sendGraphMail.mockResolvedValue(undefined);
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-secret';
  process.env.PUBLIC_SITE_URL = 'https://zaplon.test';
  delete process.env.CRON_SECRET;
});

describe('commit', () => {
  it('automatyczne zatwierdzanie: ignoruje projekt, status new, mail na adresy panelu', async () => {
    const tables = settings({ auto_approve: true });
    mocks.db = fakeDb(tables);
    const out = await call(submit, commitBody({ project: 'Zjazd Łódź' }));
    expect(out.body).toEqual({ ok: true, stage: 'submitted' });
    const [row] = tables.settlements ?? [];
    expect(row).toMatchObject({ status: 'new', project_name: null, approvers: null });
    const mail = mailTo('panel@example.com');
    expect(mail?.html).toContain('Jan Kowalski');
    expect(mail?.html).toContain('120,50');
    expect(mail?.html).toContain('Bilety na zjazd');
    expect(mail?.html).toContain('https://zaplon.test/admin/rozliczenia');
    expect(mail?.html).not.toContain(IBAN);
    expect(mail?.html).not.toContain('Zjazd');
  });

  it('wymaga projektu, gdy zatwierdzanie automatyczne jest wyłączone', async () => {
    mocks.db = fakeDb(settings());
    const out = await call(submit, commitBody());
    expect(out.status).toBe(400);
    expect(mocks.sendGraphMail).not.toHaveBeenCalled();
  });

  it('projekt z osobą zatwierdzającą: status awaiting_approval, mail z linkiem tylko do niej', async () => {
    const tables = settings();
    mocks.db = fakeDb(tables);
    const out = await call(submit, commitBody({ project: '  zjazd   lodz ' }));
    expect(out.body).toEqual({ ok: true, stage: 'awaiting_approval' });
    expect(tables.settlements?.[0]).toMatchObject({
      status: 'awaiting_approval',
      project_id: 'p1',
      approvers: ['osoba@gmail.com'],
    });
    expect(mocks.sendGraphMail).toHaveBeenCalledTimes(1);
    const mail = mailTo('osoba@gmail.com');
    expect(mail?.html).toContain('https://zaplon.test/rozliczenia/zatwierdz?t=');
    expect(mail?.html).not.toContain(IBAN);
    expect(mailTo('panel@example.com')).toBeUndefined();
  });

  it('projekt bez zatwierdzającego i nierozpoznana nazwa idą od razu do administratora', async () => {
    for (const project of ['Bez zatwierdzającego', 'Literówka projektu']) {
      const tables = settings();
      mocks.db = fakeDb(tables);
      mocks.sendGraphMail.mockClear();
      const out = await call(submit, commitBody({ project }));
      expect(out.body).toEqual({ ok: true, stage: 'submitted' });
      expect(tables.settlements?.[0]).toMatchObject({ status: 'new', project_name: project });
      expect(mailTo('panel@example.com')).toBeDefined();
    }
  });

  it('błąd wysyłki maila nie psuje zgłoszenia i jest zapisany w rekordzie', async () => {
    const tables = settings({ auto_approve: true });
    mocks.db = fakeDb(tables);
    mocks.sendGraphMail.mockRejectedValue(new Error('Graph niedostępny'));
    const out = await call(submit, commitBody());
    expect(out.status).toBe(200);
    expect(String(tables.settlements?.[0]?.staff_notify_error)).toContain('Graph niedostępny');
  });

  it('bez tabel ustawień działa jak dotychczas (zatwierdzanie automatyczne)', async () => {
    const db = fakeDb({ settlements: [] });
    const original = db.from.bind(db);
    db.from = ((name: string) =>
      name.startsWith('settlement_')
        ? ({
            select: () => ({
              eq: () => ({ maybeSingle: async () => ({ data: null, error: { code: '42P01' } }) }),
              order: async () => ({ data: null, error: { code: '42P01' } }),
            }),
          } as never)
        : original(name)) as typeof db.from;
    mocks.db = db;
    const out = await call(submit, commitBody());
    expect(out.body).toEqual({ ok: true, stage: 'submitted' });
  });
});

describe('osoba zatwierdzająca', () => {
  const awaiting = (over: Record<string, unknown> = {}): Tables => ({
    ...settings(),
    settlements: [
      {
        id: ID,
        created_at: new Date().toISOString(),
        first_name: 'Jan',
        last_name: 'Kowalski',
        email: 'jan@example.com',
        purpose: 'Bilety',
        iban: IBAN,
        amount_grosze: 12050,
        invoice_kind: 'pdf',
        ksef_number: null,
        file_path: `${ID}.pdf`,
        status: 'awaiting_approval',
        project_name: 'Zjazd Łódź',
        approvers: ['osoba@gmail.com'],
        approval_expires_at: new Date(Date.now() + 5 * DAY).toISOString(),
        ...over,
      },
    ],
  });
  const token = (email = 'osoba@gmail.com', exp = Date.now() + DAY) =>
    newApprovalToken(ID, email, exp);

  it('approval-get: zwraca dane bez numeru konta', async () => {
    mocks.db = fakeDb(awaiting());
    const out = await call(submit, { action: 'approval-get', token: token() });
    expect(out.status).toBe(200);
    expect(JSON.stringify(out.body)).not.toContain(IBAN);
    expect(out.body).toMatchObject({ open: true, request: { project: 'Zjazd Łódź' } });
  });

  it('odrzuca token sfałszowany, przeterminowany i adres spoza migawki', async () => {
    mocks.db = fakeDb(awaiting());
    const forged = token().replace(/.$/, (c) => (c === 'A' ? 'B' : 'A'));
    for (const t of [
      forged,
      token('osoba@gmail.com', Date.now() - 1000),
      token('obcy@gmail.com'),
      'x',
    ]) {
      const out = await call(submit, { action: 'approval-get', token: t });
      expect(out.status).toBe(400);
    }
  });

  it('zatwierdzenie: status new, mail na adresy panelu; druga decyzja daje 409', async () => {
    const tables = awaiting();
    mocks.db = fakeDb(tables);
    const out = await call(submit, {
      action: 'approval-decide',
      token: token(),
      decision: 'approve',
    });
    expect(out.body).toEqual({ ok: true, outcome: 'approved' });
    expect(tables.settlements?.[0]).toMatchObject({
      status: 'new',
      approved_by: 'osoba@gmail.com',
    });
    expect(mailTo('panel@example.com')).toBeDefined();

    const again = await call(submit, {
      action: 'approval-decide',
      token: token(),
      decision: 'reject',
      note: 'za późno',
    });
    expect(again.status).toBe(409);
    expect(tables.settlements?.[0]?.status).toBe('new');
  });

  it('odrzucenie wymaga powodu i informuje wnioskodawcę', async () => {
    const tables = awaiting();
    mocks.db = fakeDb(tables);
    const bad = await call(submit, {
      action: 'approval-decide',
      token: token(),
      decision: 'reject',
    });
    expect(bad.status).toBe(400);

    const out = await call(submit, {
      action: 'approval-decide',
      token: token(),
      decision: 'reject',
      note: 'Brak środków',
    });
    expect(out.body).toEqual({ ok: true, outcome: 'rejected' });
    expect(tables.settlements?.[0]).toMatchObject({
      status: 'rejected',
      decided_by: 'osoba@gmail.com',
    });
    expect(mailTo('jan@example.com')?.html).toContain('Brak środków');
    expect(mailTo('panel@example.com')).toBeUndefined();
  });

  it('approval-file: link do PDF tylko dla czekającego wniosku', async () => {
    mocks.db = fakeDb(awaiting());
    const out = await call(submit, { action: 'approval-file', token: token() });
    expect(out.body).toEqual({ url: `https://files.test/${ID}.pdf` });
    mocks.db = fakeDb(awaiting({ status: 'new' }));
    expect((await call(submit, { action: 'approval-file', token: token() })).status).toBe(404);
  });
});

describe('przypomnienia (cron)', () => {
  const old = (over: Record<string, unknown> = {}): Tables => ({
    ...settings(),
    settlements: [
      {
        id: ID,
        created_at: new Date(Date.now() - 4 * DAY).toISOString(),
        first_name: 'Jan',
        last_name: 'Kowalski',
        email: 'jan@example.com',
        purpose: 'Bilety',
        amount_grosze: 1000,
        invoice_kind: 'ksef',
        status: 'awaiting_approval',
        project_name: 'Zjazd Łódź',
        approvers: ['osoba@gmail.com'],
        approval_expires_at: new Date(Date.now() + 10 * DAY).toISOString(),
        approval_reminded_at: null,
        ...over,
      },
    ],
  });

  it('odrzuca wywołanie bez sekretu', async () => {
    mocks.db = fakeDb(old());
    expect((await call(submit, {}, { method: 'GET' })).status).toBe(401);
    process.env.CRON_SECRET = 'sekret';
    expect((await call(submit, {}, { method: 'GET', auth: 'Bearer zly' })).status).toBe(401);
  });

  it('wysyła jedno przypomnienie po 3 dniach', async () => {
    process.env.CRON_SECRET = 'sekret';
    const tables = old();
    mocks.db = fakeDb(tables);
    const first = await call(submit, {}, { method: 'GET', auth: 'Bearer sekret' });
    expect(first.body).toEqual({ ok: true, reminded: 1 });
    expect(mailTo('osoba@gmail.com')?.subject).toContain('Przypomnienie');
    const second = await call(submit, {}, { method: 'GET', auth: 'Bearer sekret' });
    expect(second.body).toEqual({ ok: true, reminded: 0 });
  });

  it('pomija wnioski młodsze niż 3 dni i z wygasłym linkiem', async () => {
    process.env.CRON_SECRET = 'sekret';
    mocks.db = fakeDb(old({ created_at: new Date().toISOString() }));
    expect((await call(submit, {}, { method: 'GET', auth: 'Bearer sekret' })).body).toMatchObject({
      reminded: 0,
    });
    mocks.db = fakeDb(old({ approval_expires_at: new Date(Date.now() - DAY).toISOString() }));
    expect((await call(submit, {}, { method: 'GET', auth: 'Bearer sekret' })).body).toMatchObject({
      reminded: 0,
    });
  });
});

describe('panel administratora', () => {
  beforeEach(() => {
    mocks.authenticateAdmin.mockImplementation(async () => ({
      db: mocks.db,
      adminEmail: 'admin@zaplon.org.pl',
    }));
  });

  it('settings-save zapisuje ustawienia i projekty, usuwa brakujące', async () => {
    const tables = settings();
    mocks.db = fakeDb(tables);
    const out = await call(decide, {
      action: 'settings-save',
      settings: {
        autoApprove: true,
        notifyEmails: ['a@x.pl'],
        projects: [{ name: 'Nowy', approvers: ['b@y.com'] }],
      },
    });
    expect(out.status).toBe(200);
    expect(tables.settlement_settings?.[0]).toMatchObject({
      auto_approve: true,
      notify_emails: ['a@x.pl'],
    });
    expect(tables.settlement_projects?.map((p) => p.name)).toEqual(['Nowy']);
  });

  it('settings-save odrzuca nieprawidłowe dane bez zapisu', async () => {
    const tables = settings();
    mocks.db = fakeDb(tables);
    const out = await call(decide, {
      action: 'settings-save',
      settings: { autoApprove: false, notifyEmails: ['zly'], projects: [] },
    });
    expect(out.status).toBe(400);
    expect(tables.settlement_settings?.[0]?.auto_approve).toBe(false);
  });

  const waiting = (): Tables => ({
    ...settings(),
    settlements: [
      {
        id: ID,
        first_name: 'Jan',
        last_name: 'Kowalski',
        email: 'jan@example.com',
        purpose: 'Bilety',
        amount_grosze: 1000,
        status: 'awaiting_approval',
        project_name: 'Zjazd Łódź',
      },
    ],
  });

  it('forward: administrator zatwierdza za osobę, wniosek idzie dalej i jest mail do panelu', async () => {
    const tables = waiting();
    mocks.db = fakeDb(tables);
    const out = await call(decide, { id: ID, action: 'forward' });
    expect(out.status).toBe(200);
    expect(tables.settlements?.[0]?.status).toBe('new');
    expect(mailTo('panel@example.com')).toBeDefined();
  });

  it('approve nie działa na wniosku czekającym na zatwierdzającego (409), reject działa', async () => {
    const tables = waiting();
    mocks.db = fakeDb(tables);
    expect((await call(decide, { id: ID, action: 'approve' })).status).toBe(409);
    const out = await call(decide, { id: ID, action: 'reject', note: 'Nie ma zgody' });
    expect(out.status).toBe(200);
    expect(tables.settlements?.[0]?.status).toBe('rejected');
  });
});
