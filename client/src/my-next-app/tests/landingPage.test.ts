/**
 * The public landing page must carry the validation notice and must not overclaim.
 */
import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import Home from '../app/page';

const html = renderToStaticMarkup(createElement(Home));
// Text only, so phrases split by markup are still found.
const text = html.replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&#x27;|&apos;/g, "'").replace(/\s+/g, ' ');

describe('landing page', () => {
  it('shows the validation notice', () => {
    expect(text).toContain('Design-stage security analysis tool; results under independent validation.');
  });

  it('uses none of the banned claims', () => {
    const banned = [
      'audit-grade',
      'production-ready',
      'professional-grade',
      'enterprise-grade',
      'AI-powered security guarantees',
      'catches every',
      'catch every',
      '100%',
      'would have prevented',
      'testimonial',
      'trusted by',
    ];
    for (const phrase of banned) expect(text.toLowerCase()).not.toContain(phrase.toLowerCase());
  });

  it('cites a source for each breach it mentions', () => {
    expect(text).toContain('US House Oversight Committee staff report');
    expect(text).toContain('OCC news release 2020-101');
    expect(text).toContain('AA23-158A');
  });

  it('links to the app, sign-in and the draft policy pages', () => {
    for (const href of ['/app', '/sign-in', '/privacy', '/terms']) expect(html).toContain(`href="${href}"`);
  });

  it('calls the lab an attack demonstration', () => {
    expect(text).toContain('attack demonstration');
  });
});
