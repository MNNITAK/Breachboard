import { vi } from 'vitest';

// next/font is a build-time transform; under Vitest it returns plain class names.
vi.mock('next/font/google', () => ({
  Inter: () => ({ className: 'font-inter', style: { fontFamily: 'Inter' } }),
  JetBrains_Mono: () => ({ className: 'font-code', variable: 'font-code-var', style: { fontFamily: 'JetBrains Mono' } }),
}));
