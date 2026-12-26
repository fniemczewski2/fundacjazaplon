// Dostęp do beta-wersji narzędzi. Plik współdzielony przez przeglądarkę (src/) i funkcje serwerowe (api/).
// Plik nie może importować niczego spoza `shared/`.
import { hasRole, isStaffDomainEmail, type StaffRole } from './roles.js';
import { isValidEmail } from './validation.js';

export const MAX_ALLOWED_EMAILS = 200;
export const MAX_TOOL_IDS = 200;
/** Hasło gościa: minimum wymusza serwer; maksimum wynika z limitu 72 bajtów algorytmu bcrypt. */
export const MIN_GUEST_PASSWORD = 12;
export const MAX_GUEST_PASSWORD = 72;
export const TOOL_ID_RE = /^[a-z0-9][a-z0-9-]{0,59}$/;

/** Rola, od której można zmieniać ustawienia beta (ta sama co przy nadawaniu uprawnień). */
export const MANAGE_TOOLS_ROLE: StaffRole = 'super_admin';

export type ToolsConfig = {
  /** Główny wyłącznik: false = narzędzia niedostępne dla nikogo. */
  enabled: boolean;
  /** Identyfikatory wyłączonych narzędzi. */
  disabledTools: string[];
  /** Adresy e-mail osób z dostępem (małe litery); mogą być spoza domeny organizacji. */
  allowed: string[];
};

/** Odpowiedź dla zalogowanej osoby: czy może korzystać i które narzędzia są wyłączone. */
export type ToolsAccess = { enabled: boolean; allowed: boolean; disabledTools: string[] };

export const DEFAULT_TOOLS_CONFIG: ToolsConfig = { enabled: false, disabledTools: [], allowed: [] };

const unique = (values: string[]) => [...new Set(values)];

/** Gość to adres spoza domeny organizacji. Konta w domenie logują się przez Microsoft, bez haseł z panelu. */
export const isGuestEmail = (email: string): boolean =>
  isValidEmail(email) && !isStaffDomainEmail(email);

/** Czy hasło spełnia wymagania (długość w bajtach UTF-8, bo bcrypt liczy bajty). */
export function validGuestPassword(password: unknown): password is string {
  if (typeof password !== 'string' || password.length < MIN_GUEST_PASSWORD) return false;
  return new TextEncoder().encode(password).length <= MAX_GUEST_PASSWORD;
}

const PASSWORD_CHARS = 'abcdefghijkmnopqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/** Losowe hasło bez znaków łatwych do pomylenia (0/O, 1/l/I). Losowanie bez przesunięcia statystycznego. */
export function generatePassword(length = 16): string {
  const limit = 256 - (256 % PASSWORD_CHARS.length);
  let out = '';
  while (out.length < length) {
    for (const byte of globalThis.crypto.getRandomValues(new Uint8Array(length))) {
      if (byte < limit && out.length < length) out += PASSWORD_CHARS[byte % PASSWORD_CHARS.length];
    }
  }
  return out;
}

/** Rozdziela wklejony tekst na adresy (spacja, przecinek, średnik, nowa linia) i sprawdza każdy. */
export function parseEmails(text: string): { valid: string[]; invalid: string[] } {
  const valid: string[] = [];
  const invalid: string[] = [];
  for (const raw of text.split(/[\s,;]+/)) {
    const email = raw.trim().toLowerCase();
    if (!email) continue;
    if (isValidEmail(email)) valid.push(email);
    else invalid.push(raw.trim());
  }
  return { valid: unique(valid), invalid: unique(invalid) };
}

/** Waliduje konfigurację z żądania. Zwraca null, gdy kształt lub wartości są nieprawidłowe. */
export function sanitizeConfig(input: unknown): ToolsConfig | null {
  if (input === null || typeof input !== 'object' || Array.isArray(input)) return null;
  const { enabled, disabledTools, allowed } = input as Record<string, unknown>;
  if (typeof enabled !== 'boolean') return null;
  if (!Array.isArray(disabledTools) || !Array.isArray(allowed)) return null;
  if (disabledTools.length > MAX_TOOL_IDS || allowed.length > MAX_ALLOWED_EMAILS) return null;

  const tools = disabledTools.filter((id): id is string => typeof id === 'string');
  if (tools.length !== disabledTools.length || !tools.every((id) => TOOL_ID_RE.test(id)))
    return null;

  const emails = allowed.filter((e): e is string => typeof e === 'string').map((e) => e.trim());
  const lower = emails.map((e) => e.toLowerCase());
  if (emails.length !== allowed.length) return null;
  if (!lower.every((e) => isValidEmail(e))) return null;

  return {
    enabled,
    disabledTools: unique(tools).sort(),
    allowed: unique(lower).sort(),
  };
}

/**
 * Czy osoba może korzystać z narzędzi. Gdy beta jest wyłączona, nie mają dostępu nawet administratorzy.
 * Gdy jest włączona: administratorzy i super administratorzy zawsze, pozostali tylko z listy.
 */
export function evaluateAccess(
  config: ToolsConfig,
  email: string,
  role: StaffRole | null,
): ToolsAccess {
  if (!config.enabled) return { enabled: false, allowed: false, disabledTools: [] };
  const allowed = hasRole(role, 'admin') || config.allowed.includes(email.toLowerCase());
  return { enabled: true, allowed, disabledTools: allowed ? config.disabledTools : [] };
}
