// Przepływ zatwierdzania rozliczeń: ustawienia, wiadomości e-mail i powiadomienia. Wspólny dla
// api/submit-settlement.ts (formularz, osoby zatwierdzające, przypomnienia) i api/decide-settlement.ts (panel).
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  APPROVAL_TTL_DAYS,
  DEFAULT_SETTLEMENT_SETTINGS,
  normalizeProjectName,
  type SettlementProject,
  type SettlementSettings,
} from '../../shared/settlementApproval.js';
import { newApprovalToken } from './agreements/security.js';
import { siteUrl } from './config.js';
import { escapeHtml as esc, sendGraphMail } from './graph.js';
import { shorten } from './http.js';

export type MailRow = {
  email: string | null;
  purpose: string;
  amount_grosze: number;
};
export type DecidedStatus = 'accepted' | 'rejected';

/** Rekord z identyfikatorem i kwotą potrzebnymi do wiadomości (bez numeru konta). */
export type FlowRow = MailRow & {
  id: string;
  first_name: string;
  last_name: string;
  project_name?: string | null;
};

export type StoredProject = SettlementProject & { id: string };

export const formatPln = (grosze: number) =>
  `${(grosze / 100).toLocaleString('pl-PL', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} zł`;

/** Brak tabel: migracja `settlement_approval` nie została uruchomiona. */
export const isMissingTable = (error: unknown) =>
  typeof error === 'object' &&
  error !== null &&
  ['42P01', 'PGRST205'].includes(String((error as { code?: unknown }).code));

// --- ustawienia ------------------------------------------------------------------------------------------------

export type LoadedSettings = { settings: SettlementSettings; projects: StoredProject[] };

/**
 * Wczytuje ustawienia. Przy braku tabel (migracja niewykonana) zwraca domyślne: zatwierdzanie automatyczne,
 * czyli dotychczasowe działanie. Inny błąd jest rzucany, żeby nie ominąć zatwierdzania przez awarię bazy.
 */
export async function loadSettlementSettings(db: SupabaseClient): Promise<LoadedSettings> {
  const [settings, projects] = await Promise.all([
    db.from('settlement_settings').select('auto_approve, notify_emails').eq('id', 1).maybeSingle(),
    db.from('settlement_projects').select('id, name, approvers').order('name'),
  ]);
  for (const result of [settings, projects]) {
    if (result.error) {
      if (isMissingTable(result.error))
        return { settings: DEFAULT_SETTLEMENT_SETTINGS, projects: [] };
      throw result.error;
    }
  }
  const row = settings.data as {
    auto_approve: boolean | null;
    notify_emails: string[] | null;
  } | null;
  const list = ((projects.data as StoredProject[] | null) ?? []).map((p) => ({
    id: p.id,
    name: p.name,
    approvers: p.approvers ?? [],
  }));
  return {
    settings: {
      autoApprove: row?.auto_approve !== false,
      notifyEmails: row?.notify_emails ?? [],
      projects: list.map(({ name, approvers }) => ({ name, approvers })),
    },
    projects: list,
  };
}

/** Zapis: ustawienia, dopisanie/aktualizacja projektów, potem usunięcie brakujących. */
export async function saveSettlementSettings(
  db: SupabaseClient,
  settings: SettlementSettings,
  by: string,
): Promise<void> {
  const saved = await db.from('settlement_settings').upsert({
    id: 1,
    auto_approve: settings.autoApprove,
    notify_emails: settings.notifyEmails,
    updated_at: new Date().toISOString(),
    updated_by: by,
  });
  if (saved.error) throw saved.error;

  const keys = settings.projects.map((p) => normalizeProjectName(p.name));
  if (settings.projects.length > 0) {
    const upsert = await db.from('settlement_projects').upsert(
      settings.projects.map((p, index) => ({
        name: p.name,
        name_key: keys[index],
        approvers: p.approvers,
      })),
      { onConflict: 'name_key' },
    );
    if (upsert.error) throw upsert.error;
  }

  const existing = await db.from('settlement_projects').select('id, name_key');
  if (existing.error) throw existing.error;
  const stale = ((existing.data as { id: string; name_key: string }[] | null) ?? [])
    .filter((row) => !keys.includes(row.name_key))
    .map((row) => row.id);
  if (stale.length > 0) {
    const removed = await db.from('settlement_projects').delete().in('id', stale);
    if (removed.error) throw removed.error;
  }
}

// --- treść wiadomości ------------------------------------------------------------------------------------------

/** Treść wiadomości (HTML) dla wnioskodawcy. Dane od użytkownika trafiają do HTML wyłącznie po escapowaniu. */
export function buildMail(row: MailRow, status: DecidedStatus, note: string | null) {
  const approved = status === 'accepted';
  const amount = formatPln(row.amount_grosze);
  const subject = `Rozliczenie faktury: ${approved ? 'zatwierdzone' : 'odrzucone'}`;
  const noteLabel = approved ? 'Uwagi' : 'Powód odrzucenia';

  const site = siteUrl();
  const html = [
    '<p>Dzień dobry,</p>',
    `<p>${approved ? 'Twoje rozliczenie zostało <strong>zatwierdzone</strong>.' : 'Twoje rozliczenie zostało <strong>odrzucone</strong>.'}</p>`,
    `<p>Cel wydatku: ${esc(row.purpose)}<br>Kwota: ${esc(amount)}${note ? `<br>${noteLabel}: ${esc(note)}` : ''}</p>`,
    approved
      ? '<p>Zwrot zrealizujemy na rachunek wskazany w formularzu.</p>'
      : `<p>Możesz złożyć nowe rozliczenie z poprawionymi danymi: <a href="${esc(site)}/rozliczenia">${esc(site)}/rozliczenia</a></p>`,
    '<p>Fundacja „Zapłon”</p>',
  ].join('\n');

  return { subject, html };
}

export const panelLink = () => `${siteUrl()}/admin/rozliczenia`;
export const approvalLink = (token: string) =>
  `${siteUrl()}/rozliczenia/zatwierdz?t=${encodeURIComponent(token)}`;

/** Informacja o nowym rozliczeniu dla osób z ustawień panelu: imię i nazwisko, kwota, cel i link do panelu. */
export function buildStaffMail(row: FlowRow) {
  const link = panelLink();
  return {
    subject: `Nowe rozliczenie faktury: ${row.first_name} ${row.last_name}, ${formatPln(row.amount_grosze)}`,
    html: [
      '<p>Dzień dobry,</p>',
      '<p>Do rozpatrzenia wpłynęło nowe rozliczenie faktury.</p>',
      `<p>Imię i nazwisko: ${esc(`${row.first_name} ${row.last_name}`)}<br>Kwota: ${esc(formatPln(row.amount_grosze))}<br>Cel wydatku: ${esc(row.purpose)}</p>`,
      `<p><a href="${esc(link)}">Otwórz panel rozliczeń</a></p>`,
      '<p>Fundacja „Zapłon”</p>',
    ].join('\n'),
  };
}

/** Prośba do osoby zatwierdzającej. Bez numeru konta. Decyzja pod linkiem, bez logowania. */
export function buildApprovalMail(row: FlowRow, link: string, expiresAt: Date, reminder: boolean) {
  const project = row.project_name ?? '';
  return {
    subject: `${reminder ? 'Przypomnienie: ' : ''}Zatwierdź rozliczenie faktury${project ? ` (${project})` : ''}`,
    html: [
      '<p>Dzień dobry,</p>',
      `<p>${reminder ? 'Przypominamy, że ' : ''}Jesteś wskazana lub wskazany jako osoba zatwierdzająca rozliczenia w projekcie${project ? ` <strong>${esc(project)}</strong>` : ''}. Zgłoszenie czeka na Twoją decyzję: <strong>zatwierdź</strong> albo <strong>odrzuć</strong> je pod poniższym linkiem. Dopiero po zatwierdzeniu trafi do rozpatrzenia przez fundację.</p>`,
      `<p>Imię i nazwisko: ${esc(`${row.first_name} ${row.last_name}`)}<br>Kwota: ${esc(formatPln(row.amount_grosze))}<br>Cel wydatku: ${esc(row.purpose)}</p>`,
      `<p><a href="${esc(link)}">Otwórz zgłoszenie i podejmij decyzję</a></p>`,
      `<p>Link jest ważny do ${esc(expiresAt.toLocaleDateString('pl-PL', { timeZone: 'Europe/Warsaw' }))} (${APPROVAL_TTL_DAYS} dni od zgłoszenia). Nie przekazuj go innym osobom: umożliwia podjęcie decyzji w Twoim imieniu.</p>`,
      '<p>Fundacja „Zapłon”</p>',
    ].join('\n'),
  };
}

// --- wysyłka ---------------------------------------------------------------------------------------------------

/** Wysyła wiadomość do każdego adresu osobno; zwraca listę błędów (pustą, gdy wszystko poszło). */
async function sendToAll(recipients: string[], subject: string, html: string): Promise<string[]> {
  const results = await Promise.allSettled(
    recipients.map((to) => sendGraphMail({ to, subject, html })),
  );
  return results.flatMap((result, index) =>
    result.status === 'rejected' ? [`${recipients[index]}: ${shorten(result.reason, 120)}`] : [],
  );
}

const errorText = (errors: string[]) => errors.join(' | ').slice(0, 300);

/**
 * Informuje adresy z ustawień, że wniosek trafił do administratora. Błąd wysyłki jest zapisywany w rekordzie
 * i nie przerywa obsługi zgłoszenia. Brak adresów w ustawieniach = brak wiadomości.
 */
export async function notifyStaff(db: SupabaseClient, row: FlowRow, recipients: string[]) {
  if (recipients.length === 0) return;
  const { subject, html } = buildStaffMail(row);
  const errors = await sendToAll(recipients, subject, html);
  const update =
    errors.length < recipients.length
      ? {
          staff_notified_at: new Date().toISOString(),
          staff_notify_error: errors.length ? errorText(errors) : null,
        }
      : { staff_notify_error: errorText(errors) };
  const { error } = await db.from('settlements').update(update).eq('id', row.id);
  if (error) console.error('settlement-flow: zapis statusu powiadomienia:', error.message);
}

/** Wysyła prośbę (lub przypomnienie) do wszystkich osób zatwierdzających. Zwraca liczbę nieudanych wysyłek. */
export async function sendApprovalRequests(
  db: SupabaseClient,
  row: FlowRow,
  approvers: string[],
  expiresAt: Date,
  reminder: boolean,
): Promise<number> {
  const results = await Promise.allSettled(
    approvers.map((to) => {
      const link = approvalLink(newApprovalToken(row.id, to, expiresAt.getTime()));
      const { subject, html } = buildApprovalMail(row, link, expiresAt, reminder);
      return sendGraphMail({ to, subject, html });
    }),
  );
  const errors = results.flatMap((result, index) =>
    result.status === 'rejected' ? [`${approvers[index]}: ${shorten(result.reason, 120)}`] : [],
  );
  if (!reminder) {
    const { error } = await db
      .from('settlements')
      .update({ approval_mail_error: errors.length ? errorText(errors) : null })
      .eq('id', row.id);
    if (error) console.error('settlement-flow: zapis błędu wysyłki:', error.message);
  }
  return errors.length;
}

/** Wiadomość z decyzją do wnioskodawcy; wynik zapisywany w rekordzie (notified_at / notify_error). */
export async function notifyApplicant(
  db: SupabaseClient,
  row: MailRow & { id: string },
  status: DecidedStatus,
  note: string | null,
): Promise<{ emailSent: boolean; emailError?: string }> {
  try {
    if (!row.email) throw new Error('Brak adresu e-mail w zgłoszeniu.');
    const { subject, html } = buildMail(row, status, note);
    await sendGraphMail({ to: row.email, subject, html });
    await db
      .from('settlements')
      .update({ notified_at: new Date().toISOString(), notify_error: null })
      .eq('id', row.id);
    return { emailSent: true };
  } catch (mailError) {
    const message = shorten(mailError);
    console.error('settlement-flow: wysyłka e-mail nie powiodła się:', message);
    await db.from('settlements').update({ notify_error: message }).eq('id', row.id);
    return { emailSent: false, emailError: message };
  }
}
