import { describe, expect, it } from 'vitest';
import {
  evaluateAccess,
  MAX_ALLOWED_EMAILS,
  parseEmails,
  sanitizeConfig,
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

  it('odrzuca adresy spoza domeny i nieprawidłowe', () => {
    const { valid, invalid } = parseEmails('x@gmail.com tekst ok@zaplon.org.pl @zaplon.org.pl');
    expect(valid).toEqual(['ok@zaplon.org.pl']);
    expect(invalid).toEqual(['x@gmail.com', 'tekst', '@zaplon.org.pl']);
  });

  it('nie dopasowuje domeny jako końcówki cudzej domeny', () => {
    expect(parseEmails('a@evilzaplon.org.pl').valid).toEqual([]);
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
    ['adres spoza domeny', { enabled: true, disabledTools: [], allowed: ['x@gmail.com'] }],
    ['adres nie jest tekstem', { enabled: true, disabledTools: [], allowed: [5] }],
  ])('odrzuca: %s', (_name, input) => {
    expect(sanitizeConfig(input)).toBeNull();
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

  it('osobie bez dostępu nie zwraca listy wyłączonych narzędzi', () => {
    expect(evaluateAccess(config(), 'nowy@zaplon.org.pl', null).disabledTools).toEqual([]);
  });
});
