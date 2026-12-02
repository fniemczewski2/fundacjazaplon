import { describe, expect, it } from 'vitest';
import { krkMayBeDeleted, krkRetentionUntil } from './retention';

describe('krkRetentionUntil', () => {
  it('dodaje 5 lat do daty zakończenia umowy', () => {
    expect(krkRetentionUntil('2026-12-31')).toBe('2031-12-31');
    expect(krkRetentionUntil('2026-03-15T00:00:00Z')).toBe('2031-03-15');
  });

  it('29 lutego przechodzi na ostatni dzień lutego', () => {
    expect(krkRetentionUntil('2028-02-29')).toBe('2033-02-28');
    expect(krkRetentionUntil('2024-02-29')).toBe('2029-02-28');
  });

  it('brak lub błędna data = null', () => {
    expect(krkRetentionUntil(null)).toBeNull();
    expect(krkRetentionUntil(undefined)).toBeNull();
    expect(krkRetentionUntil('')).toBeNull();
    expect(krkRetentionUntil('jutro')).toBeNull();
  });
});

describe('krkMayBeDeleted', () => {
  const end = '2026-06-30';

  it('nie pozwala przed końcem okresu ani w jego ostatnim dniu', () => {
    expect(krkMayBeDeleted(end, new Date('2026-07-01T00:00:00Z'))).toBe(false);
    expect(krkMayBeDeleted(end, new Date('2031-06-30T23:59:59Z'))).toBe(false);
  });

  it('pozwala od dnia po upływie okresu', () => {
    expect(krkMayBeDeleted(end, new Date('2031-07-01T00:00:00Z'))).toBe(true);
  });

  it('bez daty zakończenia umowy nigdy', () => {
    expect(krkMayBeDeleted(null, new Date('2100-01-01T00:00:00Z'))).toBe(false);
  });
});
