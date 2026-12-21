import { createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';

export const sha256Hex = (data: string | Uint8Array) =>
  createHash('sha256').update(data).digest('hex');

/** Token dostępu do dokumentów: 256 bitów losowości. W bazie trzymamy wyłącznie skrót. */
export function newToken(): { token: string; hash: string } {
  const token = randomBytes(32).toString('base64url');
  return { token, hash: sha256Hex(token) };
}

export const isTokenShape = (value: unknown): value is string =>
  typeof value === 'string' && /^[A-Za-z0-9_-]{43}$/.test(value);

/** Kod jednorazowy (6 cyfr). */
export const newOtp = () => String(randomInt(0, 1_000_000)).padStart(6, '0');

// Kod ma tylko 10^6 możliwości, więc skrót jest kluczowany sekretem serwera - wyciek bazy nie pozwala
// odtworzyć kodu offline.
const otpKey = () => process.env.AGREEMENTS_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY || '';

export const hashOtp = (agreementId: string, code: string) =>
  createHmac('sha256', otpKey()).update(`${agreementId}:${code}`).digest('hex');

export function safeEqualHex(a: string, b: string): boolean {
  const left = Buffer.from(a, 'hex');
  const right = Buffer.from(b, 'hex');
  return left.length === right.length && timingSafeEqual(left, right);
}

/** Skrót adresu IP do kluczy limitów i dziennika zdarzeń: surowy adres nie trafia do bazy. */
export const hashIp = (ip: string) =>
  createHmac('sha256', otpKey()).update(`ip:${ip}`).digest('hex').slice(0, 32);

// Bilet wydawany po weryfikacji captcha i honorowany przy zapisie rozliczenia (id.rodzaj.wygaśnięcie.podpis).
const ticketMac = (payload: string) =>
  createHmac('sha256', otpKey()).update(`ticket:${payload}`).digest('base64url');

export function newTicket(id: string, kind: string, ttlMs: number): string {
  const payload = `${id}.${kind}.${Date.now() + ttlMs}`;
  return `${payload}.${ticketMac(payload)}`;
}

export function readTicket(ticket: unknown): { id: string; kind: string } | null {
  if (typeof ticket !== 'string') return null;
  const parts = ticket.split('.');
  if (parts.length !== 4) return null;
  const [id = '', kind = '', exp = '', mac = ''] = parts;
  const expected = Buffer.from(ticketMac(`${id}.${kind}.${exp}`));
  const given = Buffer.from(mac);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  if (!(Number(exp) > Date.now())) return null;
  return { id, kind };
}

// Token dla osoby zatwierdzającej rozliczenie: id.adres(base64url).wygaśnięcie.podpis. Bezstanowy, więc wystarcza
// ponowne wystawienie tej samej wartości w przypomnieniu. Ważność dodatkowo sprawdza status wniosku w bazie.
const approvalMac = (payload: string) =>
  createHmac('sha256', otpKey()).update(`approval:${payload}`).digest('base64url');

export function newApprovalToken(id: string, email: string, expiresAtMs: number): string {
  const payload = `${id}.${Buffer.from(email.toLowerCase()).toString('base64url')}.${expiresAtMs}`;
  return `${payload}.${approvalMac(payload)}`;
}

export function readApprovalToken(
  token: unknown,
): { id: string; email: string; expiresAt: number } | null {
  if (typeof token !== 'string' || token.length > 400) return null;
  const parts = token.split('.');
  if (parts.length !== 4) return null;
  const [id = '', encoded = '', exp = '', mac = ''] = parts;
  const expected = Buffer.from(approvalMac(`${id}.${encoded}.${exp}`));
  const given = Buffer.from(mac);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  const expiresAt = Number(exp);
  if (!(expiresAt > Date.now())) return null;
  const email = Buffer.from(encoded, 'base64url').toString('utf8');
  return email ? { id, email, expiresAt } : null;
}
