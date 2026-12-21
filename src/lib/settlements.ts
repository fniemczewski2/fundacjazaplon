import { supabase } from './supabase';
import { postJson } from './api';
import { SETTLEMENT_BUCKET } from './config';
import type { SubmitStage } from '../../shared/settlementApproval';
import {
  MAX_INVOICE_SIZE_MB,
  formatIban,
  validateSettlementFields,
  type InvoiceKind,
  type SettlementFieldErrors,
} from '../../shared/validation';

// Reguły walidacji (IBAN, kwota, KSeF, limity) żyją w shared/validation.ts: ten sam kod działa w formularzu i w API.
export { MAX_INVOICE_SIZE_MB, formatIban };
export type { InvoiceKind, SubmitStage };
export type FieldErrors = SettlementFieldErrors;

export type SettlementInput = {
  firstName: string;
  lastName: string;
  email: string;
  purpose: string;
  iban: string;
  amount: string;
  kind: InvoiceKind;
  file: File | Blob | null;
  fileName?: string;
  ksef: string;
  /** Nazwa projektu; formularz pyta o nią tylko przy wyłączonym zatwierdzaniu automatycznym. */
  project?: string;
};

export function validateSettlement(input: SettlementInput): FieldErrors {
  const errors = validateSettlementFields(input);

  if (input.kind === 'pdf') {
    if (!input.file) errors.invoice = 'Dołącz plik PDF z fakturą.';
    else if (input.file.size > MAX_INVOICE_SIZE_MB * 1024 * 1024) {
      errors.invoice = `Plik jest za duży (maks. ${MAX_INVOICE_SIZE_MB} MB).`;
    } else if (
      input.file.type !== 'application/pdf' &&
      !/\.pdf$/i.test(input.fileName ?? (input.file as File).name ?? '')
    ) {
      errors.invoice = 'Dozwolony jest wyłącznie plik PDF.';
    }
  }

  return errors;
}

/** Sprawdza nagłówek pliku: sam typ MIME z przeglądarki można podrobić. */
export async function looksLikePdf(file: Blob): Promise<boolean> {
  return (await file.slice(0, 5).text()) === '%PDF-';
}

type PrepareResponse = { ticket: string; upload?: { path: string; token: string } };

const API = '/api/submit-settlement';

/**
 * Wysyłka rozliczenia w dwóch krokach przez serwer:
 * 1) prepare: weryfikacja captcha, bilet i jednorazowy adres wysyłki pliku,
 * 2) commit: walidacja po stronie serwera i zapis (plik trafia do magazynu bezpośrednio, z pominięciem limitu rozmiaru funkcji).
 */
export async function submitSettlement(
  input: SettlementInput,
  captchaToken: string | null,
): Promise<SubmitStage> {
  const prepared = await postJson<PrepareResponse>(
    API,
    { action: 'prepare', kind: input.kind, captchaToken },
    'Nie udało się rozpocząć wysyłki. Spróbuj ponownie.',
  );

  if (input.kind === 'pdf') {
    if (!input.file || !prepared.upload) throw new Error('Brak pliku faktury.');
    const { error } = await supabase.storage
      .from(SETTLEMENT_BUCKET)
      .uploadToSignedUrl(prepared.upload.path, prepared.upload.token, input.file, {
        contentType: 'application/pdf',
      });
    if (error) throw error;
  }

  const result = await postJson<{ stage?: SubmitStage }>(
    API,
    {
      action: 'commit',
      ticket: prepared.ticket,
      kind: input.kind,
      firstName: input.firstName,
      lastName: input.lastName,
      email: input.email,
      purpose: input.purpose,
      iban: input.iban,
      amount: input.amount,
      ksef: input.ksef,
      project: input.project ?? '',
    },
    'Nie udało się wysłać rozliczenia. Spróbuj ponownie.',
  );
  return result.stage === 'awaiting_approval' ? 'awaiting_approval' : 'submitted';
}

/** Czy formularz ma pytać o projekt (false = zatwierdzanie automatyczne). */
export async function fetchSettlementConfig(): Promise<{ autoApprove: boolean }> {
  const data = await postJson<{ autoApprove?: boolean }>(
    API,
    { action: 'config' },
    'Nie udało się wczytać ustawień formularza.',
  );
  return { autoApprove: data.autoApprove !== false };
}

/** Czy nazwa pasuje do projektu zdefiniowanego przez administratora. */
export async function checkProject(project: string): Promise<boolean> {
  const data = await postJson<{ matched?: boolean }>(
    API,
    { action: 'project-check', project },
    'Nie udało się sprawdzić nazwy projektu.',
  );
  return data.matched === true;
}

export type ApprovalRequest = {
  firstName: string;
  lastName: string;
  amountGrosze: number;
  purpose: string;
  project: string | null;
  kind: InvoiceKind;
  ksef: string | null;
  createdAt: string;
  expiresAt: string | null;
};

export const getApproval = (token: string) =>
  postJson<{ open: boolean; request: ApprovalRequest | null }>(
    API,
    { action: 'approval-get', token },
    'Nie udało się wczytać zgłoszenia.',
  );

export const getApprovalFileUrl = async (token: string) =>
  (
    await postJson<{ url: string }>(
      API,
      { action: 'approval-file', token },
      'Nie udało się otworzyć faktury.',
    )
  ).url;

export const decideApproval = (token: string, decision: 'approve' | 'reject', note: string) =>
  postJson<{ outcome: 'approved' | 'rejected' }>(
    API,
    { action: 'approval-decide', token, decision, note },
    'Nie udało się zapisać decyzji.',
  );

/** Błąd sieci (brak połączenia), w odróżnieniu od odpowiedzi serwera z kodem błędu. */
export function isOfflineError(err: unknown): boolean {
  if (typeof navigator !== 'undefined' && !navigator.onLine) return true;
  return err instanceof Error && err.cause instanceof TypeError;
}
