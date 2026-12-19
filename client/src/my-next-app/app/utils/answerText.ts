/**
 * Minimal, safe formatting for model answers: **bold** and `code` spans, and Markdown heading markers
 * stripped. Returns plain segments that the caller renders as React text nodes, so model output can
 * never inject HTML. Anything else (lists, line breaks) is left as text and shown with pre-wrap.
 */
export interface AnswerSegment {
  text: string;
  style: 'plain' | 'bold' | 'code';
}

const INLINE = /\*\*([^*\n]+?)\*\*|`([^`\n]+?)`/g;

export function formatAnswer(raw: string): AnswerSegment[] {
  const text = raw.replace(/^#{1,6}\s+(.*)$/gm, '**$1**');
  const segments: AnswerSegment[] = [];
  let last = 0;
  for (const match of text.matchAll(INLINE)) {
    const start = match.index ?? 0;
    if (start > last) segments.push({ text: text.slice(last, start), style: 'plain' });
    segments.push(match[1] !== undefined ? { text: match[1], style: 'bold' } : { text: match[2], style: 'code' });
    last = start + match[0].length;
  }
  if (last < text.length) segments.push({ text: text.slice(last), style: 'plain' });
  return segments;
}
