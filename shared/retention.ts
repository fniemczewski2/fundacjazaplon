// Okresy przechowywania wymagane przez Fundację. Plik współdzielony przez przeglądarkę (src/) i funkcje serwerowe (api/).
// Plik nie może importować niczego spoza `shared/`.

/** Zaświadczenie o niekaralności (KRK) przechowujemy przez tyle lat po zakończeniu umowy. */
export const KRK_RETENTION_YEARS = 5;

/**
 * Ostatni dzień okresu przechowywania pliku KRK (YYYY-MM-DD): data zakończenia umowy + 5 lat.
 * Zwraca null, gdy umowa nie ma daty zakończenia (okres jeszcze się nie rozpoczął).
 */
export function krkRetentionUntil(endDate: string | null | undefined): string | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(endDate ?? '');
  if (!match) return null;
  const year = Number(match[1]) + KRK_RETENTION_YEARS;
  const month = Number(match[2]);
  // 29 lutego + 5 lat bywa nieistniejącą datą: bierzemy ostatni dzień lutego.
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const day = Math.min(Number(match[3]), lastDay);
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/** Plik KRK wolno usunąć dopiero po upływie okresu przechowywania (dzień po ostatnim dniu okresu). */
export function krkMayBeDeleted(
  endDate: string | null | undefined,
  now: Date = new Date(),
): boolean {
  const until = krkRetentionUntil(endDate);
  return until !== null && now.toISOString().slice(0, 10) > until;
}
