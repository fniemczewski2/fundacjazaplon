// Ustawienia i reguły zatwierdzania rozliczeń. Plik współdzielony przez przeglądarkę (src/) i funkcje serwerowe (api/).
// Plik nie może importować niczego spoza `shared/`.
import { isValidEmail } from './validation.js';

export const PROJECT_NAME_MIN = 2;
export const PROJECT_NAME_MAX = 120;
export const MAX_PROJECTS = 100;
export const MAX_APPROVERS = 10;
export const MAX_NOTIFY_EMAILS = 20;

/** Ważność linku dla osoby zatwierdzającej i czas do przypomnienia (dni). */
export const APPROVAL_TTL_DAYS = 14;
export const APPROVAL_REMINDER_DAYS = 3;

export type SettlementProject = {
  name: string;
  /** Adresy e-mail dowolnej domeny. Pusta lista = projekt bez zatwierdzającego. */
  approvers: string[];
};

export type SettlementSettings = {
  /** true: formularz nie pyta o projekt, wniosek od razu trafia do administratora. */
  autoApprove: boolean;
  /** Adresy, na które wysyłamy informację o nowym rozliczeniu w panelu. */
  notifyEmails: string[];
  projects: SettlementProject[];
};

/** Domyślnie zachowanie jak przed wprowadzeniem zatwierdzania: bez projektu, bez zatwierdzającego. */
export const DEFAULT_SETTLEMENT_SETTINGS: SettlementSettings = {
  autoApprove: true,
  notifyEmails: [],
  projects: [],
};

/** Klucz porównawczy nazwy projektu: bez wielkości liter, polskich znaków i nadmiarowych spacji. */
export function normalizeProjectName(name: string): string {
  return name
    .normalize('NFD')
    .replaceAll(/\p{M}/gu, '')
    .toLowerCase()
    .replaceAll('ł', 'l')
    .replaceAll(/\s+/g, ' ')
    .trim();
}

export function findProject<T extends { name: string }>(
  name: string,
  projects: readonly T[],
): T | null {
  const key = normalizeProjectName(name);
  if (key.length < PROJECT_NAME_MIN) return null;
  return projects.find((project) => normalizeProjectName(project.name) === key) ?? null;
}

/** Rozdziela wklejony tekst na adresy (spacja, przecinek, średnik, nowa linia). Dowolna domena. */
export function parseAnyEmails(text: string): { valid: string[]; invalid: string[] } {
  const valid = new Set<string>();
  const invalid = new Set<string>();
  for (const raw of text.split(/[\s,;]+/)) {
    const email = raw.trim().toLowerCase();
    if (!email) continue;
    if (isValidEmail(email)) valid.add(email);
    else invalid.add(raw.trim());
  }
  return { valid: [...valid], invalid: [...invalid] };
}

const isStringArray = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((item) => typeof item === 'string');

export type SettingsResult = { ok: true; value: SettlementSettings } | { ok: false; error: string };

/** Waliduje ustawienia z żądania i normalizuje je (adresy małymi literami, bez duplikatów). */
export function sanitizeSettings(input: unknown): SettingsResult {
  const fail = (error: string): SettingsResult => ({ ok: false, error });
  if (input === null || typeof input !== 'object' || Array.isArray(input))
    return fail('Nieprawidłowe ustawienia.');
  const { autoApprove, notifyEmails, projects } = input as Record<string, unknown>;
  if (typeof autoApprove !== 'boolean') return fail('Nieprawidłowe ustawienia.');
  if (!isStringArray(notifyEmails) || !Array.isArray(projects))
    return fail('Nieprawidłowe ustawienia.');

  const notify = [...new Set(notifyEmails.map((e) => e.trim().toLowerCase()))];
  if (notify.length > MAX_NOTIFY_EMAILS)
    return fail(`Adresów powiadomień może być najwyżej ${MAX_NOTIFY_EMAILS}.`);
  const badNotify = notify.find((e) => !isValidEmail(e));
  if (badNotify) return fail(`Nieprawidłowy adres powiadomień: ${badNotify}`);

  if (projects.length > MAX_PROJECTS) return fail(`Projektów może być najwyżej ${MAX_PROJECTS}.`);
  const seen = new Set<string>();
  const cleaned: SettlementProject[] = [];
  for (const raw of projects) {
    if (raw === null || typeof raw !== 'object') return fail('Nieprawidłowy projekt.');
    const { name, approvers } = raw as Record<string, unknown>;
    if (typeof name !== 'string' || !isStringArray(approvers))
      return fail('Nieprawidłowy projekt.');
    const trimmed = name.trim().replaceAll(/\s+/g, ' ');
    if (trimmed.length < PROJECT_NAME_MIN || trimmed.length > PROJECT_NAME_MAX)
      return fail(`Nazwa projektu musi mieć od ${PROJECT_NAME_MIN} do ${PROJECT_NAME_MAX} znaków.`);
    const key = normalizeProjectName(trimmed);
    if (seen.has(key)) return fail(`Projekt „${trimmed}” występuje więcej niż raz.`);
    seen.add(key);

    const emails = [...new Set(approvers.map((e) => e.trim().toLowerCase()))];
    if (emails.length > MAX_APPROVERS)
      return fail(`Projekt „${trimmed}”: najwyżej ${MAX_APPROVERS} osób zatwierdzających.`);
    const bad = emails.find((e) => !isValidEmail(e));
    if (bad) return fail(`Projekt „${trimmed}”: nieprawidłowy adres ${bad}`);
    cleaned.push({ name: trimmed, approvers: emails });
  }

  return {
    ok: true,
    value: {
      autoApprove,
      notifyEmails: notify,
      projects: cleaned.sort((a, b) => a.name.localeCompare(b.name, 'pl')),
    },
  };
}

/** Etap, w którym znalazło się zgłoszenie po wysłaniu (decyduje o treści potwierdzenia w formularzu). */
export type SubmitStage = 'awaiting_approval' | 'submitted';
