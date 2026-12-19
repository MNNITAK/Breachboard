import { afterEach, describe, expect, it, vi } from 'vitest';
import { agentService } from '../app/utils/agentService';
import { ApiError } from '../app/config/api';
import type { Architecture } from '../app/types';
import type { ConfiguredAttack } from '../app/types/attack';

const attack: ConfiguredAttack = {
  attack_id: 'ATK003',
  attack_name: 'SQL Injection',
  category: 'initial_access',
  configured_at: '2026-01-01T00:00:00.000Z',
  parameters: { target_node: 'n1' },
};

const architecture: Architecture = {
  metadata: { company_name: 'Test', architecture_type: 'custom', created_at: '2026-01-01', security_level: 'medium' },
  nodes: [{ id: 'n1', type: 'web_server', name: 'Web', properties: {}, position: { x: 0, y: 0 } }],
  connections: [],
  network_zones: [],
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('agentService', () => {
  it('sends the attack and architecture to /validate-attack', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(new Response(JSON.stringify({ is_valid: false, attack_id: 'ATK003' }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    const result = await agentService.validateAttack(attack, architecture);

    expect(result.is_valid).toBe(false);
    expect(fetchMock.mock.calls[0][0]).toMatch(/\/validate-attack$/);
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ attack, architecture });
  });

  it('rejects instead of inventing a validation when the backend is down', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    await expect(agentService.validateAttack(attack, architecture)).rejects.toBeInstanceOf(ApiError);
  });

  it('rejects instead of inventing a corrected architecture when the backend errors', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response(JSON.stringify({ detail: 'internal error' }), { status: 500 }))
    );
    await expect(agentService.getCorrectedArchitecture(attack, architecture)).rejects.toMatchObject({
      status: 500,
      message: 'internal error',
    });
  });
});
