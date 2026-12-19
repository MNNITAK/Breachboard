import { describe, expect, it } from 'vitest';
import {
  CONNECTION_REJECTION_MESSAGES,
  isDuplicateEdge,
  validateConnection,
} from '../app/utils/connectionRules';

const edges = [
  { source: 'a', target: 'b' },
  { source: 'b', target: 'c' },
];

describe('isDuplicateEdge', () => {
  it('detects an existing edge in the same direction', () => {
    expect(isDuplicateEdge(edges, 'a', 'b')).toBe(true);
  });

  it('does not treat the reverse direction as a duplicate', () => {
    expect(isDuplicateEdge(edges, 'b', 'a')).toBe(false);
  });

  it('is false on an empty canvas', () => {
    expect(isDuplicateEdge([], 'a', 'b')).toBe(false);
  });
});

describe('validateConnection', () => {
  it('allows a new connection', () => {
    expect(validateConnection(edges, 'a', 'c')).toBeNull();
  });

  it('allows the reverse of an existing connection', () => {
    expect(validateConnection(edges, 'b', 'a')).toBeNull();
  });

  it('rejects a duplicate', () => {
    expect(validateConnection(edges, 'a', 'b')).toBe('duplicate');
  });

  it('rejects a self connection', () => {
    expect(validateConnection(edges, 'a', 'a')).toBe('self-connection');
  });

  it('rejects a connection with a missing end', () => {
    expect(validateConnection(edges, null, 'b')).toBe('missing-endpoint');
    expect(validateConnection(edges, 'a', undefined)).toBe('missing-endpoint');
  });

  it('has a user-facing message for every rejection', () => {
    for (const reason of ['missing-endpoint', 'self-connection', 'duplicate'] as const) {
      expect(CONNECTION_REJECTION_MESSAGES[reason].length).toBeGreaterThan(0);
    }
  });
});
