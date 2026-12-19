import { describe, expect, it } from 'vitest';
import { AI_DISABLED, parseAiStatus } from '../app/config/ai';

describe('parseAiStatus', () => {
  it('treats anything unexpected as disabled', () => {
    for (const body of [null, undefined, 'yes', 42, [], {}, { enabled: 'true' }, { enabled: 1 }, { enabled: false }]) {
      expect(parseAiStatus(body)).toEqual(AI_DISABLED);
    }
  });

  it('reads an enabled status and keeps only string features', () => {
    expect(
      parseAiStatus({ enabled: true, deployment: 'gpt-4-turbo', features: ['ask', 7, null, 'generate-architecture'] })
    ).toEqual({ enabled: true, deployment: 'gpt-4-turbo', features: ['ask', 'generate-architecture'] });
  });

  it('tolerates a missing deployment and features', () => {
    expect(parseAiStatus({ enabled: true })).toEqual({ enabled: true, deployment: null, features: [] });
  });
});
