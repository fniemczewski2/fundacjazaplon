// src/lib/settlementsAdmin.ts
import { supabase } from './supabase';
import type { SettlementSettings } from '../../shared/settlementApproval';

export type SettlementStatus = 'awaiting_approval' | 'new' | 'accepted' | 'paid' | 'rejected';
/** `forward`: zatwierdzenie w imieniu osoby zatwierdzającej (wniosek przechodzi do rozpatrzenia). */
export type DecisionAction = 'approve' | 'reject' | 'resend' | 'forward';

export type SettlementRow = {
  id: string;
  created_at: string;
  first_name: string;
  last_name: string;
  email: string | null;
  purpose: string;
  iban: string;
  amount_grosze: number;
  invoice_kind: 'pdf' | 'ksef';
  ksef_number: string | null;
  file_path: string | null;
  status: SettlementStatus;
  decided_at: string | null;
  decided_by: string | null;
  decision_note: string | null;
  notified_at: string | null;
  notify_error: string | null;
  project_name: string | null;
  project_id: string | null;
  approvers: string[] | null;
  approval_expires_at: string | null;
  approval_reminded_at: string | null;
  approval_mail_error: string | null;
  approved_by: string | null;
  approved_at: string | null;
  approval_note: string | null;
  staff_notified_at: string | null;
  staff_notify_error: string | null;
};

export type DecisionResult = { emailSent: boolean; emailError?: string };

export const formatPln = (grosze: number) =>
  (grosze / 100).toLocaleString('pl-PL', { style: 'currency', currency: 'PLN' });

/** Dostęp ogranicza RLS (is_admin) - dla osoby spoza listy administratorów zwróci pustą listę. */
export async function listSettlements(): Promise<SettlementRow[]> {
  const { data, error } = await supabase
    .from('settlements')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(500);
  if (error) throw new Error(error.message);
  return (data as SettlementRow[]) ?? [];
}

/** Link do prywatnego PDF ważny 60 sekund. */
export async function getInvoiceUrl(path: string): Promise<string> {
  const { data, error } = await supabase.storage.from('settlements').createSignedUrl(path, 60);
  if (error || !data?.signedUrl) throw new Error(error?.message ?? 'Nie udało się pobrać pliku.');
  return data.signedUrl;
}

async function postAdmin<T>(body: Record<string, unknown>, fallback: string): Promise<T> {
  const { data: sessionData } = await supabase.auth.getSession();
  const token = sessionData.session?.access_token;
  if (!token) throw new Error('Sesja wygasła. Zaloguj się ponownie.');

  const response = await fetch('/api/decide-settlement', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify(body),
  });

  const contentType = response.headers.get('content-type') ?? '';
  const data: (T & { error?: string }) | null = contentType.includes('application/json')
    ? await response.json()
    : null;

  if (!response.ok) throw new Error(data?.error ?? `${fallback} (${response.status}).`);
  return data as T;
}

/** Decyzja idzie przez serwer: zapis statusu + wysyłka e-mail do wnioskodawcy. */
export async function decideSettlement(
  id: string,
  action: DecisionAction,
  note?: string,
): Promise<DecisionResult> {
  const data = await postAdmin<{ emailSent?: boolean; emailError?: string }>(
    { id, action, note },
    'Serwer odpowiedział błędem',
  );
  return { emailSent: data.emailSent === true, emailError: data.emailError };
}

export const fetchSettlementSettings = async (): Promise<SettlementSettings> =>
  (
    await postAdmin<{ settings: SettlementSettings }>(
      { action: 'settings-get' },
      'Nie udało się wczytać ustawień',
    )
  ).settings;

export const saveSettlementSettings = async (
  settings: SettlementSettings,
): Promise<SettlementSettings> =>
  (
    await postAdmin<{ settings: SettlementSettings }>(
      { action: 'settings-save', settings },
      'Nie udało się zapisać ustawień',
    )
  ).settings;
