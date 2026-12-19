import { describe, expect, it } from 'vitest';
import {
  filterNodesBySelector,
  nodeMatchesFilter,
  nodeOptionLabel,
  parseNodeSelectorFilter,
} from '../app/utils/nodeSelector';

const node = (id: string, componentType: string, extra: Record<string, string> = {}) => ({
  id,
  data: { type: componentType, component_type: componentType, name: `${id} name`, ...extra },
});

describe('parseNodeSelectorFilter', () => {
  it('returns no clauses for an empty filter', () => {
    expect(parseNodeSelectorFilter(undefined)).toEqual([]);
    expect(parseNodeSelectorFilter('')).toEqual([]);
  });

  it('parses a single clause', () => {
    expect(parseNodeSelectorFilter('type:database')).toEqual([{ key: 'type', value: 'database' }]);
  });

  it('parses every clause of a multi-type filter (the catalog format that used to break)', () => {
    expect(parseNodeSelectorFilter('type:api_server,type:web_server')).toEqual([
      { key: 'type', value: 'api_server' },
      { key: 'type', value: 'web_server' },
    ]);
  });

  it('tolerates whitespace, case and empty clauses', () => {
    expect(parseNodeSelectorFilter(' Type: Web_Server , ,type:database,')).toEqual([
      { key: 'type', value: 'web_server' },
      { key: 'type', value: 'database' },
    ]);
  });

  it('treats a bare value as a type filter', () => {
    expect(parseNodeSelectorFilter('firewall')).toEqual([{ key: 'type', value: 'firewall' }]);
  });
});

describe('nodeMatchesFilter', () => {
  it('matches every node when there is no filter', () => {
    expect(nodeMatchesFilter(node('a', 'database'), undefined)).toBe(true);
  });

  it('matches when any clause matches', () => {
    const filter = 'type:user_workstation,type:mobile_device';
    expect(nodeMatchesFilter(node('a', 'mobile_device'), filter)).toBe(true);
    expect(nodeMatchesFilter(node('b', 'user_workstation'), filter)).toBe(true);
    expect(nodeMatchesFilter(node('c', 'database'), filter)).toBe(false);
  });

  it('matches on component_type even when the React Flow type is "custom"', () => {
    const templateNode = { id: 't', data: { type: 'custom', component_type: 'web_server' } };
    expect(nodeMatchesFilter(templateNode, 'type:web_server')).toBe(true);
  });

  it('supports category clauses', () => {
    expect(nodeMatchesFilter(node('a', 'waf', { category: 'security' }), 'category:security')).toBe(true);
    expect(nodeMatchesFilter(node('a', 'waf', { category: 'security' }), 'category:data')).toBe(false);
  });

  it('matches nothing for an unknown filter key rather than everything', () => {
    expect(nodeMatchesFilter(node('a', 'database'), 'zone:dmz')).toBe(false);
  });
});

describe('filterNodesBySelector', () => {
  it('keeps only matching nodes, in order', () => {
    const nodes = [node('1', 'web_server'), node('2', 'database'), node('3', 'api_server')];
    expect(filterNodesBySelector(nodes, 'type:api_server,type:web_server').map((n) => n.id)).toEqual([
      '1',
      '3',
    ]);
  });
});

describe('nodeOptionLabel', () => {
  it('shows the node name and a readable component type, not the raw id', () => {
    expect(nodeOptionLabel({ id: '1700_abc', data: { name: 'Orders DB', component_type: 'managed_database' } }))
      .toBe('Orders DB (managed database)');
  });

  it('falls back to the id when the node has no name', () => {
    expect(nodeOptionLabel({ id: 'n1', data: { name: '  ' } })).toBe('n1');
  });
});
