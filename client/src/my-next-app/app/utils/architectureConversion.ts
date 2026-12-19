/**
 * Conversions between the canvas (React Flow nodes/edges) and the JSON shapes
 * exchanged with the analysis backend.
 *
 * Everything here is pure, so it can be unit-tested without a browser.
 */

import type { Node, Edge } from 'reactflow';
import type { Architecture, CustomNodeData, CustomEdgeData } from '../types';
import { getComponentByType } from './componentRegistry';
import { assignZones, isZoneNode, networkZones, withZoneProperties } from './zones';

export type FlowNode = Node<CustomNodeData>;
export type FlowEdge = Edge<CustomEdgeData>;

export interface FlowGraph {
  nodes: FlowNode[];
  edges: FlowEdge[];
}

/** A node as the backend may return it. Different endpoints fill different fields. */
export interface BackendNode {
  id?: string;
  type?: string;
  component_type?: string;
  name?: string;
  label?: string;
  description?: string;
  category?: string;
  tier?: string;
  properties?: Record<string, unknown>;
  position?: { x: number; y: number };
}

/** A connection as the backend may return it. */
export interface BackendConnection {
  id?: string;
  source: string;
  target: string;
  type?: string;
  protocol?: string;
  encrypted?: boolean;
  properties?: Record<string, unknown>;
}

const FALLBACK_ICONS: Record<string, string> = {
  waf: '🛡️',
  firewall: '🔥',
  ids_ips: '🚨',
  vpn_gateway: '🔐',
  load_balancer: '⚖️',
  web_server: '🌐',
  database: '🗄️',
  siem: '🔍',
  user_device: '💻',
  application_server: '💼',
  api_gateway: '🚪',
  cache_server: '📦',
  file_storage: '📁',
  backup_server: '💿',
};

const DEFAULT_ICON = '📦';

/** Node types that describe the canvas or a generic wrapper, not a component. */
const NON_COMPONENT_TYPES = new Set(['custom', 'component', 'default', 'node']);

/** Icon for a component type: the registry first, then a small fallback table. */
export function iconForComponent(componentType: string): string {
  return getComponentByType(componentType)?.icon ?? FALLBACK_ICONS[componentType] ?? DEFAULT_ICON;
}

/**
 * Work out which registry component a backend node represents.
 * Backends disagree on where they put it, so check the most specific place first.
 */
export function resolveComponentType(node: BackendNode): string {
  const fromProperties = node.properties?.component_type;
  if (typeof fromProperties === 'string' && fromProperties) return fromProperties;
  if (node.component_type) return node.component_type;
  if (node.type && !NON_COMPONENT_TYPES.has(node.type)) return node.type;
  return 'server';
}

/** Deterministic grid position for nodes the backend returned without one. */
export function gridPosition(index: number, columnWidth = 250): { x: number; y: number } {
  return { x: (index % 3) * columnWidth + 100, y: Math.floor(index / 3) * 150 + 100 };
}

export function backendNodeToFlow(node: BackendNode, index: number): FlowNode {
  const componentType = resolveComponentType(node);
  const registryEntry = getComponentByType(componentType);
  const id = node.id || `node-${index}`;
  const describedInProperties = node.properties?.description;

  return {
    id,
    type: 'custom',
    position: node.position ?? gridPosition(index),
    data: {
      id,
      type: componentType,
      component_type: componentType,
      name: node.name || node.label || componentType.replace(/_/g, ' '),
      icon: iconForComponent(componentType),
      description:
        node.description ||
        (typeof describedInProperties === 'string' ? describedInProperties : '') ||
        registryEntry?.description ||
        '',
      category: node.category || registryEntry?.category || node.tier || 'infrastructure',
      properties: node.properties ?? {},
      configured: true,
    },
  };
}

export function backendConnectionToFlow(connection: BackendConnection, index: number): FlowEdge {
  const id = connection.id || `edge-${connection.source}-${connection.target}-${index}`;
  // Protocol and encryption may arrive at the top level (templates) or inside
  // `properties` (backend). Keep both views in sync: the canvas reads the top
  // level, the rule engines read `properties`.
  const properties: Record<string, unknown> = { ...(connection.properties ?? {}) };
  if (connection.protocol !== undefined) properties.protocol = connection.protocol;
  if (connection.encrypted !== undefined) properties.encrypted = connection.encrypted;
  const protocol = typeof properties.protocol === 'string' ? properties.protocol : undefined;
  const encrypted = typeof properties.encrypted === 'boolean' ? properties.encrypted : undefined;

  return {
    id,
    source: connection.source,
    target: connection.target,
    type: 'smoothstep',
    data: {
      id,
      type: connection.type || 'network',
      properties,
      ...(protocol !== undefined ? { protocol } : {}),
      ...(encrypted !== undefined ? { encrypted } : {}),
    },
  };
}

/** Convert any backend-described architecture into canvas nodes and edges. */
export function backendArchitectureToFlow(
  nodes: readonly BackendNode[] | undefined,
  connections: readonly BackendConnection[] | undefined
): FlowGraph {
  const flowNodes = (nodes ?? []).map(backendNodeToFlow);
  const knownIds = new Set(flowNodes.map((node) => node.id));
  // Drop connections that point at nodes which do not exist; React Flow would
  // otherwise warn on every render and the edge could never be drawn.
  const flowEdges = (connections ?? [])
    .filter((connection) => knownIds.has(connection.source) && knownIds.has(connection.target))
    .map(backendConnectionToFlow);
  return { nodes: flowNodes, edges: flowEdges };
}

function componentTypeOf(node: FlowNode): string {
  return node.data.component_type || node.data.type;
}

export interface AnalysisArchitectureOptions {
  companyName: string;
  architectureType?: string;
  description?: string;
}

/**
 * The canvas as the `architecture` object sent to the analysis backend
 * (`/analyze`, `/vm-attack-*`, `/validate-attack`, `/correct-architecture`).
 *
 * The component type is sent both as `type` and as `properties.component_type`,
 * because the backend rule engines read the latter and older callers the former.
 *
 * Zone frames are not components: each component gets the zone it sits in
 * (`properties.zone`, `trust_level`, `region`...) and the frames go in `network_zones`.
 */
export function flowToArchitecture(
  nodes: readonly FlowNode[],
  edges: readonly FlowEdge[],
  options: AnalysisArchitectureOptions
): Architecture {
  const now = new Date().toISOString();
  const zones = assignZones(nodes);
  const components = nodes.filter((node) => !isZoneNode(node));
  return {
    metadata: {
      company_name: options.companyName,
      architecture_type: options.architectureType ?? 'custom',
      created_at: now,
      updated_at: now,
      security_level: 'medium',
      description: options.description ?? 'Current architecture',
    },
    nodes: components.map((node) => {
      const componentType = componentTypeOf(node);
      return {
        id: node.id,
        type: componentType,
        category: node.data.category || 'general',
        name: node.data.name || node.id,
        properties: { ...withZoneProperties(node.data.properties, zones.get(node.id)), component_type: componentType },
        position: { x: node.position.x, y: node.position.y },
      };
    }),
    connections: edges.map((edge) => ({
      id: edge.id,
      source: edge.source,
      target: edge.target,
      type: edge.data?.type || 'network',
      properties: edge.data?.properties ?? {},
    })),
    network_zones: networkZones(nodes),
  };
}

/** The canvas as the `architecture` object sent to `/heal` and `/healing-report/pdf`. */
export function flowToHealingArchitecture(nodes: readonly FlowNode[], edges: readonly FlowEdge[]) {
  const zones = assignZones(nodes);
  return {
    metadata: {
      company_name: 'Current Architecture',
      version: '1.0',
      created_at: new Date().toISOString(),
    },
    nodes: nodes.filter((node) => !isZoneNode(node)).map((node) => {
      const componentType = componentTypeOf(node);
      return {
        id: node.id,
        component_type: componentType,
        name: node.data.name || componentType,
        position: node.position,
        properties: withZoneProperties(node.data.properties, zones.get(node.id)),
      };
    }),
    connections: edges.map((edge) => ({
      id: edge.id,
      source: edge.source,
      target: edge.target,
      type: edge.data?.type || edge.type || 'default',
      properties: edge.data?.properties ?? {},
    })),
    network_zones: networkZones(nodes),
  };
}
