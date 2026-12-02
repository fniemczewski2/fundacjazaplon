import { describe, expect, it } from 'vitest';
import { PRIVACY_SECTIONS, TERMS_SECTIONS } from './legal';

const text = (sections: typeof PRIVACY_SECTIONS) =>
  sections.flatMap((s) => [s.heading, ...(s.paragraphs ?? []), ...(s.items ?? [])]).join('\n');

describe('treść stron prawnych', () => {
  it('nie zawiera roboczych oznaczeń w tekście publicznym', () => {
    for (const sections of [PRIVACY_SECTIONS, TERMS_SECTIONS]) {
      expect(text(sections)).not.toMatch(/DO WERYFIKACJI|TODO|\[do uzupełnienia\]/i);
    }
  });

  it('wymienia odbiorców faktycznie używanych w serwisie', () => {
    const t = text(PRIVACY_SECTIONS);
    for (const name of [
      'Supabase',
      'Vercel',
      'Upstash',
      'Microsoft',
      'MailerLite',
      'Stripe',
      'Cloudflare',
      'Google',
      'Meta',
    ]) {
      expect(t, name).toContain(name);
    }
  });

  it('ma ponumerowane, kolejne sekcje', () => {
    PRIVACY_SECTIONS.forEach((s, i) => expect(s.heading.startsWith(`${i + 1}.`)).toBe(true));
  });
});
