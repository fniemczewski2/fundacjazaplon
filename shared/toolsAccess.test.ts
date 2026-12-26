import { describe, expect, it } from 'vitest';
import {
  evaluateAccess,
  generatePassword,
  isGuestEmail,
  MAX_ALLOWED_EMAILS,
  parseEmails,
  sanitizeConfig,
  validGuestPassword,
  type ToolsConfig,
} from './toolsAccess.js';

const config = (over: Partial<ToolsConfig> = {}): ToolsConfig => ({
  enabled: true,
  disabledTools: ['swot'],
  allowed: ['jan@zaplon.org.pl'],
  ...over,
});

describe('parseEmails', () => {
  it('dzieli po spacjach, przecinkach, średnikach i nowych liniach, zmniejsza litery i usuwa duplikaty', () => {
    const { valid, invalid } = parseEmails(
      'Jan@Zaplon.org.pl, anna@zaplon.org.pl;\njan@zaplon.org.pl  ',
    );
    expect(valid).toEqual(['jan@zaplon.org.pl', 'anna@zaplon.org.pl']);
    expect(invalid).toEqual([]);
  });

  it('przyjmuje adresy spoza domeny organizacji i odrzuca nieprawidłowe', () => {
    const { valid, invalid } = parseEmails('X@Gmail.com tekst ok@zaplon.org.pl @zaplon.org.pl');
    expect(valid).toEqual(['x@gmail.com', 'ok@zaplon.org.pl']);
    expect(invalid).toEqual(['tekst', '@zaplon.org.pl']);
  });
});

describe('sanitizeConfig', () => {
  it('normalizuje, sortuje i usuwa duplikaty', () => {
    expect(
      sanitizeConfig({
        enabled: true,
        disabledTools: ['swot', 'raci', 'swot'],
        allowed: ['B@zaplon.org.pl', 'a@zaplon.org.pl', 'b@zaplon.org.pl'],
      }),
    ).toEqual({
      enabled: true,
      disabledTools: ['raci', 'swot'],
      allowed: ['a@zaplon.org.pl', 'b@zaplon.org.pl'],
    });
  });

  it.each([
    ['brak obiektu', null],
    ['tablica', []],
    ['enabled nie jest boolean', { enabled: 'tak', disabledTools: [], allowed: [] }],
    ['brak tablic', { enabled: true }],
    ['zły identyfikator narzędzia', { enabled: true, disabledTools: ['Swot!'], allowed: [] }],
    ['identyfikator nie jest tekstem', { enabled: true, disabledTools: [1], allowed: [] }],
    ['adres nieprawidłowy', { enabled: true, disabledTools: [], allowed: ['to-nie-adres'] }],
    ['adres nie jest tekstem', { enabled: true, disabledTools: [], allowed: [5] }],
  ])('odrzuca: %s', (_name, input) => {
    expect(sanitizeConfig(input)).toBeNull();
  });

  it('przyjmuje adres spoza domeny organizacji', () => {
    expect(
      sanitizeConfig({ enabled: true, disabledTools: [], allowed: ['Gosc@Example.com'] })?.allowed,
    ).toEqual(['gosc@example.com']);
  });

  it('odrzuca zbyt długą listę adresów', () => {
    const allowed = Array.from({ length: MAX_ALLOWED_EMAILS + 1 }, (_, i) => `u${i}@zaplon.org.pl`);
    expect(sanitizeConfig({ enabled: true, disabledTools: [], allowed })).toBeNull();
  });
});

describe('evaluateAccess', () => {
  it('przy wyłączonej becie zamyka dostęp wszystkim, także administratorom, i nie ujawnia listy', () => {
    const off = config({ enabled: false });
    expect(evaluateAccess(off, 'jan@zaplon.org.pl', 'super_admin')).toEqual({
      enabled: false,
      allowed: false,
      disabledTools: [],
    });
  });

  it('wpuszcza osobę z listy bez względu na wielkość liter', () => {
    expect(evaluateAccess(config(), 'JAN@zaplon.org.pl', null)).toEqual({
      enabled: true,
      allowed: true,
      disabledTools: ['swot'],
    });
  });

  it('wpuszcza administratorów, a redaktora spoza listy nie', () => {
    expect(evaluateAccess(config(), 'adm@zaplon.org.pl', 'admin').allowed).toBe(true);
    expect(evaluateAccess(config(), 'ed@zaplon.org.pl', 'editor').allowed).toBe(false);
    expect(evaluateAccess(config(), 'nowy@zaplon.org.pl', null).allowed).toBe(false);
  });

  it('wpuszcza gościa spoza domeny, gdy jest na liście', () => {
    const guest = config({ allowed: ['gosc@example.com'] });
    expect(evaluateAccess(guest, 'Gosc@Example.com', null).allowed).toBe(true);
    expect(evaluateAccess(guest, 'inny@example.com', null).allowed).toBe(false);
  });

  it('osobie bez dostępu nie zwraca listy wyłączonych narzędzi', () => {
    expect(evaluateAccess(config(), 'nowy@zaplon.org.pl', null).disabledTools).toEqual([]);
  });
});

describe('hasła gości', () => {
  it('rozpoznaje gościa jako adres spoza domeny organizacji', () => {
    expect(isGuestEmail('gosc@example.com')).toBe(true);
    expect(isGuestEmail('jan@zaplon.org.pl')).toBe(false);
    expect(isGuestEmail('nie-adres')).toBe(false);
  });

  it('wymaga 12-72 bajtów i tekstu', () => {
    expect(validGuestPassword('a'.repeat(11))).toBe(false);
    expect(validGuestPassword('a'.repeat(12))).toBe(true);
    expect(validGuestPassword('a'.repeat(72))).toBe(true);
    expect(validGuestPassword('a'.repeat(73))).toBe(false);
    expect(validGuestPassword('ł'.repeat(37))).toBe(false); // 74 bajty
    expect(validGuestPassword(123456789012)).toBe(false);
  });

  it('generuje hasło o żądanej długości, które przechodzi walidację i bez znaków podobnych do siebie', () => {
    const passwords = Array.from({ length: 50 }, () => generatePassword());
    for (const p of passwords) {
      expect(p).toHaveLength(16);
      expect(validGuestPassword(p)).toBe(true);
      expect(p).toMatch(/^[a-zA-Z2-9]+$/);
      expect(p).not.toMatch(/[0OIl1]/);
    }
    expect(new Set(passwords).size).toBe(50);
  });
});
