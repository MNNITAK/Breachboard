/**
 * Remediation 1.8 (storage routes): user B uses user A's ids to read, change and delete A's
 * saved architectures, attack simulations and healing sessions. Every attempt must be refused
 * and A's data must stay intact. The route handlers run for real; Clerk's auth() and the
 * MongoDB models are replaced by in-memory fakes that apply the routes' own query filters.
 * (The Lab API two-user test against the real lab is lab/tests/two_account_test.sh.)
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

let signedIn = 'user_A';
vi.mock('@clerk/nextjs/server', () => ({ auth: async () => ({ userId: signedIn }) }));
vi.mock('../lib/authConfig', () => ({ clerkEnabled: true, mustRequireAuth: true }));
vi.mock('../lib/dbConnection', () => ({
  connectToDatabase: async () => undefined,
  DatabaseNotConfiguredError: class extends Error {},
  healthCheck: async () => ({ status: 'ok' }),
}));

type Doc = Record<string, unknown>;
const matches = (doc: Doc, filter: Doc) => Object.entries(filter).every(([k, v]) => doc[k] === v);

function fakeModel(records: Doc[]) {
  const wrap = (doc: Doc) => ({
    ...doc,
    save: async () => wrap(doc),
    addNewVersion: () => undefined,
    getCurrentVersion: () => ({}),
    toObject: () => doc,
  });
  return {
    records,
    find: (filter: Doc) => {
      const result = records.filter((d) => matches(d, filter));
      const chain = { sort: () => chain, skip: () => chain, limit: () => chain, lean: async () => result };
      return chain;
    },
    findOne: async (filter: Doc) => {
      const doc = records.find((d) => matches(d, filter));
      return doc ? wrap(doc) : null;
    },
    deleteOne: async (filter: Doc) => {
      const index = records.findIndex((d) => matches(d, filter));
      if (index >= 0) records.splice(index, 1);
      return { deletedCount: index >= 0 ? 1 : 0 };
    },
  };
}

const architectures = fakeModel([]);
const attacks = fakeModel([]);
const healing = fakeModel([]);
vi.mock('../lib/models/ArchitectureStorage', () => ({ default: architectures }));
vi.mock('../lib/models/AttackSimulation', () => ({ default: attacks }));
vi.mock('../lib/models/SelfHealing', () => ({ default: healing }));

const req = (url: string, method = 'GET', body?: unknown) =>
  new NextRequest(`http://localhost${url}`, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

beforeEach(() => {
  signedIn = 'user_A';
  architectures.records.splice(0, Infinity, { architecture_id: 'arch_A', user_id: 'user_A' });
  attacks.records.splice(0, Infinity, { simulation_id: 'sim_A', user_id: 'user_A' });
  healing.records.splice(0, Infinity, { healing_session_id: 'heal_A', user_id: 'user_A' });
});

describe('user B with user A ids', () => {
  it('cannot list A\'s data, even by passing user_id=user_A', async () => {
    const archRoute = await import('../app/api/architectures/route');
    const attackRoute = await import('../app/api/attacks/route');
    const healRoute = await import('../app/api/healing/route');
    signedIn = 'user_B';
    for (const [route, url] of [
      [archRoute, '/api/architectures?user_id=user_A'],
      [attackRoute, '/api/attacks?user_id=user_A'],
      [healRoute, '/api/healing?user_id=user_A'],
    ] as const) {
      const body = await (await route.GET(req(url))).json();
      expect(body.data).toEqual([]);
    }
    signedIn = 'user_A';
    const own = await (await archRoute.GET(req('/api/architectures'))).json();
    expect(own.data).toHaveLength(1);
  });

  it('cannot change A\'s architecture, attack or healing session', async () => {
    const archRoute = await import('../app/api/architectures/route');
    const attackRoute = await import('../app/api/attacks/route');
    const healRoute = await import('../app/api/healing/route');
    signedIn = 'user_B';
    const arch = await archRoute.PUT(req('/api/architectures', 'PUT', {
      architecture_id: 'arch_A', user_id: 'user_A', architecture_data: { nodes: [] },
    }));
    expect(arch.status).toBe(404);
    const attack = await attackRoute.PUT(req('/api/attacks', 'PUT', { simulation_id: 'sim_A', user_id: 'user_A' }));
    expect(attack.status).toBe(404);
    const heal = await healRoute.PUT(req('/api/healing', 'PUT', { healing_session_id: 'heal_A', user_id: 'user_A' }));
    expect(heal.status).toBe(404);
  });

  it('cannot delete A\'s data, and A\'s data survives', async () => {
    const archRoute = await import('../app/api/architectures/route');
    const attackRoute = await import('../app/api/attacks/route');
    const healRoute = await import('../app/api/healing/route');
    signedIn = 'user_B';
    expect((await archRoute.DELETE(req('/api/architectures?architecture_id=arch_A&user_id=user_A', 'DELETE'))).status).toBe(404);
    expect((await attackRoute.DELETE(req('/api/attacks?simulation_id=sim_A&user_id=user_A', 'DELETE'))).status).toBe(404);
    expect((await healRoute.DELETE(req('/api/healing?healing_session_id=heal_A&user_id=user_A', 'DELETE'))).status).toBe(404);
    expect(architectures.records).toHaveLength(1);
    expect(attacks.records).toHaveLength(1);
    expect(healing.records).toHaveLength(1);
  });

  it('a signed-out request is refused', async () => {
    const archRoute = await import('../app/api/architectures/route');
    signedIn = '';
    expect((await archRoute.GET(req('/api/architectures'))).status).toBe(401);
  });
});
