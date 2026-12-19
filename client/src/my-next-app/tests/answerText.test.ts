import { describe, expect, it } from 'vitest';
import { formatAnswer } from '../app/utils/answerText';

describe('formatAnswer', () => {
  it('turns **bold** and `code` into styled segments', () => {
    expect(formatAnswer('Fix **OWASP-A09-001** in `nginx.conf` now')).toEqual([
      { text: 'Fix ', style: 'plain' },
      { text: 'OWASP-A09-001', style: 'bold' },
      { text: ' in ', style: 'plain' },
      { text: 'nginx.conf', style: 'code' },
      { text: ' now', style: 'plain' },
    ]);
  });

  it('renders headings as bold lines and keeps line breaks', () => {
    expect(formatAnswer('## Why\n- one')).toEqual([
      { text: 'Why', style: 'bold' },
      { text: '\n- one', style: 'plain' },
    ]);
  });

  it('leaves HTML and unmatched markers as literal text', () => {
    const raw = '<img src=x onerror=alert(1)> and a lone ** marker';
    expect(formatAnswer(raw)).toEqual([{ text: raw, style: 'plain' }]);
  });

  it('handles plain text and empty input', () => {
    expect(formatAnswer('plain')).toEqual([{ text: 'plain', style: 'plain' }]);
    expect(formatAnswer('')).toEqual([]);
  });
});
