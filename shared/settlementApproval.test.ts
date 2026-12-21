import { describe, expect, it } from 'vitest';
import {
  findProject,
  normalizeProjectName,
  parseAnyEmails,
  sanitizeSettings,
} from './settlementApproval';

describe('normalizeProjectName', () => {
  it('ignoruje wielkość liter, polskie znaki i spacje', () => {
    expect(normalizeProjectName('  Łódzki   Zjazd ')).toBe('lodzki zjazd');
    expect(normalizeProjectName('ŻÓŁĆ')).toBe('zolc');
  });
});

describe('findProject', () => {
  const projects = [{ name: 'Zjazd Łódź', approvers: [] }];
  it('dopasowuje bez względu na zapis', () => {
    expect(findProject('zjazd lodz', projects)).toBe(projects[0]);
    expect(findProject('  ZJAZD   ŁÓDŹ ', projects)).toBe(projects[0]);
  });
  it('nie dopasowuje innej nazwy ani zbyt krótkiej', () => {
    expect(findProject('Zjazd Poznań', projects)).toBeNull();
    expect(findProject('z', [{ name: 'z', approvers: [] }])).toBeNull();
  });
});

describe('parseAnyEmails', () => {
  it('przyjmuje dowolną domenę i odsiewa błędne', () => {
    expect(parseAnyEmails('A@gmail.com, b@x.pl; zly')).toEqual({
      valid: ['a@gmail.com', 'b@x.pl'],
      invalid: ['zly'],
    });
  });
});

describe('sanitizeSettings', () => {
  const base = { autoApprove: false, notifyEmails: ['Ktos@Gmail.com'], projects: [] };
  it('normalizuje adresy i sortuje projekty', () => {
    const result = sanitizeSettings({
      ...base,
      projects: [
        { name: 'Zeta', approvers: ['X@Y.pl', 'x@y.pl'] },
        { name: ' Alfa  projekt ', approvers: [] },
      ],
    });
    expect(result).toEqual({
      ok: true,
      value: {
        autoApprove: false,
        notifyEmails: ['ktos@gmail.com'],
        projects: [
          { name: 'Alfa projekt', approvers: [] },
          { name: 'Zeta', approvers: ['x@y.pl'] },
        ],
      },
    });
  });
  it('odrzuca duplikaty nazw (po normalizacji)', () => {
    const result = sanitizeSettings({
      ...base,
      projects: [
        { name: 'Łąka', approvers: [] },
        { name: 'laka', approvers: [] },
      ],
    });
    expect(result.ok).toBe(false);
  });
  it('odrzuca błędny adres zatwierdzającego i zły kształt', () => {
    expect(sanitizeSettings({ ...base, projects: [{ name: 'AB', approvers: ['zly'] }] }).ok).toBe(
      false,
    );
    expect(sanitizeSettings(null).ok).toBe(false);
    expect(sanitizeSettings({ autoApprove: 'tak', notifyEmails: [], projects: [] }).ok).toBe(false);
  });
});
