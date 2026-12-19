import { describe, expect, it } from 'vitest';
import { PROTOCOLS, PROTOCOL_GROUPS, getProtocol } from '../app/catalog/protocols';

describe('protocol catalog', () => {
  it('has unique, lowercase ids', () => {
    const ids = PROTOCOLS.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) {
      expect(id).toMatch(/^[a-z0-9_]+$/);
    }
  });

  it('points every secureAlternative at an existing encrypted protocol', () => {
    for (const protocol of PROTOCOLS) {
      if (!protocol.secureAlternative) continue;
      expect(protocol.encrypted, `${protocol.id} is encrypted but has a secureAlternative`).toBe(false);
      const alt = getProtocol(protocol.secureAlternative);
      expect(alt, `${protocol.id} -> ${protocol.secureAlternative}`).toBeDefined();
      expect(alt?.encrypted, `${protocol.secureAlternative} should be encrypted`).toBe(true);
    }
  });

  it('only uses groups listed in PROTOCOL_GROUPS, with no duplicates', () => {
    expect(new Set(PROTOCOL_GROUPS).size).toBe(PROTOCOL_GROUPS.length);
    for (const protocol of PROTOCOLS) {
      expect(PROTOCOL_GROUPS).toContain(protocol.group);
    }
  });

  it('has a label and description for every entry', () => {
    for (const protocol of PROTOCOLS) {
      expect(protocol.label.trim()).not.toBe('');
      expect(protocol.description.trim()).not.toBe('');
    }
  });

  it('covers the core protocols with sensible encryption flags', () => {
    expect(getProtocol('https')?.encrypted).toBe(true);
    expect(getProtocol('http')?.secureAlternative).toBe('https');
    expect(getProtocol('smtp_starttls')?.encrypted).toBe(false);
    expect(getProtocol('snmp_v3')?.encrypted).toBe(true);
    expect(getProtocol('kerberos')?.encrypted).toBe(false);
    expect(PROTOCOLS.length).toBeGreaterThanOrEqual(100);
  });

  it('getProtocol returns undefined for missing or unknown ids', () => {
    expect(getProtocol(undefined)).toBeUndefined();
    expect(getProtocol('')).toBeUndefined();
    expect(getProtocol('not_a_protocol')).toBeUndefined();
    expect(getProtocol('grpc')?.label).toBe('gRPC over TLS');
  });
});
