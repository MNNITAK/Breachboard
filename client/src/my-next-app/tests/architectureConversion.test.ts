import { describe, expect, it } from 'vitest';
import {
  backendArchitectureToFlow,
  backendConnectionToFlow,
  backendNodeToFlow,
  flowToArchitecture,
  flowToHealingArchitecture,
  gridPosition,
  iconForComponent,
  resolveComponentType,
} from '../app/utils/architectureConversion';
import { ALL_COMPONENTS, getComponentByType } from '../app/utils/componentRegistry';
import { allTemplates } from '../app/utils/architectureTemplates';
import { ArchitectureStorage } from '../app/utils/architectureStorage';

describe('resolveComponentType', () => {
  it('prefers properties.component_type (the rule-based backend shape)', () => {
    expect(
      resolveComponentType({ type: 'component', properties: { component_type: 'firewall' } })
    ).toBe('firewall');
  });

  it('then component_type, then a real type', () => {
    expect(resolveComponentType({ component_type: 'waf', type: 'custom' })).toBe('waf');
    expect(resolveComponentType({ type: 'database' })).toBe('database');
  });

  it('never returns a wrapper type such as "custom" or "component"', () => {
    expect(resolveComponentType({ type: 'custom' })).toBe('server');
    expect(resolveComponentType({ type: 'component' })).toBe('server');
    expect(resolveComponentType({})).toBe('server');
  });
});

describe('backendNodeToFlow', () => {
  it('builds a canvas node that the properties panel can resolve', () => {
    const node = backendNodeToFlow(
      { id: 'fw1', type: 'component', name: 'Edge Firewall', properties: { component_type: 'firewall' } },
      0
    );
    expect(node.id).toBe('fw1');
    expect(node.type).toBe('custom');
    expect(node.data.component_type).toBe('firewall');
    expect(node.data.type).toBe('firewall');
    expect(node.data.name).toBe('Edge Firewall');
    expect(node.data.icon).toBe(getComponentByType('firewall')?.icon);
    expect(node.data.category).toBe(getComponentByType('firewall')?.category);
  });

  it('lays out nodes that arrive without a position on a grid, and generates missing ids', () => {
    const node = backendNodeToFlow({ component_type: 'database' }, 4);
    expect(node.id).toBe('node-4');
    expect(node.position).toEqual(gridPosition(4));
  });

  it('keeps a supplied position', () => {
    expect(backendNodeToFlow({ id: 'a', type: 'database', position: { x: 5, y: 9 } }, 0).position).toEqual({
      x: 5,
      y: 9,
    });
  });
});

describe('backendConnectionToFlow', () => {
  it('copies top-level protocol and encryption into properties, where the rule engines read them', () => {
    const edge = backendConnectionToFlow(
      { id: 'c1', source: 'a', target: 'b', protocol: 'HTTPS', encrypted: true },
      0
    );
    expect(edge.data?.properties).toMatchObject({ protocol: 'HTTPS', encrypted: true });
    expect(edge.data?.protocol).toBe('HTTPS');
    expect(edge.data?.encrypted).toBe(true);
  });

  it('reads protocol and encryption from properties when that is where they are', () => {
    const edge = backendConnectionToFlow(
      { source: 'a', target: 'b', properties: { protocol: 'TCP', encrypted: false } },
      2
    );
    expect(edge.id).toBe('edge-a-b-2');
    expect(edge.data?.protocol).toBe('TCP');
    expect(edge.data?.encrypted).toBe(false);
    expect(edge.data?.type).toBe('network');
  });
});

describe('backendArchitectureToFlow', () => {
  it('drops connections that reference nodes which do not exist', () => {
    const graph = backendArchitectureToFlow(
      [{ id: 'a', type: 'web_server' }, { id: 'b', type: 'database' }],
      [
        { id: 'ok', source: 'a', target: 'b' },
        { id: 'dangling', source: 'a', target: 'ghost' },
      ]
    );
    expect(graph.nodes).toHaveLength(2);
    expect(graph.edges.map((edge) => edge.id)).toEqual(['ok']);
  });

  it('accepts missing arrays', () => {
    expect(backendArchitectureToFlow(undefined, undefined)).toEqual({ nodes: [], edges: [] });
  });
});

describe('flowToArchitecture', () => {
  const graph = backendArchitectureToFlow(
    [
      { id: 'web', component_type: 'web_server', name: 'Web', properties: { os: 'Linux' } },
      { id: 'db', component_type: 'database', name: 'DB' },
    ],
    [{ id: 'c1', source: 'web', target: 'db', protocol: 'MySQL', encrypted: false }]
  );
  const architecture = flowToArchitecture(graph.nodes, graph.edges, { companyName: 'Acme' });

  it('sends the component type as both type and properties.component_type', () => {
    expect(architecture.nodes[0]).toMatchObject({
      id: 'web',
      type: 'web_server',
      name: 'Web',
      properties: { os: 'Linux', component_type: 'web_server' },
    });
  });

  it('never sends the React Flow node type', () => {
    expect(architecture.nodes.map((node) => node.type)).not.toContain('custom');
  });

  it('carries connection properties and metadata', () => {
    expect(architecture.connections[0]).toMatchObject({
      id: 'c1',
      source: 'web',
      target: 'db',
      properties: { protocol: 'MySQL', encrypted: false },
    });
    expect(architecture.metadata.company_name).toBe('Acme');
    expect(architecture.network_zones).toEqual([]);
  });
});

describe('flowToHealingArchitecture', () => {
  it('uses component_type on every node, including template-style nodes', () => {
    const graph = backendArchitectureToFlow([{ id: 'n', component_type: 'load_balancer', name: 'LB' }], []);
    const payload = flowToHealingArchitecture(graph.nodes, graph.edges);
    expect(payload.nodes[0]).toMatchObject({ id: 'n', component_type: 'load_balancer', name: 'LB' });
    expect(payload.connections).toEqual([]);
  });
});

describe('component registry', () => {
  it('has unique component types', () => {
    const types = ALL_COMPONENTS.map((component) => component.component_type);
    expect(new Set(types).size).toBe(types.length);
  });

  it('knows every component type used by the built-in templates', () => {
    const missing = new Set<string>();
    for (const template of allTemplates) {
      for (const node of template.nodes) {
        if (!getComponentByType(node.component_type)) missing.add(node.component_type);
      }
    }
    expect([...missing]).toEqual([]);
  });

  it('gives every template node a registry icon', () => {
    for (const template of allTemplates) {
      const graph = backendArchitectureToFlow(template.nodes, template.connections);
      expect(graph.nodes).toHaveLength(template.nodes.length);
      expect(graph.edges).toHaveLength(template.connections.length);
      for (const node of graph.nodes) {
        expect(node.data.icon).toBe(iconForComponent(node.data.component_type));
      }
    }
  });
});

describe('save and load round trip', () => {
  it('restores nodes, user properties and connection settings unchanged', () => {
    const storage = ArchitectureStorage.getInstance();
    const graph = backendArchitectureToFlow(
      [{ id: 'web', component_type: 'web_server', name: 'Web', properties: { os: 'Linux' } }, { id: 'db', component_type: 'database', name: 'DB' }],
      [{ id: 'c1', source: 'web', target: 'db', protocol: 'MySQL', encrypted: true }]
    );
    graph.edges[0].data!.enhanced_config = {
      connection_type: 'database_query',
      security_configuration: {
        encryption: { enabled: true, method: 'TLS 1.3' },
        authentication: { required: true, methods: ['username_password'] },
        access_control: { restrictions: [], policies: [] },
      },
      properties: { attack_vectors: { sql_injection: { vulnerable: true } } },
    };

    const saved = storage.convertFlowToArchitecture(graph.nodes, graph.edges, { company_name: 'Acme' });
    // What goes to localStorage is JSON, so round-trip through it too
    const loaded = storage.convertArchitectureToFlow(JSON.parse(JSON.stringify(saved)));

    expect(loaded.nodes.map((node) => node.data.component_type)).toEqual(['web_server', 'database']);
    expect(loaded.nodes[0].data.name).toBe('Web');
    expect(loaded.nodes[0].data.properties).toEqual({ os: 'Linux' });
    expect(loaded.nodes[0].data.icon).toBe(graph.nodes[0].data.icon);
    expect(loaded.nodes[0].data.configured).toBe(true);
    expect(loaded.edges[0].data?.properties).toMatchObject({ protocol: 'MySQL', encrypted: true });
    expect(loaded.edges[0].data?.enhanced_config?.properties.attack_vectors.sql_injection.vulnerable).toBe(true);
  });
});
