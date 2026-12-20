/**
 * Persistence layer checks that need no database: request validation, error
 * mapping, model validation, and the routes' behaviour when MongoDB is not
 * configured. Queries against a live database are not covered here.
 */
import { beforeEach, describe, expect, it } from 'vitest';
import {
  DEFAULT_USER_ID,
  RequestError,
  errorResponse,
  parseEnum,
  parseId,
  parsePagination,
  parseUserId,
  toParameterList,
} from '../lib/routeHelpers';
import { DatabaseNotConfiguredError, healthCheck } from '../lib/dbConnection';
import ArchitectureStorage from '../lib/models/ArchitectureStorage';
import AttackSimulation from '../lib/models/AttackSimulation';
import SelfHealing from '../lib/models/SelfHealing';
import * as architecturesRoute from '../app/api/architectures/route';
import * as attacksRoute from '../app/api/attacks/route';
import * as healingRoute from '../app/api/healing/route';
import * as healthRoute from '../app/api/health/route';
import { NextRequest } from 'next/server';

const jsonRequest = (url: string, method: string, body?: unknown) =>
  new NextRequest(`http://localhost${url}`, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
  });

beforeEach(() => {
  delete process.env.MONGO_URI;
});

describe('request parsing', () => {
  it('defaults the user id and accepts plain identifiers', () => {
    expect(parseUserId(undefined)).toBe(DEFAULT_USER_ID);
    expect(parseUserId(null)).toBe(DEFAULT_USER_ID);
    expect(parseUserId('user_42')).toBe('user_42');
  });

  it('rejects user ids that could act as query operators', () => {
    expect(() => parseUserId({ $ne: null })).toThrow(RequestError);
    expect(() => parseUserId('a b')).toThrow(RequestError);
    expect(() => parseUserId('$where')).toThrow(RequestError);
  });

  it('requires ids to be non-empty strings', () => {
    expect(parseId('arch_1', 'architecture_id')).toBe('arch_1');
    expect(() => parseId(null, 'architecture_id')).toThrow('architecture_id is required');
    expect(() => parseId({ $gt: '' }, 'architecture_id')).toThrow(RequestError);
  });

  it('validates enums', () => {
    expect(parseEnum('low', ['low', 'high'] as const, 'level')).toBe('low');
    expect(parseEnum(undefined, ['low', 'high'] as const, 'level')).toBeUndefined();
    expect(() => parseEnum('nope', ['low', 'high'] as const, 'level')).toThrow(RequestError);
  });

  it('parses and caps pagination', () => {
    expect(parsePagination(new URLSearchParams(''))).toEqual({ limit: 20, offset: 0 });
    expect(parsePagination(new URLSearchParams('limit=5&offset=10'))).toEqual({ limit: 5, offset: 10 });
    expect(parsePagination(new URLSearchParams('limit=100000')).limit).toBe(100);
    expect(() => parsePagination(new URLSearchParams('limit=abc'))).toThrow(RequestError);
    expect(() => parsePagination(new URLSearchParams('offset=-1'))).toThrow(RequestError);
    expect(() => parsePagination(new URLSearchParams('limit=0'))).toThrow(RequestError);
  });

  it('converts a parameter map to the stored list and drops unset values', () => {
    expect(toParameterList({ target_node: 'n1', intensity: 5, note: '', skip: undefined })).toEqual([
      { parameter_name: 'target_node', parameter_value: 'n1' },
      { parameter_name: 'intensity', parameter_value: 5 },
    ]);
    expect(toParameterList(undefined)).toEqual([]);
    expect(toParameterList('x')).toEqual([]);
  });
});

describe('errorResponse', () => {
  it('maps request errors to their status', async () => {
    const response = errorResponse(new RequestError('nope', 404), 'fallback');
    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ success: false, error: 'nope' });
  });

  it('maps a missing database configuration to 503', async () => {
    const response = errorResponse(new DatabaseNotConfiguredError(), 'fallback');
    expect(response.status).toBe(503);
    expect((await response.json()).code).toBe('database_not_configured');
  });

  it('maps model validation failures to 400', () => {
    const invalid = new ArchitectureStorage({}).validateSync();
    expect(invalid).toBeTruthy();
    expect(errorResponse(invalid, 'fallback').status).toBe(400);
  });

  it('hides unexpected error details behind a 500', async () => {
    const response = errorResponse(new Error('connection string leaked here'), 'Failed to save');
    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ success: false, error: 'Failed to save' });
  });
});

describe('models (validation only, no database)', () => {
  it('accepts an architecture with enhanced connection settings and keeps them', () => {
    const doc = new ArchitectureStorage({
      user_id: 'u1',
      architecture_id: 'arch_1',
      current_metadata: { company_name: 'Acme', architecture_type: 'custom', security_level: 'medium' },
      versions: [
        {
          version_name: 'v1.0',
          version_number: 1,
          is_current: true,
          metadata: {
            company_name: 'Acme',
            architecture_type: 'custom',
            created_at: new Date(),
            security_level: 'medium',
          },
          nodes: [{ id: 'n1', type: 'web_server', name: 'Web', category: 'compute', position: { x: 1, y: 2 } }],
          connections: [
            {
              id: 'c1',
              source: 'n1',
              target: 'n1',
              type: 'database_query',
              enhanced_config: { connection_type: 'database_query' },
            },
          ],
          network_zones: [],
        },
      ],
    });
    expect(doc.validateSync()).toBeUndefined();
    expect(doc.versions[0].connections[0].enhanced_config).toEqual({ connection_type: 'database_query' });
    expect(doc.versions[0].nodes[0].category).toBe('compute');
  });

  it('accepts an attack as the UI configures it and generates its simulation id', async () => {
    const doc = new AttackSimulation({
      configured_attack: {
        attack_id: 'ATK003',
        attack_name: 'SQL Injection',
        category: 'initial_access',
        configured_at: new Date().toISOString(),
        parameters: toParameterList({ target_node: 'n1' }),
      },
      original_architecture: {
        id: 'current_architecture',
        metadata: {
          company_name: 'Acme',
          architecture_type: 'custom',
          created_at: new Date().toISOString(),
          security_level: 'medium',
        },
        components: [],
        connections: [],
      },
    });
    await expect(doc.validate()).resolves.toBeUndefined();
    expect(doc.simulation_id).toMatch(/^sim_ATK003_/);
    expect(doc.simulation_status).toBe('configured');
  });

  it('rejects an attack with an unknown category', () => {
    const doc = new AttackSimulation({
      simulation_id: 's1',
      configured_attack: { attack_id: 'A', attack_name: 'A', category: 'not_a_category', configured_at: new Date() },
    });
    expect(doc.validateSync()?.errors['configured_attack.category']).toBeTruthy();
  });

  it('generates a healing session id before validating', async () => {
    const doc = new SelfHealing({
      original_architecture: {
        id: 'architecture_1',
        metadata: {
          company_name: 'Acme',
          architecture_type: 'custom',
          created_at: new Date(),
          security_level: 'medium',
        },
      },
      trigger_type: 'manual',
    });
    await expect(doc.validate()).resolves.toBeUndefined();
    expect(doc.healing_session_id).toMatch(/^healing_manual_/);
  });
});

describe('API routes without a configured database', () => {
  it('health reports ok with the database marked not_configured', async () => {
    expect((await healthCheck()).status).toBe('not_configured');
    const response = await healthRoute.GET();
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.status).toBe('ok');
    expect(body.database.status).toBe('not_configured');
    expect(body.environment.has_mongo_uri).toBe(false);
  });

  it.each([
    ['architectures', architecturesRoute],
    ['attacks', attacksRoute],
    ['healing', healingRoute],
  ])('GET /api/%s answers 503, not 500', async (name, route) => {
    const response = await route.GET(jsonRequest(`/api/${name}`, 'GET'));
    expect(response.status).toBe(503);
    expect((await response.json()).code).toBe('database_not_configured');
  });

  it('rejects malformed JSON with 400 before touching the database', async () => {
    const response = await architecturesRoute.POST(jsonRequest('/api/architectures', 'POST', '{not json'));
    expect(response.status).toBe(400);
    expect((await response.json()).error).toMatch(/valid JSON/);
  });

  it('rejects a save without architecture data with 400', async () => {
    const response = await architecturesRoute.POST(jsonRequest('/api/architectures', 'POST', { user_id: 'u1' }));
    expect(response.status).toBe(400);
    expect((await response.json()).error).toMatch(/architecture_data/);
  });

  it('rejects architecture data whose nodes are not a list with 400', async () => {
    const response = await architecturesRoute.POST(
      jsonRequest('/api/architectures', 'POST', { architecture_data: { nodes: 'x' } })
    );
    expect(response.status).toBe(400);
  });

  it('rejects an operator object as user_id with 400', async () => {
    const response = await architecturesRoute.POST(
      jsonRequest('/api/architectures', 'POST', { user_id: { $ne: null }, architecture_data: { nodes: [] } })
    );
    expect(response.status).toBe(400);
  });

  it('rejects bad pagination and bad filters with 400', async () => {
    expect((await attacksRoute.GET(jsonRequest('/api/attacks?limit=-5', 'GET'))).status).toBe(400);
    expect((await attacksRoute.GET(jsonRequest('/api/attacks?status=bogus', 'GET'))).status).toBe(400);
    expect((await healingRoute.GET(jsonRequest('/api/healing?trigger_type=bogus', 'GET'))).status).toBe(400);
  });

  it('requires an id for updates and deletes', async () => {
    expect((await architecturesRoute.DELETE(jsonRequest('/api/architectures', 'DELETE'))).status).toBe(400);
    expect((await attacksRoute.PUT(jsonRequest('/api/attacks', 'PUT', {}))).status).toBe(400);
    expect((await healingRoute.DELETE(jsonRequest('/api/healing', 'DELETE'))).status).toBe(400);
  });

  it('answers 503 for a well-formed save when persistence is off', async () => {
    const response = await architecturesRoute.POST(
      jsonRequest('/api/architectures', 'POST', { architecture_data: { nodes: [], connections: [] } })
    );
    expect(response.status).toBe(503);
  });
});

describe('mongoose 9 save hook (no database)', () => {
  it('runs the ArchitectureStorage pre-save hook before the write is attempted', async () => {
    const mongoose = (await import('mongoose')).default;
    mongoose.set('bufferCommands', false);
    const doc = new ArchitectureStorage({
      user_id: 'u1',
      architecture_id: 'arch_2',
      current_metadata: { company_name: 'Old', architecture_type: 'custom', security_level: 'low' },
      versions: [
        {
          version_name: 'v1.0',
          version_number: 1,
          is_current: true,
          metadata: { company_name: 'New', architecture_type: 'custom', created_at: new Date(), security_level: 'high' },
          nodes: [],
          connections: [],
          network_zones: [],
        },
      ],
    });
    const error = await doc.save().then(() => null, (e: Error) => e);
    // The write fails (no connection), but only after the hook ran: no "next is not a function".
    expect(error).toBeInstanceOf(Error);
    expect(String(error)).not.toMatch(/next is not a function/);
    expect(doc.current_metadata.company_name).toBe('New');
    mongoose.set('bufferCommands', true);
  });
});
