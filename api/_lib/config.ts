// Jedno miejsce na limity, czasy życia i stałe konfiguracyjne funkcji serwerowych.
// Stałe używane także w przeglądarce są w shared/limits.ts.

export {
  CONTACT_MESSAGE_MAX,
  CONTACT_MESSAGE_MIN,
  FIELD_NAME_MAX,
  SETTLEMENT_BUCKET,
} from '../../shared/limits.js';

export const siteUrl = (): string =>
  (process.env.PUBLIC_SITE_URL || 'https://zaplon.org.pl').replace(/\/+$/, '');

export const DAY_MS = 86_400_000;

// --- umowy i podpis ---
export const OTP_TTL_MS = 10 * 60_000;
export const OTP_COOLDOWN_MS = 60_000;
export const OTP_MAX_ATTEMPTS = 5;
export const INVITE_DAYS = 14;
export const FINAL_LINK_DAYS = 30;
export const NOTE_MAX = 1000;

// --- darowizny ---
export const DONATION_MIN_PLN = 1;
export const DONATION_MAX_PLN = 50_000;

// --- rozliczenia faktur ---
export const SETTLEMENT_TICKET_TTL_MS = 30 * 60_000;

// --- Instagram (Meta Graph API) ---
export const INSTAGRAM = {
  graphVersion: 'v26.0',
  timeoutMs: 5000,
  fetchLimit: 6,
  show: 4,
  captionMax: 300,
  cacheKey: 'ig:posts',
  staleKey: 'ig:posts:stale',
  cacheTtlSec: 900,
  staleTtlSec: 7 * 86_400,
} as const;

// --- formularze publiczne ---
export const FILE_URL_MAX = 500;
export const FILE_TITLE_MAX = 200;

// --- limity żądań (Upstash Redis): liczba prób w oknie czasowym, osobno dla adresu IP ---
export const RATE_LIMITS = {
  newsletter: { limit: 5, windowSec: 3600 },
  donation: { limit: 10, windowSec: 3600 },
  stripePortal: { limit: 10, windowSec: 3600 },
  contact: { limit: 5, windowSec: 3600 },
  agreementSubmit: { limit: 5, windowSec: 3600 },
  agreementAccess: { limit: 120, windowSec: 600 },
  agreementSign: { limit: 30, windowSec: 600 },
  settlementPrepare: { limit: 10, windowSec: 3600 },
  settlementCommit: { limit: 10, windowSec: 3600 },
  settlementApproval: { limit: 60, windowSec: 600 },
} as const;

export type RateLimitName = keyof typeof RATE_LIMITS;

// Strony publiczne ujęte w sitemap.xml (wpisy dodaje api/seo.ts z bazy).
export const SITEMAP_PATHS = [
  '/',
  '/aktualnosci',
  '/o-nas',
  '/zespol',
  '/dokumenty',
  '/materialy',
  '/kontakt',
  '/wspolpraca',
  '/linki',
  '/polityka-prywatnosci',
  '/regulamin',
] as const;
