import type { ServerResponse } from 'node:http';
import { authenticateAdmin } from './_lib/auth.js';
import { NOTE_MAX } from './_lib/config.js';
import { asString, bodyOf, sendJson, shorten, type ApiRequest } from './_lib/http.js';
import {
  buildMail,
  isMissingTable,
  loadSettlementSettings,
  notifyApplicant,
  notifyStaff,
  saveSettlementSettings,
  type DecidedStatus,
  type FlowRow,
  type MailRow,
} from './_lib/settlementFlow.js';
import { sanitizeSettings } from '../shared/settlementApproval.js';
import { UUID_RE } from '../shared/validation.js';

// Treść wiadomości do wnioskodawcy jest w _lib/settlementFlow.ts; eksport zostaje dla zgodności z testami.
export { buildMail };
export type { MailRow };

type Action = 'approve' | 'reject' | 'resend' | 'forward';
const ACTIONS: readonly Action[] = ['approve', 'reject', 'resend', 'forward'];
const SETTINGS_ACTIONS = ['settings-get', 'settings-save'] as const;

const SELECT_ROW = 'id, email, purpose, amount_grosze, first_name, last_name, project_name';

const settingsError = (error: unknown) =>
  isMissingTable(error)
    ? 'Brak tabel w bazie. Uruchom migrację 20261221000000_settlement_approval.sql.'
    : 'Błąd serwera. Spróbuj ponownie.';

export default async function handler(req: ApiRequest, res: ServerResponse) {
  if (req.method !== 'POST') return sendJson(res, 405, { error: 'Metoda niedozwolona' });

  // 1. Uwierzytelnienie administratora (token sesji + is_admin() + kontrola klucza service_role).
  const auth = await authenticateAdmin(req, res, 'decide-settlement').catch((err) => {
    console.error('decide-settlement auth error:', err);
    sendJson(res, 500, { error: 'Błąd serwera. Spróbuj ponownie.' });
    return null;
  });
  if (!auth) return;
  const { db, adminEmail } = auth;

  const body = bodyOf(req);

  // Ustawienia rozliczeń (zatwierdzanie automatyczne, adresy powiadomień, projekty i osoby zatwierdzające).
  if (SETTINGS_ACTIONS.includes(body.action as (typeof SETTINGS_ACTIONS)[number])) {
    try {
      if (body.action === 'settings-save') {
        const parsed = sanitizeSettings(body.settings);
        if (!parsed.ok) return sendJson(res, 400, { error: parsed.error });
        await saveSettlementSettings(db, parsed.value, adminEmail);
      }
      const { settings } = await loadSettlementSettings(db);
      return sendJson(res, 200, { settings });
    } catch (err) {
      console.error('decide-settlement settings error:', shorten(err));
      return sendJson(res, 500, { error: settingsError(err) });
    }
  }

  // 2. Walidacja danych wejściowych.
  const { id, action, note } = body;
  if (typeof id !== 'string' || !UUID_RE.test(id))
    return sendJson(res, 400, { error: 'Nieprawidłowy identyfikator.' });
  if (typeof action !== 'string' || !ACTIONS.includes(action as Action)) {
    return sendJson(res, 400, { error: 'Nieprawidłowa akcja.' });
  }
  const cleanNote = asString(note, NOTE_MAX + 1);
  if (cleanNote.length > NOTE_MAX)
    return sendJson(res, 400, { error: `Notatka może mieć maksymalnie ${NOTE_MAX} znaków.` });
  if (action === 'reject' && cleanNote.length < 3) {
    return sendJson(res, 400, { error: 'Podaj powód odrzucenia (min. 3 znaki).' });
  }

  try {
    // Zatwierdzenie za osobę zatwierdzającą: wniosek przechodzi dalej jak po jej akceptacji.
    if (action === 'forward') {
      const { data, error } = await db
        .from('settlements')
        .update({
          status: 'new',
          approved_by: `${adminEmail} (w imieniu osoby zatwierdzającej)`,
          approved_at: new Date().toISOString(),
          approval_note: cleanNote || null,
        })
        .eq('id', id)
        .eq('status', 'awaiting_approval')
        .select(SELECT_ROW)
        .maybeSingle();
      if (error) throw error;
      if (!data) {
        const { data: current } = await db
          .from('settlements')
          .select('status')
          .eq('id', id)
          .maybeSingle();
        if (!current) return sendJson(res, 404, { error: 'Nie znaleziono wniosku.' });
        return sendJson(res, 409, {
          error: `Wniosek nie czeka już na zatwierdzającego (status: ${String(current.status)}).`,
        });
      }
      const { settings } = await loadSettlementSettings(db);
      await notifyStaff(db, data as FlowRow, settings.notifyEmails);
      return sendJson(res, 200, { ok: true, emailSent: true });
    }

    let status: DecidedStatus;
    let mailNote: string | null;
    let row: (MailRow & { id: string }) | null;

    if (action === 'resend') {
      const { data, error } = await db
        .from('settlements')
        .select('id, email, purpose, amount_grosze, status, decision_note, notified_at')
        .eq('id', id)
        .in('status', ['accepted', 'rejected'])
        .maybeSingle();
      if (error) throw error;
      if (!data) return sendJson(res, 404, { error: 'Nie znaleziono rozpatrzonego wniosku.' });
      if (data.notified_at)
        return sendJson(res, 409, { error: 'Powiadomienie zostało już wysłane.' });
      row = data as MailRow & { id: string };
      status = data.status as DecidedStatus;
      mailNote = (data.decision_note as string | null) ?? null;
    } else {
      status = action === 'approve' ? 'accepted' : 'rejected';
      mailNote = cleanNote || null;

      // 3. Atomowa zmiana statusu: zatwierdzenie tylko ze stanu 'new', odrzucenie także z 'awaiting_approval'
      // (administrator może zamknąć wniosek, na który osoba zatwierdzająca nie odpowiada).
      const { data, error } = await db
        .from('settlements')
        .update({
          status,
          decided_at: new Date().toISOString(),
          decided_by: adminEmail,
          decision_note: mailNote,
          notified_at: null,
          notify_error: null,
        })
        .eq('id', id)
        .in('status', action === 'reject' ? ['new', 'awaiting_approval'] : ['new'])
        .select('id, email, purpose, amount_grosze')
        .maybeSingle();
      if (error) throw error;
      if (!data) {
        const { data: current } = await db
          .from('settlements')
          .select('status')
          .eq('id', id)
          .maybeSingle();
        if (!current) return sendJson(res, 404, { error: 'Nie znaleziono wniosku.' });
        return sendJson(res, 409, {
          error: `Wniosek został już rozpatrzony (status: ${String(current.status)}).`,
        });
      }
      row = data as MailRow & { id: string };
    }

    // 4. Powiadomienie. Decyzja jest już zapisana - błąd wysyłki jej nie cofa, tylko trafia do rekordu.
    return sendJson(res, 200, { ok: true, ...(await notifyApplicant(db, row, status, mailNote)) });
  } catch (err) {
    console.error('decide-settlement error:', err);
    return sendJson(res, 500, { error: 'Błąd serwera. Spróbuj ponownie.' });
  }
}
