/**
 * Remediation 1.7: security.txt and the privacy/terms pages. The pages are templates and must
 * say so; security.txt must not be served with an invented contact.
 */
import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import PrivacyPage from '../app/privacy/page';
import TermsPage from '../app/terms/page';
import { securityTxt } from '../lib/securityTxt';

describe('policy pages', () => {
  for (const [name, Page] of [['privacy', PrivacyPage], ['terms', TermsPage]] as const) {
    it(`${name} is clearly marked as a draft`, () => {
      const html = renderToStaticMarkup(createElement(Page));
      expect(html).toContain('DRAFT – requires legal review');
      expect(html).toContain('Design-stage security analysis tool; results under independent validation.');
    });
  }

  it('privacy names every service that receives user data', () => {
    const html = renderToStaticMarkup(createElement(PrivacyPage));
    for (const service of ['Clerk', 'Vercel', 'Groq', 'Google Cloud']) expect(html).toContain(service);
    expect(html).toMatch(/delet/i);
  });
});

describe('security.txt', () => {
  const now = new Date('2026-12-20T00:00:00Z');

  it('is not served without a real contact', () => {
    expect(securityTxt('', now)).toBeNull();
  });

  it('has the required fields and expires within a year', () => {
    const text = securityTxt('mailto:security@example.org', now) ?? '';
    expect(text).toMatch(/^Contact: mailto:security@example\.org$/m);
    const expires = /^Expires: (.+)$/m.exec(text)?.[1] ?? '';
    const days = (Date.parse(expires) - now.getTime()) / 86_400_000;
    expect(days).toBeGreaterThan(30);
    expect(days).toBeLessThanOrEqual(365);
    expect(text).toMatch(/^Preferred-Languages: en$/m);
    expect(text).toMatch(/^Canonical: https:\/\/breachboard\.voidcraft\.work\/\.well-known\/security\.txt$/m);
  });
});
