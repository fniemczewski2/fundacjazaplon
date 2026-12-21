import { timingSafeEqual } from 'node:crypto';
import type { ServerResponse } from 'node:http';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  APPROVAL_REMINDER_DAYS,
  APPROVAL_TTL_DAYS,
  PROJECT_NAME_MAX,
  PROJECT_NAME_MIN,
  findProject,
  type SubmitStage,
} from '../shared/settlementApproval.js';
import {
  MAX_EMAIL_LENGTH,
  UUID_RE,
  normalizeIban,
  parseAmountToGrosze,
  validateSettlementFields,
  type InvoiceKind,
} from '../shared/validation.js';
import { newTicket, readApprovalToken, readTicket } from './_lib/agreements/security.js';
import { serviceClient, supabaseEnv } from './_lib/auth.js';
import { requireCaptcha } from './_lib/captcha.js';
import { DAY_MS, NOTE_MAX, SETTLEMENT_BUCKET, SETTLEMENT_TICKET_TTL_MS } from './_lib/config.js';
import {
  asString,
  bodyOf,
  sendJson,
  shorten,
  type ApiRequest,
  type JsonObject,
} from './_lib/http.js';
import { rateLimited } from './_lib/rateLimit.js';
import { logSecurityEvent } from './_lib/securityEvents.js';
import {
  loadSettlementSettings,
  notifyApplicant,
  notifyStaff,
  sendApprovalRequests,
  type FlowRow,
} from './_lib/settlementFlow.js';

const PDF_MAGIC = '%PDF-';
const KINDS: readonly InvoiceKind[] = ['pdf', 'ksef'];
const FIELD_MAX = 600;

const isKind = (value: unknown): value is InvoiceKind => KINDS.includes(value as InvoiceKind);

// Krok 1: po weryfikacji captcha wydajemy bilet i, dla faktury PDF, jednorazowy adres wysyłki pliku.
async function prepare(req: ApiRequest, res: ServerResponse, db: SupabaseClient, body: JsonObject) {
  if (!isKind(body.kind)) return sendJson(res, 400, { error: 'Nieprawidłowy rodzaj faktury.' });
  if (await rateLimited(req, res, 'settlementPrepare', db)) return;
  if (!(await requireCaptcha(req, res, body.captchaToken, db))) return;

  const id = crypto.randomUUID();
  const ticket = newTicket(id, body.kind, SETTLEMENT_TICKET_TTL_MS);
  if (body.kind === 'ksef') return sendJson(res, 200, { ticket });

  const { data, error } = await db.storage
    .from(SETTLEMENT_BUCKET)
    .createSignedUploadUrl(`${id}.pdf`);
  if (error || !data) throw error ?? new Error('Nie udało się przygotować wysyłki pliku.');
  return sendJson(res, 200, { ticket, upload: { path: data.path, token: data.token } });
}

async function discardFile(db: SupabaseClient, id: string) {
  const { error } = await db.storage.from(SETTLEMENT_BUCKET).remove([`${id}.pdf`]);
  if (error) console.error('submit-settlement: nie usunięto pliku:', error.message);
}

// Krok 2: zapis rozliczenia. Plik musi istnieć, być PDF-em, a przy błędzie zapisu jest usuwany.
async function commit(req: ApiRequest, res: ServerResponse, db: SupabaseClient, body: JsonObject) {
  if (await rateLimited(req, res, 'settlementCommit', db)) return;

  const ticket = readTicket(body.ticket);
  if (!ticket || !UUID_RE.test(ticket.id) || ticket.kind !== body.kind || !isKind(body.kind)) {
    await logSecurityEvent(db, req, 'bad_ticket');
    return sendJson(res, 400, {
      error: 'Sesja formularza wygasła. Odśwież stronę i spróbuj ponownie.',
    });
  }
  const { id } = ticket;
  const kind: InvoiceKind = body.kind;

  const fields = {
    firstName: asString(body.firstName, FIELD_MAX),
    lastName: asString(body.lastName, FIELD_MAX),
    email: asString(body.email, MAX_EMAIL_LENGTH + 1),
    purpose: asString(body.purpose, FIELD_MAX),
    iban: asString(body.iban, FIELD_MAX),
    amount: asString(body.amount, FIELD_MAX),
    kind,
    ksef: asString(body.ksef, FIELD_MAX),
  };

  const { settings, projects } = await loadSettlementSettings(db);
  // Przy włączonym zatwierdzaniu automatycznym projekt nie jest pytany (pole z formularza jest ignorowane).
  const projectName = settings.autoApprove ? '' : asString(body.project, PROJECT_NAME_MAX + 1);

  const found = validateSettlementFields(fields);
  const firstError = Object.values(found)[0];
  if (firstError) {
    if (kind === 'pdf') await discardFile(db, id);
    return sendJson(res, 400, { error: firstError });
  }

  if (!settings.autoApprove && projectName.length < PROJECT_NAME_MIN) {
    if (kind === 'pdf') await discardFile(db, id);
    return sendJson(res, 400, { error: 'Podaj nazwę projektu.' });
  }
  if (projectName.length > PROJECT_NAME_MAX) {
    if (kind === 'pdf') await discardFile(db, id);
    return sendJson(res, 400, {
      error: `Nazwa projektu może mieć maksymalnie ${PROJECT_NAME_MAX} znaków.`,
    });
  }

  if (typeof body.website === 'string' && body.website) {
    if (kind === 'pdf') await discardFile(db, id);
    return sendJson(res, 200, { ok: true });
  }

  if (kind === 'pdf') {
    const { data: file, error: downloadError } = await db.storage
      .from(SETTLEMENT_BUCKET)
      .download(`${id}.pdf`);
    if (downloadError || !file)
      return sendJson(res, 400, { error: 'Nie znaleziono wysłanego pliku faktury.' });
    if ((await file.slice(0, PDF_MAGIC.length).text()) !== PDF_MAGIC) {
      await discardFile(db, id);
      return sendJson(res, 400, { error: 'Plik nie jest prawidłowym dokumentem PDF.' });
    }
  }

  // Nierozpoznana nazwa projektu nie blokuje wysyłki: wniosek trafia wtedy od razu do administratora.
  const project = findProject(projectName, projects);
  const approvers = project?.approvers ?? [];
  const awaiting = !settings.autoApprove && approvers.length > 0;
  const expiresAt = new Date(Date.now() + APPROVAL_TTL_DAYS * DAY_MS);

  const grosze = parseAmountToGrosze(fields.amount);
  const { error } = await db.from('settlements').insert({
    id,
    status: awaiting ? 'awaiting_approval' : 'new',
    project_name: projectName || null,
    project_id: project?.id ?? null,
    approvers: awaiting ? approvers : null,
    approval_expires_at: awaiting ? expiresAt.toISOString() : null,
    first_name: fields.firstName,
    last_name: fields.lastName,
    email: fields.email.toLowerCase(),
    purpose: fields.purpose,
    iban: normalizeIban(fields.iban),
    amount_grosze: grosze,
    invoice_kind: kind,
    ksef_number: kind === 'ksef' ? fields.ksef.toUpperCase() : null,
    file_path: kind === 'pdf' ? `${id}.pdf` : null,
  });

  if (error) {
    if (error.code === '23505')
      return sendJson(res, 409, { error: 'To rozliczenie zostało już wysłane.' });
    if (kind === 'pdf') await discardFile(db, id);
    throw error;
  }

  // Wniosek zapisany: dalsze powiadomienia nie mogą zmienić wyniku dla wnioskodawcy (błędy trafiają do rekordu).
  const row: FlowRow = {
    id,
    first_name: fields.firstName,
    last_name: fields.lastName,
    email: fields.email.toLowerCase(),
    purpose: fields.purpose,
    amount_grosze: grosze ?? 0,
    project_name: projectName || null,
  };
  try {
    if (awaiting) await sendApprovalRequests(db, row, approvers, expiresAt, false);
    else await notifyStaff(db, row, settings.notifyEmails);
  } catch (err) {
    console.error('submit-settlement: powiadomienia:', shorten(err));
  }
  const stage: SubmitStage = awaiting ? 'awaiting_approval' : 'submitted';
  return sendJson(res, 200, { ok: true, stage });
}

// --- konfiguracja dla formularza ------------------------------------------------------------------------------

/** Publiczne: czy formularz ma pytać o projekt. */
async function config(req: ApiRequest, res: ServerResponse, db: SupabaseClient) {
  if (await rateLimited(req, res, 'settlementApproval', db)) return;
  const { settings } = await loadSettlementSettings(db);
  return sendJson(res, 200, { autoApprove: settings.autoApprove });
}

/** Publiczne: czy nazwa pasuje do projektu zdefiniowanego w panelu (tylko odpowiedź tak/nie). */
async function projectCheck(
  req: ApiRequest,
  res: ServerResponse,
  db: SupabaseClient,
  body: JsonObject,
) {
  if (await rateLimited(req, res, 'settlementApproval', db)) return;
  const name = asString(body.project, PROJECT_NAME_MAX + 1);
  const { settings, projects } = await loadSettlementSettings(db);
  if (settings.autoApprove) return sendJson(res, 200, { matched: true });
  return sendJson(res, 200, { matched: findProject(name, projects) !== null });
}

// --- osoba zatwierdzająca (bez logowania, na podstawie podpisanego linku) -------------------------------------

const APPROVAL_COLUMNS =
  'id, created_at, first_name, last_name, email, purpose, amount_grosze, invoice_kind, ksef_number, file_path, status, project_name, approvers, approval_expires_at';

type ApprovalRow = FlowRow & {
  created_at: string;
  invoice_kind: InvoiceKind;
  ksef_number: string | null;
  file_path: string | null;
  status: string;
  approvers: string[] | null;
  approval_expires_at: string | null;
};

const INVALID_LINK = 'Link jest nieprawidłowy lub wygasł. Skontaktuj się z fundacją.';

/** Wczytuje wniosek wskazany tokenem. Przy niepowodzeniu wysyła odpowiedź i zwraca null. */
async function loadApproval(
  req: ApiRequest,
  res: ServerResponse,
  db: SupabaseClient,
  token: unknown,
): Promise<{ row: ApprovalRow; approver: string } | null> {
  const parsed = readApprovalToken(token);
  if (!parsed || !UUID_RE.test(parsed.id)) {
    await logSecurityEvent(db, req, 'invalid_token', { scope: 'settlement-approval' });
    sendJson(res, 400, { error: INVALID_LINK });
    return null;
  }
  const { data, error } = await db
    .from('settlements')
    .select(APPROVAL_COLUMNS)
    .eq('id', parsed.id)
    .maybeSingle();
  if (error) throw error;
  const row = data as ApprovalRow | null;
  if (!row || !(row.approvers ?? []).includes(parsed.email)) {
    await logSecurityEvent(db, req, 'invalid_token', { scope: 'settlement-approval' });
    sendJson(res, 400, { error: INVALID_LINK });
    return null;
  }
  return { row, approver: parsed.email };
}

async function approvalGet(
  req: ApiRequest,
  res: ServerResponse,
  db: SupabaseClient,
  body: JsonObject,
) {
  if (await rateLimited(req, res, 'settlementApproval', db)) return;
  const found = await loadApproval(req, res, db, body.token);
  if (!found) return;
  const { row } = found;
  // Dane bez numeru konta: osoba zatwierdzająca nie potrzebuje go do decyzji.
  return sendJson(res, 200, {
    open: row.status === 'awaiting_approval',
    request:
      row.status === 'awaiting_approval'
        ? {
            firstName: row.first_name,
            lastName: row.last_name,
            amountGrosze: row.amount_grosze,
            purpose: row.purpose,
            project: row.project_name,
            kind: row.invoice_kind,
            ksef: row.ksef_number,
            createdAt: row.created_at,
            expiresAt: row.approval_expires_at,
          }
        : null,
  });
}

async function approvalFile(
  req: ApiRequest,
  res: ServerResponse,
  db: SupabaseClient,
  body: JsonObject,
) {
  if (await rateLimited(req, res, 'settlementApproval', db)) return;
  const found = await loadApproval(req, res, db, body.token);
  if (!found) return;
  const { row } = found;
  if (row.status !== 'awaiting_approval' || !row.file_path)
    return sendJson(res, 404, { error: 'Brak pliku do pobrania.' });
  const { data, error } = await db.storage
    .from(SETTLEMENT_BUCKET)
    .createSignedUrl(row.file_path, 60);
  if (error || !data?.signedUrl) throw error ?? new Error('Nie udało się przygotować pliku.');
  return sendJson(res, 200, { url: data.signedUrl });
}

async function approvalDecide(
  req: ApiRequest,
  res: ServerResponse,
  db: SupabaseClient,
  body: JsonObject,
) {
  if (await rateLimited(req, res, 'settlementApproval', db)) return;
  if (body.decision !== 'approve' && body.decision !== 'reject')
    return sendJson(res, 400, { error: 'Nieprawidłowa decyzja.' });
  const note = asString(body.note, NOTE_MAX + 1);
  if (note.length > NOTE_MAX)
    return sendJson(res, 400, { error: `Uwagi mogą mieć maksymalnie ${NOTE_MAX} znaków.` });
  if (body.decision === 'reject' && note.length < 3)
    return sendJson(res, 400, { error: 'Podaj powód odrzucenia (min. 3 znaki).' });

  const found = await loadApproval(req, res, db, body.token);
  if (!found) return;
  const { row, approver } = found;
  const now = new Date().toISOString();
  const approve = body.decision === 'approve';

  // Atomowo, tylko ze stanu „czeka na zatwierdzającego”: pierwsza decyzja rozstrzyga, kolejne dostają 409.
  const { data, error } = await db
    .from('settlements')
    .update(
      approve
        ? { status: 'new', approved_by: approver, approved_at: now, approval_note: note || null }
        : {
            status: 'rejected',
            decided_at: now,
            decided_by: approver,
            decision_note: note,
            notified_at: null,
            notify_error: null,
          },
    )
    .eq('id', row.id)
    .eq('status', 'awaiting_approval')
    .select('id')
    .maybeSingle();
  if (error) throw error;
  if (!data) {
    return sendJson(res, 409, {
      error: 'To zgłoszenie zostało już rozpatrzone. Dziękujemy.',
    });
  }

  if (approve) {
    try {
      const { settings } = await loadSettlementSettings(db);
      await notifyStaff(db, row, settings.notifyEmails);
    } catch (err) {
      console.error('submit-settlement: powiadomienie po zatwierdzeniu:', shorten(err));
    }
  } else {
    await notifyApplicant(db, row, 'rejected', note);
  }
  return sendJson(res, 200, { ok: true, outcome: approve ? 'approved' : 'rejected' });
}

// --- przypomnienia (Vercel Cron, GET z nagłówkiem Authorization: Bearer CRON_SECRET) ---------------------------

const isCronCall = (req: ApiRequest): boolean => {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const expected = Buffer.from(`Bearer ${secret}`);
  const given = Buffer.from(req.headers.authorization ?? '');
  return expected.length === given.length && timingSafeEqual(expected, given);
};

/** Jedno przypomnienie po APPROVAL_REMINDER_DAYS dniach, tylko dla wniosków z jeszcze ważnym linkiem. */
async function sendReminders(res: ServerResponse, db: SupabaseClient) {
  const now = new Date();
  const { data, error } = await db
    .from('settlements')
    .select('id')
    .eq('status', 'awaiting_approval')
    .is('approval_reminded_at', null)
    .lte('created_at', new Date(now.getTime() - APPROVAL_REMINDER_DAYS * DAY_MS).toISOString())
    .gt('approval_expires_at', now.toISOString())
    .limit(50);
  if (error) throw error;

  let sent = 0;
  for (const { id } of (data as { id: string }[] | null) ?? []) {
    // Zajęcie wniosku przed wysyłką: równoległe wywołanie nie wyśle drugiego przypomnienia.
    const claimed = await db
      .from('settlements')
      .update({ approval_reminded_at: now.toISOString() })
      .eq('id', id)
      .eq('status', 'awaiting_approval')
      .is('approval_reminded_at', null)
      .select(APPROVAL_COLUMNS)
      .maybeSingle();
    if (claimed.error) throw claimed.error;
    const row = claimed.data as ApprovalRow | null;
    if (!row?.approval_expires_at) continue;
    await sendApprovalRequests(
      db,
      row,
      row.approvers ?? [],
      new Date(row.approval_expires_at),
      true,
    );
    sent += 1;
  }
  return sendJson(res, 200, { ok: true, reminded: sent });
}

export default async function handler(req: ApiRequest, res: ServerResponse) {
  const isCron = req.method === 'GET';
  if (isCron && !isCronCall(req)) return sendJson(res, 401, { error: 'Brak autoryzacji.' });
  if (!isCron && req.method !== 'POST') return sendJson(res, 405, { error: 'Metoda niedozwolona' });

  const env = supabaseEnv();
  if (!env) {
    console.error(
      'submit-settlement: brak SUPABASE_URL / SUPABASE_ANON_KEY / SUPABASE_SERVICE_ROLE_KEY.',
    );
    return sendJson(res, 500, { error: 'Błąd konfiguracji serwera.' });
  }
  const db = serviceClient(env);
  const body = bodyOf(req);

  try {
    if (isCron) return await sendReminders(res, db);
    if (body.action === 'prepare') return await prepare(req, res, db, body);
    if (body.action === 'commit') return await commit(req, res, db, body);
    if (body.action === 'config') return await config(req, res, db);
    if (body.action === 'project-check') return await projectCheck(req, res, db, body);
    if (body.action === 'approval-get') return await approvalGet(req, res, db, body);
    if (body.action === 'approval-file') return await approvalFile(req, res, db, body);
    if (body.action === 'approval-decide') return await approvalDecide(req, res, db, body);
    return sendJson(res, 400, { error: 'Nieprawidłowa akcja.' });
  } catch (err) {
    console.error('submit-settlement error:', shorten(err));
    return sendJson(res, 500, { error: 'Błąd serwera. Spróbuj ponownie.' });
  }
}
