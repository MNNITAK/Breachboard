import { describe, expect, it } from 'vitest';
import type { Node } from 'reactflow';
import type { CustomNodeData } from '../app/types';
import {
  assignZones,
  createZoneNode,
  isZoneNode,
  withZoneProperties,
  zoneMembers,
  zoneNodesFromNetworkZones,
  zonesFirst,
} from '../app/utils/zones';
import { flowToArchitecture, flowToHealingArchitecture } from '../app/utils/architectureConversion';
import { ArchitectureStorage } from '../app/utils/architectureStorage';
import { ALL_COMPONENTS, COMPONENTS_BY_CATEGORY } from '../app/utils/componentRegistry';
import { CATEGORIES, TAXONOMY } from '../app/catalog/taxonomy';

function component(id: string, type: string, x: number, y: number): Node<CustomNodeData> {
  return {
    id,
    type: 'custom',
    position: { x, y },
    data: { id, type, component_type: type, name: id, icon: '', description: '', category: 'compute', properties: {} },
  };
}

function zone(kind: string, x: number, y: number, width: number, height: number, id = `z-${kind}`) {
  const node = createZoneNode(kind, { x, y }, id);
  node.style = { width, height };
  return node;
}

// Internet (outside), a VPC containing a DMZ and a private subnet, inside a region
const graph = () => [
  zone('region', 0, 0, 2000, 1000),
  zone('cloud_network', 100, 100, 1800, 800),
  zone('dmz', 150, 150, 600, 400),
  zone('private_subnet', 900, 150, 900, 400),
  component('net', 'internet', -600, 100),
  component('waf', 'waf', 200, 200),
  component('db', 'relational_database', 1000, 200),
  component('ops', 'monitoring_server', 300, 700),
];

describe('zone membership', () => {
  it('puts each component in the innermost trust zone containing its centre', () => {
    const zones = assignZones(graph());
    expect(zones.get('waf')).toMatchObject({ zone: 'dmz', trust_level: 1, region: 'Region' });
    expect(zones.get('db')).toMatchObject({ zone: 'private_subnet', trust_level: 2 });
    expect(zones.get('ops')).toMatchObject({ zone: 'cloud_network' });
    expect(zones.get('net')).toEqual({});
  });

  it('replaces assignments from an earlier conversion but keeps values the user typed', () => {
    const moved = withZoneProperties({ zone: 'dmz', zone_assigned_by: 'frame', port: 443 }, {});
    expect(moved).toEqual({ port: 443 });
    const typed = withZoneProperties({ zone: 'on_premises' }, {});
    expect(typed).toEqual({ zone: 'on_premises' });
  });

  it('a frame carries the components and smaller frames inside it', () => {
    const nodes = graph();
    const vpc = nodes.find((n) => n.id === 'z-cloud_network')!;
    const ids = zoneMembers(vpc, nodes).map((n) => n.id).sort();
    expect(ids).toEqual(['db', 'ops', 'waf', 'z-dmz', 'z-private_subnet']);
  });

  it('orders frames largest first, before components', () => {
    const ordered = zonesFirst([...graph()].reverse());
    expect(ordered.slice(0, 4).map((n) => n.id)).toEqual(['z-region', 'z-cloud_network', 'z-private_subnet', 'z-dmz']);
    expect(ordered.slice(4).every((n) => !isZoneNode(n))).toBe(true);
  });
});

describe('zones in the analysis request', () => {
  it('sends frames as network_zones and stamps components, without sending frames as components', () => {
    const architecture = flowToArchitecture(graph(), [], { companyName: 'Acme' });
    expect(architecture.nodes.map((n) => n.id).sort()).toEqual(['db', 'net', 'ops', 'waf']);
    expect(architecture.nodes.find((n) => n.id === 'db')!.properties).toMatchObject({ zone: 'private_subnet', trust_level: 2 });
    const dmz = architecture.network_zones.find((z) => z.kind === 'dmz')!;
    expect(dmz).toMatchObject({ trust: 1, trust_level: 'low', internet_facing: true, components: ['waf'] });
    const healing = flowToHealingArchitecture(graph(), []);
    expect(healing.nodes).toHaveLength(4);
    expect(healing.network_zones).toHaveLength(4);
  });

  it('survives save and load', () => {
    const storage = ArchitectureStorage.getInstance();
    const saved = storage.convertFlowToArchitecture(graph(), [], { company_name: 'Acme' });
    const { nodes } = storage.convertArchitectureToFlow(JSON.parse(JSON.stringify(saved)));
    const frames = nodes.filter(isZoneNode);
    expect(frames.map((f) => f.data.type).sort()).toEqual(['cloud_network', 'dmz', 'private_subnet', 'region']);
    expect(frames.find((f) => f.data.type === 'dmz')!.style).toEqual({ width: 600, height: 400 });
    expect(nodes.filter((n) => !isZoneNode(n))).toHaveLength(4);
    expect(zoneNodesFromNetworkZones([{ zone_id: 'old', name: 'Public', trust_level: 'low', internet_facing: true }])).toEqual([]);
  });
});

describe('component library', () => {
  it('lists every component once, under a catalog category', () => {
    const types = ALL_COMPONENTS.map((c) => c.component_type);
    expect(new Set(types).size).toBe(types.length);
    const listed = Object.values(COMPONENTS_BY_CATEGORY).flat().map((c) => c.component_type);
    expect(listed.sort()).toEqual([...types].sort());
    for (const c of ALL_COMPONENTS) {
      expect(CATEGORIES[c.category], c.component_type).toBeTruthy();
      expect(TAXONOMY[c.component_type], c.component_type).toBeTruthy();
    }
  });
});
