import type { SupabaseClient } from '@supabase/supabase-js';
import { hashIp } from './agreements/security.js';
import { clientIp, shorten, type ApiRequest, type JsonObject } from './http.js';

export type SecurityEventType =
  | 'rate_limited'
  | 'captcha_failed'
  | 'invalid_token'
  | 'otp_exhausted'
  | 'bad_ticket'
  | 'invalid_file_url'
  | 'staff_role_set'
  | 'staff_role_removed'
  | 'guest_password_set'
  | 'subscription_canceled';

/** Okres przechowywania dziennika zdarzeń (zgodnie z polityką prywatności, sekcja 4). */
export const SECURITY_EVENTS_RETENTION_DAYS = 365;
const PURGE_PROBABILITY = 0.01;

/** Zapisuje zdarzenie istotne dla bezpieczeństwa. Błąd zapisu nigdy nie przerywa obsługi żądania. */
export async function logSecurityEvent(
  db: SupabaseClient | null,
  req: ApiRequest,
  type: SecurityEventType,
  details: JsonObject = {},
): Promise<void> {
  if (!db) return;
  try {
    const { error } = await db
      .from('security_events')
      .insert({ type, ip_hash: hashIp(clientIp(req)), details });
    if (error) console.error('security_events:', error.message);

    // Sporadyczne usuwanie starych wpisów (bez zadania cyklicznego, więc działa na darmowym planie Vercel i Supabase).
    if (Math.random() < PURGE_PROBABILITY) {
      const cutoff = new Date(
        Date.now() - SECURITY_EVENTS_RETENTION_DAYS * 86_400_000,
      ).toISOString();
      const purged = await db.from('security_events').delete().lt('created_at', cutoff);
      if (purged.error) console.error('security_events purge:', purged.error.message);
    }
  } catch (err) {
    console.error('security_events:', shorten(err));
  }
}
